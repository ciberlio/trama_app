import React, { useEffect, useRef, useState } from 'react';
import { isMediaUri, saveMediaBlob } from '../../data/mediaStore';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { t } from '../../i18n/es';
import type { LienzoObject } from '../../types/lienzo';
import { remapDarkColorOr } from '../../utils/paletteRemap';
import { useRegisterFlush } from './flushRegistry';

interface EmbedWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}

const DEFAULT_HTML_SNIPPET = `<style>
  body { font-family: "Lexend", system-ui, sans-serif; padding: 12px; background: ${remapDarkColorOr('#0f172a', '#fffaf2')}; color: ${remapDarkColorOr('#f8fafc', '#463f39')}; margin: 0; }
  .card { padding: 12px; border-radius: 8px; background: ${remapDarkColorOr('#1e293b', '#f4e8d0')}; border: 1px solid ${remapDarkColorOr('#1a5fbd', '#ee7c2b')}; }
</style>
<div class="card">
  <h3 style="margin:0 0 6px">Bloque HTML en vivo</h3>
  <p style="margin:0;font-size:13px;color:${remapDarkColorOr('#94a3b8', '#756357')}">Edita el código HTML/CSS para actualizar la vista previa al instante.</p>
</div>`;

function toVideoEmbed(rawUrl: string): { kind: 'iframe' | 'video'; src: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('data:video') ||
    trimmed.startsWith('blob:') ||
    /\.(mp4|webm|ogg)(\?.*)?$/i.test(trimmed)
  ) {
    return { kind: 'video', src: trimmed };
  }
  const ytWatch = trimmed.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/
  );
  if (ytWatch) {
    return { kind: 'iframe', src: `https://www.youtube.com/embed/${ytWatch[1]}` };
  }
  if (trimmed.includes('youtube.com/embed/')) {
    return { kind: 'iframe', src: trimmed };
  }
  const vimeo = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) {
    return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeo[1]}` };
  }
  if (/^(javascript|vbscript):/i.test(trimmed)) return null;
  return { kind: 'iframe', src: trimmed.startsWith('http') ? trimmed : `https://${trimmed}` };
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript):/i.test(trimmed)) return '';
  if (
    isMediaUri(trimmed) ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function isSameOriginWebUrl(url: string): boolean {
  if (!url || typeof window === 'undefined') return false;
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

const HtmlEmbedBody: React.FC<EmbedWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const [htmlView, setHtmlView] = useState<'preview' | 'split' | 'code'>('split');
  const committed = obj.text ?? DEFAULT_HTML_SNIPPET;
  const [draft, setDraft] = useState(committed);
  const draftRef = useRef(draft);
  const committedRef = useRef(committed);
  draftRef.current = draft;
  committedRef.current = committed;

  useEffect(() => {
    setDraft(committed);
  }, [committed]);

  const flush = () => {
    if (draftRef.current !== committedRef.current) {
      committedRef.current = draftRef.current;
      onUpdate(obj.id, { text: draftRef.current });
    }
  };

  useRegisterFlush(flush);

  const viewLabels: Record<'preview' | 'split' | 'code', string> = {
    preview: t('lienzo.embed.preview'),
    split: t('lienzo.embed.split'),
    code: t('lienzo.embed.code'),
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', gap: 4 }}>
        {(['preview', 'split', 'code'] as const).map((m) => (
          <button
            key={m}
            type="button"
            className="icon-btn-sm"
            style={
              htmlView === m
                ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)', borderColor: 'var(--action-primary-bg)' }
                : undefined
            }
            onClick={() => setHtmlView(m)}
          >
            {viewLabels[m]}
          </button>
        ))}
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: htmlView === 'split' ? '1fr 1fr' : '1fr',
          gap: 6,
        }}
      >
        {htmlView !== 'preview' && (
          <textarea
            value={draft}
            readOnly={readOnly}
            spellCheck={false}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={flush}
            style={{
              width: '100%',
              height: '100%',
              padding: 8,
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: '#3b7a9e',
              resize: 'none',
              outline: 'none',
            }}
          />
        )}
        {htmlView !== 'code' && (
          /* Regla H2 (Caso 3): HTML sin sanitizar, estrictamente aislado SIN allow-same-origin */
          <iframe
            srcDoc={draft}
            title={obj.title || t('lienzo.embed.preview')}
            sandbox="allow-scripts"
            style={{
              width: '100%',
              height: '100%',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              background: '#fffaf2',
              display: 'block',
            }}
          />
        )}
      </div>
    </div>
  );
};

export const EmbedWidget: React.FC<EmbedWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const [urlInput, setUrlInput] = useState(
    obj.url &&
      !obj.url.startsWith('data:') &&
      !obj.url.startsWith('blob:') &&
      !isMediaUri(obj.url) &&
      obj.url !== 'Video embed URL' &&
      obj.url !== 'document.pdf'
      ? obj.url
      : ''
  );
  const [editingUrl, setEditingUrl] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const mediaResolved = useMediaUrl(
    obj.type === 'video' || obj.type === 'pdf' ? obj.url : undefined
  );

  if (obj.type === 'html') {
    return <HtmlEmbedBody obj={obj} readOnly={readOnly} onUpdate={onUpdate} />;
  }

  // --- VIDEO ---
  if (obj.type === 'video') {
    const rawUrl = obj.url && obj.url !== 'Video embed URL' ? obj.url : '';
    const effectiveSrc = isMediaUri(rawUrl) ? mediaResolved.url || '' : rawUrl;
    const embed = effectiveSrc ? toVideoEmbed(effectiveSrc) : null;

    const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      setUploading(true);
      setUploadError(null);
      try {
        const stored = await saveMediaBlob(f);
        onUpdate(obj.id, { url: stored.uri, title: f.name });
        setEditingUrl(false);
      } catch {
        setUploadError(t('lienzo.embed.videoSaveError'));
      } finally {
        setUploading(false);
      }
    };

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {isMediaUri(rawUrl) && mediaResolved.loading && !editingUrl ? (
          <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-secondary)' }}>
            {t('lienzo.embed.loadingVideo')}
          </div>
        ) : isMediaUri(rawUrl) && mediaResolved.missing && !editingUrl ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
            <div style={{ fontSize: 11.5, color: 'var(--danger-color)' }}>
              {t('lienzo.embed.missingVideo')}
            </div>
            {!readOnly && (
              <button type="button" className="icon-btn-sm" onClick={() => setEditingUrl(true)}>
                {t('lienzo.embed.replaceVideo')}
              </button>
            )}
          </div>
        ) : embed && !editingUrl ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
              {!readOnly && (
                <button type="button" className="icon-btn-sm" onClick={() => setEditingUrl(true)}>
                  {t('lienzo.embed.changeVideo')}
                </button>
              )}
            </div>
            <div style={{ flex: 1, minHeight: 0, background: '#241e19', borderRadius: 6, overflow: 'hidden' }}>
              {embed.kind === 'video' ? (
                <video src={embed.src} controls style={{ width: '100%', height: '100%', display: 'block' }} />
              ) : (
                <iframe
                  src={embed.src}
                  title={obj.title || t('lienzo.add.video')}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
                />
              )}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 6 }}>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {t('lienzo.embed.videoHint')}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                type="url"
                className="board-title-input"
                placeholder="https://www.youtube.com/watch?v=..."
                value={urlInput}
                readOnly={readOnly}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && urlInput.trim()) {
                    const norm = normalizeUrl(urlInput);
                    if (norm) {
                      onUpdate(obj.id, { url: norm });
                      setEditingUrl(false);
                    }
                  }
                }}
              />
              <button
                type="button"
                className="icon-btn-sm"
                disabled={readOnly || !urlInput.trim()}
                onClick={() => {
                  const norm = normalizeUrl(urlInput);
                  if (norm) {
                    onUpdate(obj.id, { url: norm });
                    setEditingUrl(false);
                  }
                }}
              >
                {t('lienzo.embed.embed')}
              </button>
            </div>
            <button
              type="button"
              className="tool-btn primary-fill"
              disabled={readOnly || uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? t('lienzo.embed.savingVideo') : t('lienzo.embed.uploadVideo')}
            </button>
            {uploadError && <div style={{ fontSize: 11, color: 'var(--danger-color)' }}>{uploadError}</div>}
            <input ref={fileRef} type="file" accept="video/*" style={{ display: 'none' }} onChange={handleVideoFile} />
          </div>
        )}
      </div>
    );
  }

  // --- WEB PAGE ---
  if (obj.type === 'webpage') {
    const rawNorm = obj.url && obj.url !== 'https://example.com' ? normalizeUrl(obj.url) : '';
    const isHttp = rawNorm.startsWith('http://') || rawNorm.startsWith('https://');
    const blockedSameOrigin = isHttp && isSameOriginWebUrl(rawNorm);
    const validUrl = isHttp && !blockedSameOrigin ? rawNorm : '';

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            type="url"
            className="board-title-input"
            style={{ fontSize: 11, padding: '3px 6px' }}
            placeholder="https://es.wikipedia.org"
            value={urlInput}
            readOnly={readOnly}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && urlInput.trim()) {
                const norm = normalizeUrl(urlInput);
                if (norm) onUpdate(obj.id, { url: norm });
              }
            }}
          />
          <button
            type="button"
            className="icon-btn-sm"
            disabled={readOnly || !urlInput.trim()}
            onClick={() => {
              const norm = normalizeUrl(urlInput);
              if (norm) onUpdate(obj.id, { url: norm });
            }}
          >
            {t('lienzo.embed.load')}
          </button>
          {validUrl && (
            <a
              href={validUrl}
              target="_blank"
              rel="noreferrer"
              className="icon-btn-sm"
              title={t('lienzo.embed.openNewTab')}
            >
              ↗
            </a>
          )}
        </div>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            background: '#fffdf8',
            borderRadius: 6,
            overflow: 'hidden',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {blockedSameOrigin ? (
            <div style={{ padding: 14, color: 'var(--danger-color)', fontSize: 12 }}>
              {t('lienzo.embed.sameOriginBlocked', { origin: window.location.origin })}
            </div>
          ) : validUrl ? (
            <iframe
              src={validUrl}
              title={obj.title || t('lienzo.add.webpage')}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
            />
          ) : (
            <div style={{ padding: 14, color: 'var(--text-secondary)', fontSize: 12 }}>
              {t('lienzo.embed.webHint')}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- PDF ---
  const rawPdf = obj.url && obj.url !== 'document.pdf' ? normalizeUrl(obj.url) : '';
  const validPdf = isMediaUri(rawPdf) ? mediaResolved.url || '' : rawPdf;

  const handlePdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setUploading(true);
    setUploadError(null);
    try {
      const stored = await saveMediaBlob(f);
      onUpdate(obj.id, { url: stored.uri, title: f.name });
    } catch {
      setUploadError(t('lienzo.embed.pdfSaveError'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {isMediaUri(rawPdf) && mediaResolved.loading ? (
        <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-secondary)' }}>
          {t('lienzo.embed.loadingPdf')}
        </div>
      ) : isMediaUri(rawPdf) && mediaResolved.missing ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--danger-color)' }}>
            {t('lienzo.embed.missingPdf')}
          </div>
          {!readOnly && (
            <button type="button" className="icon-btn-sm" onClick={() => onUpdate(obj.id, { url: '' })}>
              {t('lienzo.embed.replacePdf')}
            </button>
          )}
        </div>
      ) : validPdf ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
            <a href={validPdf} target="_blank" rel="noreferrer" className="icon-btn-sm">
              {t('lienzo.embed.openExternal')}
            </a>
            {!readOnly && (
              <button type="button" className="icon-btn-sm" onClick={() => onUpdate(obj.id, { url: '' })}>
                {t('lienzo.embed.replace')}
              </button>
            )}
          </div>
          <iframe
            src={validPdf}
            title={obj.title || t('lienzo.add.pdf')}
            style={{
              flex: 1,
              width: '100%',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              background: '#ffffff',
              display: 'block',
            }}
          />
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 6 }}>
          <button
            type="button"
            className="tool-btn primary-fill"
            disabled={readOnly || uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? t('lienzo.embed.savingPdf') : t('lienzo.embed.uploadPdf')}
          </button>
          {uploadError && <div style={{ fontSize: 11, color: 'var(--danger-color)' }}>{uploadError}</div>}
          <input ref={fileRef} type="file" accept="application/pdf" style={{ display: 'none' }} onChange={handlePdfFile} />
          <div style={{ display: 'flex', gap: 4 }}>
            <input
              type="url"
              className="board-title-input"
              placeholder={t('lienzo.embed.pdfUrlPlaceholder')}
              value={urlInput}
              readOnly={readOnly}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            <button
              type="button"
              className="icon-btn-sm"
              disabled={readOnly || !urlInput.trim()}
              onClick={() => {
                const norm = normalizeUrl(urlInput);
                if (norm) onUpdate(obj.id, { url: norm });
              }}
            >
              {t('lienzo.embed.load')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

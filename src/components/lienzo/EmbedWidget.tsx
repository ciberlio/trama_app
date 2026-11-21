import React, { useEffect, useRef, useState } from 'react';
import { isMediaUri, saveMediaBlob } from '../../data/mediaStore';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import type { LienzoObject } from '../../types/lienzo';
import { useRegisterFlush } from './flushRegistry';

interface EmbedWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}

const DEFAULT_HTML_SNIPPET = `<style>
  body { font-family: system-ui; padding: 12px; background: #0f172a; color: #f8fafc; margin: 0; }
  .card { padding: 12px; border-radius: 6px; background: #1e293b; border: 1px solid #3b82f6; }
</style>
<div class="card">
  <h3 style="margin:0 0 6px">Live HTML block</h3>
  <p style="margin:0;font-size:13px;color:#94a3b8">Edit the HTML/CSS to update this preview live.</p>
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
  const t = raw.trim();
  if (!t) return '';
  if (/^(javascript|vbscript):/i.test(t)) return '';
  if (
    isMediaUri(t) ||
    t.startsWith('http://') ||
    t.startsWith('https://') ||
    t.startsWith('data:') ||
    t.startsWith('blob:')
  ) {
    return t;
  }
  return `https://${t}`;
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
                ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)' }
                : undefined
            }
            onClick={() => setHtmlView(m)}
          >
            {m.charAt(0).toUpperCase() + m.slice(1)}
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
              borderRadius: 4,
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: '#93c5fd',
              resize: 'none',
              outline: 'none',
            }}
          />
        )}
        {htmlView !== 'code' && (
          /* Regla H2 (Caso 3): HTML sin sanitizar, estrictamente aislado SIN allow-same-origin */
          <iframe
            srcDoc={draft}
            title={obj.title || 'HTML preview'}
            sandbox="allow-scripts"
            style={{
              width: '100%',
              height: '100%',
              border: '1px solid var(--border-subtle)',
              borderRadius: 4,
              background: '#ffffff',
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
        setUploadError('Could not save video to local IndexedDB.');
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
            Loading local video...
          </div>
        ) : isMediaUri(rawUrl) && mediaResolved.missing && !editingUrl ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
            <div style={{ fontSize: 11.5, color: '#f87171' }}>
              Local video file is missing from IndexedDB.
            </div>
            {!readOnly && (
              <button type="button" className="icon-btn-sm" onClick={() => setEditingUrl(true)}>
                Replace video
              </button>
            )}
          </div>
        ) : embed && !editingUrl ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
              {!readOnly && (
                <button type="button" className="icon-btn-sm" onClick={() => setEditingUrl(true)}>
                  Change video
                </button>
              )}
            </div>
            <div style={{ flex: 1, minHeight: 0, background: '#000', borderRadius: 4, overflow: 'hidden' }}>
              {embed.kind === 'video' ? (
                <video src={embed.src} controls style={{ width: '100%', height: '100%', display: 'block' }} />
              ) : (
                <iframe
                  src={embed.src}
                  title={obj.title || 'Embedded video'}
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
              Paste a YouTube, Vimeo, or MP4 URL — or upload a local video file.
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
                Embed
              </button>
            </div>
            <button
              type="button"
              className="tool-btn primary-fill"
              disabled={readOnly || uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? 'Saving video...' : 'Upload local video'}
            </button>
            {uploadError && <div style={{ fontSize: 11, color: '#f87171' }}>{uploadError}</div>}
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
            placeholder="https://wikipedia.org"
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
            Load
          </button>
          {validUrl && (
            <a href={validUrl} target="_blank" rel="noreferrer" className="icon-btn-sm" title="Open in new tab">
              ↗
            </a>
          )}
        </div>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            background: '#ffffff',
            borderRadius: 4,
            overflow: 'hidden',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {blockedSameOrigin ? (
            <div style={{ padding: 14, color: '#b91c1c', fontSize: 12 }}>
              <strong>Blocked for security:</strong> embedding the same origin (<code>{window.location.origin}</code>) inside a Web page widget is disabled.
            </div>
          ) : validUrl ? (
            <iframe
              src={validUrl}
              title={obj.title || 'Embedded web page'}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
            />
          ) : (
            <div style={{ padding: 14, color: '#4d5460', fontSize: 12 }}>
              Enter an external <code>https://</code> URL above and click <strong>Load</strong> to embed a live web page.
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
      setUploadError('Could not save PDF to local IndexedDB.');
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
          Loading local PDF...
        </div>
      ) : isMediaUri(rawPdf) && mediaResolved.missing ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
          <div style={{ fontSize: 11.5, color: '#f87171' }}>
            Local PDF file is missing from IndexedDB.
          </div>
          {!readOnly && (
            <button type="button" className="icon-btn-sm" onClick={() => onUpdate(obj.id, { url: '' })}>
              Replace PDF
            </button>
          )}
        </div>
      ) : validPdf ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
            <a href={validPdf} target="_blank" rel="noreferrer" className="icon-btn-sm">
              Open ↗
            </a>
            {!readOnly && (
              <button type="button" className="icon-btn-sm" onClick={() => onUpdate(obj.id, { url: '' })}>
                Replace
              </button>
            )}
          </div>
          <iframe
            src={validPdf}
            title={obj.title || 'PDF document'}
            style={{
              flex: 1,
              width: '100%',
              border: '1px solid var(--border-subtle)',
              borderRadius: 4,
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
            {uploading ? 'Saving PDF...' : 'Upload PDF file'}
          </button>
          {uploadError && <div style={{ fontSize: 11, color: '#f87171' }}>{uploadError}</div>}
          <input ref={fileRef} type="file" accept="application/pdf" style={{ display: 'none' }} onChange={handlePdfFile} />
          <div style={{ display: 'flex', gap: 4 }}>
            <input
              type="url"
              className="board-title-input"
              placeholder="Or paste PDF URL (https://.../file.pdf)"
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
              Load
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

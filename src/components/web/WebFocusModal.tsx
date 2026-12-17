import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { tw } from '../../i18n/webEmbedEs';
import {
  resolveWebEmbed,
  type DriveFolderViewMode,
  type WebEmbedMode,
} from '../../utils/webEmbedResolver';

export interface WebFocusModalProps {
  url: string;
  title?: string;
  readOnly?: boolean;
  driveFolderView?: DriveFolderViewMode;
  onChangeDriveFolderView?: (view: DriveFolderViewMode) => void;
  onClose: () => void;
}

export const WebFocusModal: React.FC<WebFocusModalProps> = ({
  url,
  title,
  readOnly = false,
  driveFolderView = 'grid',
  onChangeDriveFolderView,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<WebEmbedMode>('preview');
  const [localFolderView, setLocalFolderView] = useState<DriveFolderViewMode>(driveFolderView);
  const [reloadKey, setReloadKey] = useState(0);
  const [copied, setCopied] = useState(false);

  // Arranca siempre en Vista previa al abrir o cambiar URL
  useEffect(() => {
    setMode('preview');
  }, [url]);

  useEffect(() => {
    setLocalFolderView(driveFolderView);
  }, [driveFolderView]);

  const resolved = useMemo(
    () =>
      resolveWebEmbed(url, {
        mode: readOnly ? 'preview' : mode,
        driveFolderView: localFolderView,
      }),
    [url, readOnly, mode, localFolderView]
  );

  // C-3: escucha keydown en fase capture para aislar Esc y bloquear atajos sobre el tablero subyacente
  useEffect(() => {
    const onCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      const target = e.target as HTMLElement | null;
      const inModalInput =
        Boolean(modalRef.current?.contains(target)) &&
        Boolean(
          target &&
            (target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.isContentEditable)
        );

      const keyLower = e.key.toLowerCase();
      const isBlockedShortcut =
        e.key === 'Delete' ||
        e.key === 'Backspace' ||
        e.code === 'Space' ||
        ((e.ctrlKey || e.metaKey) &&
          (keyLower === 'z' || keyLower === 'y' || keyLower === 'd' || keyLower === 'a'));

      if (isBlockedShortcut) {
        e.stopPropagation();
        if (!inModalInput) {
          e.preventDefault();
        }
      }
    };

    window.addEventListener('keydown', onCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', onCaptureKeyDown, true);
  }, [onClose]);

  const handleCopyUrl = () => {
    const text = resolved?.originalUrl || url;
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleFolderViewChange = (next: DriveFolderViewMode) => {
    setLocalFolderView(next);
    if (!readOnly) {
      onChangeDriveFolderView?.(next);
    }
  };

  if (typeof document === 'undefined') return null;

  const headingTitle = title?.trim() || resolved?.providerLabel || tw('web.modal.quickPreviewTitle');

  return createPortal(
    <div
      className="fixed inset-0 z-[140] bg-[#2a2118]/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={headingTitle}
        className="w-[92vw] h-[90vh] max-w-[1440px] rounded-2xl bg-[#fffaf2] border border-[#dec7a2] shadow-2xl flex flex-col overflow-hidden text-[#3a3129]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Cabecera autónoma Desert Dune */}
        <div className="shrink-0 px-4 py-2.5 bg-[#f4e8d0] border-b border-[#e2cfb0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {resolved && (
              <span
                className="shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-bold text-white"
                style={{ backgroundColor: resolved.badgeColor }}
              >
                {resolved.providerLabel}
              </span>
            )}
            <h2 className="text-[13.5px] font-bold text-[#2f2419] truncate">{headingTitle}</h2>
            {resolved && (
              <span className="hidden sm:inline text-[11px] text-[#7a6855] truncate">
                {resolved.hostname}
              </span>
            )}
            {readOnly && (
              <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#e8d9bd] text-[#6d5b49] text-[10px] font-bold">
                {tw('web.modal.readOnlyBadge')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {/* Switch Vista previa / Edición mínima (solo Docs/Sheets y modo no-readOnly) */}
            {!readOnly && resolved && resolved.supportsEditMode && !resolved.blockedSameOrigin && (
              <div className="inline-flex rounded-lg bg-[#eadac0] p-0.5 border border-[#d8c09c]">
                <button
                  type="button"
                  onClick={() => setMode('preview')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    mode === 'preview'
                      ? 'bg-[#fffaf2] text-[#2f2419] shadow-sm'
                      : 'text-[#6d5b49] hover:text-[#2f2419]'
                  }`}
                >
                  {tw('web.mode.preview')}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    mode === 'edit'
                      ? 'bg-[#ee7c2b] text-white shadow-sm'
                      : 'text-[#6d5b49] hover:text-[#2f2419]'
                  }`}
                >
                  {tw('web.mode.edit')}
                </button>
              </div>
            )}

            {/* Toggle Grilla / Lista (carpetas Drive) */}
            {resolved && resolved.supportsFolderView && !resolved.blockedSameOrigin && (
              <div className="inline-flex rounded-lg bg-[#eadac0] p-0.5 border border-[#d8c09c]">
                <button
                  type="button"
                  onClick={() => handleFolderViewChange('grid')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    localFolderView === 'grid'
                      ? 'bg-[#fffaf2] text-[#2f2419] shadow-sm'
                      : 'text-[#6d5b49] hover:text-[#2f2419]'
                  }`}
                >
                  {tw('web.drive.grid')}
                </button>
                <button
                  type="button"
                  onClick={() => handleFolderViewChange('list')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    localFolderView === 'list'
                      ? 'bg-[#fffaf2] text-[#2f2419] shadow-sm'
                      : 'text-[#6d5b49] hover:text-[#2f2419]'
                  }`}
                >
                  {tw('web.drive.list')}
                </button>
              </div>
            )}

            {resolved && !resolved.blockedSameOrigin && (
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="px-2.5 py-1 rounded-lg bg-[#fffaf2] border border-[#d8c09c] hover:border-[#ee7c2b] text-[11px] font-semibold text-[#463f39] transition-colors"
              >
                {tw('web.card.reload')}
              </button>
            )}

            {resolved && (
              <>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="px-2.5 py-1 rounded-lg bg-[#fffaf2] border border-[#d8c09c] hover:border-[#ee7c2b] text-[11px] font-semibold text-[#463f39] transition-colors"
                >
                  {copied ? tw('web.card.copiedUrl') : tw('web.card.copyUrl')}
                </button>
                <a
                  href={resolved.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-[#ee7c2b]/15 hover:bg-[#ee7c2b]/25 border border-[#ee7c2b]/35 text-[11px] font-bold text-[#c45b12] transition-colors no-underline"
                >
                  {tw('web.card.openExternal')} ↗
                </a>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              title={tw('web.modal.closeTitle')}
              aria-label={tw('web.modal.close')}
              className="px-2.5 py-1 rounded-lg bg-[#463f39] hover:bg-[#2f2419] text-[#fffaf2] text-[11px] font-bold transition-colors"
            >
              {tw('web.modal.close')}
            </button>
          </div>
        </div>

        {/* Contenido principal */}
        <div className="flex-1 min-h-0 bg-[#f7efe2] relative flex flex-col">
          {!resolved ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <div className="max-w-md rounded-xl bg-[#fffaf2] border border-[#e2cfb0] p-5 text-[13px] text-[#7a6855]">
                {tw('web.card.invalidUrl')}
              </div>
            </div>
          ) : resolved.blockedSameOrigin ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <div className="max-w-md rounded-xl bg-[#fdeceb] border border-[#e5a69b] p-5 text-[13px] font-semibold text-[#a1331d]">
                {tw('web.warn.sameOrigin')}
              </div>
            </div>
          ) : (
            <iframe
              key={`${resolved.embedUrl}::${reloadKey}`}
              src={resolved.embedUrl}
              title={headingTitle}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation"
              referrerPolicy="no-referrer-when-downgrade"
              loading="lazy"
              className="w-full flex-1 min-h-0 border-0 bg-white block"
            />
          )}

          {resolved?.hint && !resolved.blockedSameOrigin && (
            <div className="shrink-0 px-4 py-1.5 bg-[#f4e8d0]/90 border-t border-[#e2cfb0] flex items-center justify-between gap-2 text-[11px] text-[#6d5b49]">
              <span className="truncate">{resolved.hint}</span>
              <a
                href={resolved.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 font-bold text-[#c45b12] hover:underline no-underline"
              >
                Abrir ↗
              </a>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default WebFocusModal;

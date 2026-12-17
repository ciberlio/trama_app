import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { tw } from '../../i18n/webEmbedEs';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { toSafeExternalHref } from '../../utils/urlSafety';

const LazyWebFocusModal = lazyWithRetry(() => import('./WebFocusModal'));

interface WebQuickPreviewContextValue {
  openQuickPreview: (url: string, title?: string) => void;
}

const WebQuickPreviewContext = createContext<WebQuickPreviewContextValue | null>(null);

export interface WebQuickPreviewProviderProps {
  resetKey?: string;
  children: React.ReactNode;
}

export const WebQuickPreviewProvider: React.FC<WebQuickPreviewProviderProps> = ({
  resetKey,
  children,
}) => {
  const [active, setActive] = useState<{ url: string; title?: string } | null>(null);

  useEffect(() => {
    setActive(null);
  }, [resetKey]);

  const openQuickPreview = useCallback((rawUrl: string, title?: string) => {
    const safeUrl = toSafeExternalHref(rawUrl);
    if (!safeUrl) return;
    setActive({ url: safeUrl, title });
  }, []);

  const value = useMemo<WebQuickPreviewContextValue>(
    () => ({ openQuickPreview }),
    [openQuickPreview]
  );

  return (
    <WebQuickPreviewContext.Provider value={value}>
      {children}
      {active && (() => {
        const WebFocusModalComp = LazyWebFocusModal.getComponent(0);
        return (
          <Suspense fallback={null}>
            <WebFocusModalComp
              url={active.url}
              title={active.title}
              readOnly
              onClose={() => setActive(null)}
            />
          </Suspense>
        );
      })()}
    </WebQuickPreviewContext.Provider>
  );
};

export function useWebQuickPreview(): WebQuickPreviewContextValue | null {
  return useContext(WebQuickPreviewContext);
}

export interface UrlQuickPreviewButtonProps {
  url?: string;
  title?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Botón ligero de Vista rápida (solo lectura) con SVG inline 14×14 (A-4: cero imports de lucide-react).
 * Si se renderiza fuera de `WebQuickPreviewProvider` (ej. Portales estáticos del Entramado)
 * o con `disabled === true`, devuelve `null`.
 */
export const UrlQuickPreviewButton: React.FC<UrlQuickPreviewButtonProps> = ({
  url,
  title,
  disabled = false,
  className,
}) => {
  const ctx = useContext(WebQuickPreviewContext);
  if (!ctx || disabled) return null;

  const safeHref = toSafeExternalHref(url);
  if (!safeHref) return null;

  const label = title?.trim()
    ? tw('web.quickPreview.btnAria', { title: title.trim() })
    : tw('web.quickPreview.btnTitle');

  return (
    <button
      type="button"
      title={tw('web.quickPreview.btnTitle')}
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        ctx.openQuickPreview(safeHref, title);
      }}
      className={
        className ??
        'inline-flex items-center justify-center shrink-0 w-6 h-6 rounded-md text-[#3b7a9e] hover:bg-[#3b7a9e]/15 hover:text-[#2a5c79] transition-colors cursor-pointer'
      }
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </button>
  );
};

import React from 'react';
import { t } from '../i18n/es';
import {
  downloadRawEmergencyBackup,
  readCorruptSnapshot,
  readRawWorkspaceSnapshot,
} from '../utils/emergencyBackup';
import { isChunkLoadError } from '../utils/lazyWithRetry';

export interface ErrorBoundaryObjectFrame {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface ErrorBoundaryProps {
  scope: 'app' | 'section' | 'object';
  children: React.ReactNode;
  resetKeys?: readonly unknown[];
  sectionTitle?: string;
  onRetry?: () => void;
  onGoHub?: () => void;
  objectFrame?: ErrorBoundaryObjectFrame;
  onDelete?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  componentStack: string | null;
  showDetails: boolean;
  backupStatus: 'idle' | 'downloaded' | 'empty';
}

function areResetKeysChanged(
  prevKeys?: readonly unknown[],
  nextKeys?: readonly unknown[]
): boolean {
  if (prevKeys === nextKeys) return false;
  if (!prevKeys || !nextKeys) return true;
  if (prevKeys.length !== nextKeys.length) return true;
  for (let i = 0; i < prevKeys.length; i += 1) {
    if (!Object.is(prevKeys[i], nextKeys[i])) return true;
  }
  return false;
}

const INITIAL_STATE: ErrorBoundaryState = {
  hasError: false,
  error: null,
  componentStack: null,
  showDetails: false,
  backupStatus: 'idle',
};

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { ...INITIAL_STATE };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Permitido explícitamente en GEMINI.md §5 / Plan v1.0.0 para diagnóstico en consola
    console.error('[TRAMA ErrorBoundary]', this.props.scope, error, info.componentStack);
    this.setState({ componentStack: info.componentStack ?? null });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && areResetKeysChanged(prevProps.resetKeys, this.props.resetKeys)) {
      this.setState({ ...INITIAL_STATE });
    }
  }

  private handleRetry = (): void => {
    this.props.onRetry?.();
    this.setState({ ...INITIAL_STATE });
  };

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleGoHub = (): void => {
    if (this.props.onGoHub) {
      this.props.onGoHub();
      this.setState({ ...INITIAL_STATE });
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.assign('/hub');
    }
  };

  private handleEmergencyDownload = (): void => {
    const raw = readRawWorkspaceSnapshot() ?? readCorruptSnapshot();
    if (raw === null) {
      this.setState({ backupStatus: 'empty' });
      return;
    }
    const ok = downloadRawEmergencyBackup(raw);
    this.setState({ backupStatus: ok ? 'downloaded' : 'empty' });
  };

  private toggleDetails = (): void => {
    this.setState((prev) => ({ showDetails: !prev.showDetails }));
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { scope, sectionTitle, objectFrame, onDelete } = this.props;
    const { error, componentStack, showDetails, backupStatus } = this.state;
    const chunkError = isChunkLoadError(error);
    const detailsText = [
      error?.name ? `${error.name}: ${error.message}` : error?.message,
      componentStack?.trim(),
    ]
      .filter(Boolean)
      .join('\n\n');

    if (scope === 'object') {
      const style: React.CSSProperties = objectFrame
        ? {
            position: 'absolute',
            left: objectFrame.x,
            top: objectFrame.y,
            width: Math.max(objectFrame.width || 180, 160),
            height: Math.max(objectFrame.height || 100, 96),
            transform: objectFrame.rotation ? `rotate(${objectFrame.rotation}deg)` : undefined,
          }
        : {};

      return (
        <div
          role="alert"
          style={style}
          onPointerDown={(e) => e.stopPropagation()}
          className="rounded-xl border-2 border-dashed border-[#c9302c]/70 bg-[#fff3e6]/95 p-3 shadow-md flex flex-col items-center justify-center text-center gap-2 text-[#3d1512] select-none"
        >
          <div className="text-[12px] font-bold leading-tight">{t('error.objectTitle')}</div>
          <p className="text-[11px] text-[#7a3c2f] leading-snug max-w-[220px]">
            {t('error.objectSubtitle')}
          </p>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="px-3 py-1 rounded-full bg-[#c9302c] text-white text-[11px] font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {t('error.objectDelete')}
            </button>
          )}
        </div>
      );
    }

    if (scope === 'section') {
      return (
        <div className="w-full h-full min-h-[260px] flex items-center justify-center p-6 bg-[#f2e1c1]/60">
          <div
            role="alert"
            className="w-full max-w-lg rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-lg p-6 text-[#29170a] space-y-4"
          >
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#b8520b]">
                {sectionTitle || t('error.sectionBadge')}
              </div>
              <h2 className="text-[18px] font-bold leading-snug">
                {chunkError ? t('error.chunkTitle') : t('error.sectionTitle')}
              </h2>
              <p className="text-[13px] text-[#6d5c4d] leading-relaxed">
                {chunkError ? t('error.chunkSubtitle') : t('error.sectionSubtitle')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {chunkError ? (
                <>
                  <button
                    type="button"
                    onClick={this.handleReload}
                    className="px-4 py-2 rounded-full bg-[#ee7c2b] text-[#29170a] text-[13px] font-bold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {t('error.reloadPage')}
                  </button>
                  <button
                    type="button"
                    onClick={this.handleRetry}
                    className="px-4 py-2 rounded-full bg-[#f4e8d0] text-[#463f39] text-[13px] font-semibold hover:bg-[#e8d5b3] transition-colors cursor-pointer"
                  >
                    {t('error.retry')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={this.handleRetry}
                    className="px-4 py-2 rounded-full bg-[#ee7c2b] text-[#29170a] text-[13px] font-bold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {t('error.retry')}
                  </button>
                  <button
                    type="button"
                    onClick={this.handleReload}
                    className="px-4 py-2 rounded-full bg-[#f4e8d0] text-[#463f39] text-[13px] font-semibold hover:bg-[#e8d5b3] transition-colors cursor-pointer"
                  >
                    {t('error.reloadPage')}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={this.handleGoHub}
                className="px-4 py-2 rounded-full bg-transparent border border-[#e2cfb0] text-[#463f39] text-[13px] font-semibold hover:bg-[#f4e8d0]/60 transition-colors cursor-pointer"
              >
                {t('error.backToHub')}
              </button>
            </div>

            {detailsText && (
              <div className="pt-1 border-t border-[#e2cfb0]/80">
                <button
                  type="button"
                  onClick={this.toggleDetails}
                  className="text-[12px] font-semibold text-[#756357] hover:text-[#29170a] cursor-pointer"
                >
                  {showDetails ? t('error.hideDetails') : t('error.showDetails')}
                </button>
                {showDetails && (
                  <pre className="mt-2 max-h-40 overflow-auto rounded-xl bg-[#f4e8d0]/70 p-3 text-[11px] text-[#463f39] whitespace-pre-wrap break-words font-mono">
                    {detailsText}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      );
    }

    // scope === 'app' (raíz fuera de WorkspaceProvider y BrowserRouter)
    return (
      <div className="min-h-screen w-full bg-[#f2e1c1] text-[#29170a] flex items-center justify-center p-6">
        <div
          role="alert"
          className="w-full max-w-xl rounded-3xl bg-[#fffaf2] border border-[#e2cfb0] shadow-xl p-7 space-y-5"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ee7c2b]/15 text-[#9a4408] text-[11px] font-bold uppercase tracking-wider">
              <span>{t('brand.name')}</span>
              <span className="opacity-70 font-mono normal-case">
                v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}
              </span>
            </div>
            <h1 className="text-[22px] font-extrabold leading-tight">
              {t('error.appTitle')}
            </h1>
            <p className="text-[13.5px] text-[#6d5c4d] leading-relaxed">
              {t('error.appSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleGoHub}
              className="px-4 py-2.5 rounded-full bg-[#ee7c2b] text-[#29170a] text-[13px] font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {t('error.goToHub')}
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2.5 rounded-full bg-[#2a9d8f] text-white text-[13px] font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {t('error.reloadApp')}
            </button>
            <button
              type="button"
              onClick={this.handleEmergencyDownload}
              className="px-4 py-2.5 rounded-full bg-[#f4e8d0] border border-[#e2cfb0] text-[#29170a] text-[13px] font-semibold hover:bg-[#e8d5b3] transition-colors cursor-pointer"
            >
              {t('error.downloadEmergency')}
            </button>
          </div>

          <p className="text-[11.5px] text-[#7a5a42] leading-snug">
            {t('error.emergencyNoMediaNote')}
            {backupStatus === 'downloaded' && ` ${t('error.emergencyDownloaded')}`}
            {backupStatus === 'empty' && ` ${t('error.emergencyEmpty')}`}
          </p>

          {detailsText && (
            <div className="pt-2 border-t border-[#e2cfb0]">
              <button
                type="button"
                onClick={this.toggleDetails}
                className="text-[12px] font-semibold text-[#756357] hover:text-[#29170a] cursor-pointer"
              >
                {showDetails ? t('error.hideDetails') : t('error.showDetails')}
              </button>
              {showDetails && (
                <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-[#f4e8d0]/70 p-3 text-[11px] text-[#463f39] whitespace-pre-wrap break-words font-mono">
                  {detailsText}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
}

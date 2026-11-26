import { useEffect, useState } from 'react';
import { useWorkspace } from '../data/WorkspaceContext';
import { t } from '../i18n/es';
import { attachGlobalErrorListeners } from '../utils/globalErrorGuard';
import { Icon } from './Icon';

export function WorkspaceBanners() {
  const {
    externalChangeDetected,
    quotaError,
    clearQuotaError,
    corruptedSnapshot,
    hasCorruptCopy,
    sanitizedNoticeCount,
    downloadCorruptedBackup,
    discardCorruptCopy,
    startFreshAfterCorruption,
  } = useWorkspace();

  const [globalErrorVisible, setGlobalErrorVisible] = useState(false);

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const detach = attachGlobalErrorListeners(() => {
      setGlobalErrorVisible(true);
      if (hideTimer !== null) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        setGlobalErrorVisible(false);
        hideTimer = null;
      }, 6500);
    });

    return () => {
      detach();
      if (hideTimer !== null) clearTimeout(hideTimer);
    };
  }, []);

  const showSanitized = sanitizedNoticeCount > 0 && !corruptedSnapshot;
  const hasAnyBanner =
    Boolean(corruptedSnapshot) ||
    showSanitized ||
    externalChangeDetected ||
    quotaError ||
    globalErrorVisible;

  if (!hasAnyBanner) return null;

  const handleStartFresh = () => {
    if (typeof window !== 'undefined' && !window.confirm(t('banner.corruptConfirmReset'))) {
      return;
    }
    startFreshAfterCorruption();
  };

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[min(94vw,760px)] flex flex-col gap-2 pointer-events-none">
      {corruptedSnapshot && (
        <div
          role="alert"
          className="pointer-events-auto rounded-2xl bg-[#fff3e6] border-2 border-[#c9302c] shadow-xl px-4 py-3 flex flex-col gap-2 text-[12px] text-[#29170a]"
        >
          <div className="flex items-start gap-2.5">
            <Icon name="warning" className="w-4 h-4 text-[#c9302c] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-bold text-[#7a1c19]">{t('banner.corruptTitle')}</div>
              <p className="font-medium leading-snug">{t('banner.corruptBody')}</p>
              <p className="text-[11px] text-[#5e3a20] leading-snug">
                {t('banner.corruptOnlyFullRestore')}
              </p>
              <p className="text-[11px] text-[#7a5a42] leading-snug">
                {t('banner.corruptNoMediaNote')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={downloadCorruptedBackup}
              className="px-3 py-1.5 rounded-full bg-[#ee7c2b] text-[#29170a] font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {t('banner.downloadCorrupt')}
            </button>
            <button
              type="button"
              onClick={handleStartFresh}
              className="px-3 py-1.5 rounded-full bg-[#fffaf2] border border-[#c9302c]/40 text-[#7a1c19] font-semibold hover:bg-[#ffe9e6] transition-colors cursor-pointer"
            >
              {t('banner.startFresh')}
            </button>
          </div>
        </div>
      )}

      {showSanitized && (
        <div
          role="status"
          className="pointer-events-auto rounded-2xl bg-[#fffaf2] border border-[#ee7c2b] shadow-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#29170a]"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Icon name="warning" className="w-4 h-4 text-[#ee7c2b] shrink-0" />
            <span className="font-medium leading-snug">
              {t('banner.sanitizedNotice', { count: sanitizedNoticeCount })}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={downloadCorruptedBackup}
              className="px-3 py-1 rounded-full bg-[#ee7c2b] text-[#29170a] font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {t('banner.downloadCopy')}
            </button>
            <button
              type="button"
              onClick={discardCorruptCopy}
              className="px-3 py-1 rounded-full bg-[#f4e8d0] text-[#463f39] font-semibold hover:bg-[#e8d5b3] transition-colors cursor-pointer"
            >
              {t('banner.discardCopy')}
            </button>
          </div>
        </div>
      )}

      {externalChangeDetected && (
        <div
          role="alert"
          className="pointer-events-auto rounded-2xl bg-[#fff3e6] border border-[#ee7c2b] shadow-xl px-4 py-2.5 flex items-center justify-between gap-3 text-[12px] text-[#29170a]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="sync_problem" className="w-4 h-4 text-[#ee7c2b] shrink-0" />
            <span className="font-medium leading-snug">{t('banner.externalChange')}</span>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="shrink-0 px-3 py-1 rounded-full bg-[#ee7c2b] text-[#29170a] font-bold hover:opacity-90 transition-opacity cursor-pointer"
          >
            {t('banner.reload')}
          </button>
        </div>
      )}

      {quotaError && (
        <div
          role="alert"
          className="pointer-events-auto rounded-2xl bg-[#fff1ee] border border-[#d9534f] shadow-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#3d1512]"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Icon name="warning" className="w-4 h-4 text-[#c9302c] shrink-0" />
            <span className="font-medium leading-snug">
              {hasCorruptCopy ? t('banner.quotaWithCorruptCopy') : t('banner.quotaExceeded')}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hasCorruptCopy && (
              <>
                <button
                  type="button"
                  onClick={downloadCorruptedBackup}
                  className="px-3 py-1 rounded-full bg-[#ee7c2b] text-[#29170a] font-bold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {t('banner.downloadCopy')}
                </button>
                <button
                  type="button"
                  onClick={discardCorruptCopy}
                  className="px-3 py-1 rounded-full bg-[#fffaf2] border border-[#d9534f]/40 text-[#7a1c19] font-semibold hover:bg-[#ffe5e2] transition-colors cursor-pointer"
                >
                  {t('banner.discardCopy')}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={clearQuotaError}
              className="px-3 py-1 rounded-full bg-[#c9302c] text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {t('banner.dismiss')}
            </button>
          </div>
        </div>
      )}

      {globalErrorVisible && (
        <div
          role="status"
          className="pointer-events-auto rounded-2xl bg-[#fffaf2] border border-[#c9302c]/60 shadow-xl px-4 py-2.5 flex items-center justify-between gap-3 text-[12px] text-[#3d1512]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="warning" className="w-4 h-4 text-[#c9302c] shrink-0" />
            <span className="font-medium leading-snug">{t('banner.globalAsyncError')}</span>
          </div>
          <button
            type="button"
            onClick={() => setGlobalErrorVisible(false)}
            className="shrink-0 px-3 py-1 rounded-full bg-[#f4e8d0] text-[#463f39] font-semibold hover:bg-[#e8d5b3] transition-colors cursor-pointer"
          >
            {t('banner.dismiss')}
          </button>
        </div>
      )}
    </div>
  );
}

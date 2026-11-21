import { useWorkspace } from '../data/WorkspaceContext';
import { t } from '../i18n/es';
import { Icon } from './Icon';

export function WorkspaceBanners() {
  const { externalChangeDetected, quotaError, clearQuotaError } = useWorkspace();

  if (!externalChangeDetected && !quotaError) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[min(94vw,720px)] flex flex-col gap-2 pointer-events-none">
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
            className="shrink-0 px-3 py-1 rounded-full bg-[#ee7c2b] text-[#29170a] font-bold hover:opacity-90 transition-opacity"
          >
            {t('banner.reload')}
          </button>
        </div>
      )}

      {quotaError && (
        <div
          role="alert"
          className="pointer-events-auto rounded-2xl bg-[#fff1ee] border border-[#d9534f] shadow-xl px-4 py-2.5 flex items-center justify-between gap-3 text-[12px] text-[#3d1512]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="warning" className="w-4 h-4 text-[#c9302c] shrink-0" />
            <span className="font-medium leading-snug">{t('banner.quotaExceeded')}</span>
          </div>
          <button
            type="button"
            onClick={clearQuotaError}
            className="shrink-0 px-3 py-1 rounded-full bg-[#c9302c] text-white font-semibold hover:opacity-90 transition-opacity"
          >
            {t('banner.dismiss')}
          </button>
        </div>
      )}
    </div>
  );
}

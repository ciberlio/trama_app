import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { t } from '../i18n/es';
import { BrandMark } from './BrandMark';
import { Icon } from './Icon';

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [viewsOpen, setViewsOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <header className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-5xl px-4">
      <div className="relative h-[50px] px-4 rounded-[20px] bg-[rgba(255,243,230,0.68)] backdrop-blur-xl border border-white/60 shadow-[0_6px_24px_0_rgba(180,110,40,0.18)] flex items-center justify-between gap-3">
        <Link
          to="/"
          onClick={() => {
            setMobileOpen(false);
            setViewsOpen(false);
          }}
          className="flex items-center gap-2.5 hover:opacity-80 transition-opacity pl-1 text-foreground font-bold tracking-tight shrink-0"
        >
          <BrandMark className="w-6 h-6" />
          <span className="text-[16px] font-extrabold tracking-wide">{t('brand.name')}</span>
        </Link>

        <nav className="hidden md:flex items-center gap-8 absolute left-1/2 -translate-x-1/2 text-[14px] font-medium text-muted-foreground">
          <Link to="/#pilares" className="hover:text-foreground transition-colors">
            {t('nav.pillars')}
          </Link>
          <div className="relative">
            <button
              type="button"
              onClick={() => setViewsOpen((v) => !v)}
              className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${
                pathname === '/hub' || pathname.startsWith('/hilo/') ? 'text-foreground font-semibold' : ''
              }`}
            >
              <Icon name="hub" className="w-4 h-4" />
              <span>{t('nav.views')}</span>
            </button>
            {viewsOpen && (
              <div className="absolute left-0 top-8 w-48 p-1.5 rounded-2xl bg-[#faf4eb] border border-border shadow-xl flex flex-col gap-0.5 text-[13px]">
                <Link
                  to="/hub"
                  onClick={() => setViewsOpen(false)}
                  className="px-3 py-1.5 rounded-xl text-foreground hover:bg-primary/10 font-medium"
                >
                  {t('nav.workspaceHub')}
                </Link>
                <Link
                  to="/hilo/demo-welcome"
                  onClick={() => setViewsOpen(false)}
                  className="px-3 py-1.5 rounded-xl text-foreground hover:bg-primary/10 font-medium"
                >
                  {t('nav.sampleHilo')}
                </Link>
              </div>
            )}
          </div>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/hub')}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap h-8 px-3.5 sm:px-4 rounded-full bg-primary text-[#29170a] text-[12px] font-semibold shadow-sm hover:opacity-90 transition-opacity shrink-0"
          >
            <Icon name="dashboard" className="w-3.5 h-3.5" />
            <span>{t('nav.openHub')}</span>
          </button>

          <button
            type="button"
            aria-label={t('nav.toggleMenu')}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-black/5 shrink-0"
          >
            <Icon name={mobileOpen ? 'close' : 'menu'} className="w-5 h-5" />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden mt-2 p-3 rounded-[20px] bg-[rgba(255,243,230,0.94)] backdrop-blur-xl border border-white/60 shadow-[0_8px_28px_0_rgba(180,110,40,0.2)] flex flex-col gap-1">
          <Link
            to="/#pilares"
            onClick={() => setMobileOpen(false)}
            className="px-3 py-2 rounded-xl text-sm font-medium text-foreground hover:bg-primary/10"
          >
            {t('nav.pillars')}
          </Link>
          <Link
            to="/hub"
            onClick={() => setMobileOpen(false)}
            className="px-3 py-2 rounded-xl text-sm font-medium text-foreground hover:bg-primary/10"
          >
            {t('nav.workspaceHub')}
          </Link>
          <Link
            to="/hilo/demo-welcome"
            onClick={() => setMobileOpen(false)}
            className="px-3 py-2 rounded-xl text-sm font-medium text-foreground hover:bg-primary/10"
          >
            {t('nav.sampleHilo')}
          </Link>
        </div>
      )}
    </header>
  );
}

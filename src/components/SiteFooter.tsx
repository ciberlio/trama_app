import { Link } from 'react-router-dom';
import { t } from '../i18n/es';
import { BrandMark } from './BrandMark';

export function SiteFooter() {
  return (
    <footer className="w-full pt-14 pb-8 px-6 border-t border-black/5 bg-[#faf4eb]/60 backdrop-blur-sm mt-auto">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8 pb-8 border-b border-black/5">
          <div>
            <Link to="/" className="inline-flex items-center gap-2.5 mb-2">
              <BrandMark className="w-6 h-6" />
              <span className="text-[17px] font-extrabold tracking-wide text-foreground">
                {t('brand.name')}
              </span>
            </Link>
            <p className="text-[13px] text-muted-foreground max-w-sm leading-relaxed">
              {t('brand.tagline')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-[13px] font-medium text-muted-foreground">
            <Link to="/#pilares" className="hover:text-foreground transition-colors">
              {t('nav.pillars')}
            </Link>
            <Link to="/hub" className="hover:text-foreground transition-colors">
              {t('nav.workspaceHub')}
            </Link>
            <Link to="/hilo/demo-welcome" className="hover:text-foreground transition-colors">
              {t('nav.sampleHilo')}
            </Link>
          </div>
        </div>

        <div className="pt-6 text-[12px] text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <p>{t('brand.footerNote')}</p>
          <span className="font-mono text-[11px] opacity-75">
            v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}
          </span>
        </div>
      </div>
    </footer>
  );
}

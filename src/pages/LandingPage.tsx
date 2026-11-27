import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Icon } from '../components/Icon';
import { InteractiveWorkspace } from '../components/InteractiveWorkspace';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import {
  INITIAL_HERO_WEAVE,
  type ViewLens,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveStroke,
} from '../data/store';
import { t } from '../i18n/es';

const HERO_PHRASE_KEYS = [
  'landing.phrase.0',
  'landing.phrase.1',
  'landing.phrase.2',
  'landing.phrase.3',
] as const;

const PILLARS = [
  {
    icon: 'view_kanban',
    titleKey: 'landing.pillar.vistas.title' as const,
    descKey: 'landing.pillar.vistas.desc' as const,
    accent: 'bg-[#ee7c2b]/12 text-[#b8520b]',
  },
  {
    icon: 'draw',
    titleKey: 'landing.pillar.lienzo.title' as const,
    descKey: 'landing.pillar.lienzo.desc' as const,
    accent: 'bg-[#2a9d8f]/12 text-[#1d786d]',
  },
  {
    icon: 'hub',
    titleKey: 'landing.pillar.entramado.title' as const,
    descKey: 'landing.pillar.entramado.desc' as const,
    accent: 'bg-[#3b7a9e]/12 text-[#295c78]',
  },
  {
    icon: 'bookmarks',
    titleKey: 'landing.pillar.bolsillo.title' as const,
    descKey: 'landing.pillar.bolsillo.desc' as const,
    accent: 'bg-[#8a5a8b]/12 text-[#6b416c]',
  },
];

function createLandingHeroWeave() {
  const positioned = INITIAL_HERO_WEAVE.nodes.map((n) => {
    if (n.id === 'w-pomodoro') return { ...n, x: -10, y: 220 };
    if (n.id === 'w-checklist') return { ...n, x: -10, y: 465 };
    if (n.id === 'n-root') return { ...n, x: 260, y: 355 };
    if (n.id === 'n-demo') return { ...n, x: 260, y: 535 };
    if (n.id === 'n-start') return { ...n, x: 570, y: 355 };
    if (n.id === 'n-lens') return { ...n, x: 540, y: 535 };
    if (n.id === 'n-drop') return { ...n, x: 840, y: 215 };
    if (n.id === 'w-calendar') return { ...n, x: 840, y: 385 };
    if (n.id === 'w-calc') return { ...n, x: 1090, y: 385 };
    return n;
  });
  return { ...INITIAL_HERO_WEAVE, nodes: positioned };
}

export function LandingPage() {
  const { hash } = useLocation();
  const [heroWeave, setHeroWeave] = useState(createLandingHeroWeave);
  const [phraseIdx, setPhraseIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setPhraseIdx((i) => (i + 1) % HERO_PHRASE_KEYS.length);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (hash === '#pilares') {
      const el = document.getElementById('pilares');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [hash]);

  const handleHeroChange = (
    nodes: WeaveCardNode[],
    edges: WeaveEdge[],
    strokes: WeaveStroke[],
    lastView: ViewLens
  ) => {
    setHeroWeave((prev) => ({
      ...prev,
      nodes,
      edges,
      strokes,
      lastView,
      updatedAt: Date.now(),
    }));
  };

  const resetHeroWeave = () => {
    setHeroWeave(createLandingHeroWeave());
  };

  return (
    <div className="h-screen w-full overflow-y-auto overflow-x-hidden bg-background text-foreground relative selection:bg-primary/20 flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Portada interactiva en Desert Dune */}
        <section className="relative h-[860px] bg-[#f2e1c1] overflow-hidden border-b border-border/60">
          <ErrorBoundary scope="section" sectionTitle="Portada interactiva">
            <InteractiveWorkspace
              nodes={heroWeave.nodes}
              edges={heroWeave.edges}
              strokes={heroWeave.strokes}
              initialView={heroWeave.lastView}
              onChange={handleHeroChange}
              compactTopPadding={false}
              includeAllLenses={false}
            />
          </ErrorBoundary>
          {heroWeave.lastView === 'mindmap' && (
            <div className="pointer-events-none absolute inset-x-0 top-[110px] md:top-[132px] z-20 flex flex-col items-center text-center px-4">
              <div className="max-w-2xl px-4 py-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#756357] mb-2.5">
                  {t('landing.eyebrow')}
                </p>
                <h1 className="text-[28px] sm:text-[38px] md:text-[46px] font-extrabold tracking-tight text-[#29170a] leading-[1.15] mb-3">
                  {t('landing.headlinePrefix')}{' '}
                  <span className="inline-block px-3.5 py-0.5 rounded-xl bg-[#ee7c2b] text-[#29170a] shadow-sm">
                    {t(HERO_PHRASE_KEYS[phraseIdx])}
                  </span>{' '}
                  {t('landing.headlineSuffix')}
                </h1>
                <p className="text-[13px] md:text-[15px] text-[#756357] font-medium mb-4 max-w-xl mx-auto">
                  {t('landing.subtitle')}
                </p>
                <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 mb-3">
                  <Link
                    to="/hub"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#ee7c2b] text-[#29170a] font-bold text-[13px] shadow-md hover:opacity-90 transition-opacity"
                  >
                    <Icon name="dashboard" className="w-4 h-4" />
                    <span>{t('nav.openHub')}</span>
                  </Link>
                  <Link
                    to="/hilo/demo-welcome"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#fffaf2]/90 border border-[#e2cfb0] text-[#29170a] font-semibold text-[13px] shadow-sm hover:bg-white transition-colors"
                  >
                    <Icon name="hub" className="w-4 h-4 text-[#2a9d8f]" />
                    <span>{t('nav.openDemoHilo')}</span>
                  </Link>
                </div>
                <div className="flex items-center justify-center gap-1.5">
                  {HERO_PHRASE_KEYS.map((key, idx) => (
                    <span
                      key={key}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === phraseIdx ? 'w-5 bg-[#ee7c2b]' : 'w-1.5 bg-[#d9c6aa]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={resetHeroWeave}
            title={t('landing.resetCanvas')}
            className="hidden md:inline-flex items-center gap-1.5 absolute top-[80px] right-4 z-30 px-3 py-1.5 rounded-full bg-[#faf4eb]/85 backdrop-blur-md border border-white/60 text-[12px] font-medium text-muted-foreground hover:text-foreground shadow-sm"
          >
            <Icon name="restart_alt" className="w-3.5 h-3.5" />
            <span>{t('landing.resetCanvas')}</span>
          </button>
        </section>

        {/* Pilares de TRAMA (sin marketing comercial, precios ni licencias) */}
        <section id="pilares" className="py-20 px-4 bg-[#faf4eb]/45 scroll-mt-24">
          <div className="max-w-6xl mx-auto">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-3xl md:text-4xl font-extrabold text-foreground tracking-tight mb-3">
                {t('landing.pillarsTitle')}
              </h2>
              <p className="text-[15px] text-muted-foreground leading-relaxed">
                {t('landing.pillarsSubtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {PILLARS.map((item) => (
                <div
                  key={item.titleKey}
                  className="p-6 rounded-3xl bg-[#fffaf2]/90 border border-border/70 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-4 ${item.accent}`}
                  >
                    <Icon name={item.icon} className="w-5 h-5" />
                  </div>
                  <h3 className="text-[17px] font-bold mb-2 text-foreground">
                    {t(item.titleKey)}
                  </h3>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    {t(item.descKey)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-14 rounded-3xl bg-[#f2e1c1]/75 border border-border/80 p-8 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
              <div>
                <h3 className="text-2xl font-extrabold text-foreground mb-1.5">
                  {t('landing.ctaTitle')}
                </h3>
                <p className="text-[14px] text-muted-foreground max-w-xl">
                  {t('landing.ctaSubtitle')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/hub"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-[#29170a] font-bold text-[14px] shadow-md hover:opacity-90 transition-opacity"
                >
                  <span>{t('nav.openHub')}</span>
                  <Icon name="arrow_forward" className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

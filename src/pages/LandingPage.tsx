import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { Link, useLocation } from 'react-router-dom';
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

const FEATURE_CARDS = [
  {
    icon: 'hub',
    title: 'Drop anything. It just works.',
    description:
      'YouTube, PDFs, Google Sheets, links, images — drag them in and they render live inside cards. No copy-pasting. No switching tabs to go find something you already found.',
  },
  {
    icon: 'dashboard',
    title: 'One brain, six views',
    description:
      'Mind Map, Kanban, Table, Doc, Slides, and Gantt — all from the same data. Switch instantly, never re-enter a thing.',
  },
  {
    icon: 'code_blocks',
    title: 'Widgets that actually run',
    description:
      'Drop in a habit tracker, calculator, Pomodoro timer, or focus checklist. Interactive widgets run live on your canvas in seconds. Not a screenshot. Not a mockup.',
  },
];

const SHOWCASE_LENSES = ['Map', 'Board', 'Table', 'Doc', 'Slides', 'Gantt'];

const VAULT_PREVIEW_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 180" fill="none">
    <rect width="480" height="180" rx="16" fill="#faf4eb"/>
    <circle cx="24" cy="24" r="2" fill="#d9c6aa"/>
    <circle cx="56" cy="24" r="2" fill="#d9c6aa"/>
    <circle cx="88" cy="24" r="2" fill="#d9c6aa"/>
    <path d="M138 66 C188 66, 198 52, 244 52" stroke="#ee7c2b" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M138 106 C188 106, 198 124, 244 124" stroke="#48a788" stroke-width="2.5" stroke-linecap="round"/>
    <rect x="20" y="54" width="120" height="68" rx="12" fill="#f4e8d0" stroke="#e2ceb0"/>
    <text x="34" y="82" fill="#463f39" font-family="sans-serif" font-size="13" font-weight="700">Weave Vault</text>
    <text x="34" y="102" fill="#756357" font-family="sans-serif" font-size="11">3 linked notes</text>
    <rect x="244" y="24" width="212" height="54" rx="12" fill="#fff3e6" stroke="#e2ceb0"/>
    <text x="260" y="48" fill="#000000" font-family="sans-serif" font-size="12" font-weight="700">Research &amp; Clippings</text>
    <text x="260" y="65" fill="#756357" font-family="sans-serif" font-size="10">Links, quotes, PDFs</text>
    <rect x="244" y="96" width="212" height="54" rx="12" fill="#fff3e6" stroke="#e2ceb0"/>
    <text x="260" y="120" fill="#000000" font-family="sans-serif" font-size="12" font-weight="700">Weekly Focus Tasks</text>
    <text x="260" y="137" fill="#756357" font-family="sans-serif" font-size="10">Synced with Hub habits</text>
  </svg>`
)}`;

const HERO_PHRASES = ['mind mapping', 'idea capture', 'visual notes', 'project planning'];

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
  const [dropText, setDropText] = useState('');
  const [activePreviewLens, setActivePreviewLens] = useState('Map');
  const [phraseIdx, setPhraseIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setPhraseIdx((i) => (i + 1) % HERO_PHRASES.length);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (hash === '#features') {
      const el = document.getElementById('features');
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

  const handleDropSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = dropText.trim();
    if (!val) return;
    const isUrl = /^https?:\/\//i.test(val);
    const today = new Date().toISOString().slice(0, 10);
    const newNode: WeaveCardNode = {
      id: 'drop-' + Date.now(),
      title: isUrl ? val.replace(/^https?:\/\//i, '').slice(0, 32) : val.slice(0, 36),
      notes: isUrl
        ? `Pinned reference from ${val}`
        : `Dropped note: ${val}`,
      x: 240 + (heroWeave.nodes.length % 4) * 50,
      y: 165 + (heroWeave.nodes.length % 3) * 55,
      width: 240,
      color: '#f4e8d0',
      status: 'Backlog',
      priority: 'Medium',
      startDate: today,
      dueDate: today,
      tags: ['dropped'],
      kind: isUrl ? 'link' : 'card',
      url: isUrl ? val : undefined,
    };
    handleHeroChange(
      [...heroWeave.nodes, newNode],
      heroWeave.edges,
      heroWeave.strokes,
      heroWeave.lastView
    );
    setDropText('');
  };

  return (
    <main className="h-screen w-full overflow-y-auto overflow-x-hidden bg-background text-foreground relative selection:bg-primary/20">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero Interactive Canvas */}
        <section className="relative h-[900px] bg-[#f2e1c1] overflow-hidden border-b border-border/60">
          <InteractiveWorkspace
            nodes={heroWeave.nodes}
            edges={heroWeave.edges}
            strokes={heroWeave.strokes}
            initialView={heroWeave.lastView}
            onChange={handleHeroChange}
            compactTopPadding={false}
            includeAllLenses={false}
          />
          {heroWeave.lastView === 'mindmap' && (
            <div className="pointer-events-none absolute inset-x-0 top-[135px] md:top-[160px] z-20 flex flex-col items-center text-center px-4">
              <div className="max-w-2xl px-4 py-4">
                <p className="text-[10px] md:text-[11px] font-bold uppercase tracking-[0.28em] text-[#756357] mb-3">
                  — MIND WEAVER —
                </p>
                <h1 className="text-[28px] sm:text-[38px] md:text-[48px] font-extrabold tracking-tight text-[#29170a] leading-[1.15] mb-3">
                  Make{' '}
                  <span className="inline-block px-3.5 py-0.5 rounded-xl bg-[#ee7c2b] text-[#29170a] shadow-sm">
                    {HERO_PHRASES[phraseIdx]}
                  </span>{' '}
                  fun and functional.
                </h1>
                <p className="text-[13px] md:text-[15px] text-[#756357] font-medium mb-4">
                  Visual workspace — built to connect your thinking
                </p>
                <div className="flex items-center justify-center gap-1.5">
                  {HERO_PHRASES.map((p, idx) => (
                    <span
                      key={p}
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
            title="Reset hero canvas"
            className="hidden md:inline-flex items-center gap-1.5 absolute top-[80px] right-4 z-30 px-3 py-1.5 rounded-full bg-[#faf4eb]/85 backdrop-blur-md border border-white/60 text-[12px] font-medium text-muted-foreground hover:text-foreground shadow-sm"
          >
            <Icon name="restart_alt" className="w-3.5 h-3.5" />
            <span>Reset canvas</span>
          </button>
        </section>

        {/* Section 2: 3-column feature grid */}
        <section id="features" className="py-24 px-4 bg-[#faf4eb]/30 scroll-mt-24">
          <div className="max-w-6xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {FEATURE_CARDS.map((card) => (
                <div
                  key={card.title}
                  className="p-8 rounded-3xl bg-card/60 border border-border/50 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-6">
                    <Icon name={card.icon} className="w-6 h-6" />
                  </div>
                  <h3 className="text-[20px] font-bold mb-2 text-foreground">
                    {card.title}
                  </h3>
                  <p className="text-[14px] leading-relaxed text-foreground/70">
                    {card.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Alternating visual showcases + Final CTA */}
        <section className="py-20 px-4 space-y-40">
          <div className="max-w-6xl mx-auto space-y-40">
            {/* Showcase 1 */}
            <div className="flex flex-col md:flex-row items-center gap-12 md:gap-24">
              <div className="flex-1 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-[12px] font-semibold">
                  <Icon name="bolt" className="w-3.5 h-3.5" />
                  <span>Zero Setup</span>
                </div>
                <h2 className="text-4xl md:text-5xl font-extrabold text-foreground leading-tight tracking-tight">
                  Drop your ideas. Map them fast.
                </h2>
                <p className="text-[18px] text-muted-foreground leading-relaxed">
                  Paste any link, note, or rough thought and drop it onto your visual canvas as a structured card. Connect nodes, drag ideas into clusters, and keep every source one click away.
                </p>
                <div className="pt-2">
                  <Link
                    to="/hub"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-[#29170a] font-semibold text-[14px] shadow-md hover:opacity-90 transition-opacity"
                  >
                    <span>Try it free — no credit card</span>
                    <Icon name="arrow_forward" className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              <div className="flex-1 w-full">
                <div className="aspect-[4/3] rounded-[24px] bg-[#f2e1c1] border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.18)] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#ff5f56]" />
                      <span className="w-3 h-3 rounded-full bg-[#ffbd2e]" />
                      <span className="w-3 h-3 rounded-full bg-[#27c93f]" />
                    </div>
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Quick Drop → Canvas
                    </span>
                  </div>

                  <form
                    onSubmit={handleDropSubmit}
                    className="rounded-2xl bg-[#faf4eb]/95 border border-border p-4 shadow-sm space-y-3"
                  >
                    <label
                      htmlFor="quick-drop-input"
                      className="block text-[12px] font-bold text-foreground"
                    >
                      Drop a link or note straight onto the hero canvas
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="quick-drop-input"
                        type="text"
                        value={dropText}
                        onChange={(e) => setDropText(e.target.value)}
                        placeholder="https://example.com or a quick note..."
                        className="flex-1 px-3 py-2 rounded-xl bg-background border border-border text-[13px] text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-primary text-[#29170a] text-[12px] font-bold hover:opacity-90 transition-opacity shrink-0"
                      >
                        Drop Card
                      </button>
                    </div>
                  </form>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-card border border-border p-3 shadow-sm">
                      <span className="text-[10px] font-bold uppercase text-primary">
                        Reference
                      </span>
                      <p className="text-[13px] font-bold text-[#000000] mt-1">
                        Design System Tokens
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Desert Dune palette &amp; glass cards
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#48a788] text-white border border-border p-3 shadow-sm">
                      <span className="text-[10px] font-bold uppercase text-white/80">
                        Live Sync
                      </span>
                      <p className="text-[13px] font-bold mt-1">
                        {heroWeave.nodes.length} nodes active
                      </p>
                      <p className="text-[11px] text-white/80 mt-0.5">
                        Saved in local workspace
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Showcase 2 */}
            <div className="flex flex-col md:flex-row-reverse items-center gap-12 md:gap-24">
              <div className="flex-1 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-[12px] font-semibold">
                  <Icon name="layers" className="w-3.5 h-3.5" />
                  <span>Multi-Lens Engine</span>
                </div>
                <h2 className="text-4xl md:text-5xl font-extrabold text-foreground leading-tight tracking-tight">
                  Stop switching apps. See it all from here.
                </h2>
                <p className="text-[18px] text-muted-foreground leading-relaxed">
                  Brainstorm in a Mind Map. Track progress in Kanban. Share as a Slide deck. Write it up as a Doc. It&apos;s all the same data — Mind Weaver just shows it differently. No re-entering. No copy-pasting between tabs.
                </p>
                <div className="pt-2">
                  <Link
                    to="/hub"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-card border border-border text-foreground font-semibold text-[14px] shadow-sm hover:bg-primary/10 transition-colors"
                  >
                    <span>See your thoughts from every angle</span>
                    <Icon name="arrow_forward" className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              <div className="flex-1 w-full">
                <div className="aspect-[4/3] rounded-[24px] bg-[#f4e8d0] border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.18)] p-5 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center gap-1.5 bg-[#faf4eb]/80 p-1.5 rounded-full border border-border w-fit">
                    {SHOWCASE_LENSES.map((lens) => (
                      <button
                        key={lens}
                        type="button"
                        onClick={() => setActivePreviewLens(lens)}
                        className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
                          activePreviewLens === lens
                            ? 'bg-primary text-[#29170a]'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {lens}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 rounded-2xl bg-[#faf4eb] border border-border p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-foreground">
                        {activePreviewLens} View
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Same dataset · Instant switch
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 my-3">
                      <div className="rounded-xl bg-card border border-border p-2.5">
                        <span className="text-[10px] font-bold text-primary">Backlog</span>
                        <p className="text-[12px] font-semibold text-[#000000] mt-1">
                          Outline draft
                        </p>
                      </div>
                      <div className="rounded-xl bg-card border border-border p-2.5">
                        <span className="text-[10px] font-bold text-primary">In Progress</span>
                        <p className="text-[12px] font-semibold text-[#000000] mt-1">
                          Canvas widgets
                        </p>
                      </div>
                      <div className="rounded-xl bg-card border border-border p-2.5">
                        <span className="text-[10px] font-bold text-[#059669]">Done</span>
                        <p className="text-[12px] font-semibold text-[#000000] mt-1">
                          Export deck
                        </p>
                      </div>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Edits in {activePreviewLens} immediately reflect across Map, Board, Table, Doc, Slides, and Gantt.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Showcase 3 */}
            <div className="flex flex-col md:flex-row items-center gap-12 md:gap-24">
              <div className="flex-1 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-[12px] font-semibold">
                  <Icon name="inventory_2" className="w-3.5 h-3.5" />
                  <span>Connected Vault</span>
                </div>
                <h2 className="text-4xl md:text-5xl font-extrabold text-foreground leading-tight tracking-tight">
                  Ideas you&apos;ll actually find again.
                </h2>
                <p className="text-[18px] text-muted-foreground leading-relaxed">
                  Every link you saved, PDF you dragged in, video you watched — it lives on your canvas, searchable and connected. Drag anything into your Vault and reuse it across projects. Like a clipboard that actually remembers.
                </p>
                <div className="pt-2">
                  <Link
                    to="/hub"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-card border border-border text-foreground font-semibold text-[14px] shadow-sm hover:bg-primary/10 transition-colors"
                  >
                    <span>Build your vault for free</span>
                    <Icon name="arrow_forward" className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              <div className="flex-1 w-full">
                <div className="aspect-[4/3] rounded-[24px] bg-[#f4e8d0] border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.18)] p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-foreground">
                      Pocket &amp; Weave Vault
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold">
                      3 Folders
                    </span>
                  </div>
                  <img
                    src={VAULT_PREVIEW_SVG}
                    alt="Mind Weaver connected vault graph preview"
                    className="w-full h-32 object-cover rounded-xl border border-border/80 bg-[#faf4eb]"
                  />
                  <div className="space-y-2">
                    <div className="rounded-xl bg-[#faf4eb] border border-border p-2.5 flex items-center justify-between">
                      <div>
                        <p className="text-[13px] font-bold text-[#000000]">Research &amp; Clippings</p>
                        <p className="text-[11px] text-muted-foreground">Links, quotes, PDFs</p>
                      </div>
                      <Icon name="folder_open" className="text-primary w-[18px] h-[18px]" />
                    </div>
                    <div className="rounded-xl bg-[#faf4eb] border border-border p-2.5 flex items-center justify-between">
                      <div>
                        <p className="text-[13px] font-bold text-[#000000]">Reusable Tree Templates</p>
                        <p className="text-[11px] text-muted-foreground">Continue across any weave</p>
                      </div>
                      <Icon name="content_copy" className="text-primary w-[18px] h-[18px]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Final CTA */}
          <div className="max-w-3xl mx-auto text-center pt-10 pb-8 space-y-4">
            <h3 className="text-[24px] font-bold text-foreground">
              Welcome to Mind Weaver
            </h3>
            <h2 className="text-3xl font-bold mb-6 text-foreground">
              Ready to weave your mind?
            </h2>
            <Link
              to="/hub"
              className="inline-flex items-center justify-center bg-primary text-[#29170a] px-8 py-4 rounded-full font-bold text-[18px] shadow-xl hover:opacity-90 transition-opacity"
            >
              Get Started for Free
            </Link>
            <p className="text-[12px] text-muted-foreground pt-2">
              Open the web app with no account required — agree on your local workspace and ask less of heavy tabs.
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </main>
  );
}

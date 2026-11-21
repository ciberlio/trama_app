import React, { Suspense, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { Icon } from '../components/Icon';
import { InteractiveWorkspace, type WorkspaceViewport } from '../components/InteractiveWorkspace';
import type {
  LienzoWorkspaceHandle,
  PromoteToCardResult,
} from '../components/lienzo/LienzoWorkspace';
import { useWorkspace } from '../data/WorkspaceContext';
import type { HiloViewMode, PocketItem, ViewLens, WeaveCardNode } from '../data/store';
import { invertLienzoCommand } from '../data/workspaceOps';
import { getLienzoTypeLabel, getViewLabel, t } from '../i18n/es';
import {
  createEmptyLienzoState,
  type LienzoCommand,
  type LienzoObject,
} from '../types/lienzo';
import { buildCardFromLienzoObject } from '../utils/chartBinding';
import { newId } from '../utils/ids';
import {
  canInsertPocketItemInVistas,
  createPocketItemFromCard,
  createPocketItemFromLienzoObject,
  isPocketCard,
  isPocketLienzoBlock,
  materializePocketItemForLienzo,
  materializePocketItemForVistas,
} from '../utils/pocketOps';

const LazyLienzoWorkspace = React.lazy(
  () => import('../components/lienzo/LienzoWorkspace')
);

const MORE_VIEWS_IDS: ViewLens[] = ['deck', 'slide'];

const PRIMARY_VIEW_ITEMS: { id: ViewLens; icon: string }[] = [
  { id: 'mindmap', icon: 'hub' },
  { id: 'doc', icon: 'description' },
  { id: 'table', icon: 'table_chart' },
  { id: 'kanban', icon: 'view_kanban' },
  { id: 'gantt', icon: 'calendar_view_week' },
  { id: 'calendar', icon: 'calendar_month' },
  { id: 'gallery', icon: 'image' },
];

export function SpacePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    state,
    createWeave,
    updateWeave,
    trashWeave,
    updateWeaveNodesAndEdges,
    updateCard,
    addCards,
    removeCards,
    applyLienzoCommand,
    setHiloUiPrefs,
    setCardLabels,
    setHiddenViews,
    setDeckPanels,
    registerBeforeFlush,
    addPocketItem,
  } = useWorkspace();

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarFilter, setSidebarFilter] = useState<'all' | 'starred'>('all');
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [starredExpanded, setStarredExpanded] = useState(true);
  const [recentExpanded, setRecentExpanded] = useState(true);
  const [weaveMenuOpen, setWeaveMenuOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [exportSubOpen, setExportSubOpen] = useState(false);
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const lienzoRef = useRef<LienzoWorkspaceHandle | null>(null);
  const mapViewportsRef = useRef<Record<string, WorkspaceViewport>>({});

  const activeWeaves = useMemo(
    () => state.weaves.filter((w) => !w.trashed),
    [state.weaves]
  );

  const weave = activeWeaves.find((w) => w.id === id) ?? activeWeaves[0] ?? state.weaves[0];

  const filteredWeaves = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return activeWeaves.filter((w) => {
      if (sidebarFilter === 'starred' && !w.starred) return false;
      if (q) return w.title.toLowerCase().includes(q);
      return true;
    });
  }, [activeWeaves, sidebarSearch, sidebarFilter]);

  const starredWeaves = useMemo(
    () => filteredWeaves.filter((w) => w.starred),
    [filteredWeaves]
  );

  const recentWeaves = useMemo(
    () => [...filteredWeaves].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6),
    [filteredWeaves]
  );

  const otherWeaves = useMemo(
    () => activeWeaves.filter((w) => w.id !== weave?.id).map((w) => ({ id: w.id, title: w.title })),
    [activeWeaves, weave?.id]
  );

  if (!weave) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-2xl font-bold">{t('space.notFound')}</h1>
        <Link
          to="/hub"
          className="px-5 py-2 rounded-full bg-primary text-[#29170a] text-sm font-semibold"
        >
          {t('space.backToHub')}
        </Link>
      </div>
    );
  }

  const mode: HiloViewMode = weave.lastMode ?? 'vistas';

  const switchMode = (nextMode: HiloViewMode, targetView?: ViewLens) => {
    if (mode === 'lienzo' && nextMode !== 'lienzo') {
      lienzoRef.current?.flushAll();
    }
    setHiloUiPrefs(weave.id, {
      lastMode: nextMode,
      ...(targetView ? { lastView: targetView } : {}),
    });
  };

  const navigateToHilo = (targetId: string) => {
    if (mode === 'lienzo') {
      lienzoRef.current?.flushAll();
    }
    navigate(`/hilo/${targetId}`);
  };

  const handleNewWeave = () => {
    const created = createWeave(t('space.untitledHilo'), weave.folderId);
    setWeaveMenuOpen(false);
    navigateToHilo(created.id);
  };

  const handlePromoteToCard = (origObj: LienzoObject): PromoteToCardResult | null => {
    const newCard = buildCardFromLienzoObject(origObj, weave.nodes);
    const promotedObject: LienzoObject = {
      id: newId('obj'),
      type: 'hilo-card',
      x: origObj.x,
      y: origObj.y,
      width: Math.max(240, origObj.width),
      height: Math.max(160, origObj.height),
      title: newCard.title,
      targetCardId: newCard.id,
      sourceHiloId: weave.id,
    };

    const currentLienzo = weave.lienzo ?? createEmptyLienzoState();
    const attached = currentLienzo.connectors.filter(
      (c) => c.fromId === origObj.id || c.toId === origObj.id
    );
    const remappedConnectors = attached.map((c) => ({
      ...c,
      id: newId('conn'),
      fromId: c.fromId === origObj.id ? promotedObject.id : c.fromId,
      toId: c.toId === origObj.id ? promotedObject.id : c.toId,
    }));

    const replaceCmd: LienzoCommand = {
      type: 'batch',
      commands: [
        ...attached.map((connector) => ({ type: 'removeConnector' as const, connector })),
        { type: 'removeObjects', objects: [origObj] },
        { type: 'addObjects', objects: [promotedObject] },
        ...remappedConnectors.map((connector) => ({ type: 'addConnector' as const, connector })),
      ],
    };

    addCards(weave.id, [newCard]);
    applyLienzoCommand(weave.id, replaceCmd);

    const targetHiloId = weave.id;
    return {
      cardId: newCard.id,
      promotedObject,
      revert: () => {
        removeCards(targetHiloId, [newCard.id]);
        applyLienzoCommand(targetHiloId, invertLienzoCommand(replaceCmd));
      },
    };
  };

  const handleSaveToPocket = (node: WeaveCardNode) => {
    addPocketItem(createPocketItemFromCard(node, weave.id, weave.title));
  };

  const handleSaveLienzoObjectToPocket = (obj: LienzoObject) => {
    addPocketItem(createPocketItemFromLienzoObject(obj, weave.id, weave.title));
  };

  const handleStitchToWeave = (targetWeaveId: string, node: WeaveCardNode) => {
    const target = state.weaves.find((w) => w.id === targetWeaveId);
    if (!target) return;
    const cloned: WeaveCardNode = {
      ...node,
      id: newId('stitched'),
      x: 160 + (target.nodes.length % 4) * 55,
      y: 140 + (target.nodes.length % 3) * 65,
      pinned: false,
    };
    updateWeaveNodesAndEdges(
      target.id,
      [...target.nodes, cloned],
      target.edges,
      target.strokes,
      target.lastView
    );
  };

  const handleInsertPocketItem = (item: PocketItem) => {
    if (mode === 'lienzo') {
      const center = lienzoRef.current?.getViewportCenter() ?? { x: 400, y: 240 };
      const result = materializePocketItemForLienzo(item, center, weave.id, weave.nodes);
      if (result.kind === 'free-object') {
        const addCmd: LienzoCommand = { type: 'addObjects', objects: [result.object] };
        if (lienzoRef.current) {
          lienzoRef.current.dispatchCommand(addCmd, true);
          lienzoRef.current.selectObject(result.object.id);
        } else {
          applyLienzoCommand(weave.id, addCmd);
        }
        return;
      }

      const targetHiloId = weave.id;
      const addLiveCmd: LienzoCommand = { type: 'addObjects', objects: [result.object] };
      addCards(targetHiloId, [result.card]);
      applyLienzoCommand(targetHiloId, addLiveCmd);
      lienzoRef.current?.clearHistory();
      lienzoRef.current?.selectObject(result.object.id);
      lienzoRef.current?.showToast(
        t('pocket.insertedCardToLienzo'),
        {
          label: t('lienzo.toast.revert'),
          onAction: () => {
            removeCards(targetHiloId, [result.card.id]);
            applyLienzoCommand(targetHiloId, { type: 'removeObjects', objects: [result.object] });
            lienzoRef.current?.clearHistory();
            lienzoRef.current?.showToast(t('pocket.revertedDrop'));
          },
        },
        8000
      );
      return;
    }

    const newCard = materializePocketItemForVistas(item, weave.nodes);
    if (!newCard) return;
    addCards(weave.id, [newCard]);
  };

  const topLeftControls = (
    <div className="relative flex items-center gap-1 p-1 rounded-full bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.14)]">
      {!sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label={t('space.openSidebar')}
          title={t('space.openSidebar')}
          className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-black/5"
        >
          <Icon name="dock_to_left" className="w-4 h-4" />
        </button>
      )}
      <Link
        to="/hub"
        aria-label={t('space.backToHub')}
        title={t('space.backToHub')}
        className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-black/5"
      >
        <Icon name="home" className="w-4 h-4" />
      </Link>
      <div className="h-4 w-px bg-border" />
      <div className="relative flex items-center">
        <input
          type="text"
          value={weave.title}
          onChange={(e) => updateWeave(weave.id, { title: e.target.value })}
          aria-label={t('space.hiloTitle')}
          className="w-28 sm:w-36 lg:w-40 px-2 py-1 rounded-full bg-primary/10 text-[12px] font-bold text-foreground outline-none focus:ring-2 focus:ring-primary/40 truncate"
        />
        <button
          type="button"
          onClick={() => setWeaveMenuOpen((v) => !v)}
          aria-label={t('space.switchHilo')}
          className="w-6 h-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <Icon name="expand_more" className="w-3.5 h-3.5" />
        </button>
        {weaveMenuOpen && (
          <div className="absolute left-0 top-10 z-50 w-56 max-h-60 overflow-y-auto rounded-2xl bg-white border border-border shadow-xl p-1.5 text-[12px]">
            {activeWeaves.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setWeaveMenuOpen(false);
                  navigateToHilo(w.id);
                }}
                className={`w-full px-3 py-1.5 rounded-xl text-left truncate ${
                  w.id === weave.id
                    ? 'bg-primary/15 text-primary font-semibold'
                    : 'hover:bg-black/5 text-foreground'
                }`}
              >
                {w.title}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={handleNewWeave}
        aria-label={t('space.newHilo')}
        title={t('space.newHilo')}
        className="w-7 h-7 rounded-full flex items-center justify-center text-foreground hover:bg-black/5"
      >
        <Icon name="add" className="w-4 h-4" />
      </button>
    </div>
  );

  const lienzoTriggerButton = (
    <button
      type="button"
      onClick={() => switchMode('lienzo')}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-[12px] font-bold whitespace-nowrap bg-[#2a9d8f] text-white shadow-[0_4px_14px_rgba(42,157,143,0.32)] hover:bg-[#23867a] transition-all"
    >
      <Icon name="space_dashboard" className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      <span>{getViewLabel('lienzo')}</span>
    </button>
  );

  return (
    <div className="h-screen w-full flex overflow-hidden bg-background">
      {/* Left Workspace Sidebar (Picture 3) */}
      {sidebarOpen && (
        <aside className="fixed md:static inset-y-0 left-0 z-50 w-[260px] shrink-0 bg-[#faf4eb] border-r border-border flex flex-col shadow-xl md:shadow-none">
          {/* Sidebar Header */}
          <div className="h-14 px-4 border-b border-border/70 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5 font-bold text-foreground">
              <BrandMark className="w-6 h-6" />
              <span className="text-[16px] font-extrabold tracking-wide">{t('brand.name')}</span>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label={t('space.collapseSidebar')}
              title={t('space.collapseSidebar')}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-black/5"
            >
              <Icon name="dock_to_left" className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {/* + Nuevo Hilo */}
            <button
              type="button"
              onClick={handleNewWeave}
              className="w-full h-10 px-3.5 rounded-2xl bg-white border border-border shadow-sm hover:border-primary/60 flex items-center gap-2.5 text-[13px] font-semibold text-foreground transition-colors"
            >
              <span className="w-5 h-5 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                <Icon name="add" className="w-3.5 h-3.5" />
              </span>
              <span>{t('space.newHilo')}</span>
            </button>

            {/* Buscar Hilos */}
            <div className="relative">
              <Icon
                name="search"
                className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="search"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder={t('space.searchHilos')}
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/80 border border-border text-[12px] outline-none focus:border-primary"
              />
            </div>

            {/* Accesos rápidos (Panel, Destacados, Papelera) */}
            <div className="flex items-center justify-between gap-1 p-1 rounded-2xl bg-white/70 border border-border/60">
              <Link
                to="/hub"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-primary/15 text-primary text-[12px] font-semibold"
              >
                <Icon name="dashboard" className="w-3.5 h-3.5" />
                <span>{t('space.overview')}</span>
              </Link>
              <button
                type="button"
                onClick={() => setSidebarFilter((f) => (f === 'starred' ? 'all' : 'starred'))}
                title={t('space.filterStarred')}
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                  sidebarFilter === 'starred'
                    ? 'bg-primary text-[#29170a]'
                    : 'text-muted-foreground hover:text-foreground hover:bg-black/5'
                }`}
              >
                <Icon name="star" className="w-4 h-4" />
              </button>
              <Link
                to="/hub?view=trash"
                title={t('space.openTrash')}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-black/5"
              >
                <Icon name="delete" className="w-4 h-4" />
              </Link>
            </div>

            {/* RECURSOS / Bolsillo */}
            <div className="space-y-1.5 pt-1">
              <div className="px-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                {t('space.assets')}
              </div>
              <div className="rounded-2xl bg-white/80 border border-border/70 p-3 space-y-2">
                <Link
                  to="/hub?view=pocket"
                  className="flex items-center justify-between gap-2 text-[12px] font-semibold text-foreground hover:text-primary transition-colors"
                  title={t('space.openPocket')}
                >
                  <span className="flex items-center gap-2">
                    <Icon name="bookmarks" className="w-4 h-4 text-primary" />
                    <span>{t('space.pocket')}</span>
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">
                    {state.pocket.length}
                  </span>
                </Link>
                {state.pocket.length === 0 ? (
                  <p className="text-[11px] italic text-muted-foreground">{t('space.emptyPocket')}</p>
                ) : (
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {state.pocket.map((item) => {
                      const isLienzo = isPocketLienzoBlock(item);
                      const isCard = isPocketCard(item);
                      const canInsert = mode === 'lienzo' || canInsertPocketItemInVistas(item);
                      const tooltip = !canInsert
                        ? t('pocket.onlyLienzoTooltip')
                        : mode === 'lienzo'
                          ? t('pocket.dropToLienzo')
                          : t('space.dropToCanvas');
                      const typeHint =
                        isLienzo && item.lienzoObject
                          ? getLienzoTypeLabel(item.lienzoObject.type)
                          : isCard
                            ? t('pocket.badge.card')
                            : null;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!canInsert}
                          onClick={() => handleInsertPocketItem(item)}
                          title={tooltip}
                          className={`w-full px-2 py-1 rounded-lg text-left text-[11px] flex items-center justify-between gap-1.5 transition-colors ${
                            canInsert
                              ? 'bg-background/80 hover:bg-primary/10 text-foreground'
                              : 'bg-background/40 text-muted-foreground opacity-55 cursor-not-allowed'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: isLienzo
                                  ? '#2a9d8f'
                                  : isCard
                                    ? '#ee7c2b'
                                    : '#8f7868',
                              }}
                            />
                            <span className="truncate">+ {item.title}</span>
                          </span>
                          {typeHint && (
                            <span
                              className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded-full shrink-0 ${
                                isLienzo
                                  ? 'bg-[#2a9d8f]/15 text-[#1d786d]'
                                  : 'bg-primary/12 text-primary'
                              }`}
                            >
                              {typeHint}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* CARPETAS */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setFoldersExpanded((v) => !v)}
                className="w-full px-1 py-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
              >
                <span className="flex items-center gap-1.5">
                  <Icon name="folder_open" className="w-3.5 h-3.5" />
                  <span>{t('space.folders')}</span>
                  <span className="text-[10px] font-normal">{state.folders.length}</span>
                </span>
                <Icon name={foldersExpanded ? 'expand_less' : 'expand_more'} className="w-3.5 h-3.5" />
              </button>
              {foldersExpanded && (
                <div className="space-y-0.5 pl-1">
                  {state.folders.map((folder) => {
                    const count = filteredWeaves.filter((w) => w.folderId === folder.id).length;
                    return (
                      <Link
                        key={folder.id}
                        to="/hub"
                        className="px-2 py-1.5 rounded-xl flex items-center justify-between text-[12px] text-foreground hover:bg-black/5"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: folder.color }}
                          />
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="text-[10px] text-muted-foreground">{count}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* DESTACADOS */}
            <div>
              <button
                type="button"
                onClick={() => setStarredExpanded((v) => !v)}
                className="w-full px-1 py-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
              >
                <span className="flex items-center gap-1.5">
                  <Icon name="star_outline" className="w-3.5 h-3.5" />
                  <span>{t('space.starred')}</span>
                  <span className="text-[10px] font-normal">{starredWeaves.length}</span>
                </span>
                <Icon name={starredExpanded ? 'expand_less' : 'expand_more'} className="w-3.5 h-3.5" />
              </button>
              {starredExpanded && (
                <div className="space-y-0.5 pl-1">
                  {starredWeaves.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => navigateToHilo(w.id)}
                      className={`w-full px-2 py-1.5 rounded-xl text-left text-[12px] truncate ${
                        w.id === weave.id
                          ? 'bg-primary/15 text-primary font-semibold'
                          : 'text-foreground hover:bg-black/5'
                      }`}
                    >
                      {w.title}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* RECIENTES */}
            <div>
              <button
                type="button"
                onClick={() => setRecentExpanded((v) => !v)}
                className="w-full px-1 py-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
              >
                <span className="flex items-center gap-1.5">
                  <Icon name="history" className="w-3.5 h-3.5" />
                  <span>{t('space.recent')}</span>
                </span>
                <Icon name={recentExpanded ? 'expand_less' : 'expand_more'} className="w-3.5 h-3.5" />
              </button>
              {recentExpanded && (
                <div className="space-y-0.5 pl-1">
                  {recentWeaves.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => navigateToHilo(w.id)}
                      className={`w-full px-2 py-1.5 rounded-xl text-left text-[12px] truncate ${
                        w.id === weave.id
                          ? 'bg-primary/15 text-primary font-semibold'
                          : 'text-foreground hover:bg-black/5'
                      }`}
                    >
                      {w.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Main Workspace Area */}
      <div className="relative flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {mode === 'lienzo' ? (
          <>
            <div className="shrink-0 z-40 flex items-center justify-between gap-2 px-3 py-2 bg-[#f7efe2] border-b border-border/80">
              <div className="shrink-0">{topLeftControls}</div>
              <div className="flex items-center gap-1.5 min-w-0 max-w-full">
                <div className="min-w-0 overflow-x-auto flex items-center gap-1 p-1 rounded-full bg-[rgba(255,243,230,0.88)] backdrop-blur-xl border border-white/60 shadow-[0_6px_24px_0_rgba(180,110,40,0.14)]">
                  {PRIMARY_VIEW_ITEMS.filter((v) => !state.hiddenViews.includes(v.id)).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => switchMode('vistas', v.id)}
                      className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-[12px] font-semibold whitespace-nowrap text-muted-foreground hover:text-foreground hover:bg-black/5 transition-all"
                    >
                      <Icon name={v.icon} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      <span>{getViewLabel(v.id)}</span>
                    </button>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-[12px] font-bold whitespace-nowrap bg-[#2a9d8f] text-white shadow-[0_4px_14px_rgba(42,157,143,0.36)] ring-2 ring-[#2a9d8f]/30 shrink-0">
                  <Icon name="space_dashboard" className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>{getViewLabel('lienzo')}</span>
                </span>
              </div>
              <div className="shrink-0 hidden sm:flex items-center gap-1.5 p-1 rounded-full bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.14)]">
                <select
                  value={weave.folderId ?? ''}
                  onChange={(e) => updateWeave(weave.id, { folderId: e.target.value || null })}
                  className="h-7 px-2.5 rounded-full bg-transparent text-[12px] font-medium outline-none max-w-[130px] truncate"
                >
                  <option value="">{t('space.unfiled')}</option>
                  {state.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => updateWeave(weave.id, { starred: !weave.starred })}
                  aria-label={t('space.toggleStar')}
                  className={`w-7 h-7 rounded-full flex items-center justify-center ${
                    weave.starred ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-black/5'
                  }`}
                >
                  <Icon name={weave.starred ? 'star' : 'star_outline'} className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 relative">
              <Suspense
                fallback={
                  <div className="h-full w-full canvas-grid-dots flex items-center justify-center text-sm font-medium text-muted-foreground">
                    Cargando Lienzo...
                  </div>
                }
              >
                <LazyLienzoWorkspace
                  key={weave.id}
                  ref={lienzoRef}
                  hiloId={weave.id}
                  title={weave.title}
                  lienzo={weave.lienzo ?? createEmptyLienzoState()}
                  onCommand={(cmd) => applyLienzoCommand(weave.id, cmd)}
                  onViewportCommit={(vp) => setHiloUiPrefs(weave.id, { lienzoViewport: vp })}
                  onRegisterBeforeFlush={registerBeforeFlush}
                  onNavigateBack={() => switchMode('vistas')}
                  backLabel="Vistas"
                  hilo={weave}
                  allWeaves={state.weaves}
                  folders={state.folders}
                  cardLabels={state.cardLabels}
                  onUpdateCard={updateCard}
                  onOpenFullView={(v) => switchMode('vistas', v)}
                  onNavigateToHilo={navigateToHilo}
                  onRestoreHilo={(targetId) => trashWeave(targetId, false)}
                  onPromoteToCard={handlePromoteToCard}
                  onSaveToPocket={handleSaveLienzoObjectToPocket}
                />
              </Suspense>
            </div>
          </>
        ) : (
        <div className="flex-1 min-h-0">
          <InteractiveWorkspace
            key={weave.id}
            nodes={weave.nodes}
            edges={weave.edges}
            strokes={weave.strokes}
            initialView={weave.lastView}
            initialViewport={mapViewportsRef.current[weave.id]}
            onViewportChange={(vp) => {
              mapViewportsRef.current[weave.id] = vp;
            }}
            onViewChange={(nextView) => setHiloUiPrefs(weave.id, { lastView: nextView })}
            moreViewsIds={MORE_VIEWS_IDS}
            lienzoButtonSlot={lienzoTriggerButton}
            cardLabels={state.cardLabels}
            onCardLabelsChange={setCardLabels}
            hiddenViews={state.hiddenViews}
            onHiddenViewsChange={setHiddenViews}
            deckPanels={state.deckPanels}
            onDeckPanelsChange={setDeckPanels}
            compactTopPadding
            includeAllLenses
            toolbarPosition="left"
            onSaveToPocket={handleSaveToPocket}
            otherWeaves={otherWeaves}
            onStitchToWeave={handleStitchToWeave}
            onChange={(nodes, edges, strokes, lastView) =>
              updateWeaveNodesAndEdges(weave.id, nodes, edges, strokes, lastView)
            }
            topLeftSlot={topLeftControls}
            topRightSlot={
              <div className="relative flex items-center gap-1.5 p-1 rounded-full bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.14)]">
                <select
                  value={weave.folderId ?? ''}
                  onChange={(e) => updateWeave(weave.id, { folderId: e.target.value || null })}
                  className="h-7 px-2.5 rounded-full bg-transparent text-[12px] font-medium outline-none max-w-[130px] truncate"
                >
                  <option value="">{t('space.unfiled')}</option>
                  {state.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => updateWeave(weave.id, { starred: !weave.starred })}
                  aria-label={t('space.toggleStar')}
                  className={`w-7 h-7 rounded-full flex items-center justify-center ${
                    weave.starred ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-black/5'
                  }`}
                >
                  <Icon name={weave.starred ? 'star' : 'star_outline'} className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen((v) => !v);
                    setExportSubOpen(false);
                  }}
                  aria-label={t('space.options')}
                  title={t('space.importExport')}
                  className={`w-7 h-7 rounded-full flex items-center justify-center ${
                    actionsMenuOpen ? 'bg-primary/15 text-primary' : 'text-foreground hover:bg-black/5'
                  }`}
                >
                  <Icon name="more_horiz" className="w-4 h-4" />
                </button>

                <input
                  ref={importFileRef}
                  type="file"
                  accept=".md,.txt,.csv,.opml,.xml,.mmd,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const text = typeof reader.result === 'string' ? reader.result : '';
                      if (!text.trim()) return;
                      const todayIso = new Date().toISOString().slice(0, 10);
                      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
                      const imported: WeaveCardNode[] = [];
                      const mkNode = (title: string, notes: string, idx: number): WeaveCardNode => ({
                        id: newId('imp'),
                        title: title.slice(0, 100) || t('space.importedLabel', { index: idx + 1 }),
                        notes: notes.slice(0, 400),
                        x: 180 + (idx % 4) * 260,
                        y: 140 + Math.floor(idx / 4) * 160,
                        width: 240,
                        color: '#f4e8d0',
                        status: 'Backlog',
                        priority: 'Medium',
                        startDate: todayIso,
                        dueDate: todayIso,
                        tags: ['importado'],
                        kind: 'card',
                        createdAt: Date.now(),
                      });

                      if (ext === 'csv') {
                        const rows = text.split(/\r?\n/).filter((r) => r.trim());
                        rows.slice(1).forEach((row, idx) => {
                          const cols = row.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
                          if (cols[0]) imported.push(mkNode(cols[0], cols[1] ?? '', idx));
                        });
                      } else if (ext === 'opml' || ext === 'xml') {
                        const matches = Array.from(text.matchAll(/text="([^"]+)"/g));
                        matches.forEach((m, idx) => {
                          if (m[1]) imported.push(mkNode(m[1], '', idx));
                        });
                      } else if (ext === 'json') {
                        try {
                          const parsed = JSON.parse(text);
                          const arr = Array.isArray(parsed) ? parsed : parsed?.nodes;
                          if (Array.isArray(arr)) {
                            arr.forEach((item, idx) => {
                              if (item?.title) imported.push(mkNode(String(item.title), String(item.notes ?? ''), idx));
                            });
                          }
                        } catch {
                          // fallback line import
                        }
                      } else {
                        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                        lines.forEach((line, idx) => {
                          const cleaned = line.replace(/^#+\s*|^[-*]\s*/, '');
                          if (cleaned) imported.push(mkNode(cleaned, '', idx));
                        });
                      }

                      if (imported.length > 0) {
                        updateWeaveNodesAndEdges(
                          weave.id,
                          [...weave.nodes, ...imported],
                          weave.edges,
                          weave.strokes,
                          weave.lastView
                        );
                      }
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                    setActionsMenuOpen(false);
                  }}
                />

                {actionsMenuOpen && (
                  <div className="absolute right-0 top-10 z-50 w-52 rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl py-1.5 text-[12px] text-foreground">
                    <button
                      type="button"
                      onClick={() => importFileRef.current?.click()}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                    >
                      <Icon name="download" className="w-4 h-4 rotate-180 text-muted-foreground" />
                      <span>{t('space.importFiles')}</span>
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setExportSubOpen((v) => !v)}
                        className={`w-full px-3.5 py-2 flex items-center justify-between hover:bg-primary/10 text-left ${
                          exportSubOpen ? 'bg-primary/10 font-semibold' : ''
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon name="download" className="w-4 h-4 text-muted-foreground" />
                          <span>{t('space.export')}</span>
                        </span>
                        <Icon name="chevron_right" className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>

                      {exportSubOpen && (
                        <div className="absolute right-full top-0 mr-1.5 w-56 rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl py-1.5 text-[12px] text-foreground">
                          {(() => {
                            const slug = weave.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'weave';
                            const dl = (name: string, body: string, mime = 'text/plain;charset=utf-8') => {
                              const blob = new Blob([body], { type: mime });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = name;
                              a.click();
                              URL.revokeObjectURL(url);
                              setExportSubOpen(false);
                              setActionsMenuOpen(false);
                            };
                            const escHtml = (s: string) =>
                              s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const md = [
                                      `# ${weave.title}`,
                                      '',
                                      ...weave.nodes.map(
                                        (n) => `## ${n.title}\n- Status: ${n.status} | Priority: ${n.priority} | Due: ${n.dueDate}\n\n${n.notes}\n`
                                      ),
                                    ].join('\n');
                                    dl(`${slug}.md`, md, 'text/markdown;charset=utf-8');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="description" className="w-4 h-4 text-muted-foreground" />
                                  <span>Markdown (.md)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const docHtml = `<html><head><meta charset="utf-8"><title>${escHtml(weave.title)}</title></head><body><h1>${escHtml(weave.title)}</h1>${weave.nodes
                                      .map((n) => `<h2>${escHtml(n.title)}</h2><p>${escHtml(n.notes)}</p>`)
                                      .join('')}</body></html>`;
                                    dl(`${slug}.docx`, docHtml, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="description" className="w-4 h-4 text-muted-foreground" />
                                  <span>Word (.docx)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const pptHtml = `<html><head><meta charset="utf-8"><title>${escHtml(weave.title)}</title></head><body>${weave.nodes
                                      .map((n, i) => `<section><h1>Slide ${i + 1}: ${escHtml(n.title)}</h1><p>${escHtml(n.notes)}</p></section><hr/>`)
                                      .join('')}</body></html>`;
                                    dl(`${slug}.pptx`, pptHtml, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="slideshow" className="w-4 h-4 text-muted-foreground" />
                                  <span>PowerPoint (.pptx)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExportSubOpen(false);
                                    setActionsMenuOpen(false);
                                    window.print();
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="picture_as_pdf" className="w-4 h-4 text-muted-foreground" />
                                  <span>PDF (.pdf)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const csv = [
                                      'Title,Description,Status,Priority,StartDate,DueDate,Label,Tags',
                                      ...weave.nodes.map((n) =>
                                        [n.title, n.notes, n.status, n.priority, n.startDate, n.dueDate, n.label ?? 'Card', n.tags.join(';')]
                                          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
                                          .join(',')
                                      ),
                                    ].join('\n');
                                    dl(`${slug}.csv`, csv, 'text/csv;charset=utf-8');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="table_chart" className="w-4 h-4 text-muted-foreground" />
                                  <span>Hoja de cálculo (.csv)</span>
                                </button>

                                <div className="my-1 border-t border-border/60" />

                                <button
                                  type="button"
                                  onClick={() => {
                                    const canvas = document.createElement('canvas');
                                    canvas.width = 1400;
                                    canvas.height = 900;
                                    const ctx = canvas.getContext('2d');
                                    if (ctx) {
                                      ctx.fillStyle = '#f8ecd9';
                                      ctx.fillRect(0, 0, canvas.width, canvas.height);
                                      weave.nodes.forEach((n) => {
                                        ctx.fillStyle = n.color || '#f4e8d0';
                                        ctx.fillRect(n.x + 80, n.y + 80, n.width ?? 230, 90);
                                        ctx.strokeStyle = '#d6c3a5';
                                        ctx.strokeRect(n.x + 80, n.y + 80, n.width ?? 230, 90);
                                        ctx.fillStyle = '#29170a';
                                        ctx.font = 'bold 14px sans-serif';
                                        ctx.fillText(n.title.slice(0, 28), n.x + 92, n.y + 110);
                                      });
                                      canvas.toBlob((blob) => {
                                        if (!blob) return;
                                        const url = URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = `${slug}.png`;
                                        a.click();
                                        URL.revokeObjectURL(url);
                                      });
                                    }
                                    setExportSubOpen(false);
                                    setActionsMenuOpen(false);
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="image" className="w-4 h-4 text-muted-foreground" />
                                  <span>Imagen (.png)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const svgBody = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="900" style="background:#f8ecd9">${weave.nodes
                                      .map(
                                        (n) =>
                                          `<rect x="${n.x + 60}" y="${n.y + 60}" width="${n.width ?? 230}" height="90" rx="16" fill="${n.color || '#f4e8d0'}" stroke="#d6c3a5"/><text x="${n.x + 74}" y="${n.y + 94}" font-family="sans-serif" font-size="14" font-weight="bold" fill="#29170a">${escHtml(n.title)}</text>`
                                      )
                                      .join('')}</svg>`;
                                    dl(`${slug}.svg`, svgBody, 'image/svg+xml;charset=utf-8');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="draw" className="w-4 h-4 text-muted-foreground" />
                                  <span>Gráfico vectorial (.svg)</span>
                                </button>

                                <div className="my-1 border-t border-border/60" />

                                <button
                                  type="button"
                                  onClick={() => {
                                    const opml = `<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><head><title>${escHtml(weave.title)}</title></head><body>${weave.nodes
                                      .map((n) => `<outline text="${escHtml(n.title)}" _note="${escHtml(n.notes)}"/>`)
                                      .join('')}</body></opml>`;
                                    dl(`${slug}.opml`, opml, 'text/xml;charset=utf-8');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="account_tree" className="w-4 h-4 text-muted-foreground" />
                                  <span>Esquema (.opml)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const mmd = [
                                      'mindmap',
                                      `  root((${weave.title}))`,
                                      ...weave.nodes.map((n) => `    ${n.title.replace(/[()[\]]/g, '')}`),
                                    ].join('\n');
                                    dl(`${slug}-mindmap.mmd`, mmd);
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="hub" className="w-4 h-4 text-muted-foreground" />
                                  <span>Mapa Mermaid (.mmd)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const flow = [
                                      'flowchart LR',
                                      ...weave.nodes.map(
                                        (n) => `  ${n.id.replace(/[^a-zA-Z0-9_]/g, '_')}["${n.title.replace(/"/g, "'")}"]`
                                      ),
                                      ...weave.edges.map(
                                        (ed) =>
                                          `  ${ed.source.replace(/[^a-zA-Z0-9_]/g, '_')} --> ${ed.target.replace(/[^a-zA-Z0-9_]/g, '_')}`
                                      ),
                                    ].join('\n');
                                    dl(`${slug}-flowchart.mmd`, flow);
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="link" className="w-4 h-4 text-muted-foreground" />
                                  <span>Flujo Mermaid (.mmd)</span>
                                </button>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>

                    <div className="my-1 border-t border-border/60" />

                    <button
                      type="button"
                      onClick={() => {
                        updateWeave(weave.id, { starred: !weave.starred });
                        setActionsMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                    >
                      <Icon name={weave.starred ? 'star' : 'star_outline'} className="w-4 h-4 text-primary" />
                      <span>{weave.starred ? 'Quitar destacado' : 'Destacar'}</span>
                    </button>
                  </div>
                )}
              </div>
            }
          />
        </div>
        )}
      </div>
    </div>
  );
}

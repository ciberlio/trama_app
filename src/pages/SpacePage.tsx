import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Icon } from '../components/Icon';
import { InteractiveWorkspace, type WorkspaceViewport } from '../components/InteractiveWorkspace';
import { CommentsDrawer } from '../components/comments/CommentsDrawer';
import { WebQuickPreviewProvider } from '../components/web/WebQuickPreviewContext';
import { useHiloHistory, type HiloVistasSnapshot } from '../hooks/useHiloHistory';
import { useOutsideMenuDismiss, useWorkspaceShortcuts } from '../hooks/useWorkspaceShortcuts';
import type {
  LienzoWorkspaceHandle,
  PromoteToCardResult,
} from '../components/lienzo/LienzoWorkspace';
import { useWorkspace } from '../data/WorkspaceContext';
import type {
  CardLabelDef,
  HiloViewMode,
  PocketItem,
  ViewLens,
  WeaveCardNode,
} from '../data/store';
import {
  invertLienzoCommand,
  mergeHiloCardLabels,
  type HybridTemplateInsertPayload,
} from '../data/workspaceOps';
import { getLienzoTypeLabel, getViewLabel, t } from '../i18n/es';
import { tp } from '../i18n/projectsUiEs';
import {
  createEmptyLienzoState,
  type LienzoCommand,
  type LienzoObject,
} from '../types/lienzo';
import type { ResolvedNudoAction } from '../types/nudos';
import {
  addReplyInList,
  countOpenComments,
  createWorkspaceComment,
  editCommentInList,
  removeCommentInList,
  removeReplyInList,
  resolveCommentPins,
  toggleResolveCommentInList,
  type CommentAnchorRect,
  type ResolvedCommentPin,
} from '../utils/commentsOps';
import { buildCardFromLienzoObject } from '../utils/chartBinding';
import {
  downloadTextFile,
  exportHiloToCsv,
  exportHiloToIcs,
  exportHiloToMarkdown,
  exportHiloToMermaidFlowchart,
  exportHiloToMermaidMindmap,
  exportHiloToOpml,
  exportHiloToSvg,
  exportSvgStringToPng,
  slugifyFilename,
} from '../utils/exporters';
import {
  computeImportFreeSpaceOffset,
  exportHiloCompleteJson,
  parseHiloImportFile,
  positionImportedNodesInFreeSpace,
  shiftImportedComments,
} from '../utils/hiloImporters';
import { newId } from '../utils/ids';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import {
  canInsertPocketItemInVistas,
  createPocketItemFromCard,
  createPocketItemFromLienzoObject,
  isPocketCard,
  isPocketLienzoBlock,
  materializePocketItemForLienzo,
  materializePocketItemForVistas,
} from '../utils/pocketOps';
import {
  partitionWeavesByScope,
  resolveHiloProjectId,
} from '../utils/projectScope';

const LazyLienzoWorkspace = lazyWithRetry(
  () => import('../components/lienzo/LienzoWorkspace')
);

const UNIFIED_VIEW_ITEMS: { id: ViewLens; icon: string }[] = [
  { id: 'mindmap', icon: 'hub' },
  { id: 'doc', icon: 'description' },
  { id: 'table', icon: 'table_chart' },
  { id: 'kanban', icon: 'view_kanban' },
  { id: 'gantt', icon: 'calendar_view_week' },
  { id: 'calendar', icon: 'calendar_month' },
  { id: 'gallery', icon: 'image' },
  { id: 'deck', icon: 'dashboard' },
  { id: 'slide', icon: 'slideshow' },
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
    updateHiloComments,
    applyLienzoCommand,
    setHiloUiPrefs,
    setHiloCardLabels,
    insertHybridTemplateIntoHilo,
    revertHybridTemplateInsert,
    applyNudoRuleActions,
    revertNudoRuleActions,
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
  const [sidebarScopeMode, setSidebarScopeMode] = useState<'project' | 'all'>('project');
  const [showOtherProjectsInMenu, setShowOtherProjectsInMenu] = useState(false);
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [starredExpanded, setStarredExpanded] = useState(true);
  const [recentExpanded, setRecentExpanded] = useState(true);
  const [weaveMenuOpen, setWeaveMenuOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [exportSubOpen, setExportSubOpen] = useState(false);
  const [lienzoRetryNonce, setLienzoRetryNonce] = useState(0);
  const [importToast, setImportToast] = useState<string | null>(null);
  const importToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setImportToast(msg);
    if (importToastTimerRef.current) clearTimeout(importToastTimerRef.current);
    importToastTimerRef.current = setTimeout(() => {
      setImportToast(null);
      importToastTimerRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (importToastTimerRef.current) clearTimeout(importToastTimerRef.current);
    };
  }, []);
  // Etapa 6d: Comentarios globales en Vistas del Hilo
  const [commentsDrawerOpen, setCommentsDrawerOpen] = useState(false);
  const [commentPinMode, setCommentPinMode] = useState(false);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [quickAnchorCard, setQuickAnchorCard] = useState<{ id: string; title: string } | null>(
    null
  );
  const [highlightedCardId, setHighlightedCardId] = useState<string | null>(null);
  const [focusPinRequest, setFocusPinRequest] = useState<{
    x: number;
    y: number;
    switchToMap?: boolean;
    seq: number;
  } | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const lienzoRef = useRef<LienzoWorkspaceHandle | null>(null);
  const mapViewportsRef = useRef<Record<string, WorkspaceViewport>>({});

  const hasSpaceMenusOpen = weaveMenuOpen || actionsMenuOpen || exportSubOpen;
  const closeSpaceMenus = () => {
    setWeaveMenuOpen(false);
    setActionsMenuOpen(false);
    setExportSubOpen(false);
  };

  const activeWeaves = useMemo(
    () => state.weaves.filter((w) => !w.trashed),
    [state.weaves]
  );

  const projects = useMemo(() => state.projects ?? [], [state.projects]);
  const foldersById = useMemo(
    () => new Map(state.folders.map((f) => [f.id, f])),
    [state.folders]
  );
  const projectsById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const weave = activeWeaves.find((w) => w.id === id) ?? activeWeaves[0] ?? state.weaves[0];
  const activeMode: HiloViewMode = weave?.lastMode ?? 'vistas';
  const effectiveProjectId = useMemo(
    () => (weave ? resolveHiloProjectId(weave, foldersById) : null),
    [weave, foldersById]
  );
  const effectiveProject = effectiveProjectId ? projectsById.get(effectiveProjectId) ?? null : null;

  useEffect(() => {
    setCommentsDrawerOpen(false);
    setCommentPinMode(false);
    setActiveCommentId(null);
    setQuickAnchorCard(null);
    setHighlightedCardId(null);
  }, [weave?.id]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const hiloComments = weave?.comments ?? [];
  const hiloOpenCommentsCount = useMemo(
    () => countOpenComments(hiloComments),
    [hiloComments]
  );

  const hiloCommentPins = useMemo(() => {
    const rectMap = new Map<string, CommentAnchorRect>();
    for (const n of weave?.nodes ?? []) {
      rectMap.set(n.id, {
        x: n.x,
        y: n.y,
        width: n.width ?? 245,
        height: n.kind === 'widget' ? 180 : 120,
        label: n.title,
      });
    }
    return resolveCommentPins(hiloComments, rectMap);
  }, [hiloComments, weave?.nodes]);

  const flashHighlightedCard = (cardId: string) => {
    setHighlightedCardId(cardId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedCardId((prev) => (prev === cardId ? null : prev));
    }, 2400);
    setTimeout(() => {
      const el = document.querySelector(`[data-comment-card-id="${cardId}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
  };

  const handleOpenCardComments = (cardId: string, cardTitle: string) => {
    setCommentsDrawerOpen(true);
    setCommentPinMode(false);
    setQuickAnchorCard({ id: cardId, title: cardTitle });
    const firstMatch =
      hiloComments.find((c) => c.anchor?.kind === 'card' && c.anchor.targetId === cardId && !c.resolved) ??
      hiloComments.find((c) => c.anchor?.kind === 'card' && c.anchor.targetId === cardId);
    setActiveCommentId(firstMatch?.id ?? null);
  };

  const handleCreateHiloCommentFromDrawer = (text: string) => {
    if (!weave) return;
    const targetCard = quickAnchorCard
      ? weave.nodes.find((n) => n.id === quickAnchorCard.id)
      : undefined;
    const created = createWorkspaceComment({
      x: targetCard ? targetCard.x + (targetCard.width ?? 245) - 14 : 360,
      y: targetCard ? targetCard.y + 14 : 200,
      text,
      anchor: targetCard
        ? {
            kind: 'card',
            targetId: targetCard.id,
            offsetX: Math.max(12, (targetCard.width ?? 245) - 14),
            offsetY: 14,
          }
        : undefined,
    });
    updateHiloComments(weave.id, (prev) => [...prev, created]);
    setActiveCommentId(created.id);
  };

  const handleFocusHiloComment = (pin: ResolvedCommentPin) => {
    if (!weave) return;
    setActiveCommentId(pin.comment.id);
    const currentView = weave.lastView ?? 'mindmap';
    if (pin.comment.anchor?.kind === 'card' && currentView !== 'mindmap') {
      const supportedNonSpatialViews: ViewLens[] = ['doc', 'table', 'kanban', 'gallery'];
      if (supportedNonSpatialViews.includes(currentView)) {
        flashHighlightedCard(pin.comment.anchor.targetId);
        return;
      }
    }
    setFocusPinRequest((prev) => ({
      x: pin.x,
      y: pin.y,
      switchToMap: currentView !== 'mindmap',
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const vistasHistory = useHiloHistory(weave?.id ?? '');
  const latestVistasSnapshotRef = useRef<HiloVistasSnapshot>({
    nodes: weave?.nodes ?? [],
    edges: weave?.edges ?? [],
    strokes: weave?.strokes ?? [],
  });
  latestVistasSnapshotRef.current = {
    nodes: weave?.nodes ?? [],
    edges: weave?.edges ?? [],
    strokes: weave?.strokes ?? [],
  };

  const commitVistasChange = (
    nextNodes: WeaveCardNode[],
    nextEdges: typeof weave.edges,
    nextStrokes: typeof weave.strokes,
    nextView?: ViewLens
  ) => {
    if (!weave) return;
    const prevSnapshot = latestVistasSnapshotRef.current;
    const nextSnapshot: HiloVistasSnapshot = {
      nodes: nextNodes,
      edges: nextEdges,
      strokes: nextStrokes,
    };
    vistasHistory.recordChange(prevSnapshot, nextSnapshot);
    latestVistasSnapshotRef.current = nextSnapshot;
    updateWeaveNodesAndEdges(weave.id, nextNodes, nextEdges, nextStrokes, nextView);
  };

  const handleVistasUndo = () => {
    if (!weave || activeMode !== 'vistas') return;
    const prev = vistasHistory.undo(latestVistasSnapshotRef.current);
    if (!prev) return;
    latestVistasSnapshotRef.current = prev;
    updateWeaveNodesAndEdges(weave.id, prev.nodes, prev.edges, prev.strokes, weave.lastView);
  };

  const handleVistasRedo = () => {
    if (!weave || activeMode !== 'vistas') return;
    const next = vistasHistory.redo(latestVistasSnapshotRef.current);
    if (!next) return;
    latestVistasSnapshotRef.current = next;
    updateWeaveNodesAndEdges(weave.id, next.nodes, next.edges, next.strokes, weave.lastView);
  };

  useOutsideMenuDismiss(hasSpaceMenusOpen, closeSpaceMenus);
  useWorkspaceShortcuts({
    enabled: Boolean(weave) && (hasSpaceMenusOpen || activeMode === 'vistas'),
    onEscape:
      hasSpaceMenusOpen || commentPinMode || commentsDrawerOpen || activeCommentId
        ? () => {
            if (hasSpaceMenusOpen) {
              closeSpaceMenus();
              return;
            }
            if (commentPinMode) {
              setCommentPinMode(false);
              return;
            }
            if (activeCommentId) {
              setActiveCommentId(null);
              return;
            }
            if (commentsDrawerOpen) {
              setCommentsDrawerOpen(false);
            }
          }
        : undefined,
    onUndo: activeMode === 'vistas' ? handleVistasUndo : undefined,
    onRedo: activeMode === 'vistas' ? handleVistasRedo : undefined,
  });

  const scopedSidebarFolders = useMemo(() => {
    if (sidebarScopeMode === 'all') return state.folders;
    return state.folders.filter((f) => (f.projectId ?? null) === effectiveProjectId);
  }, [state.folders, sidebarScopeMode, effectiveProjectId]);

  const filteredWeaves = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return activeWeaves.filter((w) => {
      if (sidebarScopeMode === 'project') {
        const wProjId = resolveHiloProjectId(w, foldersById);
        if (wProjId !== effectiveProjectId) return false;
      }
      if (sidebarFilter === 'starred' && !w.starred) return false;
      if (q) return w.title.toLowerCase().includes(q);
      return true;
    });
  }, [activeWeaves, sidebarScopeMode, foldersById, effectiveProjectId, sidebarFilter, sidebarSearch]);

  const starredWeaves = useMemo(
    () => filteredWeaves.filter((w) => w.starred),
    [filteredWeaves]
  );

  const recentWeaves = useMemo(
    () => [...filteredWeaves].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6),
    [filteredWeaves]
  );

  const headerWeaveScope = useMemo(
    () =>
      weave
        ? partitionWeavesByScope(weave, activeWeaves, state.folders, projects, {
            includeCurrent: true,
          })
        : null,
    [weave, activeWeaves, state.folders, projects]
  );

  // Priorizar Hilos de la misma Carpeta y del mismo Proyecto en "Coser a Hilo" sin tocar InteractiveWorkspace.tsx
  const otherWeaves = useMemo(() => {
    if (!weave) return [];
    const scoped = partitionWeavesByScope(weave, activeWeaves, state.folders, projects, {
      includeCurrent: false,
    });
    const ordered = [
      ...scoped.primaryGroups.flatMap((g) => g.weaves),
      ...scoped.otherGroups.flatMap((g) => g.weaves),
    ];
    return ordered.map((w) => ({ id: w.id, title: w.title }));
  }, [weave, activeWeaves, state.folders, projects]);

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
  const activeCardLabels = weave.cardLabels ?? state.cardLabels;
  const handleCardLabelsChange = (
    updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[])
  ) => {
    if (weave.cardLabels !== undefined) {
      setHiloCardLabels(weave.id, updater);
    } else {
      setCardLabels(updater);
    }
  };

  const switchMode = (nextMode: HiloViewMode, targetView?: ViewLens) => {
    if (mode === 'lienzo' && nextMode !== 'lienzo') {
      lienzoRef.current?.flushAll();
    }
    setHiloUiPrefs(weave.id, {
      lastMode: nextMode,
      ...(targetView ? { lastView: targetView } : {}),
    });
  };

  const navigateToHilo = (targetId: string, targetView?: ViewLens) => {
    if (mode === 'lienzo') {
      lienzoRef.current?.flushAll();
    }
    if (targetView) {
      setHiloUiPrefs(targetId, { lastMode: 'vistas', lastView: targetView });
    }
    navigate(`/hilo/${targetId}`);
  };

  // O4-A1.2: Preservar pertenencia al Proyecto al crear un Hilo nuevo cuando weave.folderId === null
  const handleNewWeave = () => {
    const created = createWeave(
      t('space.untitledHilo'),
      weave.folderId,
      undefined,
      undefined,
      !weave.folderId && effectiveProjectId ? { projectId: effectiveProjectId } : undefined
    );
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

  // R3-M2 + Matiz #2: unifica edición desde Lienzo (LiveHiloViewWidget y NudoTableWidget),
  // registrando en vistasHistory sin borrarlo y persistiendo con updateCardOp granular (GEMINI.md §4.2).
  const handleUpdateCardFromLienzo = (
    targetHiloId: string,
    cardId: string,
    patch: Partial<WeaveCardNode>
  ) => {
    if (weave && targetHiloId === weave.id) {
      const prevSnap = latestVistasSnapshotRef.current;
      const nextNodes = prevSnap.nodes.map((n) =>
        n.id === cardId ? { ...n, ...patch } : n
      );
      const nextSnap: HiloVistasSnapshot = {
        ...prevSnap,
        nodes: nextNodes,
      };
      vistasHistory.recordChange(prevSnap, nextSnap);
      latestVistasSnapshotRef.current = nextSnap;
    }
    updateCard(targetHiloId, cardId, patch);
  };

  // C3 + R3-M1: aplica reglas asistidas en lote con toast 12 s y Revertir por deltas con guard optimista
  const handleApplyNudoActions = (actions: ResolvedNudoAction[]) => {
    const receipt = applyNudoRuleActions(actions);
    if (receipt.appliedCount === 0) {
      lienzoRef.current?.showToast('No hay cambios pendientes para aplicar.');
      return;
    }
    if (weave && receipt.affectedHiloIds.includes(weave.id)) {
      vistasHistory.clear();
    }
    const msg =
      receipt.appliedCount === 1
        ? 'Aplicado 1 cambio asistido.'
        : `Aplicados ${receipt.appliedCount} cambios asistidos.`;

    lienzoRef.current?.showToast(
      msg,
      {
        label: t('lienzo.toast.revert'),
        onAction: () => {
          const rev = revertNudoRuleActions(receipt);
          if (weave && receipt.affectedHiloIds.includes(weave.id)) {
            vistasHistory.clear();
          }
          const revMsg =
            rev.skippedCount > 0
              ? `Revertidos ${rev.revertedCount} de ${receipt.appliedCount} cambios (se conservaron ediciones manuales posteriores).`
              : `Cambios asistidos revertidos (${rev.revertedCount}).`;
          lienzoRef.current?.showToast(revMsg, undefined, 5000);
        },
      },
      12000
    );
  };

  const handleInsertHybridIntoHilo = (
    payload: HybridTemplateInsertPayload,
    templateTitle: string
  ) => {
    const receipt = insertHybridTemplateIntoHilo(weave.id, payload, {
      viewportCenter: lienzoRef.current?.getViewportCenter(),
    });
    if (!receipt) return;
    // Barrera de historial dual (A3): invalidar ambos stacks Undo/Redo tras mutación inter-capa
    lienzoRef.current?.clearHistory();
    vistasHistory.clear();
    if (receipt.objectIds.length > 0) {
      lienzoRef.current?.selectObject(receipt.objectIds[0]);
    }
    lienzoRef.current?.showToast(
      t('templates.hybridInsertedToast', {
        title: templateTitle,
        cards: receipt.cardIds.length,
      }),
      {
        label: t('lienzo.toast.revert'),
        onAction: () => {
          revertHybridTemplateInsert(receipt);
          lienzoRef.current?.clearHistory();
          vistasHistory.clear();
          lienzoRef.current?.showToast(t('templates.hybridRevertedToast'));
        },
      },
      8000
    );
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
    commitVistasChange([...weave.nodes, newCard], weave.edges, weave.strokes, weave.lastView);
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
        {weaveMenuOpen && headerWeaveScope && (
          <div
            data-menu-root
            className="absolute left-0 top-10 z-50 w-64 max-h-72 overflow-y-auto rounded-2xl bg-white border border-border shadow-xl p-1.5 text-[12px] space-y-1"
          >
            {(showOtherProjectsInMenu
              ? [...headerWeaveScope.primaryGroups, ...headerWeaveScope.otherGroups]
              : headerWeaveScope.primaryGroups
            ).map((grp) => (
              <div key={grp.key} className="space-y-0.5">
                <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  {grp.color && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: grp.color }}
                    />
                  )}
                  <span className="truncate">{grp.label}</span>
                </div>
                {grp.weaves.map((w) => (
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
            ))}
            {headerWeaveScope.otherCount > 0 && (
              <div className="pt-1 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setShowOtherProjectsInMenu((v) => !v)}
                  className="w-full px-2.5 py-1.5 rounded-xl text-left text-[11px] font-semibold text-primary hover:bg-primary/10"
                >
                  {showOtherProjectsInMenu
                    ? tp('proj.scope.hideOthers')
                    : headerWeaveScope.scopeKind === 'folder-only'
                      ? tp('proj.scope.showOthersAll', { count: headerWeaveScope.otherCount })
                      : tp('proj.scope.showOthers', { count: headerWeaveScope.otherCount })}
                </button>
              </div>
            )}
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

  const vistasLeftTools = (
    <>
      <button
        type="button"
        disabled={!vistasHistory.canUndo}
        onClick={handleVistasUndo}
        aria-label={t('space.undo')}
        title={
          vistasHistory.canUndo
            ? `${t('space.undo')} (${vistasHistory.undoCount})`
            : t('space.undo')
        }
        className="w-9 h-9 rounded-xl flex items-center justify-center text-foreground hover:bg-primary/15 disabled:opacity-35 disabled:hover:bg-transparent transition-opacity"
      >
        <Icon name="undo" className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        disabled={!vistasHistory.canRedo}
        onClick={handleVistasRedo}
        aria-label={t('space.redo')}
        title={
          vistasHistory.canRedo
            ? `${t('space.redo')} (${vistasHistory.redoCount})`
            : t('space.redo')
        }
        className="w-9 h-9 rounded-xl flex items-center justify-center text-foreground hover:bg-primary/15 disabled:opacity-35 disabled:hover:bg-transparent transition-opacity"
      >
        <Icon name="redo" className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        onClick={() => setCommentsDrawerOpen((v) => !v)}
        aria-label={t('comments.title')}
        title={t('comments.title')}
        className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
          commentsDrawerOpen || commentPinMode
            ? 'bg-[#ee7c2b] text-white shadow-sm'
            : 'text-foreground hover:bg-primary/15'
        }`}
      >
        <Icon name="comment" className="w-[18px] h-[18px]" />
        {hiloOpenCommentsCount > 0 && (
          <span
            className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9.5px] font-extrabold flex items-center justify-center shadow-sm ${
              commentsDrawerOpen || commentPinMode
                ? 'bg-[#2f2419] text-[#fffaf2]'
                : 'bg-[#ee7c2b] text-white'
            }`}
          >
            {hiloOpenCommentsCount}
          </span>
        )}
      </button>
    </>
  );

  return (
    <WebQuickPreviewProvider resetKey={weave?.id}>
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

            {/* Contexto de Proyecto en barra lateral (Ola 4 — D4.7) */}
            <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white/80 border border-border/70">
              <span className="flex items-center gap-1.5 min-w-0 text-[11px] font-bold text-foreground">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: effectiveProject ? effectiveProject.color : '#8f7868' }}
                />
                <span className="truncate">
                  {effectiveProject ? effectiveProject.name : tp('proj.scope.unassigned')}
                </span>
              </span>
              <div className="inline-flex items-center p-0.5 rounded-full bg-black/5 shrink-0 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setSidebarScopeMode('project')}
                  className={`px-2 py-0.5 rounded-full transition-colors ${
                    sidebarScopeMode === 'project'
                      ? 'bg-primary text-white'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tp('proj.scope.sidebarProject')}
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarScopeMode('all')}
                  className={`px-2 py-0.5 rounded-full transition-colors ${
                    sidebarScopeMode === 'all'
                      ? 'bg-primary text-white'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tp('proj.scope.sidebarAll')}
                </button>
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
                  <span className="text-[10px] font-normal">{scopedSidebarFolders.length}</span>
                </span>
                <Icon name={foldersExpanded ? 'expand_less' : 'expand_more'} className="w-3.5 h-3.5" />
              </button>
              {foldersExpanded && (
                <div className="space-y-0.5 pl-1">
                  {scopedSidebarFolders.map((folder) => {
                    const count = filteredWeaves.filter((w) => w.folderId === folder.id).length;
                    return (
                      <Link
                        key={folder.id}
                        to={
                          folder.projectId
                            ? `/hub?view=hilos&project=${encodeURIComponent(folder.projectId)}`
                            : '/hub?view=hilos'
                        }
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
                  {UNIFIED_VIEW_ITEMS.filter((v) => !state.hiddenViews.includes(v.id)).map((v) => (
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
                <button
                  type="button"
                  onClick={() => {
                    lienzoRef.current?.flushAll();
                    navigate(
                      effectiveProjectId
                        ? `/hub?view=entramado&project=${encodeURIComponent(effectiveProjectId)}`
                        : '/hub?view=entramado'
                    );
                  }}
                  title={t('space.openEntramado')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-[12px] font-bold whitespace-nowrap bg-[#2a9d8f] text-white shadow-[0_4px_14px_rgba(42,157,143,0.36)] hover:bg-[#23867a] ring-2 ring-[#2a9d8f]/30 transition-all shrink-0"
                >
                  <Icon name="hub" className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>{t('hub.tab.entramado')}</span>
                </button>
              </div>
              <div className="shrink-0 hidden sm:flex items-center gap-1.5 p-1 rounded-full bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.14)]">
                <select
                  value={weave.folderId ?? ''}
                  onChange={(e) => updateWeave(weave.id, { folderId: e.target.value || null })}
                  className="h-7 px-2.5 rounded-full bg-transparent text-[12px] font-medium outline-none max-w-[130px] truncate"
                >
                  <option value="">{t('space.unfiled')}</option>
                  {effectiveProjectId ? (
                    <>
                      <optgroup label={tp('proj.scope.thisProjectGroup')}>
                        {state.folders
                          .filter((f) => f.projectId === effectiveProjectId)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </optgroup>
                      {state.folders.some((f) => f.projectId !== effectiveProjectId) && (
                        <optgroup label={tp('proj.scope.otherProjectsGroup')}>
                          {state.folders
                            .filter((f) => f.projectId !== effectiveProjectId)
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                        </optgroup>
                      )}
                    </>
                  ) : (
                    state.folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))
                  )}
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
              {(() => {
                const LienzoWorkspaceComp = LazyLienzoWorkspace.getComponent(lienzoRetryNonce);
                return (
                  <ErrorBoundary
                    scope="section"
                    sectionTitle="Lienzo"
                    resetKeys={[weave.id, mode]}
                    onRetry={() => setLienzoRetryNonce((n) => n + 1)}
                    onGoHub={() => navigate('/hub')}
                  >
                    <Suspense
                      fallback={
                        <div className="h-full w-full canvas-grid-dots flex items-center justify-center text-sm font-medium text-muted-foreground">
                          Cargando Lienzo...
                        </div>
                      }
                    >
                      <LienzoWorkspaceComp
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
                        projects={projects}
                        cardLabels={activeCardLabels}
                        globalCardLabels={state.cardLabels}
                        deckPanels={state.deckPanels}
                        onUpdateCard={handleUpdateCardFromLienzo}
                        onApplyNudoActions={handleApplyNudoActions}
                        onOpenFullView={(v) => switchMode('vistas', v)}
                        onNavigateToHilo={navigateToHilo}
                        onRestoreHilo={(targetId) => trashWeave(targetId, false)}
                        onPromoteToCard={handlePromoteToCard}
                        onSaveToPocket={handleSaveLienzoObjectToPocket}
                        onInsertHybridIntoHilo={handleInsertHybridIntoHilo}
                      />
                    </Suspense>
                  </ErrorBoundary>
                );
              })()}
            </div>
          </>
        ) : (
        <div className="flex-1 min-h-0 relative">
          <ErrorBoundary
            scope="section"
            sectionTitle="Vistas del Hilo"
            resetKeys={[weave.id, weave.lastView]}
            onGoHub={() => navigate('/hub')}
          >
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
            onViewChange={(nextView) => {
              if (nextView !== 'mindmap') setCommentPinMode(false);
              setHiloUiPrefs(weave.id, { lastView: nextView });
            }}
            moreViewsIds={[]}
            lienzoButtonSlot={lienzoTriggerButton}
            cardLabels={activeCardLabels}
            onCardLabelsChange={handleCardLabelsChange}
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
            comments={hiloComments}
            commentPinMode={commentPinMode}
            activeCommentId={activeCommentId}
            highlightedCardId={highlightedCardId}
            focusPinRequest={focusPinRequest}
            onCommentsChange={(updater) => updateHiloComments(weave.id, updater)}
            onSelectComment={setActiveCommentId}
            onOpenCardComments={handleOpenCardComments}
            onCancelCommentPinMode={() => setCommentPinMode(false)}
            onChange={(nodes, edges, strokes, lastView) =>
              commitVistasChange(nodes, edges, strokes, lastView)
            }
            topLeftSlot={topLeftControls}
            leftToolbarSlot={vistasLeftTools}
            topRightSlot={
              <div className="relative flex items-center gap-1.5 p-1 rounded-full bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.14)]">
                <select
                  value={weave.folderId ?? ''}
                  onChange={(e) => updateWeave(weave.id, { folderId: e.target.value || null })}
                  className="h-7 px-2.5 rounded-full bg-transparent text-[12px] font-medium outline-none max-w-[130px] truncate"
                >
                  <option value="">{t('space.unfiled')}</option>
                  {effectiveProjectId ? (
                    <>
                      <optgroup label={tp('proj.scope.thisProjectGroup')}>
                        {state.folders
                          .filter((f) => f.projectId === effectiveProjectId)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </optgroup>
                      {state.folders.some((f) => f.projectId !== effectiveProjectId) && (
                        <optgroup label={tp('proj.scope.otherProjectsGroup')}>
                          {state.folders
                            .filter((f) => f.projectId !== effectiveProjectId)
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                        </optgroup>
                      )}
                    </>
                  ) : (
                    state.folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))
                  )}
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
                      const parsed = parseHiloImportFile(file.name, text);

                      if (parsed.kind === 'error' || parsed.kind === 'full-backup-redirect') {
                        showToast(parsed.message);
                        return;
                      }

                      if (parsed.kind === 'lienzo-only') {
                        const cmds: LienzoCommand[] = [];
                        if (parsed.lienzo.objects.length > 0) {
                          cmds.push({ type: 'addObjects', objects: parsed.lienzo.objects });
                        }
                        for (const connector of parsed.lienzo.connectors) {
                          cmds.push({ type: 'addConnector', connector });
                        }
                        for (const comment of parsed.lienzo.comments) {
                          cmds.push({ type: 'addComment', comment });
                        }
                        if (cmds.length > 0) {
                          applyLienzoCommand(
                            weave.id,
                            cmds.length === 1 ? cmds[0] : { type: 'batch', commands: cmds }
                          );
                          showToast(parsed.fidelityNotice);
                        } else {
                          showToast('El tablero importado no contiene objetos para agregar al Lienzo.');
                        }
                        return;
                      }

                      // Opción A (aditiva): sumar tarjetas + conexiones + comentarios en zona libre sin pisar existentes
                      const { dx, dy } = computeImportFreeSpaceOffset(weave.nodes, parsed.nodes);
                      const positionedNodes = positionImportedNodesInFreeSpace(
                        weave.nodes,
                        parsed.nodes
                      );
                      if (positionedNodes.length > 0 || parsed.edges.length > 0) {
                        commitVistasChange(
                          [...weave.nodes, ...positionedNodes],
                          [...weave.edges, ...parsed.edges],
                          parsed.strokes && parsed.strokes.length > 0
                            ? [...weave.strokes, ...parsed.strokes]
                            : weave.strokes,
                          weave.lastView
                        );
                      }
                      if (parsed.comments && parsed.comments.length > 0) {
                        const shifted = shiftImportedComments(parsed.comments, dx, dy);
                        updateHiloComments(weave.id, (prev) => [...prev, ...shifted]);
                      }
                      if (parsed.cardLabels && parsed.cardLabels.length > 0) {
                        setHiloCardLabels(weave.id, (prev) =>
                          mergeHiloCardLabels(prev, parsed.cardLabels!)
                        );
                      }
                      if (
                        parsed.lienzo &&
                        (parsed.lienzo.objects.length > 0 ||
                          parsed.lienzo.connectors.length > 0 ||
                          parsed.lienzo.comments.length > 0)
                      ) {
                        const cmds: LienzoCommand[] = [];
                        if (parsed.lienzo.objects.length > 0) {
                          cmds.push({ type: 'addObjects', objects: parsed.lienzo.objects });
                        }
                        for (const connector of parsed.lienzo.connectors) {
                          cmds.push({ type: 'addConnector', connector });
                        }
                        for (const comment of parsed.lienzo.comments) {
                          cmds.push({ type: 'addComment', comment });
                        }
                        if (cmds.length > 0) {
                          applyLienzoCommand(
                            weave.id,
                            cmds.length === 1 ? cmds[0] : { type: 'batch', commands: cmds }
                          );
                        }
                      }
                      showToast(parsed.fidelityNotice);
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                    setActionsMenuOpen(false);
                  }}
                />

                {actionsMenuOpen && (
                  <div
                    data-menu-root
                    className="absolute right-0 top-10 z-50 w-52 rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl py-1.5 text-[12px] text-foreground"
                  >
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
                            const slug = slugifyFilename(weave.title, 'hilo');
                            const dl = (name: string, body: string, mime = 'text/plain;charset=utf-8') => {
                              downloadTextFile(name, body, mime);
                              setExportSubOpen(false);
                              setActionsMenuOpen(false);
                            };

                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    dl(
                                      `${slug}-hilo.json`,
                                      exportHiloCompleteJson(weave),
                                      'application/json;charset=utf-8'
                                    )
                                  }
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left font-semibold text-[#1d6e64]"
                                >
                                  <Icon name="download" className="w-4 h-4 text-[#2a9d8f]" />
                                  <span>{t('space.exportFullHilo')}</span>
                                </button>
                                <div className="my-1 border-t border-border/60" />
                                <button
                                  type="button"
                                  onClick={() =>
                                    dl(`${slug}.md`, exportHiloToMarkdown(weave), 'text/markdown;charset=utf-8')
                                  }
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="description" className="w-4 h-4 text-muted-foreground" />
                                  <span>Markdown (.md)</span>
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
                                  <span>Imprimir / PDF (.pdf)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    dl(`${slug}.csv`, exportHiloToCsv(weave), 'text/csv;charset=utf-8')
                                  }
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="table_chart" className="w-4 h-4 text-muted-foreground" />
                                  <span>Hoja de cálculo (.csv)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    dl(`${slug}.ics`, exportHiloToIcs(weave), 'text/calendar;charset=utf-8')
                                  }
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="calendar_month" className="w-4 h-4 text-muted-foreground" />
                                  <span>{t('export.calendarIcs')}</span>
                                </button>

                                <div className="my-1 border-t border-border/60" />

                                <button
                                  type="button"
                                  onClick={() => {
                                    const { svg, width, height } = exportHiloToSvg(weave);
                                    exportSvgStringToPng(svg, `${slug}.png`, width, height);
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
                                    const { svg } = exportHiloToSvg(weave);
                                    dl(`${slug}.svg`, svg, 'image/svg+xml;charset=utf-8');
                                  }}
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="draw" className="w-4 h-4 text-muted-foreground" />
                                  <span>Gráfico vectorial (.svg)</span>
                                </button>

                                <div className="my-1 border-t border-border/60" />

                                <button
                                  type="button"
                                  onClick={() =>
                                    dl(`${slug}.opml`, exportHiloToOpml(weave), 'text/xml;charset=utf-8')
                                  }
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="account_tree" className="w-4 h-4 text-muted-foreground" />
                                  <span>Esquema (.opml)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    dl(`${slug}-mapa.mmd`, exportHiloToMermaidMindmap(weave))
                                  }
                                  className="w-full px-3.5 py-1.5 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                                >
                                  <Icon name="hub" className="w-4 h-4 text-muted-foreground" />
                                  <span>Mapa Mermaid (.mmd)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    dl(`${slug}-flujo.mmd`, exportHiloToMermaidFlowchart(weave))
                                  }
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
          </ErrorBoundary>
          {(weave.lastView ?? 'mindmap') !== 'mindmap' && (
            <div className="fixed md:absolute left-3 bottom-4 z-30 flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.16)]">
              {vistasLeftTools}
            </div>
          )}
          {commentsDrawerOpen && (
            <CommentsDrawer
              style={{
                position: 'absolute',
                top: 64,
                right: 14,
                zIndex: 45,
                maxHeight: 'calc(100% - 80px)',
              }}
              pins={hiloCommentPins}
              activeCommentId={activeCommentId}
              pinMode={commentPinMode}
              canPlacePin={(weave.lastView ?? 'mindmap') === 'mindmap'}
              quickAnchorLabel={quickAnchorCard?.title ?? null}
              onClearQuickAnchor={() => setQuickAnchorCard(null)}
              onTogglePinMode={() => setCommentPinMode((v) => !v)}
              onClose={() => {
                setCommentsDrawerOpen(false);
                setCommentPinMode(false);
              }}
              onCreateComment={handleCreateHiloCommentFromDrawer}
              onFocusComment={handleFocusHiloComment}
              onEditComment={(commentId, text) =>
                updateHiloComments(weave.id, (prev) => editCommentInList(prev, commentId, text))
              }
              onToggleResolve={(commentId) =>
                updateHiloComments(weave.id, (prev) =>
                  toggleResolveCommentInList(prev, commentId)
                )
              }
              onDeleteComment={(commentId) => {
                updateHiloComments(weave.id, (prev) => removeCommentInList(prev, commentId));
                if (activeCommentId === commentId) setActiveCommentId(null);
              }}
              onAddReply={(commentId, text) =>
                updateHiloComments(weave.id, (prev) => addReplyInList(prev, commentId, text))
              }
              onDeleteReply={(commentId, replyId) =>
                updateHiloComments(weave.id, (prev) => removeReplyInList(prev, commentId, replyId))
              }
            />
          )}
        </div>
        )}
      </div>

      {importToast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] rounded-full bg-[#2f2419] text-[#fffaf2] px-4 py-2 text-[12px] font-semibold shadow-xl flex items-center gap-3"
        >
          <span>{importToast}</span>
          <button
            type="button"
            onClick={() => setImportToast(null)}
            className="text-[#f4e8d0]/80 hover:text-white text-[11px] font-bold cursor-pointer"
          >
            {t('common.close')}
          </button>
        </div>
      )}
    </div>
    </WebQuickPreviewProvider>
  );
}

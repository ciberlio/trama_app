import React, {
  Suspense,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  BarChart3,
  BoxSelect,
  Calendar,
  ChevronDown,
  ChevronRight,
  Code2,
  Crosshair,
  Database,
  Download,
  Eraser,
  Eye,
  FileCode,
  FileText,
  Frame,
  GanttChart,
  GitBranch,
  Globe,
  Grid2x2,
  Grip,
  Hand,
  History,
  Image as ImageIcon,
  Kanban,
  Layers,
  LayoutGrid,
  Link2,
  Maximize2,
  MessageSquare,
  Minus,
  MousePointer,
  Network,
  Pencil,
  Play,
  Plus,
  Redo2,
  Rows3,
  Share2,
  Sigma,
  Square,
  StickyNote,
  Table,
  Type,
  Undo2,
  Users,
  Video,
  Workflow,
  X,
} from 'lucide-react';
import { invertLienzoCommand, type HybridTemplateInsertPayload } from '../../data/workspaceOps';
import type {
  CardLabelDef,
  DeckPanelItem,
  NodeStatus,
  ViewLens,
  WeaveCardNode,
  WeaveFolder,
  WeaveProject,
  WeaveSpace,
} from '../../data/store';
import { getLienzoTypeLabel, t } from '../../i18n/es';
import { tam } from '../../i18n/advancedMapEs';
import { tm } from '../../i18n/lienzoMultiEs';
import { tn } from '../../i18n/nudosEs';
import type {
  CommentAnchorTarget,
  FocusSpace,
  FocusSpaceMode,
  HiloLienzoState,
  LienzoCommand,
  LienzoConnector,
  LienzoObject,
  LienzoObjectType,
  LienzoViewport,
  WorkspaceComment,
} from '../../types/lienzo';
import type { ResolvedNudoAction } from '../../types/nudos';
import { cloneNudoConfig, newId, remapIds } from '../../utils/ids';
import {
  classifyNudoConnection,
  createDefaultNudoConfig,
  evaluateLienzoNudos,
} from '../../utils/nudoEngine';
import type { QuickNudoTargetType } from './nudos/NudoPropertiesSection';
import { resolveDeckSubViews } from '../../utils/liveMiniViews';
import { isEditableTarget, useOutsideMenuDismiss } from '../../hooks/useWorkspaceShortcuts';
import { remapDarkColorOr, remapLienzoObjectColors } from '../../utils/paletteRemap';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import {
  computeCenterViewportForPoint,
  countOpenComments,
  createWorkspaceComment,
  resolveCommentPins,
  type CommentAnchorRect,
  type ResolvedCommentPin,
} from '../../utils/commentsOps';
import { ErrorBoundary } from '../ErrorBoundary';
import { CommentPinLayer, type PendingCommentPin } from '../comments/CommentPinLayer';
import { CommentsDrawer } from '../comments/CommentsDrawer';
import { ConnectorEditorPopover } from '../connectors/ConnectorEditorPopover';
import { ConnectorSvgLayer, type RenderableConnector } from '../connectors/ConnectorSvgLayer';
import { CanvasObjectView } from './CanvasObjectView';
import { type FlushFn, FlushRegistryProvider } from './flushRegistry';
import { LienzoMinimap } from './LienzoMinimap';
import { LiveHiloViewWidget } from './LiveHiloViewWidget';
import { MultiSelectionPanel } from './MultiSelectionPanel';
import { DEFAULT_PROCESS_EDGES, DEFAULT_PROCESS_NODES } from './ProcessChartWidget';
import { PropertiesPanel } from './PropertiesPanel';
import {
  buildAlignObjectsCommand,
  buildBatchPatchCommand,
  buildDeleteGroupCommand,
  buildDistributeObjectsCommand,
  buildDuplicateGroupCommand,
  collectMovableGroupIds,
  getContainedUnblockedSnapshot,
  getSelectionBounds,
  isLienzoContainerType,
  normalizeMarqueeRect,
  selectObjectsInMarquee,
  type AlignAxis,
  type DistributeAxis,
  type MarqueeRect,
} from '../../utils/lienzoSelection';
import { pickFallbackHiloInScope } from '../../utils/projectScope';
import {
  buildConvertToAdvancedMapCommand,
  buildSyncAdvancedMapCommand,
  collectAdvancedMapSourceData,
} from '../../utils/advancedMapBuilder';
import {
  WEB_DEFAULT_EXPANDED_HEIGHT,
  WEB_DEFAULT_EXPANDED_WIDTH,
  projectWebpageObjectBounds,
  resolveWebEmbed,
} from '../../utils/webEmbedResolver';
import { AdvancedMapConfirmModal } from './AdvancedMapConfirmModal';

const LazyPlantillasGallery = lazyWithRetry(() => import('../PlantillasGallery'));
const LazyWebFocusModal = lazyWithRetry(() => import('../web/WebFocusModal'));

export interface PromoteToCardResult {
  cardId: string;
  promotedObject: LienzoObject;
  revert: () => void;
}

export interface LienzoWorkspaceHandle {
  getViewportCenter: () => { x: number; y: number };
  flushAll: () => void;
  clearHistory: () => void;
  dispatchCommand: (command: LienzoCommand, recordHistory?: boolean) => void;
  selectObject: (id: string | null) => void;
  showToast: (
    msg: string,
    action?: { label: string; onAction: () => void },
    durationMs?: number
  ) => void;
}

export interface LienzoWorkspaceProps {
  hiloId: string;
  title: string;
  lienzo: HiloLienzoState;
  onCommand: (command: LienzoCommand) => void;
  onViewportCommit?: (viewport: LienzoViewport) => void;
  onTitleChange?: (title: string) => void;
  onRegisterBeforeFlush?: (hook: () => void) => () => void;
  onOpenTemplatesModal?: () => void;
  onNavigateBack?: () => void;
  backLabel?: string;
  topCenterSlot?: React.ReactNode;
  renderLiveBlock?: (obj: LienzoObject) => React.ReactNode;
  // Etapa 3a live sync props
  hilo?: WeaveSpace;
  allWeaves?: WeaveSpace[];
  folders?: WeaveFolder[];
  projects?: WeaveProject[];
  cardLabels?: CardLabelDef[];
  deckPanels?: DeckPanelItem[];
  onUpdateCard?: (hiloId: string, cardId: string, patch: Partial<WeaveCardNode>) => void;
  onOpenFullView?: (view: ViewLens) => void;
  onNavigateToHilo?: (hiloId: string, targetView?: ViewLens) => void;
  onRestoreHilo?: (hiloId: string) => void;
  onPromoteToCard?: (obj: LienzoObject) => PromoteToCardResult | null;
  // Etapa 3b universal Bolsillo
  onSaveToPocket?: (obj: LienzoObject) => void;
  // Punto 1 (R2-M4): Inserción Opción B Modo 2 (híbrida atómica en el Hilo actual)
  onInsertHybridIntoHilo?: (
    payload: HybridTemplateInsertPayload,
    templateTitle: string
  ) => void;
  // Punto 3 (Nudos): etiquetas globales de respaldo (R3-M3) y aplicación atómica de reglas
  globalCardLabels?: CardLabelDef[];
  onApplyNudoActions?: (actions: ResolvedNudoAction[]) => void;
}

type ToolMode = 'select' | 'pan' | 'draw' | 'erase' | 'connect' | 'nudo' | 'comment';

function isContainerType(type: LienzoObjectType): boolean {
  return isLienzoContainerType(type);
}

function getContainedSnapshot(container: LienzoObject, all: LienzoObject[]) {
  return getContainedUnblockedSnapshot(container, all);
}

function getSpaceModeLabel(mode: FocusSpaceMode): string {
  if (mode === 'guided') return t('lienzo.spaces.mode.guided');
  if (mode === 'assigned') return t('lienzo.spaces.mode.assigned');
  return t('lienzo.spaces.mode.off');
}

function describeCommand(cmd: LienzoCommand): string {
  switch (cmd.type) {
    case 'addObjects':
      return t('lienzo.cmd.addObjects', { count: cmd.objects.length });
    case 'removeObjects':
      return t('lienzo.cmd.removeObjects', { count: cmd.objects.length });
    case 'moveObjects':
      return t('lienzo.cmd.moveObjects', { count: cmd.ids.length });
    case 'patchObject':
      return t('lienzo.cmd.patchObject');
    case 'reorderObject':
      return t('lienzo.cmd.reorderObject');
    case 'addConnector':
      return cmd.connector.kind === 'nudo' ? tn('nudo.cmd.add') : t('lienzo.cmd.addConnector');
    case 'removeConnector':
      return cmd.connector.kind === 'nudo' ? tn('nudo.cmd.remove') : t('lienzo.cmd.removeConnector');
    case 'patchConnector':
      return cmd.after.kind === 'nudo' || cmd.after.nudo !== undefined
        ? tn('nudo.cmd.patch')
        : t('lienzo.cmd.patchConnector');
    case 'addComment':
      return t('lienzo.cmd.addComment');
    case 'removeComment':
      return t('lienzo.cmd.removeComment');
    case 'patchComment':
      return t('lienzo.cmd.patchComment');
    case 'addSpace':
      return t('lienzo.cmd.addSpace');
    case 'removeSpace':
      return t('lienzo.cmd.removeSpace');
    case 'patchSpace':
      return t('lienzo.cmd.patchSpace');
    case 'setSpaceMode':
      return t('lienzo.cmd.setSpaceMode', { mode: getSpaceModeLabel(cmd.after) });
    case 'batch':
      return cmd.label || t('lienzo.cmd.batch', { count: cmd.commands.length });
  }
}

export const LienzoWorkspace = forwardRef<LienzoWorkspaceHandle, LienzoWorkspaceProps>(
  function LienzoWorkspace(
    {
      hiloId,
      title,
      lienzo,
      onCommand,
      onViewportCommit,
      onTitleChange,
      onRegisterBeforeFlush,
      onOpenTemplatesModal,
      onNavigateBack,
      backLabel = 'TRAMA',
      topCenterSlot,
      renderLiveBlock,
      hilo,
      allWeaves,
      folders,
      projects,
      cardLabels,
      deckPanels,
      onUpdateCard,
      onOpenFullView,
      onNavigateToHilo,
      onRestoreHilo,
      onPromoteToCard,
      onSaveToPocket,
      onInsertHybridIntoHilo,
      globalCardLabels,
      onApplyNudoActions,
    },
    ref
  ) {
    // Transient local state (never persisted on pointermove)
    const [viewport, setViewport] = useState<LienzoViewport>(() => ({ ...lienzo.viewport }));
    const viewportRef = useRef<LienzoViewport>(viewport);
    viewportRef.current = viewport;

    const lienzoRef = useRef<HiloLienzoState>(lienzo);
    lienzoRef.current = lienzo;
    const projectedBaseObjectsRef = useRef<LienzoObject[]>(lienzo.objects);

    const [dragOffset, setDragOffset] = useState<{ ids: Set<string>; dx: number; dy: number } | null>(null);
    const [resizeMap, setResizeMap] = useState<
      Record<string, { x: number; y: number; width: number; height: number }> | null
    >(null);
    const [spaceTransient, setSpaceTransient] = useState<{
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
    } | null>(null);
    const [drawingStroke, setDrawingStroke] = useState<LienzoObject | null>(null);
    const drawingStrokeRef = useRef<LienzoObject | null>(null);
    drawingStrokeRef.current = drawingStroke;

    // Bloque I — Estado efímero local de Tarjetas Web (siempre colapsadas al montar el Hilo, 0 RAM)
    const [expandedWebIds, setExpandedWebIds] = useState<Set<string>>(() => new Set());
    const expandedWebIdsRef = useRef<Set<string>>(expandedWebIds);
    expandedWebIdsRef.current = expandedWebIds;

    const [editingWebUrlIds, setEditingWebUrlIds] = useState<Set<string>>(() => new Set());
    const [focusedWebpageId, setFocusedWebpageId] = useState<string | null>(null);
    const [pendingAdvancedMapObjId, setPendingAdvancedMapObjId] = useState<string | null>(null);

    const handleToggleWebExpand = useCallback((id: string, nextExpanded: boolean) => {
      setExpandedWebIds((prev) => {
        const target = lienzoRef.current.objects.find((o) => o.id === id);
        if (nextExpanded && target?.webBookmarkOnly) {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          expandedWebIdsRef.current = next;
          return next;
        }
        const has = prev.has(id);
        if (nextExpanded === has) return prev;
        const next = new Set(prev);
        if (nextExpanded) next.add(id);
        else next.delete(id);
        expandedWebIdsRef.current = next;
        return next;
      });
    }, []);

    const handleEditingWebUrlChange = useCallback((id: string, editing: boolean) => {
      setEditingWebUrlIds((prev) => {
        const has = prev.has(id);
        if (editing === has) return prev;
        const next = new Set(prev);
        if (editing) next.add(id);
        else next.delete(id);
        return next;
      });
    }, []);

    // Invertible Undo/Redo stacks (H1 — StrictMode-safe, free layer only)
    const [undoStack, setUndoStack] = useState<LienzoCommand[]>([]);
    const [redoStack, setRedoStack] = useState<LienzoCommand[]>([]);
    const undoStackRef = useRef<LienzoCommand[]>([]);
    const redoStackRef = useRef<LienzoCommand[]>([]);

    // UI state (Ola 3: multiselección por ventana)
    const [tool, setTool] = useState<ToolMode>('select');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
    const [isSpacePan, setIsSpacePan] = useState(false);
    const spacePanRef = useRef(false);
    const selectedIdsRef = useRef<string[]>(selectedIds);
    selectedIdsRef.current = selectedIds;
    const setSingleSelectedId = useCallback((id: string | null) => {
      setSelectedIds(id ? [id] : []);
    }, []);
    const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
    const [connectorPopupPos, setConnectorPopupPos] = useState<{ x: number; y: number } | null>(null);
    const [connectFromId, setConnectFromId] = useState<string | null>(null);
    const [readOnly, setReadOnly] = useState(false);
    const [focusMode, setFocusMode] = useState(false);
    const [dimNudoCables, setDimNudoCables] = useState(false);
    const [sidebarTab, setSidebarTab] = useState<'basic' | 'advanced'>('advanced');
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({
      liveBlocks: true,
      nudos: true,
      insert: true,
      frames: false,
      diagrams: false,
      charts: false,
      planning: true,
      embeds: false,
      present: false,
      templates: false,
      io: false,
    });
    const [presentIdx, setPresentIdx] = useState<number | null>(null);
    const [showOverview, setShowOverview] = useState(true);
    const [activeDrawer, setActiveDrawer] = useState<'comments' | 'history' | null>(null);
    const [spacesOpen, setSpacesOpen] = useState(false);
    const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
    const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
    const [pendingCommentPin, setPendingCommentPin] = useState<PendingCommentPin | null>(null);
    const [toast, setToast] = useState<{
      message: string;
      actionLabel?: string;
      onAction?: () => void;
    } | null>(null);
    const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
    const [templatesRetryNonce, setTemplatesRetryNonce] = useState(0);
    const [isPanning, setIsPanning] = useState(false);
    const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
      width: 960,
      height: 600,
    });

    const canvasRef = useRef<HTMLDivElement>(null);
    const wheelCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const flushersRef = useRef<Set<FlushFn>>(new Set());

    const dragState = useRef<{
      kind: 'pan' | 'obj' | 'obj-resize' | 'draw' | 'space-move' | 'space-resize' | 'marquee';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW?: number;
      origH?: number;
      objId?: string;
      moveIds?: string[];
      spaceId?: string;
      lastDx?: number;
      lastDy?: number;
      lastResizeMap?: Record<string, { x: number; y: number; width: number; height: number }>;
      lastSpaceRect?: { id: string; x: number; y: number; width: number; height: number };
      contained?: {
        id: string;
        origX: number;
        origY: number;
        origW: number;
        origH: number;
        preserveSize?: boolean;
      }[];
      // Marquee transient state (O3-A2 / R2-O3-1)
      pointerId?: number;
      startWorldX?: number;
      startWorldY?: number;
      additive?: boolean;
      baseSelection?: string[];
      fallbackClickObjectId?: string;
      marqueeActive?: boolean;
      lastMarqueeRect?: MarqueeRect;
    } | null>(null);

    // Saneamiento reactivo si Undo/Redo o cambios externos eliminan objetos seleccionados o activan webBookmarkOnly
    useEffect(() => {
      const existingById = new Map(lienzo.objects.map((o) => [o.id, o]));
      setSelectedIds((prev) => {
        if (prev.length === 0) return prev;
        const filtered = prev.filter((id) => existingById.has(id));
        return filtered.length === prev.length ? prev : filtered;
      });
      setExpandedWebIds((prev) => {
        if (prev.size === 0) return prev;
        let changed = false;
        const next = new Set<string>();
        for (const id of prev) {
          const o = existingById.get(id);
          if (o && o.type === 'webpage' && !o.webBookmarkOnly) {
            next.add(id);
          } else {
            changed = true;
          }
        }
        if (!changed) return prev;
        expandedWebIdsRef.current = next;
        return next;
      });
      setFocusedWebpageId((prev) => (prev && existingById.has(prev) ? prev : null));
      setPendingAdvancedMapObjId((prev) => (prev && existingById.has(prev) ? prev : null));
    }, [lienzo.objects]);

    // O3-M1.1 + C-3: Espacio + arrastre para panear en modo Seleccionar (sin capturar Shift+Espacio)
    useEffect(() => {
      const onSpaceDown = (e: KeyboardEvent) => {
        if (e.code !== 'Space' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
        const active = document.activeElement as HTMLElement | null;
        if (isEditableTarget(e.target) || isEditableTarget(active)) return;
        e.preventDefault();
        if (!spacePanRef.current) {
          spacePanRef.current = true;
          setIsSpacePan(true);
        }
      };
      const onSpaceUp = (e: KeyboardEvent) => {
        if (e.code !== 'Space') return;
        if (spacePanRef.current) {
          spacePanRef.current = false;
          setIsSpacePan(false);
        }
      };
      const onWindowBlur = () => {
        if (spacePanRef.current) {
          spacePanRef.current = false;
          setIsSpacePan(false);
        }
      };
      window.addEventListener('keydown', onSpaceDown);
      window.addEventListener('keyup', onSpaceUp);
      window.addEventListener('blur', onWindowBlur);
      return () => {
        window.removeEventListener('keydown', onSpaceDown);
        window.removeEventListener('keyup', onSpaceUp);
        window.removeEventListener('blur', onWindowBlur);
      };
    }, []);

    // Sync external viewport when not dragging
    useEffect(() => {
      if (dragState.current?.kind === 'pan') return;
      const vp = lienzo.viewport;
      if (
        vp.x !== viewportRef.current.x ||
        vp.y !== viewportRef.current.y ||
        vp.zoom !== viewportRef.current.zoom
      ) {
        setViewport({ ...vp });
      }
    }, [lienzo.viewport.x, lienzo.viewport.y, lienzo.viewport.zoom]);

    // Flush registry (H3)
    const flushAll = useCallback(() => {
      for (const fn of flushersRef.current) {
        try {
          fn();
        } catch {
          // Ignore individual flusher errors
        }
      }
    }, []);

    const flushRegistryValue = useMemo(
      () => ({
        register: (fn: FlushFn) => {
          flushersRef.current.add(fn);
          return () => {
            flushersRef.current.delete(fn);
          };
        },
      }),
      []
    );

    useEffect(() => {
      if (!onRegisterBeforeFlush) return;
      return onRegisterBeforeFlush(flushAll);
    }, [onRegisterBeforeFlush, flushAll]);

    useEffect(() => {
      const el = canvasRef.current;
      if (!el) return;
      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setCanvasSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
        }
      };
      updateSize();
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(updateSize);
        ro.observe(el);
        return () => ro.disconnect();
      }
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }, []);

    useEffect(() => {
      return () => {
        if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      };
    }, []);

    const getViewportCenter = useCallback(() => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const width = rect && rect.width > 0 ? rect.width : 960;
      const height = rect && rect.height > 0 ? rect.height : 600;
      const vp = viewportRef.current;
      return {
        x: Math.round((width / 2 - vp.x) / vp.zoom),
        y: Math.round((height / 2 - vp.y) / vp.zoom),
      };
    }, []);

    const clearHistory = useCallback(() => {
      undoStackRef.current = [];
      redoStackRef.current = [];
      setUndoStack([]);
      setRedoStack([]);
    }, []);

    const showToast = useCallback(
      (msg: string, action?: { label: string; onAction: () => void }, durationMs = 2400) => {
        setToast({
          message: msg,
          actionLabel: action?.label,
          onAction: action?.onAction,
        });
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), durationMs);
      },
      []
    );

    const handleSaveObjectToPocket = useCallback(
      (obj: LienzoObject) => {
        if (!onSaveToPocket) return;
        flushAll();
        const latest = lienzoRef.current.objects.find((o) => o.id === obj.id) ?? obj;
        onSaveToPocket(latest);
        showToast(t('pocket.savedToast'));
      },
      [onSaveToPocket, flushAll, showToast]
    );

    const handlePromoteObject = useCallback(
      (obj: LienzoObject) => {
        if (readOnly || !onPromoteToCard) return;
        flushAll();
        const latest = lienzoRef.current.objects.find((o) => o.id === obj.id) ?? obj;
        const result = onPromoteToCard(latest);
        if (!result) return;
        // Barrera de historial M7: limpia pila Undo del Lienzo para evitar divergencia entre capas
        clearHistory();
        setSingleSelectedId(result.promotedObject.id);
        showToast(
          t('lienzo.toast.promoted'),
          {
            label: t('lienzo.toast.revert'),
            onAction: () => {
              result.revert();
              clearHistory();
              setSingleSelectedId(latest.id);
              showToast(t('lienzo.toast.reverted'));
            },
          },
          8000
        );
      },
      [readOnly, onPromoteToCard, flushAll, clearHistory, showToast, setSingleSelectedId]
    );

    const commitViewport = useCallback(
      (nextVp: LienzoViewport) => {
        setViewport(nextVp);
        viewportRef.current = nextVp;
        onViewportCommit?.(nextVp);
      },
      [onViewportCommit]
    );

    const dispatchCommand = useCallback(
      (command: LienzoCommand, recordHistory = true) => {
        onCommand(command);
        if (recordHistory) {
          const nextUndo = [...undoStackRef.current.slice(-49), command];
          undoStackRef.current = nextUndo;
          redoStackRef.current = [];
          setUndoStack(nextUndo);
          setRedoStack([]);
        }
      },
      [onCommand]
    );

    // Bloque II — Conversión a Mapa Avanzado (1 solo Ctrl+Z) y sincronización aditiva
    const resolveMapSourceHilo = useCallback(
      (obj: LienzoObject): { hilo: WeaveSpace | null; reason?: 'missing' | 'trashed'; title?: string } => {
        if (!hilo) return { hilo: null, reason: 'missing' };
        if (!obj.sourceHiloId || obj.sourceHiloId === hilo.id) {
          return { hilo };
        }
        const found = (allWeaves ?? []).find((w) => w.id === obj.sourceHiloId);
        if (!found) return { hilo: null, reason: 'missing' };
        if (found.trashed) return { hilo: null, reason: 'trashed', title: found.title };
        return { hilo: found };
      },
      [hilo, allWeaves]
    );

    const executeConvertToAdvancedMap = useCallback(
      (
        mapObj: LienzoObject,
        filterOverride?: { filterLabels?: string[]; filterStatuses?: NodeStatus[] }
      ) => {
        if (readOnly || !hilo) return;
        flushAll();
        const latestObj = lienzoRef.current.objects.find((o) => o.id === mapObj.id) ?? mapObj;
        const resolved = resolveMapSourceHilo(latestObj);
        if (!resolved.hilo) {
          showToast(
            resolved.reason === 'trashed'
              ? tam('amap.toast.sourceTrashed', { title: resolved.title || '' })
              : tam('amap.toast.sourceMissing')
          );
          return;
        }
        const result = buildConvertToAdvancedMapCommand({
          mapObj: latestObj,
          currentHiloId: hilo.id,
          sourceHilo: resolved.hilo,
          lienzo: lienzoRef.current,
          filterLabels: filterOverride?.filterLabels,
          filterStatuses: filterOverride?.filterStatuses,
        });
        if (!result) {
          showToast(tam('amap.toast.emptySelection'));
          return;
        }
        dispatchCommand(result.command);
        setSingleSelectedId(result.frameId);
        setPendingAdvancedMapObjId(null);
        showToast(
          result.cardsCount === 1 && result.edgesCount === 0
            ? tam('amap.toast.convertedSingle')
            : tam('amap.toast.converted', {
                cards: result.cardsCount,
                edges: result.edgesCount,
              })
        );
      },
      [readOnly, hilo, flushAll, resolveMapSourceHilo, dispatchCommand, setSingleSelectedId, showToast]
    );

    const handleRequestConvertToAdvancedMap = useCallback(
      (mapObj: LienzoObject) => {
        if (readOnly || !hilo) return;
        const latestObj = lienzoRef.current.objects.find((o) => o.id === mapObj.id) ?? mapObj;
        const resolved = resolveMapSourceHilo(latestObj);
        if (!resolved.hilo) {
          showToast(
            resolved.reason === 'trashed'
              ? tam('amap.toast.sourceTrashed', { title: resolved.title || '' })
              : tam('amap.toast.sourceMissing')
          );
          return;
        }
        const sourceData = collectAdvancedMapSourceData(resolved.hilo, {
          originBlockId: latestObj.originBlockId,
          filterLabels: latestObj.filterLabels,
        });
        if (sourceData.cards.length === 0) {
          showToast(tam('amap.toast.emptySelection'));
          return;
        }
        const attachedNudosCount = lienzoRef.current.connectors.filter(
          (c) => c.kind === 'nudo' && (c.fromId === latestObj.id || c.toId === latestObj.id)
        ).length;
        if (sourceData.cards.length > 25 || attachedNudosCount > 0) {
          setPendingAdvancedMapObjId(latestObj.id);
          return;
        }
        executeConvertToAdvancedMap(latestObj);
      },
      [readOnly, hilo, resolveMapSourceHilo, executeConvertToAdvancedMap, showToast]
    );

    const handleSyncAdvancedMap = useCallback(
      (frameId: string) => {
        if (readOnly || !hilo) return;
        flushAll();
        const frameObj = lienzoRef.current.objects.find((o) => o.id === frameId);
        if (!frameObj || frameObj.type !== 'frame' || !frameObj.advancedMapFrame) return;
        const res = buildSyncAdvancedMapCommand({
          frameObj,
          currentHilo: hilo,
          allWeaves: allWeaves ?? [hilo],
          lienzo: lienzoRef.current,
          projectedObjects: projectedBaseObjectsRef.current,
        });
        if (res.status === 'unavailable') {
          showToast(tam('amap.toast.sourceMissing'));
          return;
        }
        if (res.status === 'trashed') {
          showToast(tam('amap.toast.sourceTrashed', { title: res.sourceHiloTitle }));
          return;
        }
        if (res.status === 'up-to-date') {
          showToast(tam('amap.toast.upToDate'));
          return;
        }
        dispatchCommand(res.command);
        if (res.addedCardsCount > 0 && res.addedEdgesCount > 0) {
          showToast(
            tam('amap.toast.synced', {
              cards: res.addedCardsCount,
              edges: res.addedEdgesCount,
            })
          );
        } else if (res.addedCardsCount > 0) {
          showToast(tam('amap.toast.syncedCardsOnly', { cards: res.addedCardsCount }));
        } else {
          showToast(tam('amap.toast.syncedEdgesOnly', { edges: res.addedEdgesCount }));
        }
      },
      [readOnly, hilo, allWeaves, flushAll, dispatchCommand, showToast]
    );

    const resolvedLiveBlockRenderer = useMemo(() => {
      if (renderLiveBlock) return renderLiveBlock;
      if (!hilo || !onUpdateCard) return undefined;
      return (obj: LienzoObject) => (
        <LiveHiloViewWidget
          obj={obj}
          hilo={hilo}
          allWeaves={allWeaves ?? [hilo]}
          folders={folders ?? []}
          cardLabels={cardLabels ?? []}
          deckPanels={deckPanels}
          readOnly={readOnly || Boolean(obj.locked)}
          onUpdateCard={onUpdateCard}
          onUpdateObject={(id, patch) => {
            const current = lienzoRef.current.objects.find((o) => o.id === id);
            if (!current) return;
            const before: Partial<LienzoObject> = {};
            let changed = false;
            for (const key of Object.keys(patch) as (keyof LienzoObject)[]) {
              if (current[key] !== patch[key]) {
                (before as Record<string, unknown>)[key] = current[key];
                changed = true;
              }
            }
            if (!changed) return;
            const cmd: LienzoCommand = { type: 'patchObject', id, before, after: patch };
            onCommand(cmd);
            const nextUndo = [...undoStackRef.current.slice(-49), cmd];
            undoStackRef.current = nextUndo;
            redoStackRef.current = [];
            setUndoStack(nextUndo);
            setRedoStack([]);
          }}
          onOpenFullView={(v) => onOpenFullView?.(v)}
          onNavigateToHilo={(targetId, targetView) => onNavigateToHilo?.(targetId, targetView)}
          onRestoreHilo={(targetId) => onRestoreHilo?.(targetId)}
          onConvertToAdvancedMap={readOnly ? undefined : handleRequestConvertToAdvancedMap}
        />
      );
    }, [
      renderLiveBlock,
      hilo,
      allWeaves,
      folders,
      projects,
      cardLabels,
      deckPanels,
      readOnly,
      onUpdateCard,
      onCommand,
      onOpenFullView,
      onNavigateToHilo,
      onRestoreHilo,
      handleRequestConvertToAdvancedMap,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        getViewportCenter,
        flushAll,
        clearHistory,
        dispatchCommand,
        selectObject: (id: string | null) => setSingleSelectedId(id),
        showToast,
      }),
      [getViewportCenter, flushAll, clearHistory, dispatchCommand, showToast, setSingleSelectedId]
    );

    const handleUndo = useCallback(() => {
      flushAll();
      const stack = undoStackRef.current;
      if (stack.length === 0) return;
      const last = stack[stack.length - 1];
      const nextUndo = stack.slice(0, -1);
      const nextRedo = [last, ...redoStackRef.current];
      undoStackRef.current = nextUndo;
      redoStackRef.current = nextRedo;
      setUndoStack(nextUndo);
      setRedoStack(nextRedo);
      onCommand(invertLienzoCommand(last));
    }, [flushAll, onCommand]);

    const handleRedo = useCallback(() => {
      flushAll();
      const stack = redoStackRef.current;
      if (stack.length === 0) return;
      const nextCmd = stack[0];
      const nextRedo = stack.slice(1);
      const nextUndo = [...undoStackRef.current, nextCmd];
      undoStackRef.current = nextUndo;
      redoStackRef.current = nextRedo;
      setUndoStack(nextUndo);
      setRedoStack(nextRedo);
      onCommand(nextCmd);
    }, [flushAll, onCommand]);

    const toggleSection = (key: string) => {
      setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const addObject = (type: LienzoObjectType, overrides?: Partial<LienzoObject>) => {
      if (readOnly) return;
      flushAll();
      const id = newId('obj');
      const center = getViewportCenter();

      const defaults: Partial<Record<LienzoObjectType, Partial<LienzoObject>>> = {
        sticky: { width: 200, height: 160, text: 'Nueva nota adhesiva', color: '#f6d57a' },
        text: { width: 200, height: 60, text: 'Texto de título' },
        richtext: {
          width: 380,
          height: 240,
          title: 'Texto enriquecido',
          text: '<h3>Texto enriquecido</h3><p>Da formato con <strong>negrita</strong>, <em>cursiva</em>, listas, encabezados y colores.</p>',
        },
        markdown: {
          width: 280,
          height: 180,
          title: 'Nota Markdown',
          text: '# Notas\n- Punto clave 1\n- Punto clave 2',
        },
        table: {
          width: 360,
          height: 190,
          title: 'Tabla',
          rows: [
            ['Nombre', 'Estado', 'Responsable'],
            ['Tarea A', 'Completado', 'Ana'],
            ['Tarea B', 'En progreso', 'Luis'],
          ],
        },
        'code-snippet': {
          width: 340,
          height: 190,
          title: 'Bloque de código',
          language: 'javascript',
          text: '// Escribe o pega código aquí\nexport const listo = true;',
        },
        shape: {
          width: 170,
          height: 84,
          text: 'Paso del proceso',
          shapeKind: 'rounded',
          color: '#f4e8d0',
          borderColor: '#3b7a9e',
          textColor: '#463f39',
        },
        frame: { width: 460, height: 300, title: 'Nuevo marco', color: '#2a9d8f' },
        swimlanes: {
          width: 520,
          height: 300,
          title: 'Carriles',
          rows: [['Carril 1 — Entrada', 'Carril 2 — Desarrollo', 'Carril 3 — Revisión']],
        },
        matrix: {
          width: 440,
          height: 300,
          title: 'Matriz 2×2',
          rows: [
            [
              'Alto impacto / Bajo esfuerzo',
              'Alto impacto / Alto esfuerzo',
              'Bajo impacto / Bajo esfuerzo',
              'Bajo impacto / Alto esfuerzo',
            ],
          ],
        },
        smartart: {
          width: 460,
          height: 150,
          title: 'Diagrama',
          rows: [['Descubrir', 'Diseñar', 'Construir', 'Lanzar']],
        },
        hierarchy: { width: 420, height: 230, title: 'Jerarquía y árboles' },
        fishbone: { width: 480, height: 240, title: 'Espina de pescado (Ishikawa)' },
        erd: {
          width: 320,
          height: 190,
          title: 'Entidad (ERD)',
          rows: [
            ['id', 'uuid', 'PK'],
            ['titulo', 'text', ''],
            ['hilo_id', 'uuid', 'FK'],
          ],
        },
        flowchart: {
          width: 480,
          height: 155,
          title: 'Diagrama de flujo',
          rows: [['Paso uno', 'Paso dos', 'Paso tres']],
        },
        process: {
          width: 580,
          height: 280,
          title: 'Proceso',
          processNodes: DEFAULT_PROCESS_NODES.map((n) => ({ ...n })),
          processEdges: DEFAULT_PROCESS_EDGES.map((e) => ({ ...e })),
        },
        sequence: {
          width: 400,
          height: 220,
          title: 'Secuencia',
          text: 'Cliente -> App: Abrir lienzo\nApp -> Almacén: Cargar JSON\nAlmacén -> App: Datos listos',
        },
        venn: {
          width: 360,
          height: 230,
          title: 'Diagrama de Venn',
          rows: [['Conjunto A', 'Intersección', 'Conjunto B']],
        },
        timeline: {
          width: 480,
          height: 190,
          title: 'Línea de tiempo',
          rows: [
            ['T1', 'Inicio'],
            ['T2', 'Beta'],
            ['T3', 'Lanzamiento'],
          ],
        },
        chart: {
          width: 380,
          height: 250,
          title: 'Gráfico de datos',
          chartKind: 'bar',
          chartData: [
            { label: 'T1', value: 45, value2: 20 },
            { label: 'T2', value: 72, value2: 32 },
            { label: 'T3', value: 90, value2: 40 },
            { label: 'T4', value: 64, value2: 28 },
          ],
        },
        image: { width: 300, height: 220, title: 'Imagen', url: '' },
        spreadsheet: {
          width: 380,
          height: 210,
          title: 'Hoja de cálculo',
          rows: [
            ['Elemento', 'Responsable', 'Valor'],
            ['Alfa', 'Ana', '120'],
            ['Beta', 'Luis', '240'],
          ],
        },
        calendar: { width: 420, height: 320, title: 'Calendario', calendarEvents: [] },
        gantt: {
          width: 520,
          height: 270,
          title: 'Gantt',
          ganttTasks: [
            { id: newId('gt'), name: 'Descubrimiento', start: 0, duration: 3, progress: 100, color: '#3b7a9e' },
            { id: newId('gt'), name: 'Diseño', start: 2, duration: 3, progress: 60, color: '#ee7c2b' },
            { id: newId('gt'), name: 'Desarrollo', start: 4, duration: 4, progress: 25, color: '#2a9d8f' },
          ],
        },
        kanban: {
          width: 560,
          height: 310,
          title: 'Kanban',
          kanbanColumns: [
            { id: newId('kc'), title: 'Por hacer', cards: [{ id: newId('kk'), text: 'Tarea 1' }] },
            { id: newId('kc'), title: 'En curso', cards: [{ id: newId('kk'), text: 'Tarea 2' }] },
            { id: newId('kc'), title: 'Completado', cards: [] },
          ],
        },
        hub: {
          width: 560,
          height: 300,
          title: 'Base multi-vista',
          hubView: 'table',
          hubRecords: [
            { id: newId('hr'), name: 'Registro 1', status: 'In progress', owner: 'Local', priority: 'High' },
            { id: newId('hr'), name: 'Registro 2', status: 'Done', owner: 'Ana', priority: 'Medium' },
          ],
        },
        equation: {
          width: 360,
          height: 260,
          title: 'Ecuación y gráfica',
          equationMode: 'graph',
          text: 'sin(x) * 3',
        },
        video: { width: 420, height: 280, title: 'Video', url: '' },
        webpage: {
          width: WEB_DEFAULT_EXPANDED_WIDTH,
          height: WEB_DEFAULT_EXPANDED_HEIGHT,
          title: 'Página web',
          url: '',
        },
        html: {
          width: 520,
          height: 300,
          title: 'Bloque HTML',
          text: '<style>\n  body { font-family: "Lexend", system-ui, sans-serif; padding: 12px; background: #fffaf2; color: #463f39; margin: 0; }\n  .card { padding: 12px; border-radius: 8px; background: #f4e8d0; border: 1px solid #ee7c2b; }\n</style>\n<div class="card">\n  <h3 style="margin:0 0 6px">Bloque HTML en vivo</h3>\n  <p style="margin:0;font-size:13px;color:#756357">Edita el código HTML/CSS para actualizar en tiempo real.</p>\n</div>',
        },
        pdf: { width: 440, height: 340, title: 'Documento PDF', url: '' },
        drawing: { width: 10, height: 10, points: [], color: '#ee7c2b' },
        'hilo-view': { width: 440, height: 280, title: 'Vista viva del Hilo', viewKind: 'table', sourceHiloId: hiloId },
        'hilo-card': { width: 260, height: 160, title: 'Tarjeta viva', sourceHiloId: hiloId },
        'hilo-ref': { width: 260, height: 140, title: 'Referencia a Hilo', targetHiloId: hiloId },
        'nudo-table': {
          width: 520,
          height: 300,
          title: tn('nudo.add.table'),
          nudoTableConfig: { showSourceColumn: true },
        },
        'nudo-rollup': {
          width: 400,
          height: 280,
          title: tn('nudo.add.rollup'),
          nudoRollupConfig: {
            autoGroupCurrency: true,
            metrics: [
              { id: newId('nm'), key: 'total', label: 'Total registros', kind: 'aggregate', op: 'count', format: 'integer' },
            ],
          },
        },
        'nudo-alerts': {
          width: 390,
          height: 270,
          title: tn('nudo.add.alerts'),
          nudoAlertsConfig: {
            rules: [
              { id: newId('na'), label: 'Vencidos', kind: 'overdue', severity: 'critical' },
              { id: newId('na'), label: 'Próximos 7 días', kind: 'due-soon', daysAhead: 7, severity: 'warning' },
            ],
          },
        },
      };

      const def = defaults[type] || {};
      const width = overrides?.width ?? def.width ?? 220;
      const height = overrides?.height ?? def.height ?? 150;

      const obj = remapLienzoObjectColors({
        id,
        type,
        x: Math.round(center.x - width / 2),
        y: Math.round(center.y - height / 2),
        width,
        height,
        ...def,
        ...overrides,
      });

      dispatchCommand({ type: 'addObjects', objects: [obj] });
      setSingleSelectedId(id);
      setTool('select');
    };

    const handleUpdateObject = useCallback(
      (id: string, patch: Partial<LienzoObject>) => {
        const current = lienzoRef.current.objects.find((o) => o.id === id);
        if (!current) return;
        const before: Partial<LienzoObject> = {};
        let changed = false;
        for (const key of Object.keys(patch) as (keyof LienzoObject)[]) {
          if (current[key] !== patch[key]) {
            (before as Record<string, unknown>)[key] = current[key];
            changed = true;
          }
        }
        if (!changed) return;
        dispatchCommand({ type: 'patchObject', id, before, after: patch });
      },
      [dispatchCommand]
    );

    const handleDeleteObject = useCallback(
      (id: string, force = false) => {
        if (readOnly) return;
        flushAll();
        const cur = lienzoRef.current;
        const target = cur.objects.find((o) => o.id === id);
        if (!target || (target.locked && !force)) return;
        const attached = cur.connectors.filter((c) => c.fromId === id || c.toId === id);
        const cmds: LienzoCommand[] = [
          ...attached.map((connector) => ({ type: 'removeConnector' as const, connector })),
          { type: 'removeObjects', objects: [target] },
        ];
        dispatchCommand(cmds.length === 1 ? cmds[0] : { type: 'batch', commands: cmds });
        setSelectedIds((prev) => prev.filter((item) => item !== id));
        if (selectedConnectorId && attached.some((c) => c.id === selectedConnectorId)) {
          setSelectedConnectorId(null);
          setConnectorPopupPos(null);
        }
      },
      [readOnly, flushAll, dispatchCommand, selectedConnectorId]
    );

    const handlePatchConnector = useCallback(
      (id: string, patch: Partial<LienzoConnector>) => {
        if (readOnly) return;
        const current = lienzoRef.current.connectors.find((c) => c.id === id);
        if (!current) return;
        const before: Partial<LienzoConnector> = {};
        const after: Partial<LienzoConnector> = {};
        let changed = false;
        for (const key of Object.keys(patch) as (keyof LienzoConnector)[]) {
          if (key === 'nudo') {
            const prevClone = cloneNudoConfig(current.nudo);
            const nextClone = cloneNudoConfig(patch.nudo);
            if (JSON.stringify(prevClone) !== JSON.stringify(nextClone)) {
              before.nudo = prevClone;
              after.nudo = nextClone;
              changed = true;
            }
          } else if (current[key] !== patch[key]) {
            (before as Record<string, unknown>)[key] = current[key];
            (after as Record<string, unknown>)[key] = patch[key];
            changed = true;
          }
        }
        // Si se cambia explícitamente a conector visual ('arrow' | 'branch'), limpiar `nudo` en el mismo comando H1
        if ((patch.kind === 'arrow' || patch.kind === 'branch') && current.nudo !== undefined) {
          before.nudo = cloneNudoConfig(current.nudo);
          after.nudo = undefined;
          changed = true;
        }
        if (!changed) return;
        dispatchCommand({ type: 'patchConnector', id, before, after });
      },
      [readOnly, dispatchCommand]
    );

    // Atajo 1 paso: crear y conectar un receptor Nudo sin colisión a la derecha del origen (R3-A2 / B2)
    const handleQuickConnectNudo = useCallback(
      (originId: string, targetType: QuickNudoTargetType) => {
        if (readOnly) return;
        const origin = lienzoRef.current.objects.find((o) => o.id === originId);
        if (!origin) return;

        const targetId = newId('obj');
        const sizeByType: Record<QuickNudoTargetType, { w: number; h: number; title: string }> = {
          'nudo-table': { w: 520, h: 300, title: tn('nudo.add.table') },
          'nudo-rollup': { w: 400, h: 280, title: tn('nudo.add.rollup') },
          chart: { w: 400, h: 260, title: 'Gráfico consolidado' },
          'nudo-alerts': { w: 390, h: 270, title: tn('nudo.add.alerts') },
        };
        const spec = sizeByType[targetType];
        const x = Math.round(origin.x + origin.width + 84);
        let y = Math.round(origin.y);

        // B2: evitar solapamiento desplazando y hacia abajo hasta hallar hueco libre
        const overlapsExisting = (tx: number, ty: number) =>
          lienzoRef.current.objects.some(
            (o) =>
              tx < o.x + o.width + 16 &&
              tx + spec.w + 16 > o.x &&
              ty < o.y + o.height + 16 &&
              ty + spec.h + 16 > o.y
          );
        let guard = 0;
        while (overlapsExisting(x, y) && guard < 24) {
          y += spec.h + 24;
          guard += 1;
        }

        const newObj: LienzoObject = remapLienzoObjectColors({
          id: targetId,
          type: targetType,
          x,
          y,
          width: spec.w,
          height: spec.h,
          title: spec.title,
          ...(targetType === 'nudo-table' ? { nudoTableConfig: { showSourceColumn: true } } : {}),
          ...(targetType === 'nudo-rollup'
            ? {
                nudoRollupConfig: {
                  autoGroupCurrency: true,
                  metrics: [
                    {
                      id: newId('nm'),
                      key: 'total',
                      label: 'Total registros',
                      kind: 'aggregate',
                      op: 'count',
                      format: 'integer',
                    },
                  ],
                },
              }
            : {}),
          ...(targetType === 'nudo-alerts'
            ? {
                nudoAlertsConfig: {
                  rules: [
                    { id: newId('na'), label: 'Vencidos', kind: 'overdue', severity: 'critical' },
                    { id: newId('na'), label: 'Próximos 7 días', kind: 'due-soon', daysAhead: 7, severity: 'warning' },
                  ],
                },
              }
            : {}),
          ...(targetType === 'chart'
            ? {
                chartKind: 'bar',
                chartNudoConfig: { groupBy: 'sourceHilo', valueOp: 'count' },
              }
            : {}),
        });

        const conn: LienzoConnector = {
          id: newId('conn'),
          fromId: origin.id,
          toId: targetId,
          kind: 'nudo',
          curve: 'curved',
          nudo: { mode: 'data', filters: [] },
        };

        dispatchCommand({
          type: 'batch',
          commands: [
            { type: 'addObjects', objects: [newObj] },
            { type: 'addConnector', connector: conn },
          ],
        });
        setSingleSelectedId(targetId);
        showToast(tn('nudo.toast.quickCreated', { title: spec.title }));
      },
      [readOnly, dispatchCommand, showToast, setSingleSelectedId]
    );

    const handleDeleteConnector = useCallback(
      (id: string) => {
        if (readOnly) return;
        const target = lienzoRef.current.connectors.find((c) => c.id === id);
        if (!target) return;
        dispatchCommand({ type: 'removeConnector', connector: target });
        setSelectedConnectorId((prev) => (prev === id ? null : prev));
        setConnectorPopupPos(null);
      },
      [readOnly, dispatchCommand]
    );

    const handleDuplicateObject = useCallback(
      (id: string) => {
        if (readOnly) return;
        flushAll();
        const src = lienzoRef.current.objects.find((o) => o.id === id);
        if (!src) return;
        const { objects: remapped } = remapIds([src], []);
        const copy: LienzoObject = {
          ...remapped[0],
          x: src.x + 28,
          y: src.y + 28,
        };
        dispatchCommand({ type: 'addObjects', objects: [copy] });
        setSingleSelectedId(copy.id);
      },
      [readOnly, flushAll, dispatchCommand, setSingleSelectedId]
    );

    // Acciones en lote para multiselección (Ola 3 — H1 inversible, usando bounds proyectados C-1)
    const handleAlignSelection = useCallback(
      (axis: AlignAxis) => {
        if (readOnly) return;
        flushAll();
        const curIds = new Set(selectedIdsRef.current);
        const objs = projectedBaseObjectsRef.current.filter((o) => curIds.has(o.id));
        const movableCount = objs.filter((o) => !o.locked).length;
        const cmd = buildAlignObjectsCommand(
          objs,
          axis,
          tm('multi.cmd.align', { count: movableCount })
        );
        if (cmd) dispatchCommand(cmd);
      },
      [readOnly, flushAll, dispatchCommand]
    );

    const handleDistributeSelection = useCallback(
      (axis: DistributeAxis) => {
        if (readOnly) return;
        flushAll();
        const curIds = new Set(selectedIdsRef.current);
        const objs = projectedBaseObjectsRef.current.filter((o) => curIds.has(o.id));
        const movableCount = objs.filter((o) => !o.locked).length;
        const cmd = buildDistributeObjectsCommand(
          objs,
          axis,
          tm('multi.cmd.distribute', { count: movableCount })
        );
        if (cmd) dispatchCommand(cmd);
      },
      [readOnly, flushAll, dispatchCommand]
    );

    const handleBatchColorSelection = useCallback(
      (color: string) => {
        if (readOnly) return;
        flushAll();
        const curIds = new Set(selectedIdsRef.current);
        const objs = lienzoRef.current.objects.filter((o) => curIds.has(o.id));
        const movableCount = objs.filter((o) => !o.locked).length;
        const cmd = buildBatchPatchCommand(
          objs,
          { color },
          { includeLocked: false, label: tm('multi.cmd.color', { count: movableCount }) }
        );
        if (cmd) dispatchCommand(cmd);
      },
      [readOnly, flushAll, dispatchCommand]
    );

    const handleToggleLockSelection = useCallback(
      (nextLocked: boolean) => {
        if (readOnly) return;
        flushAll();
        const curIds = new Set(selectedIdsRef.current);
        const objs = lienzoRef.current.objects.filter((o) => curIds.has(o.id));
        const cmd = buildBatchPatchCommand(
          objs,
          { locked: nextLocked },
          {
            includeLocked: true,
            label: tm(nextLocked ? 'multi.cmd.lock' : 'multi.cmd.unlock', { count: objs.length }),
          }
        );
        if (cmd) dispatchCommand(cmd);
      },
      [readOnly, flushAll, dispatchCommand]
    );

    const handleDuplicateSelection = useCallback(() => {
      if (readOnly) return;
      flushAll();
      const ids = selectedIdsRef.current;
      if (ids.length === 0) return;
      if (ids.length === 1) {
        handleDuplicateObject(ids[0]);
        return;
      }
      const res = buildDuplicateGroupCommand(
        ids,
        lienzoRef.current.objects,
        lienzoRef.current.connectors,
        28,
        tm('multi.cmd.duplicate', { count: ids.length })
      );
      if (!res) return;
      dispatchCommand(res.command);
      setSelectedIds(res.newSelectedIds);
    }, [readOnly, flushAll, handleDuplicateObject, dispatchCommand]);

    const handleDeleteSelection = useCallback(() => {
      if (readOnly) return;
      flushAll();
      const ids = selectedIdsRef.current;
      if (ids.length === 0) return;
      if (ids.length === 1) {
        handleDeleteObject(ids[0]);
        return;
      }
      const cur = lienzoRef.current;
      const movableCount = cur.objects.filter((o) => ids.includes(o.id) && !o.locked).length;
      if (movableCount === 0) {
        showToast(tm('multi.toast.allLocked'));
        return;
      }
      const res = buildDeleteGroupCommand(
        ids,
        cur,
        tm('multi.cmd.delete', { count: movableCount })
      );
      if (!res) return;
      dispatchCommand(res.command);
      const removedSet = new Set(res.removedIds);
      setSelectedIds((prev) => prev.filter((item) => !removedSet.has(item)));
      if (selectedConnectorId) {
        setSelectedConnectorId(null);
        setConnectorPopupPos(null);
      }
    }, [readOnly, flushAll, handleDeleteObject, dispatchCommand, showToast, selectedConnectorId]);

    const handleLayerObject = useCallback(
      (id: string, action: 'front' | 'forward' | 'backward' | 'back') => {
        if (readOnly) return;
        const objs = lienzoRef.current.objects;
        const fromIndex = objs.findIndex((o) => o.id === id);
        if (fromIndex === -1) return;
        let toIndex = fromIndex;
        if (action === 'front') toIndex = objs.length - 1;
        else if (action === 'back') toIndex = 0;
        else if (action === 'forward') toIndex = Math.min(objs.length - 1, fromIndex + 1);
        else toIndex = Math.max(0, fromIndex - 1);
        if (fromIndex === toIndex) return;
        dispatchCommand({ type: 'reorderObject', id, fromIndex, toIndex });
      },
      [readOnly, dispatchCommand]
    );

    // C-1: test de centro (cx, cy) sobre objetos proyectados, pero origW/origH siempre desde persistidos
    const getContainedWithPersistedSize = useCallback((container: LienzoObject) => {
      const persistedById = new Map(lienzoRef.current.objects.map((o) => [o.id, o]));
      return getContainedSnapshot(container, projectedBaseObjectsRef.current).map((hit) => {
        const persisted = persistedById.get(hit.id);
        const isCollapsedWeb =
          persisted?.type === 'webpage' &&
          (!expandedWebIdsRef.current.has(persisted.id) || Boolean(persisted.webBookmarkOnly));
        return {
          id: hit.id,
          origX: persisted?.x ?? hit.origX,
          origY: persisted?.y ?? hit.origY,
          origW: persisted?.width ?? hit.origW,
          origH: persisted?.height ?? hit.origH,
          ...(isCollapsedWeb ? { preserveSize: true } : {}),
        };
      });
    }, []);

    const handleAddStickyInside = useCallback(
      (container: LienzoObject) => {
        if (readOnly) return;
        const inside = getContainedSnapshot(container, projectedBaseObjectsRef.current);
        const col = inside.length % 2;
        const row = Math.floor(inside.length / 2);
        const sticky: LienzoObject = {
          id: newId('obj'),
          type: 'sticky',
          x: container.x + 20 + col * 190,
          y: container.y + 44 + row * 140,
          width: 170,
          height: 120,
          text: 'Nueva nota',
          color: '#f6d57a',
        };
        dispatchCommand({ type: 'addObjects', objects: [sticky] });
        setSingleSelectedId(sticky.id);
      },
      [readOnly, dispatchCommand, setSingleSelectedId]
    );

    const handleArrangeInside = useCallback(
      (container: LienzoObject, layout: 'grid' | 'row') => {
        if (readOnly) return;
        const inside = getContainedWithPersistedSize(container);
        if (inside.length === 0) return;
        const cols =
          layout === 'row' ? inside.length : Math.max(2, Math.ceil(Math.sqrt(inside.length)));
        const padX = 18;
        const padY = 44;
        const gap = 14;
        const cellW = Math.max(110, Math.floor((container.width - padX * 2 - gap * (cols - 1)) / cols));
        const rowsCount = Math.ceil(inside.length / cols);
        const cellH = Math.max(
          80,
          Math.floor((container.height - padY - 18 - gap * (rowsCount - 1)) / rowsCount)
        );
        const commands: LienzoCommand[] = inside.map((c, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const nextX = container.x + padX + col * (cellW + gap);
          const nextY = container.y + padY + row * (cellH + gap);
          // C-1: no sobrescribir width/height expandido de una webpage colapsada
          if (c.preserveSize) {
            return {
              type: 'patchObject',
              id: c.id,
              before: { x: c.origX, y: c.origY },
              after: { x: nextX, y: nextY },
            };
          }
          return {
            type: 'patchObject',
            id: c.id,
            before: { x: c.origX, y: c.origY, width: c.origW, height: c.origH },
            after: {
              x: nextX,
              y: nextY,
              width: cellW,
              height: cellH,
            },
          };
        });
        dispatchCommand({ type: 'batch', commands });
      },
      [readOnly, dispatchCommand, getContainedWithPersistedSize]
    );

    const handleObjectPointerDown = (e: React.PointerEvent, id: string) => {
      if (e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        setIsPanning(true);
        canvasRef.current?.setPointerCapture?.(e.pointerId);
        dragState.current = {
          kind: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          origX: viewportRef.current.x,
          origY: viewportRef.current.y,
        };
        return;
      }
      e.stopPropagation();
      if (tool === 'comment') {
        if (readOnly) return;
        const targetObj = projectedBaseObjectsRef.current.find((o) => o.id === id);
        const rect = canvasRef.current?.getBoundingClientRect();
        const vp = viewportRef.current;
        if (targetObj && rect) {
          const wx = Math.round((e.clientX - rect.left - vp.x) / vp.zoom);
          const wy = Math.round((e.clientY - rect.top - vp.y) / vp.zoom);
          const anchor: CommentAnchorTarget = {
            kind: 'object',
            targetId: targetObj.id,
            offsetX: Math.max(8, Math.min(targetObj.width - 8, wx - targetObj.x)),
            offsetY: Math.max(8, Math.min(targetObj.height - 8, wy - targetObj.y)),
          };
          setActiveCommentId(null);
          setPendingCommentPin({
            x: Math.round(targetObj.x + (anchor.offsetX ?? 12)),
            y: Math.round(targetObj.y + (anchor.offsetY ?? 12)),
            anchor,
            targetLabel: targetObj.title || getLienzoTypeLabel(targetObj.type),
          });
        }
        return;
      }
      if (tool === 'erase') {
        handleDeleteObject(id);
        return;
      }
      if (tool === 'connect' || tool === 'nudo') {
        if (readOnly) return;
        if (!connectFromId) {
          setConnectFromId(id);
          showToast(t('lienzo.toast.connectSecond'));
        } else if (connectFromId !== id) {
          if (tool === 'nudo') {
            const fromObj = lienzoRef.current.objects.find((o) => o.id === connectFromId);
            const toObj = lienzoRef.current.objects.find((o) => o.id === id);
            if (fromObj && toObj) {
              const cls = classifyNudoConnection(fromObj, toObj, lienzoRef.current.connectors);
              if (cls.allowedModes.length === 0) {
                showToast(
                  cls.cycleBlockedModes.length > 0
                    ? tn('nudo.toast.cycleBlocked')
                    : tn('nudo.toast.incompatible')
                );
                setConnectFromId(null);
                return;
              }
              const defaultNudo = createDefaultNudoConfig(fromObj, toObj);
              if (defaultNudo) {
                dispatchCommand({
                  type: 'addConnector',
                  connector: {
                    id: newId('conn'),
                    fromId: connectFromId,
                    toId: id,
                    kind: 'nudo',
                    curve: 'curved',
                    nudo: defaultNudo,
                  },
                });
                showToast(
                  defaultNudo.mode === 'rule'
                    ? tn('nudo.toast.createdRule')
                    : tn('nudo.toast.createdData')
                );
              }
            }
          } else {
            dispatchCommand({
              type: 'addConnector',
              connector: { id: newId('conn'), fromId: connectFromId, toId: id },
            });
          }
          setConnectFromId(null);
        }
        return;
      }

      setSelectedConnectorId(null);
      setConnectorPopupPos(null);

      // Espacio+arrastre o modo pan: panear aunque el puntero inicie sobre un objeto
      if (tool === 'pan' || spacePanRef.current) {
        setIsPanning(true);
        try {
          canvasRef.current?.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignorar
        }
        dragState.current = {
          kind: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          origX: viewportRef.current.x,
          origY: viewportRef.current.y,
          pointerId: e.pointerId,
        };
        return;
      }

      if (readOnly) {
        setSingleSelectedId(id);
        return;
      }

      const target = lienzoRef.current.objects.find((o) => o.id === id);
      if (!target) return;

      // Shift+clic en modo Seleccionar: alterna pertenencia en la selección múltiple sin arrastrar
      if (tool === 'select' && e.shiftKey) {
        setSelectedIds((prev) =>
          prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
        return;
      }

      // O3-A2 + R2-O3-1: En contenedores no seleccionados (fuera de .obj-widget-head y campos editables)
      // o en objetos bloqueados, iniciar marquee con fallback a selección por clic simple (<= 4 px)
      const targetEl = e.target as HTMLElement | null;
      const inContainerHead = Boolean(targetEl?.closest('.obj-widget-head'));
      const inEditable = isEditableTarget(targetEl);
      const curSelected = selectedIdsRef.current;
      const isAlreadySelected = curSelected.includes(id);

      if (
        tool === 'select' &&
        e.button === 0 &&
        !inEditable &&
        (Boolean(target.locked) || (isContainerType(target.type) && !isAlreadySelected && !inContainerHead))
      ) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const vp = viewportRef.current;
          const startWorldX = (e.clientX - rect.left - vp.x) / vp.zoom;
          const startWorldY = (e.clientY - rect.top - vp.y) / vp.zoom;
          try {
            canvasRef.current?.setPointerCapture?.(e.pointerId);
          } catch {
            // Ignorar si no soporta pointer capture
          }
          dragState.current = {
            kind: 'marquee',
            startX: e.clientX,
            startY: e.clientY,
            origX: startWorldX,
            origY: startWorldY,
            startWorldX,
            startWorldY,
            pointerId: e.pointerId,
            additive: false,
            baseSelection: curSelected,
            fallbackClickObjectId: id,
            marqueeActive: false,
          };
          return;
        }
      }

      const nextSelection =
        isAlreadySelected && curSelected.length > 1 ? curSelected : [id];
      if (!isAlreadySelected || curSelected.length <= 1) {
        setSelectedIds([id]);
      }

      if (target.locked) return;

      const moveIds = collectMovableGroupIds(nextSelection, projectedBaseObjectsRef.current);
      if (moveIds.length === 0) return;

      dragState.current = {
        kind: 'obj',
        startX: e.clientX,
        startY: e.clientY,
        origX: target.x,
        origY: target.y,
        objId: id,
        moveIds,
        lastDx: 0,
        lastDy: 0,
        contained:
          nextSelection.length === 1
            ? getContainedSnapshot(target, projectedBaseObjectsRef.current)
            : [],
      };
    };

    const handleObjectResizeStart = (e: React.PointerEvent, id: string) => {
      if (e.button === 1 || readOnly) return;
      e.stopPropagation();
      const target = lienzoRef.current.objects.find((o) => o.id === id);
      if (!target || target.locked) return;
      // C-1: bloquear redimensionado de webpage colapsada o en modo marcador
      if (
        target.type === 'webpage' &&
        (!expandedWebIdsRef.current.has(target.id) || Boolean(target.webBookmarkOnly))
      ) {
        return;
      }
      setSingleSelectedId(id);
      dragState.current = {
        kind: 'obj-resize',
        startX: e.clientX,
        startY: e.clientY,
        origX: target.x,
        origY: target.y,
        origW: target.width,
        origH: target.height,
        objId: id,
        contained: getContainedWithPersistedSize(target),
      };
    };

    const handleCanvasPointerDown = (e: React.PointerEvent) => {
      if (e.button === 1 || tool === 'pan' || spacePanRef.current || readOnly) {
        if (e.button === 1) e.preventDefault();
        setIsPanning(true);
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignorar
        }
        if (e.button !== 1) {
          setSelectedConnectorId(null);
          setConnectorPopupPos(null);
          setActiveCommentId(null);
          setPendingCommentPin(null);
          setSpacesOpen(false);
        }
        dragState.current = {
          kind: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          origX: viewportRef.current.x,
          origY: viewportRef.current.y,
          pointerId: e.pointerId,
        };
        return;
      }
      if (tool === 'comment' && !readOnly) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const vp = viewportRef.current;
        const wx = Math.round((e.clientX - rect.left - vp.x) / vp.zoom);
        const wy = Math.round((e.clientY - rect.top - vp.y) / vp.zoom);
        setActiveCommentId(null);
        setPendingCommentPin({ x: wx, y: wy });
        return;
      }
      if (tool === 'draw' && !readOnly) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const vp = viewportRef.current;
        const x = (e.clientX - rect.left - vp.x) / vp.zoom;
        const y = (e.clientY - rect.top - vp.y) / vp.zoom;
        const newDraw: LienzoObject = {
          id: newId('draw'),
          type: 'drawing',
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          color: '#ee7c2b',
          points: [{ x, y }],
        };
        setDrawingStroke(newDraw);
        drawingStrokeRef.current = newDraw;
        dragState.current = { kind: 'draw', startX: x, startY: y, origX: 0, origY: 0 };
        return;
      }

      setSelectedConnectorId(null);
      setConnectorPopupPos(null);
      setActiveCommentId(null);
      setPendingCommentPin(null);
      setSpacesOpen(false);
      if (activeDrawer !== 'comments') {
        setActiveDrawer(null);
      }

      // D3.1 + R2-O3-1: En modo Seleccionar con botón izquierdo, iniciar ventana de selección (marquee)
      if (tool === 'select' && e.button === 0) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const vp = viewportRef.current;
          const startWorldX = (e.clientX - rect.left - vp.x) / vp.zoom;
          const startWorldY = (e.clientY - rect.top - vp.y) / vp.zoom;
          try {
            canvasRef.current?.setPointerCapture?.(e.pointerId);
          } catch {
            // Ignorar
          }
          dragState.current = {
            kind: 'marquee',
            startX: e.clientX,
            startY: e.clientY,
            origX: startWorldX,
            origY: startWorldY,
            startWorldX,
            startWorldY,
            pointerId: e.pointerId,
            additive: e.shiftKey,
            baseSelection: selectedIdsRef.current,
            marqueeActive: false,
          };
          return;
        }
      }

      setSelectedIds([]);
      dragState.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origX: viewportRef.current.x,
        origY: viewportRef.current.y,
        pointerId: e.pointerId,
      };
    };

    const handlePointerMove = (e: React.PointerEvent) => {
      const st = dragState.current;
      if (!st) return;

      if (st.kind === 'pan') {
        const dx = e.clientX - st.startX;
        const dy = e.clientY - st.startY;
        const nextVp: LienzoViewport = {
          ...viewportRef.current,
          x: Math.round(st.origX + dx),
          y: Math.round(st.origY + dy),
        };
        viewportRef.current = nextVp;
        setViewport(nextVp);
      } else if (st.kind === 'marquee') {
        const dist = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
        if (!st.marqueeActive && dist <= 4) return;
        if (!st.marqueeActive) {
          st.marqueeActive = true;
          setSelectedConnectorId(null);
          setConnectorPopupPos(null);
          setActiveCommentId(null);
          setPendingCommentPin(null);
          setSpacesOpen(false);
          if (activeDrawer !== 'comments') {
            setActiveDrawer(null);
          }
        }
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const vp = viewportRef.current;
        const worldX = (e.clientX - rect.left - vp.x) / vp.zoom;
        const worldY = (e.clientY - rect.top - vp.y) / vp.zoom;
        const nextRect: MarqueeRect = {
          x1: st.startWorldX ?? st.origX,
          y1: st.startWorldY ?? st.origY,
          x2: worldX,
          y2: worldY,
        };
        st.lastMarqueeRect = nextRect;
        setMarqueeRect(nextRect);
      } else if (st.kind === 'obj' && st.objId) {
        const dx = Math.round((e.clientX - st.startX) / viewportRef.current.zoom);
        const dy = Math.round((e.clientY - st.startY) / viewportRef.current.zoom);
        st.lastDx = dx;
        st.lastDy = dy;
        const ids = new Set<string>(
          st.moveIds && st.moveIds.length > 0
            ? st.moveIds
            : [st.objId, ...(st.contained || []).map((c) => c.id)]
        );
        setDragOffset({ ids, dx, dy });
      } else if (st.kind === 'obj-resize' && st.objId) {
        const dx = (e.clientX - st.startX) / viewportRef.current.zoom;
        const dy = (e.clientY - st.startY) / viewportRef.current.zoom;
        const origW = st.origW || 240;
        const origH = st.origH || 160;
        const newW = Math.max(90, Math.round(origW + dx));
        const newH = Math.max(64, Math.round(origH + dy));
        const sx = newW / origW;
        const sy = newH / origH;
        const nextMap: Record<string, { x: number; y: number; width: number; height: number }> = {
          [st.objId]: { x: st.origX, y: st.origY, width: newW, height: newH },
        };
        for (const child of st.contained || []) {
          if (child.preserveSize) {
            const projChild = projectedBaseObjectsRef.current.find((o) => o.id === child.id);
            nextMap[child.id] = {
              x: Math.round(st.origX + (child.origX - st.origX) * sx),
              y: Math.round(st.origY + (child.origY - st.origY) * sy),
              width: projChild?.width ?? child.origW,
              height: projChild?.height ?? child.origH,
            };
          } else {
            nextMap[child.id] = {
              x: Math.round(st.origX + (child.origX - st.origX) * sx),
              y: Math.round(st.origY + (child.origY - st.origY) * sy),
              width: Math.max(80, Math.round(child.origW * sx)),
              height: Math.max(48, Math.round(child.origH * sy)),
            };
          }
        }
        st.lastResizeMap = nextMap;
        setResizeMap(nextMap);
      } else if (st.kind === 'draw' && drawingStrokeRef.current) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const vp = viewportRef.current;
        const x = (e.clientX - rect.left - vp.x) / vp.zoom;
        const y = (e.clientY - rect.top - vp.y) / vp.zoom;
        const nextStroke: LienzoObject = {
          ...drawingStrokeRef.current,
          points: [...(drawingStrokeRef.current.points || []), { x, y }],
        };
        drawingStrokeRef.current = nextStroke;
        setDrawingStroke(nextStroke);
      } else if (st.kind === 'space-move' && st.spaceId) {
        const dx = (e.clientX - st.startX) / viewportRef.current.zoom;
        const dy = (e.clientY - st.startY) / viewportRef.current.zoom;
        const nextRect = {
          id: st.spaceId,
          x: Math.round(st.origX + dx),
          y: Math.round(st.origY + dy),
          width: st.origW || 560,
          height: st.origH || 360,
        };
        st.lastSpaceRect = nextRect;
        setSpaceTransient(nextRect);
      } else if (st.kind === 'space-resize' && st.spaceId) {
        const dx = (e.clientX - st.startX) / viewportRef.current.zoom;
        const dy = (e.clientY - st.startY) / viewportRef.current.zoom;
        const nextRect = {
          id: st.spaceId,
          x: st.origX,
          y: st.origY,
          width: Math.max(180, Math.round((st.origW || 560) + dx)),
          height: Math.max(120, Math.round((st.origH || 360) + dy)),
        };
        st.lastSpaceRect = nextRect;
        setSpaceTransient(nextRect);
      }
    };

    const handlePointerUp = () => {
      const st = dragState.current;
      if (!st) return;
      dragState.current = null;
      setIsPanning(false);
      if (st.pointerId !== undefined) {
        try {
          canvasRef.current?.releasePointerCapture?.(st.pointerId);
        } catch {
          // Ignorar
        }
      }

      if (st.kind === 'pan') {
        onViewportCommit?.({ ...viewportRef.current });
      } else if (st.kind === 'marquee') {
        setMarqueeRect(null);
        if (!st.marqueeActive) {
          if (st.fallbackClickObjectId) {
            setSelectedIds([st.fallbackClickObjectId]);
          } else if (!st.additive) {
            setSelectedIds([]);
          }
          return;
        }
        if (st.lastMarqueeRect) {
          const picked = selectObjectsInMarquee(
            projectedBaseObjectsRef.current,
            st.lastMarqueeRect
          );
          if (st.additive) {
            const merged = Array.from(new Set([...(st.baseSelection ?? []), ...picked]));
            setSelectedIds(merged);
          } else {
            setSelectedIds(picked);
          }
        }
      } else if (st.kind === 'obj' && st.objId) {
        const dx = st.lastDx || 0;
        const dy = st.lastDy || 0;
        setDragOffset(null);
        if (dx !== 0 || dy !== 0) {
          const ids =
            st.moveIds && st.moveIds.length > 0
              ? st.moveIds
              : [st.objId, ...(st.contained || []).map((c) => c.id)];
          dispatchCommand({ type: 'moveObjects', ids, dx, dy });
        }
      } else if (st.kind === 'obj-resize' && st.objId) {
        const map = st.lastResizeMap;
        setResizeMap(null);
        if (map) {
          const commands: LienzoCommand[] = [];
          const mainNext = map[st.objId];
          if (mainNext && (mainNext.width !== st.origW || mainNext.height !== st.origH)) {
            commands.push({
              type: 'patchObject',
              id: st.objId,
              before: { width: st.origW, height: st.origH },
              after: { width: mainNext.width, height: mainNext.height },
            });
          }
          for (const child of st.contained || []) {
            const cn = map[child.id];
            if (cn) {
              if (child.preserveSize) {
                if (cn.x !== child.origX || cn.y !== child.origY) {
                  commands.push({
                    type: 'patchObject',
                    id: child.id,
                    before: { x: child.origX, y: child.origY },
                    after: { x: cn.x, y: cn.y },
                  });
                }
              } else {
                commands.push({
                  type: 'patchObject',
                  id: child.id,
                  before: { x: child.origX, y: child.origY, width: child.origW, height: child.origH },
                  after: cn,
                });
              }
            }
          }
          if (commands.length === 1) {
            dispatchCommand(commands[0]);
          } else if (commands.length > 1) {
            dispatchCommand({ type: 'batch', commands });
          }
        }
      } else if (st.kind === 'draw') {
        const stroke = drawingStrokeRef.current;
        setDrawingStroke(null);
        drawingStrokeRef.current = null;
        if (stroke && stroke.points && stroke.points.length >= 2) {
          dispatchCommand({ type: 'addObjects', objects: [stroke] });
        }
      } else if ((st.kind === 'space-move' || st.kind === 'space-resize') && st.spaceId) {
        const rect = st.lastSpaceRect;
        setSpaceTransient(null);
        if (rect) {
          const before: Partial<FocusSpace> = {
            x: st.origX,
            y: st.origY,
            width: st.origW,
            height: st.origH,
          };
          const after: Partial<FocusSpace> = {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
          if (
            before.x !== after.x ||
            before.y !== after.y ||
            before.width !== after.width ||
            before.height !== after.height
          ) {
            dispatchCommand({ type: 'patchSpace', id: st.spaceId, before, after });
          }
        }
      }
    };

    const setZoom = (nextZoom: number) => {
      const clamped = Math.min(2.5, Math.max(0.2, Number(nextZoom.toFixed(2))));
      commitViewport({ ...viewportRef.current, zoom: clamped });
    };

    useEffect(() => {
      const el = canvasRef.current;
      if (!el) return;
      const onNativeWheel = (e: WheelEvent) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('.left-sidebar, .properties-panel, .side-drawer, .spaces-popover')) {
          return;
        }
        // M6 + R4 + A-2: permitir scroll vertical nativo en contenedores internos sin bloquear Ctrl+rueda / pinch
        const innerScroll = target?.closest('.nudo-scroll-body, .lienzo-inner-scroll') as HTMLElement | null;
        if (innerScroll && !e.ctrlKey && innerScroll.scrollHeight > innerScroll.clientHeight) {
          return;
        }
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        const prev = viewportRef.current;
        const oldZoom = prev.zoom;
        const newZoom = Math.min(2.5, Math.max(0.2, Number((oldZoom * factor).toFixed(3))));
        if (newZoom === oldZoom) return;
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const worldX = (cursorX - prev.x) / oldZoom;
        const worldY = (cursorY - prev.y) / oldZoom;
        const nextVp: LienzoViewport = {
          x: Math.round(cursorX - worldX * newZoom),
          y: Math.round(cursorY - worldY * newZoom),
          zoom: newZoom,
        };
        viewportRef.current = nextVp;
        setViewport(nextVp);

        if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
        wheelCommitTimerRef.current = setTimeout(() => {
          onViewportCommit?.({ ...viewportRef.current });
        }, 250);
      };
      el.addEventListener('wheel', onNativeWheel, { passive: false });
      return () => el.removeEventListener('wheel', onNativeWheel);
    }, [onViewportCommit]);

    useOutsideMenuDismiss(
      Boolean(spacesOpen || activeDrawer === 'history' || selectedConnectorId),
      () => {
        setSpacesOpen(false);
        if (activeDrawer === 'history') setActiveDrawer(null);
        setSelectedConnectorId(null);
        setConnectorPopupPos(null);
      }
    );

    // Keyboard shortcuts with strict editing guards
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.defaultPrevented) return;
        const active = document.activeElement as HTMLElement | null;
        const isEditingText = isEditableTarget(e.target) || isEditableTarget(active);

        if (e.key === 'Escape') {
          if (focusedWebpageId) {
            e.preventDefault();
            setFocusedWebpageId(null);
            return;
          }
          if (pendingAdvancedMapObjId) {
            e.preventDefault();
            setPendingAdvancedMapObjId(null);
            return;
          }
          if (isEditingText) {
            active?.blur();
            return;
          }
          if (templatesModalOpen) {
            e.preventDefault();
            setTemplatesModalOpen(false);
            return;
          }
          if (pendingCommentPin || activeCommentId) {
            e.preventDefault();
            setPendingCommentPin(null);
            setActiveCommentId(null);
            return;
          }
          if (spacesOpen || activeDrawer || selectedConnectorId) {
            e.preventDefault();
            setSpacesOpen(false);
            setActiveDrawer(null);
            setSelectedConnectorId(null);
            setConnectorPopupPos(null);
            return;
          }
          if (tool !== 'select' || connectFromId) {
            e.preventDefault();
            setTool('select');
            setConnectFromId(null);
            return;
          }
          if (selectedIdsRef.current.length > 0) {
            e.preventDefault();
            setSelectedIds([]);
          }
          return;
        }

        if (isEditingText) return;

        // Bloque I (C-3): Shift + Espacio abre Modo Foco en la tarjeta webpage seleccionada
        if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'Space') {
          if (selectedIdsRef.current.length === 1) {
            const sel = lienzoRef.current.objects.find((o) => o.id === selectedIdsRef.current[0]);
            if (sel && sel.type === 'webpage' && sel.url) {
              const check = resolveWebEmbed(sel.url);
              if (check && !check.blockedSameOrigin) {
                e.preventDefault();
                setFocusedWebpageId(sel.id);
                return;
              }
            }
          }
        }

        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'a') {
          e.preventDefault();
          const selectable = lienzoRef.current.objects
            .filter((o) => !o.locked)
            .map((o) => o.id);
          setSelectedIds(selectable);
          if (selectable.length > 0) {
            showToast(tm('multi.toast.selectedAll', { count: selectable.length }));
          }
          return;
        }

        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'd' && !readOnly) {
          if (selectedIdsRef.current.length > 0) {
            e.preventDefault();
            handleDuplicateSelection();
          }
          return;
        }

        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          handleUndo();
          return;
        }

        if (
          ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
          ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
        ) {
          e.preventDefault();
          handleRedo();
          return;
        }

        if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly) {
          if (selectedConnectorId) {
            e.preventDefault();
            handleDeleteConnector(selectedConnectorId);
            return;
          }
          if (selectedIdsRef.current.length > 0) {
            e.preventDefault();
            handleDeleteSelection();
          }
        }
      };

      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [
      handleUndo,
      handleRedo,
      handleDuplicateSelection,
      handleDeleteSelection,
      handleDeleteConnector,
      selectedConnectorId,
      readOnly,
      templatesModalOpen,
      focusedWebpageId,
      pendingAdvancedMapObjId,
      spacesOpen,
      activeDrawer,
      tool,
      connectFromId,
      pendingCommentPin,
      activeCommentId,
      showToast,
    ]);

    // Comentarios con pines anclados a objetos o coordenadas (Etapa 6c — H1 Undo/Redo)
    const openCommentsCount = useMemo(
      () => countOpenComments(lienzo.comments),
      [lienzo.comments]
    );

    const handleAddComment = useCallback(
      (text: string, pin?: PendingCommentPin | null) => {
        if (readOnly) return;
        const center = getViewportCenter();
        const comment = createWorkspaceComment({
          x: pin ? pin.x : center.x,
          y: pin ? pin.y : center.y,
          text,
          anchor: pin?.anchor,
        });
        dispatchCommand({ type: 'addComment', comment });
        setActiveCommentId(comment.id);
        setPendingCommentPin(null);
        if (tool === 'comment') setTool('select');
      },
      [readOnly, getViewportCenter, dispatchCommand, tool]
    );

    const patchCommentById = useCallback(
      (id: string, buildAfter: (prev: WorkspaceComment) => Partial<WorkspaceComment>) => {
        if (readOnly) return;
        const current = lienzoRef.current.comments.find((c) => c.id === id);
        if (!current) return;
        const after = buildAfter(current);
        const before: Partial<WorkspaceComment> = {};
        for (const key of Object.keys(after) as (keyof WorkspaceComment)[]) {
          (before as Record<string, unknown>)[key] = current[key];
        }
        dispatchCommand({ type: 'patchComment', id, before, after });
      },
      [readOnly, dispatchCommand]
    );

    const handleEditComment = useCallback(
      (id: string, text: string) => {
        const clean = text.trim();
        if (!clean) return;
        patchCommentById(id, () => ({ text: clean, updatedAt: Date.now() }));
      },
      [patchCommentById]
    );

    const handleToggleResolveComment = useCallback(
      (id: string) => {
        patchCommentById(id, (prev) => ({ resolved: !prev.resolved, updatedAt: Date.now() }));
      },
      [patchCommentById]
    );

    const handleDeleteComment = useCallback(
      (id: string) => {
        if (readOnly) return;
        const current = lienzoRef.current.comments.find((c) => c.id === id);
        if (!current) return;
        dispatchCommand({ type: 'removeComment', comment: current });
        setActiveCommentId((prev) => (prev === id ? null : prev));
      },
      [readOnly, dispatchCommand]
    );

    const handleAddCommentReply = useCallback(
      (commentId: string, text: string) => {
        const clean = text.trim();
        if (!clean) return;
        const now = Date.now();
        patchCommentById(commentId, (prev) => ({
          replies: [...(prev.replies ?? []), { id: newId('rpl'), text: clean, createdAt: now }],
          updatedAt: now,
        }));
      },
      [patchCommentById]
    );

    const handleDeleteCommentReply = useCallback(
      (commentId: string, replyId: string) => {
        patchCommentById(commentId, (prev) => ({
          replies: (prev.replies ?? []).filter((r) => r.id !== replyId),
          updatedAt: Date.now(),
        }));
      },
      [patchCommentById]
    );

    const handleFocusCommentPin = useCallback(
      (pin: ResolvedCommentPin) => {
        setActiveCommentId(pin.comment.id);
        setPendingCommentPin(null);
        const rect = canvasRef.current?.getBoundingClientRect();
        const w = rect?.width || canvasSize.width;
        const h = rect?.height || canvasSize.height;
        commitViewport(
          computeCenterViewportForPoint(pin.x, pin.y, w, h, viewportRef.current.zoom)
        );
      },
      [canvasSize.width, canvasSize.height, commitViewport]
    );

    // Spaces helpers
    const spaces = lienzo.spaces || [];
    const spaceMode: FocusSpaceMode = lienzo.spaceMode || 'off';

    const addSpaceRegion = () => {
      if (readOnly) return;
      const idx = spaces.length + 1;
      const center = getViewportCenter();
      const newSpace: FocusSpace = {
        id: newId('spc'),
        name: t('lienzo.spaces.defaultName', { index: idx }),
        x: Math.round(center.x - 280),
        y: Math.round(center.y - 180),
        width: 560,
        height: 360,
        color: '#2a9d8f',
      };
      dispatchCommand({ type: 'addSpace', space: newSpace });
      setActiveSpaceId(newSpace.id);
    };

    const renameSpaceRegion = (id: string, name: string) => {
      const existing = spaces.find((s) => s.id === id);
      if (!existing || existing.name === name) return;
      dispatchCommand({
        type: 'patchSpace',
        id,
        before: { name: existing.name },
        after: { name },
      });
    };

    const deleteSpaceRegion = (id: string) => {
      const existing = spaces.find((s) => s.id === id);
      if (!existing) return;
      dispatchCommand({ type: 'removeSpace', space: existing });
      if (activeSpaceId === id) setActiveSpaceId(null);
    };

    const setBoardSpaceMode = (mode: FocusSpaceMode) => {
      if (mode === spaceMode) return;
      dispatchCommand({ type: 'setSpaceMode', before: spaceMode, after: mode });
      if (mode !== 'off' && !activeSpaceId && spaces.length > 0) {
        setActiveSpaceId(spaces[0].id);
      }
    };

    const focusOnSpace = (sp: FocusSpace) => {
      setActiveSpaceId(sp.id);
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const zoom = Math.min(
        1.2,
        Math.max(0.35, Math.min((rect.width - 180) / sp.width, (rect.height - 200) / sp.height))
      );
      const x = Math.round(rect.width / 2 - (sp.x + sp.width / 2) * zoom);
      const y = Math.round(rect.height / 2 - (sp.y + sp.height / 2) * zoom);
      commitViewport({ x, y, zoom: Number(zoom.toFixed(2)) });
    };

    const exportLienzoJson = () => {
      const payload = { title, hiloId, lienzo: lienzoRef.current };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lienzo'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(t('lienzo.toast.jsonExported'));
    };

    const exportCsv = () => {
      const rows = [
        ['id', 'tipo', 'x', 'y', 'ancho', 'alto', 'titulo_o_texto'],
        ...lienzo.objects.map((o) => [
          o.id,
          o.type,
          String(o.x),
          String(o.y),
          String(o.width),
          String(o.height),
          JSON.stringify(o.title || o.text || ''),
        ]),
      ];
      const csv = rows.map((r) => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lienzo'}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };

    // C-1: proyección efímera de bounds colapsados para `webpage` antes de aplicar drag/resize
    const projectedBaseObjects = useMemo(
      () =>
        lienzo.objects.map((o) =>
          projectWebpageObjectBounds(o, expandedWebIds.has(o.id), {
            editingUrl: editingWebUrlIds.has(o.id),
          })
        ),
      [lienzo.objects, expandedWebIds, editingWebUrlIds]
    );
    projectedBaseObjectsRef.current = projectedBaseObjects;

    const renderedObjects = useMemo(() => {
      const mapped = projectedBaseObjects.map((o) => {
        if (dragOffset && dragOffset.ids.has(o.id)) {
          return { ...o, x: o.x + dragOffset.dx, y: o.y + dragOffset.dy };
        }
        if (resizeMap && resizeMap[o.id]) {
          return { ...o, ...resizeMap[o.id] };
        }
        return o;
      });
      return drawingStroke ? [...mapped, drawingStroke] : mapped;
    }, [projectedBaseObjects, dragOffset, resizeMap, drawingStroke]);

    const renderedSpaces = useMemo(() => {
      if (!spaceTransient) return spaces;
      return spaces.map((s) => (s.id === spaceTransient.id ? { ...s, ...spaceTransient } : s));
    }, [spaces, spaceTransient]);

    const commentAnchorRects = useMemo(() => {
      const map = new Map<string, CommentAnchorRect>();
      for (const o of renderedObjects) {
        map.set(o.id, {
          x: o.x,
          y: o.y,
          width: o.width,
          height: o.height,
          label: o.title || getLienzoTypeLabel(o.type),
        });
      }
      return map;
    }, [renderedObjects]);

    const resolvedCommentPins = useMemo(
      () => resolveCommentPins(lienzo.comments, commentAnchorRects),
      [lienzo.comments, commentAnchorRects]
    );

    // B1 + R3-M3: memoizar evaluateLienzoNudos exclusivamente sobre estado persistido (nunca renderedObjects)
    const nudoEval = useMemo(() => {
      if (!hilo) return undefined;
      return evaluateLienzoNudos(
        lienzo,
        hilo,
        allWeaves ?? [hilo],
        globalCardLabels ?? cardLabels ?? []
      );
    }, [lienzo.objects, lienzo.connectors, hilo, allWeaves, globalCardLabels, cardLabels]);

    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
    const selectedObjects = useMemo(
      () => lienzo.objects.filter((o) => selectedIdSet.has(o.id)),
      [lienzo.objects, selectedIdSet]
    );
    const selectedObj = selectedObjects.length === 1 ? selectedObjects[0] : null;
    const multiSelectionBounds = useMemo(() => {
      if (selectedIdSet.size < 2) return null;
      const renderedSelected = renderedObjects.filter((o) => selectedIdSet.has(o.id));
      return getSelectionBounds(renderedSelected);
    }, [renderedObjects, selectedIdSet]);
    const multiInternalConnectorCount = useMemo(() => {
      if (selectedIdSet.size < 2) return 0;
      return lienzo.connectors.filter(
        (c) => selectedIdSet.has(c.fromId) && selectedIdSet.has(c.toId)
      ).length;
    }, [lienzo.connectors, selectedIdSet]);
    const selectedConnector =
      lienzo.connectors.find((c) => c.id === selectedConnectorId) || null;

    const renderableConnectors = useMemo<RenderableConnector[]>(() => {
      const byId = new Map(renderedObjects.map((o) => [o.id, o]));
      const list: RenderableConnector[] = [];
      for (const c of lienzo.connectors) {
        const from = byId.get(c.fromId);
        const to = byId.get(c.toId);
        if (!from || !to) continue;
        const evalSt = c.kind === 'nudo' ? nudoEval?.connectorStates[c.id] : undefined;
        // O3-M1.4: evaluar relación sobre todo selectedIdSet (soporta multiselección)
        const isRelatedToSelection =
          selectedIdSet.size > 0 && (selectedIdSet.has(c.fromId) || selectedIdSet.has(c.toId));
        list.push({
          id: c.id,
          fromRect: { x: from.x, y: from.y, width: from.width, height: from.height },
          toRect: { x: to.x, y: to.y, width: to.width, height: to.height },
          style: c,
          ...(c.kind === 'nudo' && c.nudo && evalSt
            ? {
                nudoMeta: {
                  mode: c.nudo.mode,
                  accentColor: evalSt.accentColor,
                  pillText: evalSt.pillText,
                  isError:
                    evalSt.status === 'cycle-error' ||
                    evalSt.status === 'depth-error' ||
                    evalSt.status === 'missing' ||
                    evalSt.status === 'trashed' ||
                    evalSt.status === 'unavailable',
                  dimmed: dimNudoCables && !isRelatedToSelection,
                },
              }
            : {}),
        });
      }
      return list;
    }, [lienzo.connectors, renderedObjects, nudoEval, dimNudoCables, selectedIdSet]);

    return (
      <FlushRegistryProvider value={flushRegistryValue}>
        <div className="trama-lienzo">
          <div
            ref={canvasRef}
            className="editor-viewport"
            onMouseDown={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onAuxClick={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              cursor: isPanning
                ? 'grabbing'
                : tool === 'comment'
                  ? 'crosshair'
                  : tool === 'pan' || isSpacePan || readOnly
                  ? 'grab'
                  : tool === 'draw'
                    ? 'crosshair'
                    : 'default',
            }}
          >
            {toast && (
              <div
                className="toast-banner"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <span>{toast.message}</span>
                {toast.actionLabel && toast.onAction && (
                  <>
                    <span style={{ opacity: 0.45 }}>·</span>
                    <button
                      type="button"
                      onClick={toast.onAction}
                      style={{
                        background: 'var(--action-primary-bg)',
                        color: 'var(--action-primary-text)',
                        border: 'none',
                        borderRadius: 999,
                        padding: '2px 10px',
                        fontSize: 11.5,
                        fontWeight: 700,
                      }}
                    >
                      {toast.actionLabel}
                    </button>
                  </>
                )}
              </div>
            )}

            {presentIdx !== null && (() => {
              const frames = lienzo.objects.filter((o) => o.type === 'frame');
              const cur = frames[presentIdx];
              return (
                <div
                  className="floating-panel"
                  style={{
                    insetBlockStart: 16,
                    insetInlineEnd: 16,
                    padding: '8px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    zIndex: 70,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    {t('lienzo.present.slide', {
                      current: presentIdx + 1,
                      total: frames.length,
                      title: cur?.title || t('lienzo.add.frame'),
                    })}
                  </span>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    disabled={presentIdx <= 0}
                    onClick={() => {
                      const next = presentIdx - 1;
                      setPresentIdx(next);
                      const f = frames[next];
                      if (f) {
                        focusOnSpace({
                          id: f.id,
                          name: f.title || '',
                          x: f.x,
                          y: f.y,
                          width: f.width,
                          height: f.height,
                        });
                      }
                    }}
                  >
                    {t('lienzo.present.prev')}
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    disabled={presentIdx >= frames.length - 1}
                    onClick={() => {
                      const next = presentIdx + 1;
                      setPresentIdx(next);
                      const f = frames[next];
                      if (f) {
                        focusOnSpace({
                          id: f.id,
                          name: f.title || '',
                          x: f.x,
                          y: f.y,
                          width: f.width,
                          height: f.height,
                        });
                      }
                    }}
                  >
                    {t('lienzo.present.next')}
                  </button>
                  <button type="button" className="icon-btn-sm danger" onClick={() => setPresentIdx(null)}>
                    {t('lienzo.present.exit')}
                  </button>
                </div>
              );
            })()}

            {/* Infinite Canvas Layer */}
            <div
              className="editor-canvas-layer"
              style={{
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              <ConnectorSvgLayer
                instanceId={`lienzo-${hiloId}`}
                connectors={renderableConnectors}
                selectedId={selectedConnectorId}
                readOnly={readOnly}
                defaultStyle={{
                  kind: 'arrow',
                  anchor: 'edge',
                  curve: 'curved',
                  strokeStyle: 'solid',
                  strokeWidth: 2,
                  endCap: 'arrow',
                  color: '#756357',
                }}
                clientToWorld={(clientX, clientY) => {
                  const rect = canvasRef.current?.getBoundingClientRect();
                  const vp = viewportRef.current;
                  if (!rect) return { x: clientX, y: clientY };
                  return {
                    x: (clientX - rect.left - vp.x) / vp.zoom,
                    y: (clientY - rect.top - vp.y) / vp.zoom,
                  };
                }}
                onDragLabelStart={() => {
                  setConnectorPopupPos(null);
                }}
                onCommitLabelT={(connId, labelT) => {
                  handlePatchConnector(connId, { labelT });
                }}
                onSelect={(connId, clientPos) => {
                  if (tool === 'comment') return;
                  if (tool === 'erase') {
                    handleDeleteConnector(connId);
                    return;
                  }
                  setSelectedIds([]);
                  setSelectedConnectorId(connId);
                  setConnectorPopupPos(clientPos);
                }}
              />

              {renderedSpaces.map((sp) => {
                const spaceColor = remapDarkColorOr(sp.color, '#2a9d8f');
                return (
                  <div
                    key={sp.id}
                    className={`canvas-space ${spaceMode !== 'off' && activeSpaceId === sp.id ? 'confined' : ''}`}
                    style={{
                      left: sp.x,
                      top: sp.y,
                      width: sp.width,
                      height: sp.height,
                      borderColor: spaceColor,
                    }}
                  >
                    <div
                      className="canvas-space-badge"
                      style={{ backgroundColor: spaceColor }}
                      onPointerDown={(e) => {
                        if (e.button === 1) return;
                        e.stopPropagation();
                        if (readOnly) return;
                        setActiveSpaceId(sp.id);
                        dragState.current = {
                          kind: 'space-move',
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: sp.x,
                          origY: sp.y,
                          origW: sp.width,
                          origH: sp.height,
                          spaceId: sp.id,
                        };
                      }}
                    >
                      <Grip size={11} />
                      <span>{sp.name}</span>
                    </div>
                    {!readOnly && (
                      <div
                        className="canvas-space-resize"
                        title={t('lienzo.spaces.resize')}
                        onPointerDown={(e) => {
                          if (e.button === 1) return;
                          e.stopPropagation();
                          setActiveSpaceId(sp.id);
                          dragState.current = {
                            kind: 'space-resize',
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: sp.x,
                            origY: sp.y,
                            origW: sp.width,
                            origH: sp.height,
                            spaceId: sp.id,
                          };
                        }}
                      />
                    )}
                  </div>
                );
              })}

              {[...renderedObjects]
                .sort((a, b) => Number(isContainerType(b.type)) - Number(isContainerType(a.type)))
                .map((obj) => (
                  <ErrorBoundary
                    key={obj.id}
                    scope="object"
                    objectFrame={{
                      x: obj.x,
                      y: obj.y,
                      width: obj.width,
                      height: obj.height,
                      rotation: obj.rotation,
                    }}
                    resetKeys={[obj]}
                    onDelete={readOnly ? undefined : () => handleDeleteObject(obj.id, true)}
                  >
                    <CanvasObjectView
                      obj={obj}
                      selected={selectedIdSet.has(obj.id)}
                      readOnly={readOnly}
                      onPointerDown={handleObjectPointerDown}
                      onResizeStart={
                        selectedIds.length <= 1 ? handleObjectResizeStart : undefined
                      }
                      onUpdate={handleUpdateObject}
                      renderLiveBlock={resolvedLiveBlockRenderer}
                      hiloNodes={hilo?.nodes}
                      cardLabels={cardLabels}
                      allWeaves={allWeaves}
                      currentHiloId={hilo?.id}
                      allLienzoObjects={lienzo.objects}
                      nudoEval={nudoEval}
                      onUpdateCard={onUpdateCard}
                      onNavigateToHilo={onNavigateToHilo}
                      onSelectObject={(targetId) => setSingleSelectedId(targetId)}
                      onApplyNudoActions={onApplyNudoActions}
                      isWebExpanded={expandedWebIds.has(obj.id)}
                      onToggleWebExpand={handleToggleWebExpand}
                      onOpenWebFocus={(targetId) => setFocusedWebpageId(targetId)}
                      onEditingWebUrlChange={handleEditingWebUrlChange}
                      onSyncAdvancedMap={readOnly ? undefined : handleSyncAdvancedMap}
                    />
                  </ErrorBoundary>
                ))}

              {/* Ola 3: Marco envolvente de multiselección (2+ objetos) */}
              {multiSelectionBounds && (
                <div
                  className="multi-selection-bounds"
                  style={{
                    left: multiSelectionBounds.x - 6,
                    top: multiSelectionBounds.y - 6,
                    width: multiSelectionBounds.width + 12,
                    height: multiSelectionBounds.height + 12,
                  }}
                />
              )}

              {/* Ola 3: Ventana de selección (marquee) en coordenadas de mundo */}
              {marqueeRect && (() => {
                const box = normalizeMarqueeRect(marqueeRect);
                return (
                  <div
                    className="marquee-selection-box"
                    style={{
                      left: box.left,
                      top: box.top,
                      width: Math.max(1, box.width),
                      height: Math.max(1, box.height),
                    }}
                  />
                );
              })()}

              {/* Capa de pines de comentarios anclados a objetos o coordenadas (Etapa 6c) */}
              <CommentPinLayer
                pins={resolvedCommentPins}
                activeCommentId={activeCommentId}
                pendingPin={pendingCommentPin}
                zoom={viewport.zoom}
                readOnly={readOnly}
                onSelectPin={(id) => {
                  setPendingCommentPin(null);
                  setActiveCommentId(id);
                }}
                onSubmitPendingPin={(text) => handleAddComment(text, pendingCommentPin)}
                onCancelPendingPin={() => setPendingCommentPin(null)}
                onEditComment={handleEditComment}
                onToggleResolve={handleToggleResolveComment}
                onDeleteComment={handleDeleteComment}
                onAddReply={handleAddCommentReply}
                onDeleteReply={handleDeleteCommentReply}
              />
            </div>

            {/* Optional Top Center Pill */}
            {topCenterSlot ? (
              <div className="floating-panel top-center-pill" onPointerDown={(e) => e.stopPropagation()}>
                {topCenterSlot}
              </div>
            ) : (
              onTitleChange && (
                <div className="floating-panel top-center-pill" onPointerDown={(e) => e.stopPropagation()}>
                  <input
                    type="text"
                    className="board-title-input"
                    aria-label={t('lienzo.boardTitleAria')}
                    value={title}
                    readOnly={readOnly}
                    onChange={(e) => onTitleChange(e.target.value)}
                  />
                </div>
              )
            )}

            {/* Left Sidebar (hidden in Focus mode) */}
            {!focusMode && (
              <aside
                className={`floating-panel left-sidebar ${showOverview ? '' : 'overview-collapsed'}`}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="left-sidebar-head">
                  {onNavigateBack ? (
                    <button type="button" className="back-dash-link" onClick={onNavigateBack}>
                      <ArrowLeft size={14} />
                      <span>{backLabel}</span>
                    </button>
                  ) : (
                    <span className="back-dash-link">{backLabel}</span>
                  )}
                  <button
                    type="button"
                    className={`icon-square-btn ${readOnly ? 'active' : ''}`}
                    title={readOnly ? t('lienzo.viewOnly.on') : t('lienzo.viewOnly.off')}
                    aria-label={t('lienzo.viewOnly.aria')}
                    onClick={() => setReadOnly((v) => !v)}
                  >
                    <Eye size={14} />
                  </button>
                </div>

                <div className="mode-tabs">
                  <button
                    type="button"
                    className={`mode-tab ${sidebarTab === 'basic' ? 'active' : ''}`}
                    onClick={() => setSidebarTab('basic')}
                  >
                    {t('lienzo.mode.basic')}
                  </button>
                  <button
                    type="button"
                    className={`mode-tab ${sidebarTab === 'advanced' ? 'active' : ''}`}
                    onClick={() => setSidebarTab('advanced')}
                  >
                    {t('lienzo.mode.advanced')}
                  </button>
                </div>

                <div className="tool-grid-2">
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'select' ? 'active' : ''}`}
                    onClick={() => setTool('select')}
                  >
                    <MousePointer size={13} />
                    <span>{t('lienzo.tool.select')}</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'pan' ? 'active' : ''}`}
                    onClick={() => setTool('pan')}
                  >
                    <Hand size={13} />
                    <span>{t('lienzo.tool.pan')}</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'draw' ? 'active' : ''}`}
                    onClick={() => setTool('draw')}
                  >
                    <Pencil size={13} />
                    <span>{t('lienzo.tool.draw')}</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'erase' ? 'active' : ''}`}
                    onClick={() => setTool('erase')}
                  >
                    <Eraser size={13} />
                    <span>{t('lienzo.tool.erase')}</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'connect' ? 'active' : ''}`}
                    onClick={() => {
                      setTool('connect');
                      setConnectFromId(null);
                    }}
                  >
                    <GitBranch size={13} />
                    <span>{t('lienzo.tool.connect')}</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'nudo' ? 'active' : ''}`}
                    title={tn('nudo.tool.title')}
                    onClick={() => {
                      setTool('nudo');
                      setConnectFromId(null);
                    }}
                  >
                    <Link2 size={13} />
                    <span>{tn('nudo.tool.label')}</span>
                  </button>
                  <button type="button" className="tool-btn" onClick={handleUndo} disabled={undoStack.length === 0}>
                    <Undo2 size={13} />
                    <span>{t('lienzo.tool.undo')}</span>
                  </button>
                  <button type="button" className="tool-btn" onClick={handleRedo} disabled={redoStack.length === 0}>
                    <Redo2 size={13} />
                    <span>{t('lienzo.tool.redo')}</span>
                  </button>
                </div>

                {/* Sección Nudos y Consolidación reactiva */}
                {hilo && (
                  <div className="sidebar-accordion">
                    <button type="button" className="accordion-trigger" onClick={() => toggleSection('nudos')}>
                      <span>{tn('nudo.menu.groupTitle')}</span>
                      {openSections.nudos ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>
                    {openSections.nudos && (
                      <div className="tool-grid-2">
                        <button
                          type="button"
                          className="tool-btn"
                          onClick={() => addObject('nudo-table')}
                        >
                          <Table size={13} />
                          <span>{tn('nudo.add.table')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn"
                          onClick={() => addObject('nudo-rollup')}
                        >
                          <Sigma size={13} />
                          <span>{tn('nudo.add.rollup')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn full"
                          onClick={() => addObject('nudo-alerts')}
                        >
                          <Eye size={13} />
                          <span>{tn('nudo.add.alerts')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Hilo Blocks Section (Etapa 3a) */}
                {hilo && (
                  <div className="sidebar-accordion">
                    <button type="button" className="accordion-trigger" onClick={() => toggleSection('liveBlocks')}>
                      <span>{t('lienzo.section.liveBlocks')}</span>
                      {openSections.liveBlocks ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>
                    {openSections.liveBlocks && (
                      <div className="tool-grid-2">
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveMap'),
                              viewKind: 'mindmap',
                              sourceHiloId: hilo.id,
                              width: 520,
                              height: 320,
                            })
                          }
                        >
                          <Network size={13} />
                          <span>{t('lienzo.add.liveMap')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveTable'),
                              viewKind: 'table',
                              sourceHiloId: hilo.id,
                              width: 480,
                              height: 270,
                            })
                          }
                        >
                          <Table size={13} />
                          <span>{t('lienzo.add.liveTable')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveKanban'),
                              viewKind: 'kanban',
                              groupBy: 'status',
                              sourceHiloId: hilo.id,
                              width: 540,
                              height: 300,
                            })
                          }
                        >
                          <Kanban size={13} />
                          <span>{t('lienzo.add.liveKanban')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveGantt'),
                              viewKind: 'gantt',
                              sourceHiloId: hilo.id,
                              width: 500,
                              height: 260,
                            })
                          }
                        >
                          <GanttChart size={13} />
                          <span>{t('lienzo.add.liveGantt')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveDoc'),
                              viewKind: 'doc',
                              sourceHiloId: hilo.id,
                              width: 440,
                              height: 310,
                            })
                          }
                        >
                          <FileText size={13} />
                          <span>{t('lienzo.add.liveDoc')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveCalendar'),
                              viewKind: 'calendar',
                              sourceHiloId: hilo.id,
                              width: 490,
                              height: 320,
                            })
                          }
                        >
                          <Calendar size={13} />
                          <span>{t('lienzo.add.liveCalendar')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveGallery'),
                              viewKind: 'gallery',
                              sourceHiloId: hilo.id,
                              width: 500,
                              height: 310,
                            })
                          }
                        >
                          <ImageIcon size={13} />
                          <span>{t('lienzo.add.liveGallery')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() =>
                            addObject('hilo-view', {
                              title: t('lienzo.add.liveDeck'),
                              viewKind: 'deck',
                              deckSubViews: resolveDeckSubViews(undefined, deckPanels),
                              sourceHiloId: hilo.id,
                              width: 680,
                              height: 340,
                            })
                          }
                        >
                          <LayoutGrid size={13} />
                          <span>{t('lienzo.add.liveDeck')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() => {
                            let targetHilo = hilo;
                            let firstCard = hilo.nodes.find((n) => n.kind !== 'widget');
                            if (!firstCard && allWeaves && allWeaves.length > 0) {
                              const picked = pickFallbackHiloInScope(
                                hilo,
                                allWeaves,
                                folders ?? [],
                                (w) => w.nodes.some((n) => n.kind !== 'widget')
                              );
                              if (picked) {
                                targetHilo = picked;
                                firstCard = picked.nodes.find((n) => n.kind !== 'widget');
                              }
                            }
                            if (!firstCard) {
                              showToast(t('lienzo.toast.noCardsToLink'));
                              return;
                            }
                            addObject('hilo-card', {
                              title: firstCard.title,
                              targetCardId: firstCard.id,
                              sourceHiloId: targetHilo.id,
                              width: 280,
                              height: 190,
                            });
                          }}
                        >
                          <StickyNote size={13} />
                          <span>{t('lienzo.add.liveCard')}</span>
                        </button>
                        <button
                          type="button"
                          className="tool-btn primary-fill"
                          onClick={() => {
                            const other =
                              (allWeaves &&
                                pickFallbackHiloInScope(hilo, allWeaves, folders ?? [])) ??
                              hilo;
                            addObject('hilo-ref', {
                              title: other.title,
                              targetHiloId: other.id,
                              width: 270,
                              height: 155,
                            });
                          }}
                        >
                          <Link2 size={13} />
                          <span>{t('lienzo.add.liveRef')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Insert Section */}
                <div className="sidebar-accordion">
                  <button type="button" className="accordion-trigger" onClick={() => toggleSection('insert')}>
                    <span>{t('lienzo.section.insert')}</span>
                    {openSections.insert ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {openSections.insert && (
                    <div className="tool-grid-2">
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('sticky')}>
                        <StickyNote size={13} />
                        <span>{t('lienzo.add.sticky')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('text')}>
                        <Type size={13} />
                        <span>{t('lienzo.add.text')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('richtext')}>
                        <Type size={13} />
                        <span>{t('lienzo.add.richtext')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('markdown')}>
                        <FileText size={13} />
                        <span>{t('lienzo.add.markdown')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('shape')}>
                        <Square size={13} />
                        <span>{t('lienzo.add.shape')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('table')}>
                        <Table size={13} />
                        <span>{t('lienzo.add.table')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('image')}>
                        <ImageIcon size={13} />
                        <span>{t('lienzo.add.image')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('code-snippet')}>
                        <FileCode size={13} />
                        <span>{t('lienzo.add.codeSnippet')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Frames & containers */}
                <div className="sidebar-accordion">
                  <button type="button" className="accordion-trigger" onClick={() => toggleSection('frames')}>
                    <span>{t('lienzo.section.frames')}</span>
                    {openSections.frames ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {openSections.frames && (
                    <div className="tool-grid-2">
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('frame')}>
                        <Frame size={13} />
                        <span>{t('lienzo.add.frame')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('swimlanes')}>
                        <Rows3 size={13} />
                        <span>{t('lienzo.add.swimlanes')}</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('matrix')}>
                        <Grid2x2 size={13} />
                        <span>{t('lienzo.add.matrix')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Advanced-only sections */}
                {sidebarTab === 'advanced' && (
                  <>
                    {/* Diagrams */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('diagrams')}>
                        <span>{t('lienzo.section.diagrams')}</span>
                        {openSections.diagrams ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.diagrams && (
                        <div className="tool-grid-2">
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('smartart')}>
                            <Layers size={13} />
                            <span>{t('lienzo.add.smartart')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('flowchart')}>
                            <Workflow size={13} />
                            <span>{t('lienzo.add.flowchart')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('process', { title: t('lienzo.add.process') })}
                          >
                            <Workflow size={13} />
                            <span>{t('lienzo.add.process')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('hierarchy', { title: t('lienzo.add.mindmap'), diagramKind: 'mindmap' })}
                          >
                            <Network size={13} />
                            <span>{t('lienzo.add.mindmap')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('hierarchy', { title: t('lienzo.add.orgchart'), diagramKind: 'org' })}
                          >
                            <Network size={13} />
                            <span>{t('lienzo.add.orgchart')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('fishbone')}>
                            <GitBranch size={13} />
                            <span>{t('lienzo.add.fishbone')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('erd')}>
                            <Database size={13} />
                            <span>{t('lienzo.add.erd')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('sequence')}>
                            <Code2 size={13} />
                            <span>{t('lienzo.add.sequence')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('venn')}>
                            <Layers size={13} />
                            <span>{t('lienzo.add.venn')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('timeline')}>
                            <GanttChart size={13} />
                            <span>{t('lienzo.add.timeline')}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Charts */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('charts')}>
                        <span>{t('lienzo.section.charts')}</span>
                        {openSections.charts ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.charts && (
                        <div className="tool-grid-2">
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.bar'), chartKind: 'bar' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.bar')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.stacked'), chartKind: 'stacked' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.stacked')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.line'), chartKind: 'line' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.line')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.area'), chartKind: 'area' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.area')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.pie'), chartKind: 'pie' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.pie')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.donut'), chartKind: 'donut' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.donut')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.scatter'), chartKind: 'scatter' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.scatter')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.radar'), chartKind: 'radar' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.radar')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.funnel'), chartKind: 'funnel' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.funnel')}</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: t('lienzo.chart.gauge'), chartKind: 'gauge' })}
                          >
                            <BarChart3 size={13} />
                            <span>{t('lienzo.chart.short.gauge')}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Planning & Data */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('planning')}>
                        <span>{t('lienzo.section.planning')}</span>
                        {openSections.planning ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.planning && (
                        <div className="tool-grid-2">
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('spreadsheet')}>
                            <Table size={13} />
                            <span>{t('lienzo.add.spreadsheet')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('calendar')}>
                            <Calendar size={13} />
                            <span>{t('lienzo.add.calendar')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('gantt')}>
                            <GanttChart size={13} />
                            <span>{t('lienzo.add.gantt')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('kanban')}>
                            <Kanban size={13} />
                            <span>{t('lienzo.add.kanban')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('hub')}>
                            <LayoutGrid size={13} />
                            <span>{t('lienzo.add.hub')}</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('equation')}>
                            <Sigma size={13} />
                            <span>{t('lienzo.add.equation')}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Embeds */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('embeds')}>
                        <span>{t('lienzo.section.embeds')}</span>
                        {openSections.embeds ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.embeds && (
                        <>
                          <div className="sub-label">{t('lienzo.embeds.insert')}</div>
                          <div className="tool-grid-2">
                            <button type="button" className="tool-btn primary-fill" onClick={() => addObject('video')}>
                              <Video size={13} />
                              <span>{t('lienzo.add.video')}</span>
                            </button>
                            <button type="button" className="tool-btn primary-fill" onClick={() => addObject('webpage')}>
                              <Globe size={13} />
                              <span>{t('lienzo.add.webpage')}</span>
                            </button>
                            <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('html')}>
                              <Code2 size={13} />
                              <span>{t('lienzo.add.html')}</span>
                            </button>
                          </div>
                          <div className="sub-label">{t('lienzo.embeds.documents')}</div>
                          <div className="tool-grid-2">
                            <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('pdf')}>
                              <FileText size={13} />
                              <span>{t('lienzo.add.pdf')}</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Present */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('present')}>
                        <span>{t('lienzo.section.present')}</span>
                        {openSections.present ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.present && (
                        <div className="tool-grid-2">
                          <button
                            type="button"
                            className="tool-btn primary-fill full"
                            onClick={() => {
                              const frames = lienzo.objects.filter((o) => o.type === 'frame');
                              if (frames.length === 0) {
                                showToast(t('lienzo.present.noFrames'));
                                return;
                              }
                              setPresentIdx(0);
                              const f = frames[0];
                              focusOnSpace({
                                id: f.id,
                                name: f.title || t('lienzo.add.frame'),
                                x: f.x,
                                y: f.y,
                                width: f.width,
                                height: f.height,
                              });
                            }}
                          >
                            <Play size={13} />
                            <span>{t('lienzo.present.start')}</span>
                          </button>
                          <button type="button" className="tool-btn full" onClick={() => addObject('frame')}>
                            <Plus size={13} />
                            <span>{t('lienzo.present.addFrame')}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Templates stub (Etapa 3c) */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('templates')}>
                        <span>{t('lienzo.section.templates')}</span>
                        {openSections.templates ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.templates && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            style={{ fontSize: 11 }}
                            onClick={() => {
                              if (onOpenTemplatesModal) {
                                onOpenTemplatesModal();
                              } else {
                                setTemplatesModalOpen(true);
                              }
                            }}
                          >
                            {t('lienzo.templates.insertBtn')}
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Export */}
                <div className="sidebar-accordion">
                  <button type="button" className="accordion-trigger" onClick={() => toggleSection('io')}>
                    <span>{t('lienzo.section.export')}</span>
                    {openSections.io ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {openSections.io && (
                    <div className="tool-grid-2">
                      <button type="button" className="tool-btn" onClick={exportLienzoJson}>
                        <Download size={12} />
                        <span>JSON</span>
                      </button>
                      <button type="button" className="tool-btn" onClick={exportCsv}>
                        <Download size={12} />
                        <span>CSV</span>
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            )}

            {/* Bottom Left: Overview Minimap & Zoom Bar */}
            <div className="bottom-left-stack" onPointerDown={(e) => e.stopPropagation()}>
              {!focusMode && (
                <LienzoMinimap
                  objects={renderedObjects}
                  viewport={viewport}
                  canvasSize={canvasSize}
                  showOverview={showOverview}
                  onToggleOverview={() => setShowOverview((v) => !v)}
                  onViewportPreview={(nextVp) => {
                    viewportRef.current = nextVp;
                    setViewport(nextVp);
                  }}
                  onViewportCommit={commitViewport}
                />
              )}

              <div className="floating-panel zoom-bar">
                <button
                  type="button"
                  className="icon-square-btn"
                  aria-label={t('lienzo.zoom.out')}
                  onClick={() => setZoom(viewport.zoom - 0.1)}
                >
                  <Minus size={13} />
                </button>
                <span className="zoom-pct">{Math.round(viewport.zoom * 100)}%</span>
                <button
                  type="button"
                  className="icon-square-btn"
                  aria-label={t('lienzo.zoom.in')}
                  onClick={() => setZoom(viewport.zoom + 0.1)}
                >
                  <Plus size={13} />
                </button>
                <button
                  type="button"
                  className="icon-square-btn"
                  title={t('lienzo.zoom.fit')}
                  aria-label={t('lienzo.zoom.fit')}
                  onClick={() => commitViewport({ x: 80, y: 80, zoom: 0.75 })}
                >
                  <Maximize2 size={13} />
                </button>
                <button
                  type="button"
                  className="icon-square-btn"
                  title={t('lienzo.zoom.reset')}
                  aria-label={t('lienzo.zoom.reset')}
                  onClick={() => commitViewport({ x: 60, y: 60, zoom: 1 })}
                >
                  <Crosshair size={13} />
                </button>
              </div>
            </div>

            {/* Spaces Popover */}
            {spacesOpen && (
              <div
                data-menu-root
                className="floating-panel spaces-popover"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="spaces-popover-head">
                  <span>{t('lienzo.spaces.title', { count: spaces.length })}</span>
                  <button
                    type="button"
                    className="spaces-close-btn"
                    aria-label={t('lienzo.spaces.close')}
                    onClick={() => setSpacesOpen(false)}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="spaces-mode-tabs" role="tablist" aria-label={t('lienzo.spaces.modeAria')}>
                  {(['off', 'guided', 'assigned'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={spaceMode === m}
                      className={`spaces-mode-tab ${spaceMode === m ? 'active' : ''}`}
                      onClick={() => setBoardSpaceMode(m)}
                    >
                      {getSpaceModeLabel(m)}
                    </button>
                  ))}
                </div>

                <p className="spaces-caption">
                  {spaceMode === 'off'
                    ? t('lienzo.spaces.caption.off')
                    : spaceMode === 'guided'
                      ? t('lienzo.spaces.caption.guided')
                      : t('lienzo.spaces.caption.assigned')}
                </p>

                <button type="button" className="spaces-add-btn" onClick={addSpaceRegion}>
                  <Plus size={13} />
                  <span>{t('lienzo.spaces.addRegion')}</span>
                </button>

                {spaces.length > 0 && (
                  <div className="spaces-list">
                    {spaces.map((sp) => (
                      <div
                        key={sp.id}
                        className={`space-row ${activeSpaceId === sp.id ? 'active' : ''}`}
                      >
                        <input
                          type="text"
                          className="space-name-input"
                          value={sp.name}
                          aria-label={t('lienzo.spaces.nameAria')}
                          onFocus={() => setActiveSpaceId(sp.id)}
                          onChange={(e) => renameSpaceRegion(sp.id, e.target.value)}
                        />
                        <button
                          type="button"
                          className="space-row-btn"
                          title={t('lienzo.spaces.focus')}
                          aria-label={`${t('lienzo.spaces.focus')}: ${sp.name}`}
                          onClick={() => focusOnSpace(sp)}
                        >
                          <Crosshair size={12} />
                        </button>
                        <button
                          type="button"
                          className="space-row-btn danger"
                          title={t('lienzo.spaces.delete')}
                          aria-label={`${t('lienzo.spaces.delete')}: ${sp.name}`}
                          onClick={() => deleteSpaceRegion(sp.id)}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Bottom Center Floating Bar */}
            <div className="floating-panel bottom-center-bar" onPointerDown={(e) => e.stopPropagation()}>
              <span className="bottom-bar-item" style={{ cursor: 'default' }}>
                <Users size={14} />
                <span>1</span>
              </span>
              <span className="bottom-bar-sep" />
              <button
                type="button"
                className={`bottom-bar-item ${focusMode ? 'active' : ''}`}
                onClick={() => setFocusMode((v) => !v)}
              >
                <Crosshair size={14} />
                <span>{t('lienzo.bar.focus')}</span>
              </button>
              <button
                type="button"
                className={`bottom-bar-item ${activeDrawer === 'comments' || tool === 'comment' ? 'active' : ''}`}
                onClick={() => setActiveDrawer((d) => (d === 'comments' ? null : 'comments'))}
              >
                <MessageSquare size={14} />
                <span>
                  {t('lienzo.bar.comments')}
                  {openCommentsCount > 0 ? ` (${openCommentsCount})` : ''}
                </span>
              </button>
              <button
                type="button"
                className={`bottom-bar-item ${spacesOpen ? 'active' : ''}`}
                onClick={() => setSpacesOpen((v) => !v)}
              >
                <BoxSelect size={14} />
                <span>{t('lienzo.bar.spaces')}</span>
              </button>
              {/* M4: Toggle «Atenuar cables» en .bottom-center-bar */}
              {nudoEval?.hasAnyNudo && (
                <>
                  <span className="bottom-bar-sep" />
                  <button
                    type="button"
                    className={`bottom-bar-item ${dimNudoCables ? 'active' : ''}`}
                    title={tn('nudo.toolbar.dimCablesTitle')}
                    onClick={() => setDimNudoCables((v) => !v)}
                  >
                    <Link2 size={14} />
                    <span>
                      {dimNudoCables
                        ? tn('nudo.toolbar.dimCablesOn')
                        : tn('nudo.toolbar.dimCables')}
                    </span>
                  </button>
                </>
              )}
            </div>

            {/* Right-Side Multi-Selection Batch Inspector (Ola 3) */}
            {selectedObjects.length >= 2 && !focusMode && !activeDrawer && (
              <MultiSelectionPanel
                selectedObjects={selectedObjects}
                internalConnectorCount={multiInternalConnectorCount}
                readOnly={readOnly}
                onAlign={handleAlignSelection}
                onDistribute={handleDistributeSelection}
                onBatchColor={handleBatchColorSelection}
                onToggleLockAll={handleToggleLockSelection}
                onDuplicateGroup={handleDuplicateSelection}
                onDeleteGroup={handleDeleteSelection}
                onClose={() => setSelectedIds([])}
              />
            )}

            {/* Right-Side Object Properties Inspector */}
            {selectedObj && !focusMode && !activeDrawer && (
              <PropertiesPanel
                obj={selectedObj}
                sameTypeCount={lienzo.objects.filter((o) => o.type === selectedObj.type).length}
                readOnly={readOnly}
                hiloNodes={hilo?.nodes}
                allWeaves={allWeaves}
                currentHiloId={hilo?.id}
                currentHilo={hilo}
                folders={folders}
                projects={projects}
                onPromoteToCard={onPromoteToCard ? handlePromoteObject : undefined}
                onSaveToPocket={onSaveToPocket ? handleSaveObjectToPocket : undefined}
                onUpdate={handleUpdateObject}
                onDelete={handleDeleteObject}
                onDuplicate={handleDuplicateObject}
                onLayer={handleLayerObject}
                onAddStickyInside={handleAddStickyInside}
                onArrangeInside={handleArrangeInside}
                nudoEval={nudoEval}
                onQuickConnectNudo={handleQuickConnectNudo}
                isWebExpanded={expandedWebIds.has(selectedObj.id)}
                onToggleWebExpand={handleToggleWebExpand}
                onOpenWebFocus={(targetId) => setFocusedWebpageId(targetId)}
                onSyncAdvancedMap={readOnly ? undefined : handleSyncAdvancedMap}
                onOpenComments={() => {
                  setActiveDrawer('comments');
                  if (!readOnly) {
                    const anchor: CommentAnchorTarget = {
                      kind: 'object',
                      targetId: selectedObj.id,
                      offsetX: Math.max(12, selectedObj.width - 14),
                      offsetY: 14,
                    };
                    setActiveCommentId(null);
                    setPendingCommentPin({
                      x: Math.round(selectedObj.x + (anchor.offsetX ?? 12)),
                      y: Math.round(selectedObj.y + (anchor.offsetY ?? 14)),
                      anchor,
                      targetLabel: selectedObj.title || getLienzoTypeLabel(selectedObj.type),
                    });
                  }
                }}
                onClose={() => setSelectedIds([])}
              />
            )}

            {/* Connector Properties Editor Popover (Paridad con vista Mapa + pestaña Nudo C2) */}
            {selectedConnector && connectorPopupPos && !readOnly && (() => {
              const fromObj = lienzo.objects.find((o) => o.id === selectedConnector.fromId);
              const toObj = lienzo.objects.find((o) => o.id === selectedConnector.toId);
              const nudoCls =
                fromObj && toObj
                  ? classifyNudoConnection(
                      fromObj,
                      toObj,
                      lienzo.connectors,
                      selectedConnector.id
                    )
                  : { allowedModes: [], defaultMode: null, cycleBlockedModes: [] };

              return (
                <ConnectorEditorPopover
                  connector={selectedConnector}
                  defaultStyle={{
                    kind: 'arrow',
                    anchor: 'edge',
                    curve: 'curved',
                    strokeStyle: 'solid',
                    strokeWidth: 2,
                    endCap: 'arrow',
                    color: '#756357',
                  }}
                  position={connectorPopupPos}
                  hasVisibleLabelPill={
                    selectedConnector.kind === 'nudo' ||
                    Boolean((selectedConnector.label ?? '').trim())
                  }
                  onPatch={(patch) => handlePatchConnector(selectedConnector.id, patch)}
                  onDelete={() => handleDeleteConnector(selectedConnector.id)}
                  nudoContext={{
                    nudo: selectedConnector.nudo,
                    classification: nudoCls,
                    evalState: nudoEval?.connectorStates[selectedConnector.id],
                    ruleResult: nudoEval?.ruleResults[selectedConnector.id],
                    sourceCatalog: fromObj ? nudoEval?.sourceColumnsByObjectId[fromObj.id] : undefined,
                    targetCatalog: toObj ? nudoEval?.sourceColumnsByObjectId[toObj.id] : undefined,
                    targetObject: toObj,
                    onUpdateNudo: (nextNudo) =>
                      handlePatchConnector(selectedConnector.id, { kind: 'nudo', nudo: nextNudo }),
                    onApplyActions: onApplyNudoActions,
                    onFocusTarget: (targetId) => {
                      setSelectedConnectorId(null);
                      setConnectorPopupPos(null);
                      setFocusMode(false);
                      setActiveDrawer(null);
                      setSingleSelectedId(targetId);
                    },
                  }}
                  onActivateNudo={() => {
                    if (!fromObj || !toObj) return;
                    const defaultNudo = createDefaultNudoConfig(fromObj, toObj);
                    if (!defaultNudo) {
                      showToast(tn('nudo.toast.incompatible'));
                      return;
                    }
                    handlePatchConnector(selectedConnector.id, {
                      kind: 'nudo',
                      nudo: defaultNudo,
                    });
                  }}
                />
              );
            })()}

            {/* Right Panel */}
            {!focusMode && (
              <aside className="floating-panel right-panel" onPointerDown={(e) => e.stopPropagation()}>
                <div className="right-panel-head">
                  <span>{t('lienzo.panel.localBoard')}</span>
                  <span className="right-panel-status">
                    {t('lienzo.panel.objectsCount', { count: lienzo.objects.length })}
                  </span>
                </div>

                <button type="button" className="tool-btn primary-fill" onClick={exportLienzoJson}>
                  <Share2 size={13} />
                  <span>{t('lienzo.panel.exportJson')}</span>
                </button>

                <div className="tool-grid-2">
                  <button
                    type="button"
                    className={`tool-btn ${activeDrawer === 'comments' ? 'active' : ''}`}
                    onClick={() => setActiveDrawer((d) => (d === 'comments' ? null : 'comments'))}
                  >
                    <MessageSquare size={13} />
                    <span>{t('lienzo.bar.comments')}</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${activeDrawer === 'history' ? 'active' : ''}`}
                    onClick={() => setActiveDrawer((d) => (d === 'history' ? null : 'history'))}
                  >
                    <History size={13} />
                    <span>{t('lienzo.panel.history')}</span>
                  </button>
                </div>
              </aside>
            )}

            {/* Comments / History Drawer */}
            {activeDrawer === 'comments' && (
              <CommentsDrawer
                className="floating-panel side-drawer"
                style={{ padding: 12 }}
                pins={resolvedCommentPins}
                activeCommentId={activeCommentId}
                pinMode={tool === 'comment'}
                readOnly={readOnly}
                onTogglePinMode={() => {
                  setPendingCommentPin(null);
                  setTool((prev) => (prev === 'comment' ? 'select' : 'comment'));
                }}
                onClose={() => {
                  setActiveDrawer(null);
                  if (tool === 'comment') setTool('select');
                }}
                onCreateComment={(text) => handleAddComment(text, null)}
                onFocusComment={handleFocusCommentPin}
                onEditComment={handleEditComment}
                onToggleResolve={handleToggleResolveComment}
                onDeleteComment={handleDeleteComment}
                onAddReply={handleAddCommentReply}
                onDeleteReply={handleDeleteCommentReply}
              />
            )}
            {activeDrawer === 'history' && (
              <div
                data-menu-root
                className="floating-panel side-drawer"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontWeight: 600 }}>
                  <span>{t('lienzo.drawer.history')}</span>
                  <button type="button" className="icon-btn-sm" onClick={() => setActiveDrawer(null)}>
                    {t('common.close')}
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {undoStack.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {t('lienzo.drawer.noHistory')}
                      </div>
                    ) : (
                      <>
                        <button type="button" className="tool-btn primary-fill" onClick={handleUndo}>
                          <Undo2 size={12} />
                          <span>{t('lienzo.drawer.undoLast', { count: undoStack.length })}</span>
                        </button>
                        {[...undoStack].reverse().map((cmd, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: '6px 8px',
                              background: 'var(--bg-surface-2)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: 6,
                              fontSize: 11,
                              display: 'flex',
                              justifyContent: 'space-between',
                            }}
                          >
                            <span>#{undoStack.length - idx}</span>
                            <span>{describeCommand(cmd)}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
              </div>
            )}

            {/* Modal lazy de 54 Plantillas (inserción visual standalone o híbrida Opción B) */}
            {templatesModalOpen && (() => {
              const PlantillasGalleryComp = LazyPlantillasGallery.getComponent(templatesRetryNonce);
              return (
                <ErrorBoundary
                  scope="section"
                  sectionTitle="Catálogo de plantillas"
                  onRetry={() => setTemplatesRetryNonce((n) => n + 1)}
                  onGoHub={() => setTemplatesModalOpen(false)}
                >
                  <Suspense
                    fallback={
                      <div
                        className="fixed inset-0 z-[120] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <div className="rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] px-6 py-4 text-sm font-medium text-[#7a6855] shadow-xl">
                          Cargando catálogo de plantillas...
                        </div>
                      </div>
                    }
                  >
                    <PlantillasGalleryComp
                      mode="lienzo-modal"
                      viewportCenter={getViewportCenter()}
                      onInsertStandalone={(built, templateTitle) => {
                        if (built.objects.length > 0) {
                          dispatchCommand({
                            type: 'batch',
                            commands: [
                              { type: 'addObjects', objects: built.objects },
                              ...built.connectors.map((connector) => ({
                                type: 'addConnector' as const,
                                connector,
                              })),
                              ...(built.spaces ?? []).map((space) => ({
                                type: 'addSpace' as const,
                                space,
                              })),
                            ],
                          });
                          setSingleSelectedId(built.objects[0].id);
                        }
                        setTemplatesModalOpen(false);
                        showToast(t('templates.insertedToast', { title: templateTitle }));
                      }}
                      onInsertHybridIntoHilo={
                        onInsertHybridIntoHilo
                          ? (payload, templateTitle) => {
                              setTemplatesModalOpen(false);
                              onInsertHybridIntoHilo(payload, templateTitle);
                            }
                          : undefined
                      }
                      onClose={() => setTemplatesModalOpen(false)}
                    />
                  </Suspense>
                </ErrorBoundary>
              );
            })()}

            {/* Bloque I — Modal Modo Foco para Tarjeta Web (lazy + Suspense local para no disparar RouteFallback) */}
            {focusedWebpageId && (() => {
              const focusedWebObj = lienzo.objects.find((o) => o.id === focusedWebpageId);
              if (!focusedWebObj || focusedWebObj.type !== 'webpage' || !focusedWebObj.url) {
                return null;
              }
              const WebFocusModalComp = LazyWebFocusModal.getComponent(0);
              return (
                <Suspense fallback={null}>
                  <WebFocusModalComp
                    url={focusedWebObj.url}
                    title={focusedWebObj.title}
                    readOnly={readOnly || Boolean(focusedWebObj.locked)}
                    driveFolderView={
                      focusedWebObj.webDriveFolderView === 'list' ? 'list' : 'grid'
                    }
                    onChangeDriveFolderView={(view) =>
                      handleUpdateObject(focusedWebObj.id, { webDriveFolderView: view })
                    }
                    onClose={() => setFocusedWebpageId(null)}
                  />
                </Suspense>
              );
            })()}

            {/* Bloque II — Modal de confirmación para Mapa Avanzado (> 25 tarjetas o Nudos previos) */}
            {pendingAdvancedMapObjId && (() => {
              const mapObj = lienzo.objects.find((o) => o.id === pendingAdvancedMapObjId);
              if (!mapObj) return null;
              const resolved = resolveMapSourceHilo(mapObj);
              if (!resolved.hilo) return null;
              const attachedNudosCount = lienzo.connectors.filter(
                (c) => c.kind === 'nudo' && (c.fromId === mapObj.id || c.toId === mapObj.id)
              ).length;
              return (
                <AdvancedMapConfirmModal
                  mapObj={mapObj}
                  sourceHilo={resolved.hilo}
                  attachedNudosCount={attachedNudosCount}
                  onConfirm={(sel) => executeConvertToAdvancedMap(mapObj, sel)}
                  onClose={() => setPendingAdvancedMapObjId(null)}
                />
              );
            })()}
          </div>
        </div>
      </FlushRegistryProvider>
    );
  }
);

export default LienzoWorkspace;

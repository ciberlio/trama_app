import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import {
  DEFAULT_CARD_LABELS,
  DEFAULT_DECK_PANELS,
  NODE_COLORS,
  type CardBorderStyle,
  type CardFillStyle,
  type CardLabelDef,
  type CardMediaKind,
  type CardProperty,
  type CardPropertyType,
  type CardShape,
  type CardTextSize,
  type DeckPanelItem,
  type DeckSubView,
  type DocTable,
  type NodePriority,
  type NodeStatus,
  type ViewLens,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveStroke,
  type WidgetKind,
} from '../data/store';
import { CanvasWidgetCard } from './CanvasWidgets';
import { getPriorityLabel, getStatusLabel, getViewLabel, t } from '../i18n/es';
import { useOutsideMenuDismiss, useWorkspaceShortcuts } from '../hooks/useWorkspaceShortcuts';
import {
  collectTablePropertyColumns,
  createDefaultProperty,
  isSystemPropertyType,
  type TablePropertyColDef,
} from '../utils/cardProperties';
import { NewTablePropertyForm, TablePropertyCell } from './table/TablePropertyCell';
import { toSafeExternalHref } from '../utils/urlSafety';
import { UrlQuickPreviewButton } from './web/WebQuickPreviewContext';
import { CardCommentBadge } from './comments/CardCommentBadge';
import { CommentPinLayer, type PendingCommentPin } from './comments/CommentPinLayer';
import type { WorkspaceComment } from '../types/lienzo';
import {
  addReplyInList,
  computeCenterViewportForPoint,
  createWorkspaceComment,
  editCommentInList,
  removeCommentInList,
  removeReplyInList,
  resolveCommentPins,
  toggleResolveCommentInList,
  type CommentAnchorRect,
} from '../utils/commentsOps';

const APPEARANCE_PALETTE = [
  '#5f6b7a',
  '#7c3f12',
  '#ef4444',
  '#ec4899',
  '#f97316',
  '#d97706',
  '#eab308',
  '#84cc16',
  '#22c55e',
  '#10b981',
  '#14b8a6',
  '#06b6d4',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#a855f7',
  '#d946ef',
];

const CARD_ICON_OPTIONS = [
  { value: '', label: 'Ninguno' },
  { value: '🚀', label: 'Cohete' },
  { value: '⭐', label: 'Estrella' },
  { value: '📌', label: 'Chincheta' },
  { value: '🎯', label: 'Objetivo' },
  { value: '💡', label: 'Idea' },
  { value: '🔥', label: 'Fuego' },
  { value: '📁', label: 'Carpeta' },
  { value: '✅', label: 'Hecho' },
  { value: '🧠', label: 'Mente' },
  { value: '🎨', label: 'Paleta' },
];

const PROPERTY_TYPE_OPTIONS: {
  type: CardPropertyType;
  label: string;
  badge: string;
  group: 'type' | 'system';
}[] = [
  { type: 'text', label: 'Texto', badge: 'Aa', group: 'type' },
  { type: 'number', label: 'Número', badge: '#', group: 'type' },
  { type: 'select', label: 'Opciones', badge: '≡', group: 'type' },
  { type: 'multiselect', label: 'Selección múltiple', badge: '☷', group: 'type' },
  { type: 'date', label: 'Fecha', badge: '📅', group: 'type' },
  { type: 'checkbox', label: 'Casilla', badge: '☑', group: 'type' },
  { type: 'user', label: 'Usuario', badge: '👤', group: 'type' },
  { type: 'url', label: 'URL', badge: '🔗', group: 'type' },
  { type: 'relation', label: 'Relación', badge: '⇄', group: 'type' },
  { type: 'created_time', label: 'Fecha de creación', badge: '🕒', group: 'system' },
  { type: 'card_id', label: 'ID de tarjeta', badge: '#', group: 'system' },
  { type: 'media_type', label: 'Tipo de archivo', badge: '🖼', group: 'system' },
  { type: 'sub_cards', label: 'Subtarjetas', badge: '↳', group: 'system' },
  { type: 'connections', label: 'Conexiones', badge: '☍', group: 'system' },
];

function getResponsiveFit(width: number): { zoom: number; pan: { x: number; y: number } } {
  if (width >= 1280) return { zoom: 0.92, pan: { x: 185, y: 36 } };
  if (width >= 640) return { zoom: 0.72, pan: { x: 20, y: 56 } };
  return { zoom: 0.37, pan: { x: 8, y: 110 } };
}

export interface WorkspaceViewport {
  zoom: number;
  pan: { x: number; y: number };
}

interface InteractiveWorkspaceProps {
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  strokes: WeaveStroke[];
  initialView?: ViewLens;
  onChange: (nodes: WeaveCardNode[], edges: WeaveEdge[], strokes: WeaveStroke[], view: ViewLens) => void;
  onViewChange?: (view: ViewLens) => void;
  compactTopPadding?: boolean;
  includeAllLenses?: boolean;
  toolbarPosition?: 'bottom' | 'left';
  topLeftSlot?: React.ReactNode;
  topRightSlot?: React.ReactNode;
  leftToolbarSlot?: React.ReactNode;
  lienzoButtonSlot?: React.ReactNode;
  initialViewport?: WorkspaceViewport;
  onViewportChange?: (viewport: WorkspaceViewport) => void;
  moreViewsIds?: ViewLens[];
  cardLabels?: CardLabelDef[];
  onCardLabelsChange?: (updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[])) => void;
  hiddenViews?: ViewLens[];
  onHiddenViewsChange?: (updater: ViewLens[] | ((prev: ViewLens[]) => ViewLens[])) => void;
  deckPanels?: DeckPanelItem[];
  onDeckPanelsChange?: (updater: DeckPanelItem[] | ((prev: DeckPanelItem[]) => DeckPanelItem[])) => void;
  onSaveToPocket?: (node: WeaveCardNode) => void;
  otherWeaves?: { id: string; title: string }[];
  onStitchToWeave?: (targetWeaveId: string, node: WeaveCardNode) => void;
  embeddedView?: Exclude<ViewLens, 'deck'>;
  // Etapa 6d: Comentarios globales con pines en Vistas del Hilo
  comments?: WorkspaceComment[];
  commentPinMode?: boolean;
  activeCommentId?: string | null;
  highlightedCardId?: string | null;
  focusPinRequest?: { x: number; y: number; switchToMap?: boolean; seq: number } | null;
  onCommentsChange?: (updater: (prev: WorkspaceComment[]) => WorkspaceComment[]) => void;
  onSelectComment?: (id: string | null) => void;
  onOpenCardComments?: (cardId: string, cardTitle: string) => void;
  onCancelCommentPinMode?: () => void;
}

const ALL_LENSES: { id: ViewLens; label: string; icon: string }[] = [
  { id: 'mindmap', label: getViewLabel('mindmap'), icon: 'hub' },
  { id: 'doc', label: getViewLabel('doc'), icon: 'description' },
  { id: 'table', label: getViewLabel('table'), icon: 'table_chart' },
  { id: 'kanban', label: getViewLabel('kanban'), icon: 'view_kanban' },
  { id: 'gantt', label: getViewLabel('gantt'), icon: 'calendar_view_week' },
  { id: 'calendar', label: getViewLabel('calendar'), icon: 'calendar_month' },
  { id: 'gallery', label: getViewLabel('gallery'), icon: 'image' },
  { id: 'deck', label: getViewLabel('deck'), icon: 'dashboard' },
  { id: 'slide', label: getViewLabel('slide'), icon: 'slideshow' },
];

const DECK_VIEW_OPTIONS: { id: DeckSubView; label: string; icon: string }[] = ALL_LENSES.filter(
  (l): l is { id: DeckSubView; label: string; icon: string } => l.id !== 'deck'
);

const HERO_LENSES: { id: ViewLens; label: string; icon: string }[] = [
  { id: 'mindmap', label: getViewLabel('mindmap'), icon: 'hub' },
  { id: 'doc', label: getViewLabel('doc'), icon: 'description' },
  { id: 'table', label: getViewLabel('table'), icon: 'table_chart' },
  { id: 'kanban', label: getViewLabel('kanban'), icon: 'view_kanban' },
  { id: 'slide', label: getViewLabel('slide'), icon: 'slideshow' },
];

export function InteractiveWorkspace({
  nodes,
  edges,
  strokes,
  initialView = 'mindmap',
  onChange,
  onViewChange,
  compactTopPadding = false,
  includeAllLenses = true,
  toolbarPosition = 'bottom',
  topLeftSlot,
  topRightSlot,
  leftToolbarSlot,
  lienzoButtonSlot,
  initialViewport,
  onViewportChange,
  moreViewsIds,
  cardLabels: controlledLabels,
  onCardLabelsChange,
  hiddenViews: controlledHiddenViews,
  onHiddenViewsChange,
  deckPanels: controlledDeckPanels,
  onDeckPanelsChange,
  onSaveToPocket,
  otherWeaves = [],
  onStitchToWeave,
  embeddedView,
  comments = [],
  commentPinMode = false,
  activeCommentId = null,
  highlightedCardId = null,
  focusPinRequest = null,
  onCommentsChange,
  onSelectComment,
  onOpenCardComments,
  onCancelCommentPinMode,
}: InteractiveWorkspaceProps) {
  const [view, setView] = useState<ViewLens>(embeddedView ?? initialView);
  const initialFit = embeddedView
    ? { zoom: 0.48, pan: { x: 20, y: 20 } }
    : initialViewport ?? getResponsiveFit(typeof window !== 'undefined' ? window.innerWidth : 1440);
  const [zoom, setZoom] = useState(initialFit.zoom);
  const [pan, setPan] = useState(initialFit.pan);
  const [tool, setTool] = useState<'select' | 'draw' | 'erase'>('select');
  const preserveViewportRef = useRef<boolean>(Boolean(initialViewport));
  const viewportFirstMountRef = useRef<boolean>(true);
  const onViewportChangeRef = useRef(onViewportChange);
  onViewportChangeRef.current = onViewportChange;

  useEffect(() => {
    if (embeddedView) {
      setView(embeddedView);
    }
  }, [embeddedView]);

  useEffect(() => {
    if (embeddedView) return;
    if (viewportFirstMountRef.current) {
      viewportFirstMountRef.current = false;
      return;
    }
    preserveViewportRef.current = true;
    onViewportChangeRef.current?.({ zoom, pan });
  }, [zoom, pan, embeddedView]);

  useEffect(() => {
    if (embeddedView) return;
    const onResize = () => {
      if (preserveViewportRef.current) return;
      const next = getResponsiveFit(window.innerWidth);
      setZoom(next.zoom);
      setPan(next.pan);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [embeddedView]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inlineEdit, setInlineEdit] = useState<{
    nodeId: string;
    field: 'title' | 'notes';
  } | null>(null);
  const dragMovedRef = useRef(false);
  const [pendingCommentPin, setPendingCommentPin] = useState<PendingCommentPin | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [connectKind, setConnectKind] = useState<'arrow' | 'branch'>('arrow');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [widgetMenuOpen, setWidgetMenuOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [canvasSearchOpen, setCanvasSearchOpen] = useState(false);
  const [canvasSearchQuery, setCanvasSearchQuery] = useState('');
  const [showGrid, setShowGrid] = useState(true);
  const [copiedNode, setCopiedNode] = useState<WeaveCardNode | null>(null);
  const [selectedSubtreeIds, setSelectedSubtreeIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [marqueeRect, setMarqueeRect] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const marqueeInitialRef = useRef<Set<string>>(new Set());
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [edgePopupPos, setEdgePopupPos] = useState<{ x: number; y: number } | null>(null);
  const [edgeColorOpen, setEdgeColorOpen] = useState(false);
  const [multiColorOpen, setMultiColorOpen] = useState(false);
  const [propMenuOpen, setPropMenuOpen] = useState(false);
  const [newPropName, setNewPropName] = useState('');
  const [propOptionDraft, setPropOptionDraft] = useState<Record<string, string>>({});
  const [localLabels, setLocalLabels] = useState<CardLabelDef[]>(DEFAULT_CARD_LABELS);
  const labels = controlledLabels ?? localLabels;
  const setLabels: React.Dispatch<React.SetStateAction<CardLabelDef[]>> = (updater) => {
    if (onCardLabelsChange) {
      onCardLabelsChange(updater);
    } else {
      setLocalLabels(updater);
    }
  };
  const [labelMenuOpen, setLabelMenuOpen] = useState(false);
  const [labelSearch, setLabelSearch] = useState('');
  const [boardGroupBy, setBoardGroupBy] = useState<'status' | 'label'>('status');
  const [viewDockOpen, setViewDockOpen] = useState(false);
  const [moreViewsOpen, setMoreViewsOpen] = useState(false);
  const [localHiddenViews, setLocalHiddenViews] = useState<ViewLens[]>([]);
  const hiddenViews = controlledHiddenViews ?? localHiddenViews;
  const setHiddenViews: React.Dispatch<React.SetStateAction<ViewLens[]>> = (updater) => {
    if (onHiddenViewsChange) {
      onHiddenViewsChange(updater);
    } else {
      setLocalHiddenViews(updater);
    }
  };

  const [docFullWidth, setDocFullWidth] = useState(false);
  const [docPagesOpen, setDocPagesOpen] = useState(true);
  const [docFilterOpen, setDocFilterOpen] = useState(false);
  const [docFilterField, setDocFilterField] = useState<string>('label');
  const [docFilterOp, setDocFilterOp] = useState<'is' | 'is_not'>('is');
  const [docFilterValue, setDocFilterValue] = useState('');
  const [docCollapsedIds, setDocCollapsedIds] = useState<Set<string>>(new Set());
  const [docActiveId, setDocActiveId] = useState<string | null>(null);
  const [docDragId, setDocDragId] = useState<string | null>(null);
  const [docHeadingOverrides, setDocHeadingOverrides] = useState<Record<string, 'H1' | 'H2' | 'H3'>>({});

  // Board View state (Pictures 21-22)
  const [boardSettingsOpen, setBoardSettingsOpen] = useState(false);
  const [boardFilterOpen, setBoardFilterOpen] = useState(false);
  const [boardFilterField, setBoardFilterField] = useState<string>('label');
  const [boardFilterOp, setBoardFilterOp] = useState<'is' | 'is_not'>('is');
  const [boardFilterValue, setBoardFilterValue] = useState('');
  const [boardShowProps, setBoardShowProps] = useState(true);
  const [boardShowEmpty, setBoardShowEmpty] = useState(true);
  const [boardDragNodeId, setBoardDragNodeId] = useState<string | null>(null);

  // Calendar View state (Pictures 11-12)
  const [calMode, setCalMode] = useState<'month' | 'week'>('month');
  const [calCursor, setCalCursor] = useState<Date>(() => new Date());
  const [calWeekStart, setCalWeekStart] = useState<'monday' | 'sunday'>('monday');
  const [calRowHeight, setCalRowHeight] = useState<'compact' | 'medium' | 'tall'>('medium');
  const [calShowUnscheduled, setCalShowUnscheduled] = useState(true);
  const [calSettingsOpen, setCalSettingsOpen] = useState(false);
  const [calFilterOpen, setCalFilterOpen] = useState(false);
  const [calFilterField, setCalFilterField] = useState<string>('label');
  const [calFilterOp, setCalFilterOp] = useState<'is' | 'is_not'>('is');
  const [calFilterValue, setCalFilterValue] = useState('');
  const [calDragNodeId, setCalDragNodeId] = useState<string | null>(null);

  // Gantt View state (Pictures 1a-1d)
  const [ganttZoom, setGanttZoom] = useState<'hour' | 'day' | 'week' | 'month'>('month');
  const [ganttFilterOpen, setGanttFilterOpen] = useState(false);
  const [ganttFilterField, setGanttFilterField] = useState<string>('label');
  const [ganttFilterOp, setGanttFilterOp] = useState<'is' | 'is_not'>('is');
  const [ganttFilterValue, setGanttFilterValue] = useState('');
  const [ganttCollapsedIds, setGanttCollapsedIds] = useState<Set<string>>(new Set());
  const [ganttCursor, setGanttCursor] = useState<Date>(() => new Date());
  const [ganttDrag, setGanttDrag] = useState<{
    nodeId: string;
    mode: 'move' | 'resize-start' | 'resize-end' | 'move-branch';
    startX: number;
    origStart: string;
    origEnd: string;
    pxPerDay: number;
  } | null>(null);
  const ganttTimelineRef = useRef<HTMLDivElement | null>(null);

  // Gallery View state (Picture 45)
  const [galleryFilterOpen, setGalleryFilterOpen] = useState(false);
  const [galleryFilterField, setGalleryFilterField] = useState<
    'label' | 'status' | 'priority' | 'media' | 'tag'
  >('label');
  const [galleryFilterOp, setGalleryFilterOp] = useState<'is' | 'is_not'>('is');
  const [galleryFilterValue, setGalleryFilterValue] = useState('');
  const [gallerySettingsOpen, setGallerySettingsOpen] = useState(false);
  const [galleryCardSize, setGalleryCardSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [galleryFitCover, setGalleryFitCover] = useState(true);
  const [galleryShowProps, setGalleryShowProps] = useState(true);
  const [gallerySearchOpen, setGallerySearchOpen] = useState(false);
  const [gallerySearch, setGallerySearch] = useState('');

  // Deck View state (M3: unified with WorkspaceContext when controlled)
  const [localDeckPanels, setLocalDeckPanels] = useState<DeckPanelItem[]>(DEFAULT_DECK_PANELS);
  const deckPanels = controlledDeckPanels ?? localDeckPanels;
  const setDeckPanels: React.Dispatch<React.SetStateAction<DeckPanelItem[]>> = (updater) => {
    if (onDeckPanelsChange) {
      onDeckPanelsChange(updater);
    } else {
      setLocalDeckPanels(updater);
    }
  };
  const [deckEditMode, setDeckEditMode] = useState(true);
  const [deckAddOpen, setDeckAddOpen] = useState(false);
  const [deckDragId, setDeckDragId] = useState<string | null>(null);
  const [deckResizing, setDeckResizing] = useState<{
    id: string;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  useEffect(() => {
    if (!deckResizing) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - deckResizing.startX;
      const dy = e.clientY - deckResizing.startY;
      const nextW = Math.max(260, Math.min(1200, Math.round(deckResizing.startW + dx)));
      const nextH = Math.max(260, Math.min(900, Math.round(deckResizing.startH + dy)));
      setDeckPanels((prev) =>
        prev.map((p) => (p.id === deckResizing.id ? { ...p, width: nextW, height: nextH } : p))
      );
    };
    const onUp = () => setDeckResizing(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [deckResizing]);

  const matchesNodeFilter = (
    n: WeaveCardNode,
    field: string,
    op: 'is' | 'is_not',
    value: string
  ) => {
    if (!value.trim()) return true;
    const val = value.trim().toLowerCase();
    let match = false;
    if (field === 'label') {
      match = (n.label || 'Card').toLowerCase() === val;
    } else if (field === 'status') {
      match = n.status.toLowerCase() === val;
    } else if (field === 'priority') {
      match = n.priority.toLowerCase() === val;
    } else if (field === 'tag') {
      match = n.tags.some((t) => t.toLowerCase().includes(val));
    } else if (field.startsWith('prop:')) {
      const pName = field.slice(5);
      const prop = (n.properties ?? []).find((p) => p.name === pName);
      if (prop) {
        const raw = Array.isArray(prop.value)
          ? prop.value.join(',').toLowerCase()
          : String(prop.value ?? '').toLowerCase();
        match = raw.includes(val);
      }
    }
    return op === 'is' ? match : !match;
  };

  const renderViewFilter = (opts: {
    title: string;
    open: boolean;
    setOpen: (v: boolean) => void;
    field: string;
    setField: (f: string) => void;
    op: 'is' | 'is_not';
    setOp: (o: 'is' | 'is_not') => void;
    value: string;
    setValue: (v: string) => void;
  }) => {
    const customPropNames = Array.from(
      new Set(nodes.flatMap((n) => (n.properties ?? []).map((p) => p.name)))
    );
    const labelChoices = Array.from(
      new Set(['Card', ...labels.map((l) => l.name), ...nodes.map((n) => n.label || 'Card')])
    );
    return (
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => opts.setOpen(!opts.open)}
            className={`h-7 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
              opts.open || opts.value.trim()
                ? 'bg-primary/12 border-primary text-primary'
                : 'bg-white border-border text-foreground hover:bg-muted'
            }`}
          >
            <Icon name="tune" className="w-3.5 h-3.5" />
            <span>Filtro</span>
          </button>
          {opts.open && (
            <div className="absolute left-0 top-9 z-50 w-72 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {opts.title}
                </span>
                {opts.value && (
                  <button
                    type="button"
                    onClick={() => opts.setValue('')}
                    className="text-[11px] text-primary hover:underline font-semibold"
                  >
                    Limpiar
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={opts.field}
                  onChange={(e) => {
                    opts.setField(e.target.value);
                    opts.setValue('');
                  }}
                  className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                >
                  <option value="label">Etiqueta</option>
                  <option value="status">Estado</option>
                  <option value="priority">Prioridad</option>
                  <option value="tag">Tag</option>
                  {customPropNames.map((pn) => (
                    <option key={pn} value={`prop:${pn}`}>
                      Prop.: {pn}
                    </option>
                  ))}
                </select>
                <select
                  value={opts.op}
                  onChange={(e) => opts.setOp(e.target.value as 'is' | 'is_not')}
                  className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                >
                  <option value="is">es</option>
                  <option value="is_not">no es</option>
                </select>
              </div>
              {opts.field === 'label' ? (
                <select
                  value={opts.value}
                  onChange={(e) => opts.setValue(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                >
                  <option value="">Todas las etiquetas...</option>
                  {labelChoices.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : opts.field === 'status' ? (
                <select
                  value={opts.value}
                  onChange={(e) => opts.setValue(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                >
                  <option value="">Todos los estados...</option>
                  <option value="Backlog">{getStatusLabel('Backlog')}</option>
                  <option value="In Progress">{getStatusLabel('In Progress')}</option>
                  <option value="Done">{getStatusLabel('Done')}</option>
                </select>
              ) : opts.field === 'priority' ? (
                <select
                  value={opts.value}
                  onChange={(e) => opts.setValue(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                >
                  <option value="">Todas las prioridades...</option>
                  <option value="Low">{getPriorityLabel('Low')}</option>
                  <option value="Medium">{getPriorityLabel('Medium')}</option>
                  <option value="High">{getPriorityLabel('High')}</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={opts.value}
                  onChange={(e) => opts.setValue(e.target.value)}
                  placeholder={
                    opts.field.startsWith('prop:')
                      ? 'Valor (ej. sí, 100, texto)...'
                      : 'Escribe un tag...'
                  }
                  className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px] outline-none focus:border-primary"
                />
              )}
            </div>
          )}
        </div>
        {opts.value.trim() && (
          <button
            type="button"
            onClick={() => opts.setValue('')}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25"
          >
            <span>
              {opts.field.startsWith('prop:')
                ? opts.field.slice(5)
                : opts.field === 'label'
                  ? 'Etiqueta'
                  : opts.field === 'status'
                    ? 'Estado'
                    : opts.field === 'priority'
                      ? 'Prioridad'
                      : 'Tag'}{' '}
              {opts.op === 'is' ? 'es' : 'no es'} "
              {opts.field === 'status'
                ? getStatusLabel(opts.value as NodeStatus)
                : opts.field === 'priority'
                  ? getPriorityLabel(opts.value as NodePriority)
                  : opts.value}
              "
            </span>
            <Icon name="close" className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  };

  const buildDocTree = (
    allNodes: WeaveCardNode[],
    allEdges: WeaveEdge[],
    respectCollapsed = true
  ) => {
    const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
    const childrenMap = new Map<string, string[]>();
    const hasParent = new Set<string>();
    for (const ed of allEdges) {
      if ((ed.kind ?? 'arrow') !== 'branch') continue;
      if (nodeMap.has(ed.source) && nodeMap.has(ed.target) && ed.source !== ed.target) {
        const list = childrenMap.get(ed.source) ?? [];
        if (!list.includes(ed.target)) list.push(ed.target);
        childrenMap.set(ed.source, list);
        hasParent.add(ed.target);
      }
    }
    const roots = allNodes.filter((n) => !hasParent.has(n.id));
    const visited = new Set<string>();
    const ordered: { node: WeaveCardNode; depth: number; childIds: string[] }[] = [];

    const markSubtreeVisited = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);
      for (const cid of childrenMap.get(id) ?? []) {
        markSubtreeVisited(cid);
      }
    };

    const visit = (id: string, depth: number) => {
      if (visited.has(id)) return;
      const node = nodeMap.get(id);
      if (!node) return;
      visited.add(id);
      const childIds = (childrenMap.get(id) ?? []).filter((cid) => !visited.has(cid));
      ordered.push({ node, depth, childIds });
      if (respectCollapsed && docCollapsedIds.has(id)) {
        for (const cid of childIds) {
          markSubtreeVisited(cid);
        }
      } else {
        for (const cid of childIds) {
          visit(cid, depth + 1);
        }
      }
    };

    for (const r of roots) visit(r.id, 0);
    for (const n of allNodes) visit(n.id, 0);
    return ordered;
  };

  const applyDocMarkdownFormat = (
    node: WeaveCardNode,
    kind: 'bold' | 'italic' | 'code' | 'bullet' | 'check' | 'link' | 'table'
  ) => {
    if (kind === 'table') {
      const newTable: DocTable = {
        id: 'dt-' + Date.now(),
        headers: ['Column 1', 'Column 2'],
        rows: [
          ['', ''],
          ['', ''],
        ],
      };
      updateNode(node.id, { docTables: [...(node.docTables ?? []), newTable] });
      return;
    }
    const cur = node.notes || '';
    const suffix =
      kind === 'bold'
        ? ' **bold text**'
        : kind === 'italic'
        ? ' *italic text*'
        : kind === 'code'
        ? ' `code`'
        : kind === 'bullet'
        ? `${cur ? '\n' : ''}- List item`
        : kind === 'check'
        ? `${cur ? '\n' : ''}- [ ] Checklist item`
        : ' [link text](https://example.com)';
    updateNode(node.id, { notes: cur + suffix });
  };

  const renderMarkdownLines = (text: string) => {
    if (!text.trim()) {
      return <span className="italic text-muted-foreground/60">Haz clic para escribir notas o Markdown...</span>;
    }
    const renderInline = (line: string) => {
      const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
      return tokens.map((tok, i) => {
        if (tok.startsWith('**') && tok.endsWith('**')) {
          return <strong key={i} className="font-bold text-foreground">{tok.slice(2, -2)}</strong>;
        }
        if (tok.startsWith('*') && tok.endsWith('*')) {
          return <em key={i} className="italic">{tok.slice(1, -1)}</em>;
        }
        if (tok.startsWith('`') && tok.endsWith('`')) {
          return (
            <code key={i} className="px-1.5 py-0.5 rounded bg-muted text-primary font-mono text-[12px]">
              {tok.slice(1, -1)}
            </code>
          );
        }
        const linkMatch = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
          return (
            <a
              key={i}
              href={linkMatch[2]}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-primary underline"
            >
              {linkMatch[1]}
            </a>
          );
        }
        return <span key={i}>{tok}</span>;
      });
    };

    const lines = text.split('\n');
    const blocks: React.ReactNode[] = [];
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx].trimEnd();
      if (
        line.trim().startsWith('|') &&
        idx + 1 < lines.length &&
        /^\s*\|[\s:-]+\|/.test(lines[idx + 1])
      ) {
        const parseRow = (r: string) =>
          r
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(line);
        const rows: string[][] = [];
        let j = idx + 2;
        while (j < lines.length && lines[j].trim().startsWith('|')) {
          rows.push(parseRow(lines[j]));
          j++;
        }
        blocks.push(
          <div key={`tbl-${idx}`} className="my-2 overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-[12px] border-collapse">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi} className="px-3 py-1.5 font-bold text-foreground border-r border-border/50 last:border-r-0">
                      {renderInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {rows.map((r, ri) => (
                  <tr key={ri}>
                    {headers.map((_, ci) => (
                      <td key={ci} className="px-3 py-1.5 border-r border-border/40 last:border-r-0">
                        {renderInline(r[ci] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        idx = j - 1;
        continue;
      }
      if (line.startsWith('- [x] ') || line.startsWith('- [ ] ')) {
        const checked = line.startsWith('- [x] ');
        blocks.push(
          <div key={idx} className="flex items-start gap-2 leading-relaxed">
            <span className={`mt-0.5 ${checked ? 'text-primary font-bold' : 'text-muted-foreground'}`}>
              {checked ? '☑' : '☐'}
            </span>
            <span className={checked ? 'line-through opacity-70' : ''}>{renderInline(line.slice(6))}</span>
          </div>
        );
        continue;
      }
      if (line.startsWith('- ')) {
        blocks.push(
          <div key={idx} className="flex items-start gap-2 leading-relaxed">
            <span className="text-primary font-bold">•</span>
            <span>{renderInline(line.slice(2))}</span>
          </div>
        );
        continue;
      }
      if (line.startsWith('### ')) {
        blocks.push(<div key={idx} className="text-[14px] font-bold text-foreground mt-1">{renderInline(line.slice(4))}</div>);
        continue;
      }
      if (line.startsWith('## ')) {
        blocks.push(<div key={idx} className="text-[16px] font-bold text-foreground mt-1">{renderInline(line.slice(3))}</div>);
        continue;
      }
      if (line.startsWith('# ')) {
        blocks.push(<div key={idx} className="text-[18px] font-bold text-foreground mt-1">{renderInline(line.slice(2))}</div>);
        continue;
      }
      blocks.push(<p key={idx} className="leading-relaxed">{renderInline(line)}</p>);
    }
    return blocks;
  };

  const getLabelDef = (nameOrId?: string): CardLabelDef => {
    if (!nameOrId) return labels[0] ?? DEFAULT_CARD_LABELS[0];
    return (
      labels.find(
        (l) => l.name.toLowerCase() === nameOrId.toLowerCase() || l.id === nameOrId
      ) ?? { id: nameOrId.toLowerCase(), name: nameOrId, color: '#8b5cf6' }
    );
  };

  const assignLabelToNode = (node: WeaveCardNode, targetLabel: CardLabelDef) => {
    const existingProps = node.properties ?? [];
    const addedProps: CardProperty[] = [];
    for (const defProp of targetLabel.defaultProperties ?? []) {
      const hasProp = existingProps.some(
        (p) => p.name.toLowerCase() === defProp.name.toLowerCase() && p.type === defProp.type
      );
      if (!hasProp) {
        addedProps.push(createDefaultProperty(defProp.name, defProp.type, undefined, defProp.options));
      }
    }
    updateNode(node.id, {
      label: targetLabel.name,
      properties: addedProps.length > 0 ? [...existingProps, ...addedProps] : existingProps,
    });
  };
  const [floatingSub, setFloatingSub] = useState<'color' | 'media' | 'tags' | null>(null);
  const [mediaInputKind, setMediaInputKind] = useState<CardMediaKind | null>(null);
  const [mediaUrlDraft, setMediaUrlDraft] = useState('');
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaFileAccept, setMediaFileAccept] = useState('image/*');
  const [pendingFileKind, setPendingFileKind] = useState<CardMediaKind>('image');
  const [contextMenu, setContextMenu] = useState<{
    nodeId: string;
    x: number;
    y: number;
    sub?: 'appearance' | 'export' | 'stitch';
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [sortKey, setSortKey] = useState<'manual' | 'title' | 'status' | 'priority' | 'dueDate'>('dueDate');
  const [tableColOrder, setTableColOrder] = useState<string[]>([
    'title',
    'description',
    'label',
    'status',
    'priority',
    'dueDate',
    'tags',
    'connections',
  ]);
  const [tableHiddenCols, setTableHiddenCols] = useState<Set<string>>(new Set());
  const [tableCustomCols, setTableCustomCols] = useState<TablePropertyColDef[]>([]);
  const [tableColsMenuOpen, setTableColsMenuOpen] = useState(false);
  const [tableFilterOpen, setTableFilterOpen] = useState(false);
  const [tableFilterField, setTableFilterField] = useState<'label' | 'status' | 'priority' | 'tag'>('label');
  const [tableFilterOp, setTableFilterOp] = useState<'is' | 'is_not'>('is');
  const [tableFilterValue, setTableFilterValue] = useState('');
  const [dragColId, setDragColId] = useState<string | null>(null);
  const [dragRowId, setDragRowId] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2200);
  };

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const nodeElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [nodeDims, setNodeDims] = useState<Record<string, { w: number; h: number }>>({});

  useLayoutEffect(() => {
    if (view !== 'mindmap') return;
    let changed = false;
    const next: Record<string, { w: number; h: number }> = { ...nodeDims };
    for (const n of nodes) {
      const el = nodeElRefs.current[n.id];
      if (!el) continue;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const prev = next[n.id];
      if (w > 0 && h > 0 && (!prev || prev.w !== w || prev.h !== h)) {
        next[n.id] = { w, h };
        changed = true;
      }
    }
    if (changed) setNodeDims(next);
  }, [nodes, view]);
  const dragNodeRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    subtreeOrig?: Record<string, { x: number; y: number }>;
  } | null>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origPanX: number; origPanY: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const activeStrokeRef = useRef<WeaveStroke | null>(null);
  const [draftStroke, setDraftStroke] = useState<WeaveStroke | null>(null);

  const lenses = includeAllLenses ? ALL_LENSES : HERO_LENSES;
  const selectedNode = useMemo(() => nodes.find((n) => n.id === selectedId) ?? null, [nodes, selectedId]);

  useEffect(() => {
    if (!commentPinMode) {
      setPendingCommentPin(null);
    }
  }, [commentPinMode]);

  useEffect(() => {
    if (!focusPinRequest) return;
    if (focusPinRequest.switchToMap && view !== 'mindmap') {
      setView('mindmap');
      onViewChange?.('mindmap');
    }
    const rect = canvasRef.current?.getBoundingClientRect();
    const w = rect?.width || (typeof window !== 'undefined' ? window.innerWidth - 280 : 960);
    const h = rect?.height || (typeof window !== 'undefined' ? window.innerHeight - 120 : 600);
    const nextVp = computeCenterViewportForPoint(
      focusPinRequest.x,
      focusPinRequest.y,
      w,
      h,
      zoom
    );
    setZoom(nextVp.zoom);
    setPan({ x: nextVp.x, y: nextVp.y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPinRequest?.seq]);

  const setViewAndNotify = (next: ViewLens) => {
    setView(next);
    if (onViewChange) {
      onViewChange(next);
    } else {
      onChange(nodes, edges, strokes, next);
    }
  };

  const updateNode = (id: string, patch: Partial<WeaveCardNode>) => {
    const nextNodes = nodes.map((n) => (n.id === id ? { ...n, ...patch } : n));
    onChange(nextNodes, edges, strokes, view);
  };

  const deleteNode = (id: string) => {
    const nextNodes = nodes.filter((n) => n.id !== id);
    const nextEdges = edges.filter((e) => e.source !== id && e.target !== id);
    if (selectedId === id) setSelectedId(null);
    onChange(nextNodes, nextEdges, strokes, view);
  };

  const updateEdge = (id: string, patch: Partial<WeaveEdge>) => {
    const targetEdge = edges.find((ed) => ed.id === id);
    let nextEdges = edges.map((ed) => (ed.id === id ? { ...ed, ...patch } : ed));
    // Enforce single parent rule when switching a connector to Branch
    if (patch.kind === 'branch' && targetEdge) {
      nextEdges = nextEdges.filter(
        (ed) =>
          ed.id === id ||
          !(ed.target === targetEdge.target && (ed.kind ?? 'arrow') === 'branch')
      );
    }
    onChange(nodes, nextEdges, strokes, view);
  };

  const deleteEdge = (id: string) => {
    const nextEdges = edges.filter((ed) => ed.id !== id);
    if (selectedEdgeId === id) {
      setSelectedEdgeId(null);
      setEdgePopupPos(null);
    }
    onChange(nodes, nextEdges, strokes, view);
  };

  const hasAnyMenuOpen =
    addMenuOpen ||
    widgetMenuOpen ||
    optionsOpen ||
    canvasSearchOpen ||
    edgeColorOpen ||
    multiColorOpen ||
    propMenuOpen ||
    labelMenuOpen ||
    viewDockOpen ||
    moreViewsOpen ||
    docFilterOpen ||
    boardSettingsOpen ||
    boardFilterOpen ||
    calSettingsOpen ||
    calFilterOpen ||
    ganttFilterOpen ||
    galleryFilterOpen ||
    gallerySettingsOpen ||
    gallerySearchOpen ||
    deckAddOpen ||
    tableColsMenuOpen ||
    tableFilterOpen ||
    floatingSub !== null ||
    contextMenu !== null;

  const closeAllMenus = () => {
    setAddMenuOpen(false);
    setWidgetMenuOpen(false);
    setOptionsOpen(false);
    setCanvasSearchOpen(false);
    setEdgeColorOpen(false);
    setMultiColorOpen(false);
    setPropMenuOpen(false);
    setLabelMenuOpen(false);
    setViewDockOpen(false);
    setMoreViewsOpen(false);
    setDocFilterOpen(false);
    setBoardSettingsOpen(false);
    setBoardFilterOpen(false);
    setCalSettingsOpen(false);
    setCalFilterOpen(false);
    setGanttFilterOpen(false);
    setGalleryFilterOpen(false);
    setGallerySettingsOpen(false);
    setGallerySearchOpen(false);
    setDeckAddOpen(false);
    setTableColsMenuOpen(false);
    setTableFilterOpen(false);
    setFloatingSub(null);
    setContextMenu(null);
  };

  useOutsideMenuDismiss(!embeddedView && hasAnyMenuOpen, closeAllMenus);

  useWorkspaceShortcuts({
    enabled: !embeddedView,
    onDelete: () => {
      if (selectedEdgeId) {
        deleteEdge(selectedEdgeId);
        return;
      }
      if (selectedIds.size > 0) {
        const nextNodes = nodes.filter((n) => !selectedIds.has(n.id));
        const nextEdges = edges.filter(
          (e) => !selectedIds.has(e.source) && !selectedIds.has(e.target)
        );
        setSelectedIds(new Set());
        setSelectedId(null);
        setSelectedSubtreeIds(new Set());
        setInspectorOpen(false);
        onChange(nextNodes, nextEdges, strokes, view);
        return;
      }
      if (selectedId) {
        setInspectorOpen(false);
        setSelectedSubtreeIds(new Set());
        deleteNode(selectedId);
      }
    },
    onEscape: () => {
      if (hasAnyMenuOpen) {
        closeAllMenus();
        return;
      }
      if (connectFromId !== null || tool !== 'select') {
        setConnectFromId(null);
        setTool('select');
        return;
      }
      if (
        selectedEdgeId ||
        selectedId ||
        selectedIds.size > 0 ||
        inspectorOpen ||
        selectedSubtreeIds.size > 0
      ) {
        setSelectedEdgeId(null);
        setEdgePopupPos(null);
        setSelectedId(null);
        setSelectedIds(new Set());
        setSelectedSubtreeIds(new Set());
        setInspectorOpen(false);
      }
    },
  });

  const addCardNode = (kind: 'card' | 'link' | 'widget', widgetKind?: WidgetKind) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const id = (kind === 'widget' ? 'w-' : 'n-') + Date.now();
    const titleMap: Record<WidgetKind, string> = {
      pomodoro: 'Pomodoro',
      calendar: 'Calendario',
      calculator: 'Calculadora',
      checklist: 'Lista de enfoque',
    };
    const newNode: WeaveCardNode = {
      id,
      title:
        kind === 'widget' && widgetKind
          ? titleMap[widgetKind]
          : kind === 'link'
            ? 'Enlace de referencia'
            : 'Nueva tarjeta',
      notes:
        kind === 'link'
          ? 'Recurso web o nota de lectura guardada.'
          : 'Haz clic para editar notas, estado, prioridad y fecha.',
      x: 260 + (nodes.length % 4) * 55,
      y: 160 + (nodes.length % 3) * 65,
      width: kind === 'widget' ? 235 : 240,
      color: '#f4e8d0',
      status: 'Backlog',
      priority: 'Medium',
      startDate: todayIso,
      createdAt: Date.now(),
      dueDate: todayIso,
      tags: [kind === 'widget' ? 'widget' : kind === 'link' ? 'enlace' : 'tarjeta'],
      kind,
      widgetKind,
      url: kind === 'link' ? 'https://' : undefined,
      checklist:
        widgetKind === 'checklist'
          ? [{ id: 'chk-1', text: 'Primera acción', done: false }]
          : undefined,
    };
    onChange([...nodes, newNode], edges, strokes, view);
    setSelectedId(id);
    setAddMenuOpen(false);
    setWidgetMenuOpen(false);
  };

  const getDescendants = (rootId: string): Set<string> => {
    const visited = new Set<string>();
    const queue = [rootId];
    while (queue.length) {
      const curr = queue.shift()!;
      for (const ed of edges) {
        if ((ed.kind ?? 'arrow') === 'branch' && ed.source === curr && !visited.has(ed.target) && ed.target !== rootId) {
          visited.add(ed.target);
          queue.push(ed.target);
        }
      }
    }
    return visited;
  };

  const hiddenNodeIds = useMemo(() => {
    const hidden = new Set<string>();
    for (const n of nodes) {
      if (n.collapsed) {
        for (const d of getDescendants(n.id)) hidden.add(d);
      }
    }
    return hidden;
  }, [nodes, edges]);

  const mapCommentPins = useMemo(() => {
    if (!onCommentsChange && comments.length === 0) return [];
    const rectMap = new Map<string, CommentAnchorRect>();
    for (const n of nodes) {
      if (hiddenNodeIds.has(n.id)) continue;
      rectMap.set(n.id, {
        x: n.x,
        y: n.y,
        width: nodeDims[n.id]?.w ?? n.width ?? 245,
        height: nodeDims[n.id]?.h ?? (n.kind === 'widget' ? 180 : 120),
        label: n.title,
      });
    }
    return resolveCommentPins(comments, rectMap);
  }, [comments, nodes, nodeDims, hiddenNodeIds, onCommentsChange]);

  const duplicateNode = (node: WeaveCardNode) => {
    const copy: WeaveCardNode = {
      ...node,
      id: 'n-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      title: `${node.title} (copia)`,
      x: node.x + 36,
      y: node.y + 36,
      pinned: false,
    };
    onChange([...nodes, copy], edges, strokes, view);
    setSelectedId(copy.id);
    notify('Tarjeta duplicada');
  };

  const pasteCopiedNode = () => {
    if (!copiedNode) return;
    const pasted: WeaveCardNode = {
      ...copiedNode,
      id: 'n-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      x: copiedNode.x + 44,
      y: copiedNode.y + 44,
      pinned: false,
    };
    onChange([...nodes, pasted], edges, strokes, view);
    setSelectedId(pasted.id);
    notify('Tarjeta pegada');
  };

  const zoomToNode = (node: WeaveCardNode) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const cw = rect?.width ?? 900;
    const ch = rect?.height ?? 650;
    const nextZoom = 1.05;
    const nw = node.width ?? 245;
    setZoom(nextZoom);
    setPan({
      x: Math.round(cw / 2 - (node.x + nw / 2) * nextZoom),
      y: Math.round(ch / 2 - (node.y + 70) * nextZoom),
    });
  };

  const autoLayoutNodes = () => {
    const cols = Math.max(2, Math.ceil(Math.sqrt(nodes.length)));
    const nextNodes = nodes.map((n, idx) => {
      if (n.pinned) return n;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return { ...n, x: 70 + col * 285, y: 80 + row * 195 };
    });
    onChange(nextNodes, edges, strokes, view);
    notify('Tarjetas ordenadas');
  };

  const exportCardData = (node: WeaveCardNode, format: 'json' | 'md') => {
    const subIds = getDescendants(node.id);
    const list = [node, ...nodes.filter((n) => subIds.has(n.id))];
    const content =
      format === 'json'
        ? JSON.stringify(list, null, 2)
        : list
            .map(
              (n) =>
                `## ${n.title}\nEstado: ${getStatusLabel(n.status)} | Prioridad: ${getPriorityLabel(n.priority)}\n\n${n.notes}\n`
            )
            .join('\n---\n\n');
    const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${node.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'tarjetas'}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`${list.length} tarjeta(s) exportada(s) como ${format.toUpperCase()}`);
  };

  const saveCardPreset = (node: WeaveCardNode) => {
    try {
      const raw = localStorage.getItem('mw_card_presets_v1');
      const prev = raw ? (JSON.parse(raw) as unknown[]) : [];
      prev.push({
        id: 'pre-' + Date.now(),
        title: node.title,
        color: node.color,
        status: node.status,
        priority: node.priority,
        tags: node.tags,
      });
      localStorage.setItem('mw_card_presets_v1', JSON.stringify(prev.slice(-20)));
    } catch {
      // ignore storage errors
    }
    notify('Guardado como ajuste preestablecido');
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setContextMenu(null);
    setFloatingSub(null);
    if (commentPinMode && onCommentsChange && e.button === 0) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const wx = Math.round((e.clientX - rect.left - pan.x) / zoom);
      const wy = Math.round((e.clientY - rect.top - pan.y) / zoom);
      onSelectComment?.(null);
      setPendingCommentPin({ x: wx, y: wy });
      return;
    }
    if (e.button === 1) {
      e.preventDefault();
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      setIsPanning(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture errors
      }
      return;
    }
    if (tool === 'draw') {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = (e.clientX - rect.left - pan.x) / zoom;
      const y = (e.clientY - rect.top - pan.y) / zoom;
      const stroke: WeaveStroke = {
        id: 'st-' + Date.now(),
        points: [{ x, y }],
        color: '#ee7c2b',
      };
      activeStrokeRef.current = stroke;
      setDraftStroke(stroke);
      return;
    }
    if (e.target === e.currentTarget) {
      setSelectedEdgeId(null);
      setEdgePopupPos(null);
      setInlineEdit(null);
      setPendingCommentPin(null);
      onSelectComment?.(null);
      setMultiColorOpen(false);
      setInspectorOpen(false);
      setSelectedSubtreeIds(new Set());
      setAddMenuOpen(false);
      setWidgetMenuOpen(false);
      setOptionsOpen(false);
      setCanvasSearchOpen(false);

      if (e.button === 0 && tool === 'select') {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          marqueeInitialRef.current = e.shiftKey ? new Set(selectedIds) : new Set();
          if (!e.shiftKey) {
            setSelectedId(null);
            setSelectedIds(new Set());
          }
          setMarqueeRect({ startX: x, startY: y, curX: x, curY: y });
        }
      } else {
        setSelectedId(null);
        setSelectedIds(new Set());
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panDragRef.current) {
      const p = panDragRef.current;
      setPan({
        x: Math.round(p.origPanX + (e.clientX - p.startX)),
        y: Math.round(p.origPanY + (e.clientY - p.startY)),
      });
      return;
    }
    if (marqueeRect) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const curX = e.clientX - rect.left;
      const curY = e.clientY - rect.top;
      setMarqueeRect((m) => (m ? { ...m, curX, curY } : null));
      const minWorldX = (Math.min(marqueeRect.startX, curX) - pan.x) / zoom;
      const maxWorldX = (Math.max(marqueeRect.startX, curX) - pan.x) / zoom;
      const minWorldY = (Math.min(marqueeRect.startY, curY) - pan.y) / zoom;
      const maxWorldY = (Math.max(marqueeRect.startY, curY) - pan.y) / zoom;
      if (Math.abs(curX - marqueeRect.startX) > 4 || Math.abs(curY - marqueeRect.startY) > 4) {
        const nextSel = new Set(marqueeInitialRef.current);
        nodes.forEach((n) => {
          const nw = n.width ?? 245;
          const nh = n.kind === 'widget' ? 210 : 120;
          if (n.x + nw >= minWorldX && n.x <= maxWorldX && n.y + nh >= minWorldY && n.y <= maxWorldY) {
            nextSel.add(n.id);
          }
        });
        setSelectedIds(nextSel);
        if (nextSel.size === 1) {
          setSelectedId(Array.from(nextSel)[0]);
        } else {
          setSelectedId(null);
        }
      }
      return;
    }
    if (dragNodeRef.current) {
      const d = dragNodeRef.current;
      if (Math.abs(e.clientX - d.startX) > 4 || Math.abs(e.clientY - d.startY) > 4) {
        dragMovedRef.current = true;
      }
      const dx = (e.clientX - d.startX) / zoom;
      const dy = (e.clientY - d.startY) / zoom;
      if (d.subtreeOrig && Object.keys(d.subtreeOrig).length > 1) {
        const nextNodes = nodes.map((n) => {
          const orig = d.subtreeOrig![n.id];
          if (!orig) return n;
          return { ...n, x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) };
        });
        onChange(nextNodes, edges, strokes, view);
      } else {
        updateNode(d.id, { x: Math.round(d.origX + dx), y: Math.round(d.origY + dy) });
      }
      return;
    }
    if (tool === 'draw' && activeStrokeRef.current) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = (e.clientX - rect.left - pan.x) / zoom;
      const y = (e.clientY - rect.top - pan.y) / zoom;
      const updated = {
        ...activeStrokeRef.current,
        points: [...activeStrokeRef.current.points, { x, y }],
      };
      activeStrokeRef.current = updated;
      setDraftStroke(updated);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (marqueeRect) {
      setMarqueeRect(null);
    }
    if (panDragRef.current) {
      panDragRef.current = null;
      setIsPanning(false);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore capture errors
      }
    }
    dragNodeRef.current = null;
    if (tool === 'draw' && activeStrokeRef.current) {
      if (activeStrokeRef.current.points.length > 1) {
        onChange(nodes, edges, [...strokes, activeStrokeRef.current], view);
      }
      activeStrokeRef.current = null;
      setDraftStroke(null);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const nextZoom = Math.min(2.0, Math.max(0.25, Math.round(zoom * factor * 100) / 100));
    if (nextZoom === zoom) return;
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const scaleRatio = nextZoom / zoom;
    setPan({
      x: Math.round(cx - (cx - pan.x) * scaleRatio),
      y: Math.round(cy - (cy - pan.y) * scaleRatio),
    });
    setZoom(nextZoom);
  };

  const handleNodeClick = (node: WeaveCardNode) => {
    if (connectFromId && connectFromId !== node.id) {
      if (connectKind === 'branch') {
        // Branch: single parent per card (replace any existing incoming branch)
        const filtered = edges.filter(
          (ed) => !(ed.target === node.id && (ed.kind ?? 'arrow') === 'branch')
        );
        const newEdge: WeaveEdge = {
          id: 'ed-' + Date.now(),
          source: connectFromId,
          target: node.id,
          kind: 'branch',
          endCap: 'none',
        };
        onChange(nodes, [...filtered, newEdge], strokes, view);
      } else {
        // Arrow: free manual link, multiple arrows allowed per card
        const newEdge: WeaveEdge = {
          id: 'ed-' + Date.now(),
          source: connectFromId,
          target: node.id,
          kind: 'arrow',
          endCap: 'arrow',
        };
        onChange(nodes, [...edges, newEdge], strokes, view);
      }
      setConnectFromId(null);
    }
    setSelectedId(node.id);
  };

  const sortedNodes = useMemo(() => {
    if (sortKey === 'manual') return [...nodes];
    return [...nodes].sort((a, b) => a[sortKey].localeCompare(b[sortKey]));
  }, [nodes, sortKey]);

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden select-none">
      {/* Top View Lens Bar */}
      {!embeddedView && (
        <div
          className={`relative z-40 flex items-center gap-2 px-3 ${
            topLeftSlot || topRightSlot ? 'justify-between' : 'justify-center'
          } ${compactTopPadding ? 'pt-3 pb-2' : 'pt-20 pb-2'}`}
        >
        {topLeftSlot && <div className="shrink-0">{topLeftSlot}</div>}
        <div className="relative flex flex-col items-center min-w-0 max-w-full">
          {(() => {
            const visibleLenses = lenses.filter((lens) => !hiddenViews.includes(lens.id));
            const moreSet = new Set<ViewLens>(moreViewsIds ?? []);
            const primaryLenses =
              moreSet.size > 0
                ? visibleLenses.filter((lens) => !moreSet.has(lens.id))
                : visibleLenses;
            const moreLenses =
              moreSet.size > 0
                ? visibleLenses.filter((lens) => moreSet.has(lens.id))
                : [];
            const activeMoreLens = moreLenses.find((lens) => lens.id === view) ?? null;

            return (
              <div className="flex items-center gap-1.5 min-w-0 max-w-full">
                <div
                  onWheel={(e) => {
                    const el = e.currentTarget;
                    if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
                      e.preventDefault();
                      el.scrollLeft += e.deltaY;
                    }
                  }}
                  className="min-w-0 max-w-full overflow-x-auto flex items-center gap-1 p-1 rounded-full bg-[rgba(255,243,230,0.88)] backdrop-blur-xl border border-white/60 shadow-[0_6px_24px_0_rgba(180,110,40,0.16)]"
                >
                  {primaryLenses.map((lens) => {
                    const active = view === lens.id;
                    return (
                      <button
                        key={lens.id}
                        type="button"
                        onClick={() => {
                          setMoreViewsOpen(false);
                          setViewAndNotify(lens.id);
                        }}
                        className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-[12px] font-semibold whitespace-nowrap transition-all ${
                          active
                            ? 'bg-primary text-[#29170a] shadow-sm'
                            : 'text-muted-foreground hover:text-foreground hover:bg-black/5'
                        }`}
                      >
                        <Icon name={lens.icon} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        <span>{lens.label}</span>
                      </button>
                    );
                  })}
                </div>

                {moreLenses.length > 0 && (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setMoreViewsOpen((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-[12px] font-semibold whitespace-nowrap border backdrop-blur-xl shadow-[0_6px_24px_0_rgba(180,110,40,0.14)] transition-all ${
                        activeMoreLens
                          ? 'bg-primary text-[#29170a] border-primary'
                          : 'bg-[rgba(255,243,230,0.88)] text-muted-foreground hover:text-foreground border-white/60'
                      }`}
                    >
                      {activeMoreLens && (
                        <Icon name={activeMoreLens.icon} className="w-3.5 h-3.5" />
                      )}
                      <span>{activeMoreLens ? activeMoreLens.label : t('common.moreViews')}</span>
                      <Icon name="expand_more" className="w-3.5 h-3.5" />
                    </button>

                    {moreViewsOpen && (
                      <div className="absolute right-0 top-10 z-50 w-44 rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl p-1.5 space-y-0.5 text-[12px]">
                        {moreLenses.map((lens) => {
                          const active = view === lens.id;
                          return (
                            <button
                              key={lens.id}
                              type="button"
                              onClick={() => {
                                setMoreViewsOpen(false);
                                setViewAndNotify(lens.id);
                              }}
                              className={`w-full px-3 py-2 rounded-xl flex items-center gap-2 text-left transition-colors ${
                                active
                                  ? 'bg-primary/15 text-primary font-semibold'
                                  : 'text-foreground hover:bg-black/5'
                              }`}
                            >
                              <Icon name={lens.icon} className="w-4 h-4 shrink-0" />
                              <span>{lens.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {lienzoButtonSlot && <div className="shrink-0">{lienzoButtonSlot}</div>}
              </div>
            );
          })()}

          {/* View Dock Handle + Dropdown (Picture 48) */}
          {includeAllLenses && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setViewDockOpen((v) => !v)}
                title="Administrar barra de Vistas"
                aria-label="Administrar barra de Vistas"
                className={`mt-0.5 px-4 h-3.5 rounded-b-full border border-t-0 flex items-center justify-center transition-colors ${
                  viewDockOpen
                    ? 'bg-primary/15 border-primary text-primary'
                    : 'bg-white/85 border-border/80 text-muted-foreground hover:text-foreground'
                }`}
              >
                <span className="w-5 h-1 rounded-full bg-current opacity-60" />
              </button>

              {viewDockOpen && (
                <div
                  data-menu-root
                  className="absolute left-1/2 -translate-x-1/2 top-5 z-50 w-56 rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl p-2 space-y-1 text-[12px]"
                >
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Barra de Vistas
                  </div>
                  {lenses.map((lens) => {
                    const isHidden = hiddenViews.includes(lens.id);
                    const visibleCount = lenses.filter((l) => !hiddenViews.includes(l.id)).length;
                    const isActive = view === lens.id;
                    return (
                      <div
                        key={lens.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl transition-colors ${
                          isActive ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-black/5'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (isHidden) {
                              setHiddenViews((prev) => prev.filter((id) => id !== lens.id));
                            }
                            setViewAndNotify(lens.id);
                            setViewDockOpen(false);
                          }}
                          className={`flex items-center gap-2 flex-1 text-left ${
                            isHidden ? 'text-muted-foreground/60' : 'text-foreground'
                          }`}
                        >
                          <Icon name={lens.icon} className="w-4 h-4 shrink-0" />
                          <span>{lens.label}</span>
                        </button>
                        <button
                          type="button"
                          title={isHidden ? 'Mostrar en la barra' : 'Ocultar de la barra'}
                          onClick={() => {
                            if (!isHidden && visibleCount <= 1) return;
                            const next = isHidden
                              ? hiddenViews.filter((id) => id !== lens.id)
                              : [...hiddenViews, lens.id];
                            setHiddenViews(next);
                            if (!isHidden && view === lens.id) {
                              const firstVisible = lenses.find((l) => !next.includes(l.id));
                              if (firstVisible) setViewAndNotify(firstVisible.id);
                            }
                          }}
                          className={`p-1 rounded-lg hover:bg-black/5 ${
                            isHidden ? 'text-muted-foreground/60' : 'text-muted-foreground'
                          }`}
                        >
                          <Icon
                            name={isHidden ? 'visibility_off' : 'visibility'}
                            className="w-3.5 h-3.5"
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        {topRightSlot && <div className="shrink-0 hidden sm:block">{topRightSlot}</div>}
        </div>
      )}

      {/* Main Lens Content */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {view === 'mindmap' && (
          <div
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onMouseDown={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onWheel={handleCanvasWheel}
            className={`relative w-full h-full overflow-hidden ${
              showGrid ? 'canvas-grid-dots' : 'bg-[var(--canvas-bg-color)]'
            } ${
              isPanning
                ? 'cursor-grabbing'
                : commentPinMode || tool === 'draw'
                  ? 'cursor-crosshair'
                  : tool === 'erase'
                    ? 'cursor-pointer'
                    : 'cursor-default'
            }`}
          >
            <div
              className="relative w-[1000px] h-[740px] origin-top-left transition-transform duration-75 pointer-events-none"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              {/* Edges & Freehand SVG Layer */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
                {edges.map((edge) => {
                  if (hiddenNodeIds.has(edge.source) || hiddenNodeIds.has(edge.target)) return null;
                  const src = nodes.find((n) => n.id === edge.source);
                  const dst = nodes.find((n) => n.id === edge.target);
                  if (!src || !dst) return null;
                  const sw = nodeDims[src.id]?.w ?? src.width ?? 245;
                  const dw = nodeDims[dst.id]?.w ?? dst.width ?? 245;
                  const sh = nodeDims[src.id]?.h ?? (src.kind === 'widget' ? 180 : 120);
                  const dh = nodeDims[dst.id]?.h ?? (dst.kind === 'widget' ? 180 : 120);
                  const scx = src.x + sw / 2;
                  const scy = src.y + sh / 2;
                  const dcx = dst.x + dw / 2;
                  const dcy = dst.y + dh / 2;

                  let x1 = scx;
                  let y1 = scy;
                  let x2 = dcx;
                  let y2 = dcy;
                  if (edge.anchor === 'edge') {
                    const dx = dcx - scx;
                    const dy = dcy - scy;
                    if (Math.abs(dx) > Math.abs(dy)) {
                      x1 = dx >= 0 ? src.x + sw : src.x;
                      x2 = dx >= 0 ? dst.x - 8 : dst.x + dw + 8;
                    } else {
                      y1 = dy >= 0 ? src.y + sh : src.y;
                      y2 = dy >= 0 ? dst.y - 8 : dst.y + dh + 8;
                    }
                  } else {
                    const dx = dcx - scx;
                    const dy = dcy - scy;
                    if (dx !== 0 || dy !== 0) {
                      const hw = dw / 2 + 8;
                      const hh = dh / 2 + 8;
                      const tx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
                      const ty = dy !== 0 ? hh / Math.abs(dy) : Infinity;
                      const t = Math.min(tx, ty, 1);
                      x2 = dcx - dx * t;
                      y2 = dcy - dy * t;
                    }
                  }

                  const curve = edge.curve ?? 'curved';
                  const mx = (x1 + x2) / 2;
                  const my = Math.min(y1, y2) - 24;
                  const d =
                    curve === 'straight'
                      ? `M ${x1} ${y1} L ${x2} ${y2}`
                      : curve === 'elbow'
                      ? `M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`
                      : `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;

                  const isEdgeSel = selectedEdgeId === edge.id;
                  const strokeStyle = edge.strokeStyle ?? 'dashed';
                  const dashArray =
                    strokeStyle === 'solid'
                      ? undefined
                      : strokeStyle === 'dotted'
                      ? '2 5'
                      : '6 4';
                  const strokeWidth = edge.strokeWidth ?? 2.2;
                  const endCap = edge.endCap ?? (edge.kind === 'branch' ? 'none' : 'arrow');
                  const strokeColor = isEdgeSel
                    ? edge.color || '#ee7c2b'
                    : edge.color || '#756357';
                  const markerId = `mw-cap-${edge.id}`;

                  return (
                    <g key={edge.id}>
                      {endCap !== 'none' && (
                        <defs>
                          <marker
                            id={markerId}
                            markerWidth="12"
                            markerHeight="12"
                            refX="6"
                            refY="6"
                            orient="auto"
                            markerUnits="userSpaceOnUse"
                          >
                            {endCap === 'arrow' && (
                              <path d="M1,2 L10,6 L1,10 L3,6 z" fill={strokeColor} />
                            )}
                            {endCap === 'circle' && (
                              <circle cx="6" cy="6" r="4.5" fill={strokeColor} />
                            )}
                            {endCap === 'tbar' && (
                              <path d="M6,1 L6,11" stroke={strokeColor} strokeWidth="2.5" strokeLinecap="round" />
                            )}
                            {endCap === 'diamond' && (
                              <path d="M6,1 L11,6 L6,11 L1,6 z" fill={strokeColor} />
                            )}
                          </marker>
                        </defs>
                      )}
                      <path
                        d={d}
                        fill="none"
                        stroke={
                          isEdgeSel
                            ? strokeColor
                            : edge.color
                            ? edge.color
                            : 'rgba(117, 99, 87, 0.55)'
                        }
                        strokeWidth={isEdgeSel ? Math.max(strokeWidth, 2.8) : strokeWidth}
                        strokeDasharray={dashArray}
                        strokeLinecap="round"
                        markerEnd={endCap === 'none' ? undefined : `url(#${markerId})`}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="16"
                        className="pointer-events-auto cursor-pointer"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(null);
                          setSelectedIds(new Set());
                          setContextMenu(null);
                          setEdgeColorOpen(false);
                          setSelectedEdgeId(edge.id);
                          setEdgePopupPos({
                            x: Math.max(12, Math.min(e.clientX - 135, window.innerWidth - 295)),
                            y: Math.max(12, Math.min(e.clientY - 210, window.innerHeight - 250)),
                          });
                        }}
                      />
                    </g>
                  );
                })}
                {[...strokes, ...(draftStroke ? [draftStroke] : [])].map((st) => {
                  if (st.points.length < 2) return null;
                  const d = st.points
                    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
                    .join(' ');
                  return (
                    <path
                      key={st.id}
                      d={d}
                      fill="none"
                      stroke={st.color}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={tool === 'erase' ? 'pointer-events-auto cursor-pointer' : ''}
                      onClick={(e) => {
                        if (tool === 'erase') {
                          e.stopPropagation();
                          onChange(
                            nodes,
                            edges,
                            strokes.filter((s) => s.id !== st.id),
                            view
                          );
                        }
                      }}
                    />
                  );
                })}
              </svg>

              {/* Edge Label Pills */}
              {edges.map((edge) => {
                if (!edge.label || !edge.label.trim()) return null;
                if (hiddenNodeIds.has(edge.source) || hiddenNodeIds.has(edge.target)) return null;
                const src = nodes.find((n) => n.id === edge.source);
                const dst = nodes.find((n) => n.id === edge.target);
                if (!src || !dst) return null;
                const sw = nodeDims[src.id]?.w ?? src.width ?? 245;
                const dw = nodeDims[dst.id]?.w ?? dst.width ?? 245;
                const sh = nodeDims[src.id]?.h ?? (src.kind === 'widget' ? 180 : 120);
                const dh = nodeDims[dst.id]?.h ?? (dst.kind === 'widget' ? 180 : 120);
                const scx = src.x + sw / 2;
                const scy = src.y + sh / 2;
                const dcx = dst.x + dw / 2;
                const dcy = dst.y + dh / 2;
                let x1 = scx;
                let y1 = scy;
                let x2 = dcx;
                let y2 = dcy;
                if (edge.anchor === 'edge') {
                  const dx = dcx - scx;
                  const dy = dcy - scy;
                  if (Math.abs(dx) > Math.abs(dy)) {
                    x1 = dx >= 0 ? src.x + sw : src.x;
                    x2 = dx >= 0 ? dst.x - 8 : dst.x + dw + 8;
                  } else {
                    y1 = dy >= 0 ? src.y + sh : src.y;
                    y2 = dy >= 0 ? dst.y - 8 : dst.y + dh + 8;
                  }
                } else {
                  const dx = dcx - scx;
                  const dy = dcy - scy;
                  if (dx !== 0 || dy !== 0) {
                    const hw = dw / 2 + 8;
                    const hh = dh / 2 + 8;
                    const tx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
                    const ty = dy !== 0 ? hh / Math.abs(dy) : Infinity;
                    const t = Math.min(tx, ty, 1);
                    x2 = dcx - dx * t;
                    y2 = dcy - dy * t;
                  }
                }
                const curve = edge.curve ?? 'curved';
                const mx = (x1 + x2) / 2;
                const my = Math.min(y1, y2) - 24;

                // Sample points along the rendered path and find the 50% arc-length midpoint of the visible segment
                const SAMPLES = 40;
                const pts: { x: number; y: number }[] = [];
                for (let i = 0; i <= SAMPLES; i++) {
                  const u = i / SAMPLES;
                  let px = x1;
                  let py = y1;
                  if (curve === 'straight') {
                    px = x1 + (x2 - x1) * u;
                    py = y1 + (y2 - y1) * u;
                  } else if (curve === 'elbow') {
                    const seg1 = Math.abs(mx - x1);
                    const seg2 = Math.abs(y2 - y1);
                    const seg3 = Math.abs(x2 - mx);
                    const tot = seg1 + seg2 + seg3 || 1;
                    const d = u * tot;
                    if (d <= seg1) {
                      const f = seg1 ? d / seg1 : 0;
                      px = x1 + (mx - x1) * f;
                      py = y1;
                    } else if (d <= seg1 + seg2) {
                      const f = seg2 ? (d - seg1) / seg2 : 0;
                      px = mx;
                      py = y1 + (y2 - y1) * f;
                    } else {
                      const f = seg3 ? (d - seg1 - seg2) / seg3 : 0;
                      px = mx + (x2 - mx) * f;
                      py = y2;
                    }
                  } else {
                    const omt = 1 - u;
                    px = omt * omt * x1 + 2 * omt * u * mx + u * u * x2;
                    py = omt * omt * y1 + 2 * omt * u * my + u * u * y2;
                  }
                  const inSrc =
                    px >= src.x && px <= src.x + sw && py >= src.y && py <= src.y + sh;
                  const inDst =
                    px >= dst.x && px <= dst.x + dw && py >= dst.y && py <= dst.y + dh;
                  if (!inSrc && !inDst) {
                    pts.push({ x: px, y: py });
                  }
                }
                let lx = mx;
                let ly = curve === 'curved' ? 0.25 * y1 + 0.5 * my + 0.25 * y2 : (y1 + y2) / 2;
                if (pts.length >= 2) {
                  const cum: number[] = [0];
                  for (let i = 1; i < pts.length; i++) {
                    const segLen = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
                    cum.push(cum[i - 1] + segLen);
                  }
                  const half = cum[cum.length - 1] / 2;
                  for (let i = 1; i < cum.length; i++) {
                    if (cum[i] >= half) {
                      const span = cum[i] - cum[i - 1] || 1;
                      const f = (half - cum[i - 1]) / span;
                      lx = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f;
                      ly = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f;
                      break;
                    }
                  }
                } else if (pts.length === 1) {
                  lx = pts[0].x;
                  ly = pts[0].y;
                }
                const isEdgeSel = selectedEdgeId === edge.id;
                return (
                  <button
                    key={`lbl-${edge.id}`}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(null);
                      setSelectedIds(new Set());
                      setContextMenu(null);
                      setEdgeColorOpen(false);
                      setSelectedEdgeId(edge.id);
                      setEdgePopupPos({
                        x: Math.max(12, Math.min(e.clientX - 135, window.innerWidth - 295)),
                        y: Math.max(12, Math.min(e.clientY - 210, window.innerHeight - 280)),
                      });
                    }}
                    style={{ left: lx, top: ly }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto z-[5] px-2.5 py-0.5 rounded-full bg-white/95 border text-[11px] font-medium whitespace-nowrap shadow-sm transition-colors ${
                      isEdgeSel
                        ? 'border-primary text-primary ring-2 ring-primary/20'
                        : 'border-border/80 text-foreground hover:border-primary'
                    }`}
                  >
                    {edge.label}
                  </button>
                );
              })}

              {/* Cards & Widget Nodes */}
              {nodes
                .filter((node) => !hiddenNodeIds.has(node.id))
                .map((node) => {
                  const isSel =
                    selectedId === node.id ||
                    selectedIds.has(node.id) ||
                    selectedSubtreeIds.has(node.id);
                  const childCount = node.collapsed ? getDescendants(node.id).size : 0;
                  return (
                    <div
                      key={node.id}
                      ref={(el) => {
                        if (el) nodeElRefs.current[node.id] = el;
                        else delete nodeElRefs.current[node.id];
                      }}
                      style={{ left: node.x, top: node.y }}
                      className={`absolute pointer-events-auto ${isSel ? 'z-20' : 'z-10'}`}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedId(node.id);
                        setFloatingSub(null);
                        const menuMaxH = Math.min(window.innerHeight * 0.78, 460);
                        const x = Math.min(e.clientX, window.innerWidth - 240);
                        const y = Math.min(e.clientY, window.innerHeight - menuMaxH - 12);
                        setContextMenu({ nodeId: node.id, x: Math.max(8, x), y: Math.max(8, y) });
                      }}
                      onPointerDown={(e) => {
                        if (e.button === 1 || e.button === 2) return;
                        if (commentPinMode && onCommentsChange && e.button === 0) {
                          e.stopPropagation();
                          const rect = canvasRef.current?.getBoundingClientRect();
                          const nw = nodeDims[node.id]?.w ?? node.width ?? 245;
                          const nh = nodeDims[node.id]?.h ?? (node.kind === 'widget' ? 180 : 120);
                          const wx = rect ? Math.round((e.clientX - rect.left - pan.x) / zoom) : node.x + nw - 14;
                          const wy = rect ? Math.round((e.clientY - rect.top - pan.y) / zoom) : node.y + 14;
                          const offsetX = Math.max(10, Math.min(nw - 10, wx - node.x));
                          const offsetY = Math.max(10, Math.min(nh - 10, wy - node.y));
                          onSelectComment?.(null);
                          setPendingCommentPin({
                            x: Math.round(node.x + offsetX),
                            y: Math.round(node.y + offsetY),
                            anchor: { kind: 'card', targetId: node.id, offsetX, offsetY },
                            targetLabel: node.title,
                          });
                          return;
                        }
                        if (tool !== 'select' || node.pinned) return;
                        if ((e.target as HTMLElement).closest('button, input, textarea, select')) return;
                        e.stopPropagation();
                        const subtreeOrig: Record<string, { x: number; y: number }> = {
                          [node.id]: { x: node.x, y: node.y },
                        };
                        if (selectedIds.size > 1 && selectedIds.has(node.id)) {
                          for (const n of nodes) {
                            if (selectedIds.has(n.id) && !n.pinned) {
                              subtreeOrig[n.id] = { x: n.x, y: n.y };
                            }
                          }
                        } else if (selectedSubtreeIds.size > 1 && selectedSubtreeIds.has(node.id)) {
                          for (const n of nodes) {
                            if (selectedSubtreeIds.has(n.id) && !n.pinned) {
                              subtreeOrig[n.id] = { x: n.x, y: n.y };
                            }
                          }
                        } else {
                          const desc = getDescendants(node.id);
                          for (const n of nodes) {
                            if (desc.has(n.id) && !n.pinned) {
                              subtreeOrig[n.id] = { x: n.x, y: n.y };
                            }
                          }
                        }
                        dragMovedRef.current = false;
                        dragNodeRef.current = {
                          id: node.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: node.x,
                          origY: node.y,
                          subtreeOrig,
                        };
                      }}
                    >
                      {/* Floating Card Action Bar (Picture 4) */}
                      {selectedId === node.id && node.kind !== 'widget' && (
                        <div
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute -top-12 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 px-2 py-1.5 rounded-full bg-white/95 backdrop-blur-xl border border-border shadow-[0_6px_20px_rgba(70,63,57,0.16)]"
                        >
                          <button
                            type="button"
                            title="Editar detalles"
                            onClick={() => {
                              setInspectorOpen((v) => !v);
                              setFloatingSub(null);
                            }}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                              inspectorOpen ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-black/5'
                            }`}
                          >
                            <Icon name="edit" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Conectar con flecha"
                            onClick={() => {
                              setConnectKind('arrow');
                              setConnectFromId(node.id);
                              setFloatingSub(null);
                              notify('Haz clic en la tarjeta destino para trazar una flecha');
                            }}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                              connectFromId === node.id && connectKind === 'arrow'
                                ? 'bg-primary text-[#29170a]'
                                : 'text-foreground hover:bg-black/5'
                            }`}
                          >
                            <Icon name="arrow_forward" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Conectar como rama (hija)"
                            onClick={() => {
                              setConnectKind('branch');
                              setConnectFromId(node.id);
                              setFloatingSub(null);
                              notify('Haz clic en la tarjeta destino para enlazar como rama');
                            }}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                              connectFromId === node.id && connectKind === 'branch'
                                ? 'bg-primary text-[#29170a]'
                                : 'text-foreground hover:bg-black/5'
                            }`}
                          >
                            <Icon name="account_tree" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title={node.pinned ? 'Desfijar' : 'Fijar'}
                            onClick={() => {
                              updateNode(node.id, { pinned: !node.pinned });
                              notify(node.pinned ? 'Tarjeta desfijada' : 'Tarjeta fijada');
                            }}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                              node.pinned ? 'bg-[#29170a] text-white' : 'text-foreground hover:bg-black/5'
                            }`}
                          >
                            <Icon name="push_pin" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Apariencia"
                            onClick={() => setFloatingSub((s) => (s === 'color' ? null : 'color'))}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                              floatingSub === 'color' ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-black/5'
                            }`}
                          >
                            <Icon name="palette" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Agregar multimedia"
                            onClick={() => {
                              setFloatingSub((s) => (s === 'media' ? null : 'media'));
                              setMediaInputKind(null);
                              setMediaUrlDraft('');
                            }}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                              floatingSub === 'media' ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-black/5'
                            }`}
                          >
                            <Icon name="add_photo_alternate" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Tags"
                            onClick={() => setFloatingSub((s) => (s === 'tags' ? null : 'tags'))}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                              floatingSub === 'tags' ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-black/5'
                            }`}
                          >
                            <Icon name="label" className="w-3.5 h-3.5" />
                          </button>

                          {floatingSub === 'color' && (
                            <div className="absolute top-10 left-1/2 -translate-x-1/2 p-2 rounded-2xl bg-white border border-border shadow-xl grid grid-cols-6 gap-1.5 w-44">
                              {NODE_COLORS.slice(0, 12).map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => {
                                    updateNode(node.id, { color: c });
                                    setFloatingSub(null);
                                  }}
                                  style={{ backgroundColor: c }}
                                  className="w-5 h-5 rounded-full border border-black/15 hover:scale-110 transition-transform"
                                />
                              ))}
                            </div>
                          )}

                          {floatingSub === 'media' && (
                            <div className="absolute top-10 left-1/2 -translate-x-1/2 py-1.5 rounded-2xl bg-white border border-border shadow-xl w-56 text-[12px] text-foreground">
                              <input
                                ref={mediaFileInputRef}
                                type="file"
                                accept={mediaFileAccept}
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const reader = new FileReader();
                                  const kind = pendingFileKind;
                                  if (file.size <= 1800000) {
                                    reader.onload = () => {
                                      const result = typeof reader.result === 'string' ? reader.result : '';
                                      if (result) {
                                        updateNode(node.id, {
                                          media: { kind, url: result, name: file.name },
                                          imageUrl: kind === 'image' ? result : undefined,
                                        });
                                        setFloatingSub(null);
                                        notify(`Agregado ${file.name}`);
                                      }
                                    };
                                    reader.readAsDataURL(file);
                                  } else {
                                    const objUrl = URL.createObjectURL(file);
                                    updateNode(node.id, {
                                      media: { kind, url: objUrl, name: file.name },
                                      imageUrl: kind === 'image' ? objUrl : undefined,
                                    });
                                    setFloatingSub(null);
                                    notify(`Agregado ${file.name}`);
                                  }
                                  e.target.value = '';
                                }}
                              />
                              {!mediaInputKind ? (
                                <div className="flex flex-col">
                                  {(
                                    [
                                      { kind: 'image' as CardMediaKind, label: 'Imagen', icon: 'image', accept: 'image/*' },
                                      { kind: 'video' as CardMediaKind, label: 'Archivo de video', icon: 'video_file', accept: 'video/*' },
                                      { kind: 'pdf' as CardMediaKind, label: 'PDF', icon: 'picture_as_pdf', accept: 'application/pdf' },
                                      { kind: 'model3d' as CardMediaKind, label: 'Modelo 3D (.glb)', icon: 'view_in_ar', accept: '.glb,.gltf' },
                                      { kind: 'embed' as CardMediaKind, label: 'Embebido web / URL de video', icon: 'language', accept: '' },
                                    ]
                                  ).map((item) => (
                                    <button
                                      key={item.kind}
                                      type="button"
                                      onClick={() => {
                                        if (item.kind === 'embed') {
                                          setMediaInputKind('embed');
                                          setMediaUrlDraft(node.media?.kind === 'embed' ? node.media.url : '');
                                        } else {
                                          setPendingFileKind(item.kind);
                                          setMediaFileAccept(item.accept);
                                          setMediaInputKind(item.kind);
                                          setMediaUrlDraft(node.media?.kind === item.kind ? node.media.url : '');
                                        }
                                      }}
                                      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left transition-colors"
                                    >
                                      <Icon name={item.icon} className="w-4 h-4 text-muted-foreground" />
                                      <span>{item.label}</span>
                                    </button>
                                  ))}
                                  {(node.media || node.imageUrl) && (
                                    <>
                                      <div className="my-1 border-t border-border/60" />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          updateNode(node.id, { media: undefined, imageUrl: undefined });
                                          setFloatingSub(null);
                                          notify('Archivo eliminado');
                                        }}
                                        className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-red-500/10 text-red-600 text-left transition-colors"
                                      >
                                        <Icon name="delete" className="w-4 h-4" />
                                        <span>Quitar archivo</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              ) : (
                                <div className="p-2.5 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                                      {mediaInputKind === 'image'
                                        ? 'Imagen'
                                        : mediaInputKind === 'video'
                                        ? 'Archivo de video'
                                        : mediaInputKind === 'pdf'
                                        ? 'PDF'
                                        : mediaInputKind === 'model3d'
                                        ? 'Modelo 3D (.glb)'
                                        : 'Embebido web / URL'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setMediaInputKind(null)}
                                      className="text-[11px] text-primary hover:underline"
                                    >
                                      Volver
                                    </button>
                                  </div>
                                  {mediaInputKind !== 'embed' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPendingFileKind(mediaInputKind);
                                        mediaFileInputRef.current?.click();
                                      }}
                                      className="w-full h-8 rounded-xl bg-primary/15 hover:bg-primary/25 text-[#29170a] font-semibold text-[11px] transition-colors"
                                    >
                                      Elegir archivo del equipo...
                                    </button>
                                  )}
                                  <div className="flex gap-1">
                                    <input
                                      type="url"
                                      value={mediaUrlDraft}
                                      onChange={(e) => setMediaUrlDraft(e.target.value)}
                                      placeholder="O pega https://..."
                                      className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none focus:border-primary"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const trimmed = mediaUrlDraft.trim();
                                        if (!trimmed) return;
                                        updateNode(node.id, {
                                          media: { kind: mediaInputKind, url: trimmed },
                                          imageUrl: mediaInputKind === 'image' ? trimmed : undefined,
                                        });
                                        setFloatingSub(null);
                                        setMediaInputKind(null);
                                        notify('Archivo adjuntado');
                                      }}
                                      className="px-2.5 h-7 rounded-lg bg-primary text-[#29170a] font-semibold text-[11px]"
                                    >
                                      Agregar
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {floatingSub === 'tags' && (
                            <div className="absolute top-10 left-1/2 -translate-x-1/2 p-2.5 rounded-2xl bg-white border border-border shadow-xl w-56 space-y-1.5 text-[11px]">
                              <div className="font-semibold text-foreground">Tags (separados por coma)</div>
                              <input
                                type="text"
                                value={node.tags.join(', ')}
                                onChange={(e) =>
                                  updateNode(node.id, {
                                    tags: e.target.value
                                      .split(',')
                                      .map((t) => t.trim())
                                      .filter(Boolean),
                                  })
                                }
                                placeholder="idea, prioridad, v1"
                                className="w-full h-7 px-2 rounded-lg bg-background border border-border outline-none focus:border-primary"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {node.kind === 'widget' ? (
                        <CanvasWidgetCard
                          node={node}
                          isSelected={isSel}
                          onSelect={() => handleNodeClick(node)}
                          onUpdateNode={(patch) => updateNode(node.id, patch)}
                          onResetWidget={() => updateNode(node.id, {})}
                        />
                      ) : (() => {
                        const baseColor = node.color || '#f4e8d0';
                        const fillStyle = node.fillStyle ?? 'solid';
                        const borderStyle = node.borderStyle ?? 'solid';
                        const cardShape = node.cardShape ?? 'rounded';
                        const shapeCls =
                          cardShape === 'pill'
                            ? 'rounded-full px-5'
                            : cardShape === 'square'
                            ? 'rounded-lg'
                            : cardShape === 'circle'
                            ? 'rounded-[36px] text-center'
                            : 'rounded-[20px]';
                        const borderCls =
                          borderStyle === 'none'
                            ? 'border-0'
                            : borderStyle === 'dashed'
                            ? 'border-2 border-dashed'
                            : borderStyle === 'dotted'
                            ? 'border-2 border-dotted'
                            : 'border';
                        const resolvedBg =
                          fillStyle === 'none'
                            ? 'rgba(255, 249, 240, 0.72)'
                            : fillStyle === 'soft'
                            ? baseColor.startsWith('#') && baseColor.length === 7
                              ? `${baseColor}33`
                              : baseColor
                            : baseColor;
                        const darkCard =
                          fillStyle === 'solid' &&
                          baseColor.toLowerCase() !== '#f4e8d0' &&
                          baseColor.toLowerCase() !== '#c9a050' &&
                          baseColor.toLowerCase() !== '#eab308' &&
                          baseColor.toLowerCase() !== '#84cc16';
                        const headerSizeCls =
                          node.headerSize === 'S'
                            ? 'text-[13px]'
                            : node.headerSize === 'L'
                            ? 'text-[19px]'
                            : node.headerSize === 'XL'
                            ? 'text-[22px]'
                            : 'text-[16px]';
                        const bodySizeCls =
                          node.bodySize === 'S'
                            ? 'text-[11px]'
                            : node.bodySize === 'L'
                            ? 'text-[14px]'
                            : node.bodySize === 'XL'
                            ? 'text-[16px]'
                            : 'text-[12px]';
                        const media = node.media ?? (node.imageUrl ? { kind: 'image' as const, url: node.imageUrl } : undefined);

                        return (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              handleNodeClick(node);
                            }}
                            style={{
                              width: node.width ?? 245,
                              backgroundColor: resolvedBg,
                              borderColor:
                                fillStyle !== 'solid' && baseColor.toLowerCase() !== '#f4e8d0'
                                  ? baseColor
                                  : undefined,
                            }}
                            className={`${shapeCls} ${borderCls} p-3.5 shadow-[0_6px_24px_0_rgba(180,110,40,0.18)] ${
                              node.pinned ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                            } transition-shadow ${
                              isSel ? 'border-primary ring-2 ring-primary/40' : 'border-border'
                            }`}
                          >
                            {media && media.kind === 'image' && (
                              <img
                                src={media.url}
                                alt={media.name ?? ''}
                                className="w-full h-24 object-cover rounded-xl mb-2 border border-black/10"
                              />
                            )}
                            {media && media.kind === 'video' && (
                              <video
                                src={media.url}
                                controls
                                onClick={(e) => e.stopPropagation()}
                                className="w-full max-h-32 rounded-xl mb-2 border border-black/10 bg-black"
                              />
                            )}
                            {media && media.kind === 'pdf' && (
                              <a
                                href={media.url}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className={`mb-2 flex items-center gap-2 px-2.5 py-2 rounded-xl border text-[11px] font-semibold ${
                                  darkCard
                                    ? 'bg-white/15 border-white/25 text-white'
                                    : 'bg-white/80 border-border text-foreground'
                                }`}
                              >
                                <Icon name="picture_as_pdf" className="w-4 h-4 shrink-0 text-primary" />
                                <span className="truncate">{media.name || 'PDF Document'}</span>
                              </a>
                            )}
                            {media && media.kind === 'model3d' && (
                              <a
                                href={media.url}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className={`mb-2 flex items-center gap-2 px-2.5 py-2 rounded-xl border text-[11px] font-semibold ${
                                  darkCard
                                    ? 'bg-white/15 border-white/25 text-white'
                                    : 'bg-white/80 border-border text-foreground'
                                }`}
                              >
                                <Icon name="view_in_ar" className="w-4 h-4 shrink-0 text-primary" />
                                <span className="truncate">{media.name || '3D Model (.glb)'}</span>
                              </a>
                            )}
                            {media && media.kind === 'embed' && (
                              <a
                                href={media.url}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className={`mb-2 flex items-center gap-2 px-2.5 py-2 rounded-xl border text-[11px] font-medium ${
                                  darkCard
                                    ? 'bg-white/15 border-white/25 text-white'
                                    : 'bg-white/80 border-border text-primary'
                                }`}
                              >
                                <Icon name="language" className="w-4 h-4 shrink-0" />
                                <span className="truncate underline">{media.url}</span>
                              </a>
                            )}

                            <div className="flex items-start justify-between gap-2 mb-1.5">
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                  darkCard ? 'bg-white/20 text-white' : 'bg-primary/15 text-primary'
                                }`}
                              >
                                {getStatusLabel(node.status)}
                              </span>
                              <div className="flex items-center gap-1">
                                {node.pinned && (
                                  <Icon
                                    name="push_pin"
                                    className={`w-3 h-3 ${darkCard ? 'text-white/80' : 'text-primary'}`}
                                  />
                                )}
                                {childCount > 0 && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-black/15">
                                    +{childCount}
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] font-medium ${
                                    darkCard ? 'text-white/80' : 'text-muted-foreground'
                                  }`}
                                >
                                  {getPriorityLabel(node.priority)}
                                </span>
                              </div>
                            </div>

                            {node.label && node.label !== 'Card' && (() => {
                              const lbl = getLabelDef(node.label);
                              return (
                                <div className="mb-1">
                                  <span
                                    style={{ backgroundColor: lbl.color }}
                                    className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-sm"
                                  >
                                    {lbl.name}
                                  </span>
                                </div>
                              );
                            })()}

                            {!node.hideHeader &&
                              (inlineEdit?.nodeId === node.id && inlineEdit.field === 'title' ? (
                                <div
                                  className={`node-card-title ${headerSizeCls} font-bold leading-snug mb-1 flex items-start gap-1.5 ${
                                    cardShape === 'circle' ? 'justify-center' : ''
                                  } ${darkCard ? 'text-white' : 'text-[#000000]'}`}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {!node.hideIcon && node.cardIcon && (
                                    <span className="shrink-0 mt-0.5">{node.cardIcon}</span>
                                  )}
                                  <textarea
                                    autoFocus
                                    rows={Math.max(1, Math.min(4, Math.ceil((node.title.length || 1) / 22)))}
                                    value={node.title}
                                    onChange={(e) => updateNode(node.id, { title: e.target.value })}
                                    onBlur={() => setInlineEdit(null)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                                        e.preventDefault();
                                        setInlineEdit(null);
                                      }
                                    }}
                                    placeholder="Título de la tarjeta..."
                                    className={`w-full rounded-lg px-1.5 py-0.5 outline-none resize-none leading-snug font-bold ${headerSizeCls} ${
                                      darkCard
                                        ? 'bg-white/20 text-white placeholder:text-white/60 ring-1 ring-white/45'
                                        : 'bg-white/90 text-[#000000] placeholder:text-muted-foreground ring-1 ring-primary/50'
                                    }`}
                                  />
                                </div>
                              ) : (
                                <h3
                                  title="Haz clic para editar el título"
                                  onClick={(e) => {
                                    if (
                                      dragMovedRef.current ||
                                      tool !== 'select' ||
                                      connectFromId ||
                                      commentPinMode
                                    ) {
                                      return;
                                    }
                                    e.stopPropagation();
                                    setSelectedId(node.id);
                                    setSelectedIds(new Set([node.id]));
                                    setInlineEdit({ nodeId: node.id, field: 'title' });
                                  }}
                                  className={`node-card-title ${headerSizeCls} font-bold leading-snug mb-1 flex items-center gap-1.5 rounded-md -mx-1 px-1 transition-colors ${
                                    tool === 'select' && !connectFromId && !commentPinMode
                                      ? darkCard
                                        ? 'cursor-text hover:bg-white/15'
                                        : 'cursor-text hover:bg-black/5'
                                      : ''
                                  } ${cardShape === 'circle' ? 'justify-center' : ''} ${
                                    darkCard ? 'text-white' : 'text-[#000000]'
                                  }`}
                                >
                                  {!node.hideIcon && node.cardIcon && (
                                    <span className="shrink-0">{node.cardIcon}</span>
                                  )}
                                  <span>{node.title || 'Sin título'}</span>
                                </h3>
                              ))}

                            {!node.hideBody &&
                              (inlineEdit?.nodeId === node.id && inlineEdit.field === 'notes' ? (
                                <div
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <textarea
                                    autoFocus
                                    rows={Math.max(
                                      3,
                                      Math.min(8, (node.notes || '').split('\n').length + 1)
                                    )}
                                    value={node.notes}
                                    onChange={(e) => updateNode(node.id, { notes: e.target.value })}
                                    onBlur={() => setInlineEdit(null)}
                                    onKeyDown={(e) => {
                                      if (
                                        e.key === 'Escape' ||
                                        ((e.ctrlKey || e.metaKey) && e.key === 'Enter')
                                      ) {
                                        e.preventDefault();
                                        setInlineEdit(null);
                                      }
                                    }}
                                    placeholder="Escribe notas o detalles..."
                                    className={`w-full rounded-lg px-1.5 py-1 outline-none resize-y leading-relaxed ${bodySizeCls} ${
                                      darkCard
                                        ? 'bg-white/20 text-white placeholder:text-white/60 ring-1 ring-white/45'
                                        : 'bg-white/90 text-foreground placeholder:text-muted-foreground ring-1 ring-primary/50'
                                    }`}
                                  />
                                </div>
                              ) : node.notes ? (
                                <p
                                  title="Haz clic para editar el texto"
                                  onClick={(e) => {
                                    if (
                                      dragMovedRef.current ||
                                      tool !== 'select' ||
                                      connectFromId ||
                                      commentPinMode
                                    ) {
                                      return;
                                    }
                                    e.stopPropagation();
                                    setSelectedId(node.id);
                                    setSelectedIds(new Set([node.id]));
                                    setInlineEdit({ nodeId: node.id, field: 'notes' });
                                  }}
                                  className={`${bodySizeCls} leading-relaxed line-clamp-3 rounded-md -mx-1 px-1 transition-colors ${
                                    tool === 'select' && !connectFromId && !commentPinMode
                                      ? darkCard
                                        ? 'cursor-text hover:bg-white/15'
                                        : 'cursor-text hover:bg-black/5'
                                      : ''
                                  } ${darkCard ? 'text-white/90' : 'text-muted-foreground'}`}
                                >
                                  {node.notes}
                                </p>
                              ) : (
                                isSel &&
                                tool === 'select' &&
                                !connectFromId &&
                                !commentPinMode && (
                                  <button
                                    type="button"
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInlineEdit({ nodeId: node.id, field: 'notes' });
                                    }}
                                    className={`text-left w-full ${bodySizeCls} italic rounded-md -mx-1 px-1 py-0.5 transition-colors ${
                                      darkCard
                                        ? 'text-white/60 hover:text-white hover:bg-white/15'
                                        : 'text-muted-foreground/70 hover:text-foreground hover:bg-black/5'
                                    }`}
                                  >
                                    + Agregar texto...
                                  </button>
                                )
                              ))}

                            {node.url && (
                              <div
                                className={`mt-2 text-[11px] truncate underline ${
                                  darkCard ? 'text-white/90' : 'text-primary'
                                }`}
                              >
                                {node.url}
                              </div>
                            )}

                            {node.properties && node.properties.length > 0 && (
                              <div className="mt-2 pt-1.5 border-t border-black/10 flex flex-wrap gap-1">
                                {node.properties.slice(0, 3).map((p) => {
                                  let display = '';
                                  if (p.type === 'checkbox') display = p.value ? '✓' : '○';
                                  else if (p.type === 'multiselect' && Array.isArray(p.value))
                                    display = p.value.join(', ');
                                  else if (p.type === 'sub_cards')
                                    display = String(edges.filter((ed) => ed.source === node.id).length);
                                  else if (p.type === 'connections')
                                    display = String(
                                      edges.filter((ed) => ed.source === node.id || ed.target === node.id).length
                                    );
                                  else if (p.type === 'card_id') display = node.id.slice(0, 8);
                                  else if (p.type === 'media_type')
                                    display = node.media?.kind ?? (node.imageUrl ? 'image' : 'none');
                                  else if (p.type === 'created_time')
                                    display = new Date(node.createdAt ?? Date.now()).toLocaleDateString();
                                  else if (p.type === 'relation')
                                    display =
                                      nodes.find((o) => o.id === String(p.value ?? ''))?.title ?? '—';
                                  else display = String(p.value ?? '');

                                  return (
                                    <span
                                      key={p.id}
                                      className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium truncate max-w-[140px] ${
                                        darkCard
                                          ? 'bg-white/15 text-white'
                                          : 'bg-black/5 text-foreground'
                                      }`}
                                    >
                                      {p.name}: {display || '—'}
                                    </span>
                                  );
                                })}
                                {node.properties.length > 3 && (
                                  <span className="text-[10px] opacity-75 px-1">
                                    +{node.properties.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}

              {/* Etapa 6d: Capa espacial de pines de comentarios en vista Mapa */}
              {onCommentsChange && !embeddedView && (
                <CommentPinLayer
                  pins={mapCommentPins}
                  activeCommentId={activeCommentId}
                  pendingPin={pendingCommentPin}
                  zoom={zoom}
                  onSelectPin={(id) => {
                    setPendingCommentPin(null);
                    onSelectComment?.(id);
                  }}
                  onSubmitPendingPin={(text) => {
                    if (!pendingCommentPin) return;
                    const created = createWorkspaceComment({
                      x: pendingCommentPin.x,
                      y: pendingCommentPin.y,
                      text,
                      anchor: pendingCommentPin.anchor,
                    });
                    onCommentsChange((prev) => [...prev, created]);
                    onSelectComment?.(created.id);
                    setPendingCommentPin(null);
                    onCancelCommentPinMode?.();
                  }}
                  onCancelPendingPin={() => setPendingCommentPin(null)}
                  onEditComment={(id, text) =>
                    onCommentsChange((prev) => editCommentInList(prev, id, text))
                  }
                  onToggleResolve={(id) =>
                    onCommentsChange((prev) => toggleResolveCommentInList(prev, id))
                  }
                  onDeleteComment={(id) => {
                    onCommentsChange((prev) => removeCommentInList(prev, id));
                    if (activeCommentId === id) onSelectComment?.(null);
                  }}
                  onAddReply={(commentId, text) =>
                    onCommentsChange((prev) => addReplyInList(prev, commentId, text))
                  }
                  onDeleteReply={(commentId, replyId) =>
                    onCommentsChange((prev) => removeReplyInList(prev, commentId, replyId))
                  }
                />
              )}
            </div>

            {/* Selected Node Quick Inspector Drawer */}
            {selectedNode && selectedNode.kind !== 'widget' && inspectorOpen && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                className="fixed md:absolute right-3 top-16 md:top-3 z-40 w-[calc(100vw-24px)] max-w-[340px] max-h-[calc(100vh-110px)] md:max-h-[calc(100%-24px)] overflow-y-auto rounded-2xl bg-[rgba(255,243,230,0.97)] backdrop-blur-xl border border-white/60 shadow-2xl p-3.5 space-y-2.5 text-[12px]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Editar tarjeta
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectorOpen(false);
                      setPropMenuOpen(false);
                    }}
                    className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5"
                  >
                    <Icon name="close" className="w-4 h-4" />
                  </button>
                </div>
                <input
                  type="text"
                  value={selectedNode.title}
                  onChange={(e) => updateNode(selectedNode.id, { title: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-background border border-border font-semibold text-foreground outline-none focus:border-primary"
                />

                {/* Label (Single Class/Type) + Label Editor Popover (Picture 24) */}
                {(() => {
                  const curLabel = getLabelDef(selectedNode.label);
                  const filteredLabels = labels.filter((l) =>
                    l.name.toLowerCase().includes(labelSearch.trim().toLowerCase())
                  );
                  const exactMatch = labels.some(
                    (l) => l.name.toLowerCase() === labelSearch.trim().toLowerCase()
                  );
                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Etiqueta
                        </span>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setLabelMenuOpen((v) => !v)}
                            style={{ backgroundColor: curLabel.color }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white shadow-sm hover:opacity-90 transition-opacity"
                          >
                            <span>{curLabel.name}</span>
                            <Icon name="expand_more" className="w-3 h-3" />
                          </button>

                          {labelMenuOpen && (
                            <div className="absolute right-0 top-7 z-50 w-64 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                Editar etiqueta actual
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  style={{ backgroundColor: `${curLabel.color}22`, color: curLabel.color }}
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                                >
                                  ◆
                                </span>
                                <input
                                  type="text"
                                  value={curLabel.name}
                                  onChange={(e) => {
                                    const nextName = e.target.value;
                                    setLabels((prev) =>
                                      prev.map((l) =>
                                        l.id === curLabel.id ? { ...l, name: nextName } : l
                                      )
                                    );
                                    updateNode(selectedNode.id, { label: nextName });
                                  }}
                                  className="flex-1 min-w-0 h-7 px-2.5 rounded-full bg-background border border-border text-[12px] font-semibold text-foreground outline-none focus:border-primary"
                                />
                              </div>

                              <div className="grid grid-cols-8 gap-1.5">
                                {[
                                  '#5f6b7a',
                                  '#7c3f12',
                                  '#ef4444',
                                  '#ec4899',
                                  '#f97316',
                                  '#d97706',
                                  '#eab308',
                                  '#84cc16',
                                  '#22c55e',
                                  '#10b981',
                                  '#14b8a6',
                                  '#06b6d4',
                                  '#3b82f6',
                                  '#6366f1',
                                  '#8b5cf6',
                                  '#d946ef',
                                ].map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() =>
                                      setLabels((prev) =>
                                        prev.map((l) => (l.id === curLabel.id ? { ...l, color: c } : l))
                                      )
                                    }
                                    style={{ backgroundColor: c }}
                                    className={`w-5 h-5 rounded-full border transition-transform hover:scale-110 ${
                                      curLabel.color.toLowerCase() === c.toLowerCase()
                                        ? 'border-[#29170a] ring-2 ring-primary/40'
                                        : 'border-black/15'
                                    }`}
                                  />
                                ))}
                              </div>

                              <div className="border-t border-border/60 pt-2 space-y-1.5">
                                <input
                                  type="text"
                                  value={labelSearch}
                                  onChange={(e) => setLabelSearch(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && labelSearch.trim() && !exactMatch) {
                                      const created: CardLabelDef = {
                                        id: 'lbl-' + Date.now(),
                                        name: labelSearch.trim(),
                                        color: '#8b5cf6',
                                      };
                                      setLabels((prev) => [...prev, created]);
                                      assignLabelToNode(selectedNode, created);
                                      setLabelSearch('');
                                      setLabelMenuOpen(false);
                                    }
                                  }}
                                  placeholder="Cambiar o crear etiqueta..."
                                  className="w-full h-7 px-2.5 rounded-xl bg-background border border-border text-[11px] outline-none focus:border-primary"
                                />
                                <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                                  {filteredLabels.map((lbl) => (
                                    <button
                                      key={lbl.id}
                                      type="button"
                                      onClick={() => {
                                        assignLabelToNode(selectedNode, lbl);
                                        setLabelMenuOpen(false);
                                      }}
                                      className="w-full px-2 py-1 rounded-lg hover:bg-primary/10 flex items-center justify-between text-left"
                                    >
                                      {lbl.id === 'card' ? (
                                        <span className="text-[12px] italic text-muted-foreground">
                                          {lbl.name}
                                        </span>
                                      ) : (
                                        <span
                                          style={{ backgroundColor: lbl.color }}
                                          className="px-2 py-0.5 rounded-full text-[11px] font-bold text-white"
                                        >
                                          {lbl.name}
                                        </span>
                                      )}
                                      {curLabel.id === lbl.id && (
                                        <Icon name="check" className="w-3.5 h-3.5 text-primary" />
                                      )}
                                    </button>
                                  ))}
                                  {labelSearch.trim() && !exactMatch && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const created: CardLabelDef = {
                                          id: 'lbl-' + Date.now(),
                                          name: labelSearch.trim(),
                                          color: '#8b5cf6',
                                        };
                                        setLabels((prev) => [...prev, created]);
                                        assignLabelToNode(selectedNode, created);
                                        setLabelSearch('');
                                        setLabelMenuOpen(false);
                                      }}
                                      className="w-full px-2 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary font-semibold text-[11px] text-left"
                                    >
                                      + Crear "{labelSearch.trim()}"
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Tags (Multiple Cross-Cutting Marks) */}
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground shrink-0">
                          Tags
                        </span>
                        <input
                          type="text"
                          value={selectedNode.tags.join(', ')}
                          onChange={(e) =>
                            updateNode(selectedNode.id, {
                              tags: e.target.value
                                .split(',')
                                .map((t) => t.trim())
                                .filter(Boolean),
                            })
                          }
                          placeholder="#Urgente, Revisar..."
                          className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  );
                })()}
                <textarea
                  rows={3}
                  value={selectedNode.notes}
                  onChange={(e) => updateNode(selectedNode.id, { notes: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-background border border-border text-foreground outline-none focus:border-primary resize-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={selectedNode.status}
                    onChange={(e) =>
                      updateNode(selectedNode.id, { status: e.target.value as NodeStatus })
                    }
                    className="px-2 py-1 rounded-lg bg-background border border-border text-foreground"
                  >
                    <option value="Backlog">{getStatusLabel('Backlog')}</option>
                    <option value="In Progress">{getStatusLabel('In Progress')}</option>
                    <option value="Done">{getStatusLabel('Done')}</option>
                  </select>
                  <select
                    value={selectedNode.priority}
                    onChange={(e) =>
                      updateNode(selectedNode.id, { priority: e.target.value as NodePriority })
                    }
                    className="px-2 py-1 rounded-lg bg-background border border-border text-foreground"
                  >
                    <option value="Low">{getPriorityLabel('Low')}</option>
                    <option value="Medium">{getPriorityLabel('Medium')}</option>
                    <option value="High">{getPriorityLabel('High')}</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={selectedNode.dueDate}
                    onChange={(e) => updateNode(selectedNode.id, { dueDate: e.target.value })}
                    className="px-2 py-1 rounded-lg bg-background border border-border text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setConnectFromId((cur) => (cur === selectedNode.id ? null : selectedNode.id))
                    }
                    className={`px-2 py-1 rounded-lg border font-medium ${
                      connectFromId === selectedNode.id
                        ? 'bg-primary text-white border-primary'
                        : 'bg-background border-border text-foreground hover:bg-muted'
                    }`}
                  >
                    {connectFromId === selectedNode.id ? 'Haz clic en destino...' : 'Conectar tarjeta'}
                  </button>
                </div>

                {/* Card Properties Section (Pictures 21-23) */}
                <div className="pt-2 border-t border-border/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Propiedades
                    </span>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setPropMenuOpen((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/15 hover:bg-primary/25 text-primary font-semibold text-[11px] transition-colors"
                      >
                        <Icon name="add" className="w-3 h-3" />
                        <span>Agregar propiedad</span>
                      </button>
                      {propMenuOpen && (
                        <div
                          data-menu-root
                          className="absolute right-0 top-8 z-50 w-60 max-h-80 overflow-y-auto rounded-2xl bg-white border border-border shadow-2xl p-2 space-y-2 text-[12px]"
                        >
                          <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl border border-primary/50 bg-background/60">
                            <input
                              type="text"
                              value={newPropName}
                              onChange={(e) => setNewPropName(e.target.value)}
                              placeholder="Nombre de propiedad"
                              className="w-full bg-transparent text-[12px] outline-none text-foreground"
                            />
                          </div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                            Tipo
                          </div>
                          <div className="space-y-0.5">
                            {PROPERTY_TYPE_OPTIONS.filter((p) => p.group === 'type').map((opt) => (
                              <button
                                key={opt.type}
                                type="button"
                                onClick={() => {
                                  const nextProp: CardProperty = {
                                    id: 'prop-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
                                    name: newPropName.trim() || opt.label,
                                    type: opt.type,
                                    value:
                                      opt.type === 'checkbox'
                                        ? false
                                        : opt.type === 'multiselect'
                                        ? []
                                        : opt.type === 'number'
                                        ? 0
                                        : opt.type === 'date'
                                        ? new Date().toISOString().slice(0, 10)
                                        : '',
                                    options:
                                      opt.type === 'select' || opt.type === 'multiselect'
                                        ? ['Opción 1', 'Opción 2', 'Opción 3']
                                        : undefined,
                                  };
                                  updateNode(selectedNode.id, {
                                    properties: [...(selectedNode.properties ?? []), nextProp],
                                  });
                                  setNewPropName('');
                                  setPropMenuOpen(false);
                                }}
                                className="w-full px-2 py-1.5 rounded-lg hover:bg-primary/10 flex items-center gap-2 text-left text-foreground"
                              >
                                <span className="w-5 h-5 rounded bg-muted flex items-center justify-center text-[11px] font-bold text-primary shrink-0">
                                  {opt.badge}
                                </span>
                                <span>{opt.label}</span>
                              </button>
                            ))}
                          </div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-1 pt-1 border-t border-border/60">
                            Sistema (solo lectura)
                          </div>
                          <div className="space-y-0.5">
                            {PROPERTY_TYPE_OPTIONS.filter((p) => p.group === 'system').map((opt) => (
                              <button
                                key={opt.type}
                                type="button"
                                onClick={() => {
                                  const nextProp: CardProperty = {
                                    id: 'prop-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
                                    name: newPropName.trim() || opt.label,
                                    type: opt.type,
                                  };
                                  updateNode(selectedNode.id, {
                                    properties: [...(selectedNode.properties ?? []), nextProp],
                                  });
                                  setNewPropName('');
                                  setPropMenuOpen(false);
                                }}
                                className="w-full px-2 py-1.5 rounded-lg hover:bg-primary/10 flex items-center gap-2 text-left text-foreground"
                              >
                                <span className="w-5 h-5 rounded bg-muted flex items-center justify-center text-[11px] shrink-0">
                                  {opt.badge}
                                </span>
                                <span>{opt.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {(selectedNode.properties ?? []).length > 0 && (
                    <div className="space-y-1.5">
                      {(selectedNode.properties ?? []).map((prop) => {
                        const patchProp = (patch: Partial<CardProperty>) => {
                          const next = (selectedNode.properties ?? []).map((p) =>
                            p.id === prop.id ? { ...p, ...patch } : p
                          );
                          updateNode(selectedNode.id, { properties: next });
                        };
                        const removeProp = () => {
                          const next = (selectedNode.properties ?? []).filter((p) => p.id !== prop.id);
                          updateNode(selectedNode.id, { properties: next });
                        };

                        return (
                          <div
                            key={prop.id}
                            className="rounded-xl bg-white/80 border border-border/80 p-2 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-foreground truncate">
                                {prop.name}
                              </span>
                              <button
                                type="button"
                                onClick={removeProp}
                                title="Quitar propiedad"
                                className="text-muted-foreground hover:text-red-600 p-0.5"
                              >
                                <Icon name="close" className="w-3 h-3" />
                              </button>
                            </div>

                            {prop.type === 'checkbox' && (
                              <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(prop.value)}
                                  onChange={(e) => patchProp({ value: e.target.checked })}
                                  className="rounded border-border text-primary"
                                />
                                <span>{prop.value ? 'Listo / Sí' : 'Pendiente / No'}</span>
                              </label>
                            )}

                            {prop.type === 'text' && (
                              <input
                                type="text"
                                value={String(prop.value ?? '')}
                                onChange={(e) => patchProp({ value: e.target.value })}
                                placeholder="Texto breve..."
                                className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none focus:border-primary"
                              />
                            )}

                            {prop.type === 'number' && (
                              <input
                                type="number"
                                value={Number(prop.value ?? 0)}
                                onChange={(e) => patchProp({ value: Number(e.target.value) })}
                                className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none focus:border-primary"
                              />
                            )}

                            {prop.type === 'user' && (
                              <input
                                type="text"
                                value={String(prop.value ?? '')}
                                onChange={(e) => patchProp({ value: e.target.value })}
                                placeholder="Asignar persona (ej. Diseño)"
                                className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none focus:border-primary"
                              />
                            )}

                            {prop.type === 'url' && (
                              <div className="flex items-center gap-1">
                                <input
                                  type="url"
                                  value={String(prop.value ?? '')}
                                  onChange={(e) => patchProp({ value: e.target.value })}
                                  placeholder="https://..."
                                  className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none focus:border-primary"
                                />
                                {(() => {
                                  const safeHref =
                                    typeof prop.value === 'string'
                                      ? toSafeExternalHref(prop.value)
                                      : null;
                                  if (!safeHref) return null;
                                  return (
                                    <>
                                      <UrlQuickPreviewButton url={safeHref} title={prop.name} />
                                      <a
                                        href={safeHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-2 h-7 rounded-lg bg-primary/15 text-primary flex items-center text-[11px] font-semibold"
                                      >
                                        Abrir
                                      </a>
                                    </>
                                  );
                                })()}
                              </div>
                            )}

                            {prop.type === 'date' && (
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="date"
                                  value={String(prop.value ?? '')}
                                  onChange={(e) => patchProp({ value: e.target.value })}
                                  className="h-7 px-1.5 rounded-lg bg-background border border-border text-[10px]"
                                />
                                <input
                                  type="date"
                                  value={prop.endDate ?? ''}
                                  onChange={(e) => patchProp({ endDate: e.target.value })}
                                  title="Fecha de fin opcional"
                                  className="h-7 px-1.5 rounded-lg bg-background border border-border text-[10px]"
                                />
                              </div>
                            )}

                            {prop.type === 'select' && (
                              <div className="space-y-1">
                                <select
                                  value={String(prop.value ?? '')}
                                  onChange={(e) => patchProp({ value: e.target.value })}
                                  className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11px]"
                                >
                                  <option value="">Elegir opción...</option>
                                  {(prop.options ?? []).map((o) => (
                                    <option key={o} value={o}>
                                      {o}
                                    </option>
                                  ))}
                                </select>
                                <div className="flex gap-1">
                                  <input
                                    type="text"
                                    value={propOptionDraft[prop.id] ?? ''}
                                    onChange={(e) =>
                                      setPropOptionDraft((d) => ({ ...d, [prop.id]: e.target.value }))
                                    }
                                    placeholder="Nueva opción..."
                                    className="flex-1 h-6 px-2 rounded bg-background border border-border text-[10px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const optVal = (propOptionDraft[prop.id] ?? '').trim();
                                      if (!optVal) return;
                                      const opts = Array.from(new Set([...(prop.options ?? []), optVal]));
                                      patchProp({ options: opts, value: optVal });
                                      setPropOptionDraft((d) => ({ ...d, [prop.id]: '' }));
                                    }}
                                    className="px-2 h-6 rounded bg-primary/15 text-primary text-[10px] font-semibold"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            )}

                            {prop.type === 'multiselect' && (
                              <div className="space-y-1">
                                <div className="flex flex-wrap gap-1">
                                  {(prop.options ?? []).map((o) => {
                                    const arr = Array.isArray(prop.value) ? prop.value : [];
                                    const active = arr.includes(o);
                                    return (
                                      <button
                                        key={o}
                                        type="button"
                                        onClick={() => {
                                          const nextArr = active
                                            ? arr.filter((x) => x !== o)
                                            : [...arr, o];
                                          patchProp({ value: nextArr });
                                        }}
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                                          active
                                            ? 'bg-primary text-white border-primary'
                                            : 'bg-background border-border text-muted-foreground'
                                        }`}
                                      >
                                        {o}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="flex gap-1">
                                  <input
                                    type="text"
                                    value={propOptionDraft[prop.id] ?? ''}
                                    onChange={(e) =>
                                      setPropOptionDraft((d) => ({ ...d, [prop.id]: e.target.value }))
                                    }
                                    placeholder="Agregar opción..."
                                    className="flex-1 h-6 px-2 rounded bg-background border border-border text-[10px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const optVal = (propOptionDraft[prop.id] ?? '').trim();
                                      if (!optVal) return;
                                      const opts = Array.from(new Set([...(prop.options ?? []), optVal]));
                                      const arr = Array.isArray(prop.value) ? prop.value : [];
                                      patchProp({ options: opts, value: [...arr, optVal] });
                                      setPropOptionDraft((d) => ({ ...d, [prop.id]: '' }));
                                    }}
                                    className="px-2 h-6 rounded bg-primary/15 text-primary text-[10px] font-semibold"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            )}

                            {prop.type === 'relation' && (
                              <select
                                value={String(prop.value ?? '')}
                                onChange={(e) => patchProp({ value: e.target.value })}
                                className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11px]"
                              >
                                <option value="">Vincular con tarjeta...</option>
                                {nodes
                                  .filter((other) => other.id !== selectedNode.id)
                                  .map((other) => (
                                    <option key={other.id} value={other.id}>
                                      {other.title}
                                    </option>
                                  ))}
                              </select>
                            )}

                            {prop.type === 'created_time' && (
                              <div className="text-[11px] text-muted-foreground">
                                {new Date(selectedNode.createdAt ?? Date.now()).toLocaleString('es')}
                              </div>
                            )}
                            {prop.type === 'card_id' && (
                              <div className="text-[11px] font-mono text-muted-foreground">
                                {selectedNode.id}
                              </div>
                            )}
                            {prop.type === 'media_type' && (
                              <div className="text-[11px] text-muted-foreground uppercase font-semibold">
                                {selectedNode.media?.kind ?? (selectedNode.imageUrl ? 'imagen' : 'ninguno')}
                              </div>
                            )}
                            {prop.type === 'sub_cards' && (
                              <div className="text-[11px] font-semibold text-foreground">
                                {edges.filter((ed) => ed.source === selectedNode.id).length} subtarjetas
                              </div>
                            )}
                            {prop.type === 'connections' && (
                              <div className="text-[11px] font-semibold text-foreground">
                                {
                                  edges.filter(
                                    (ed) =>
                                      ed.source === selectedNode.id || ed.target === selectedNode.id
                                  ).length
                                }{' '}
                                conexiones
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {NODE_COLORS.slice(0, 10).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => updateNode(selectedNode.id, { color: col })}
                      style={{ backgroundColor: col }}
                      className={`w-5 h-5 rounded-full border ${
                        selectedNode.color === col ? 'border-foreground scale-110' : 'border-black/15'
                      }`}
                      aria-label={`Color ${col}`}
                    />
                  ))}
                </div>
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => deleteNode(selectedNode.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-red-700 hover:bg-red-500/10 font-medium"
                  >
                    <Icon name="delete" className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>
              </div>
            )}

            {/* Right-Click Context Menu (Picture 4) */}
            {contextMenu && (() => {
              const ctxNode = nodes.find((n) => n.id === contextMenu.nodeId);
              if (!ctxNode) return null;
              return (
                <>
                  <div
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    className="fixed z-50 w-56 max-h-[min(78vh,460px)] overflow-y-auto rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl py-1.5 text-[13px] text-foreground"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(ctxNode.id);
                        setInspectorOpen(true);
                        setContextMenu(null);
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                    >
                      <Icon name="edit" className="w-4 h-4 text-muted-foreground" />
                      <span>Editar detalles</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setContextMenu((m) =>
                          m ? { ...m, sub: m.sub === 'appearance' ? undefined : 'appearance' } : null
                        )
                      }
                      className={`w-full px-3.5 py-2 flex items-center justify-between hover:bg-primary/10 text-left ${
                        contextMenu.sub === 'appearance' ? 'bg-primary/10 font-semibold' : ''
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon name="palette" className="w-4 h-4 text-muted-foreground" />
                        <span>Apariencia</span>
                      </span>
                      <Icon name="chevron_right" className="w-3.5 h-3.5 text-muted-foreground" />
                    </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConnectKind('arrow');
                      setConnectFromId(ctxNode.id);
                      setContextMenu(null);
                      notify('Haz clic en la tarjeta destino para trazar una flecha');
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="arrow_forward" className="w-4 h-4 text-muted-foreground" />
                    <span>Conectar flecha</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConnectKind('branch');
                      setConnectFromId(ctxNode.id);
                      setContextMenu(null);
                      notify('Haz clic en la tarjeta destino para enlazar como rama');
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="account_tree" className="w-4 h-4 text-muted-foreground" />
                    <span>Conectar rama</span>
                  </button>

                  <div className="my-1 border-t border-border/60" />

                  <button
                    type="button"
                    onClick={() => {
                      setCopiedNode(ctxNode);
                      setContextMenu(null);
                      notify('Tarjeta copiada');
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="content_copy" className="w-4 h-4 text-muted-foreground" />
                    <span>Copiar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      duplicateNode(ctxNode);
                      setContextMenu(null);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="layers" className="w-4 h-4 text-muted-foreground" />
                    <span>Duplicar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateNode(ctxNode.id, { collapsed: !ctxNode.collapsed });
                      setContextMenu(null);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="unfold_less" className="w-4 h-4 text-muted-foreground" />
                    <span>{ctxNode.collapsed ? 'Expandir rama' : 'Contraer rama'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateNode(ctxNode.id, { pinned: !ctxNode.pinned });
                      setContextMenu(null);
                      notify(ctxNode.pinned ? 'Desfijada' : 'Fijada');
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="push_pin" className="w-4 h-4 text-muted-foreground" />
                    <span>{ctxNode.pinned ? 'Desfijar' : 'Fijar'}</span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setContextMenu((m) =>
                          m ? { ...m, sub: m.sub === 'export' ? undefined : 'export' } : null
                        )
                      }
                      className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-primary/10 text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon name="download" className="w-4 h-4 text-muted-foreground" />
                        <span>Exportar tarjetas</span>
                      </span>
                      <Icon name="chevron_right" className="w-3.5 h-3.5 text-muted-foreground" />
                    </button>
                    {contextMenu.sub === 'export' && (
                      <div className="mx-3 my-1 p-1 rounded-xl bg-background/80 border border-border/70 text-[12px] space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            exportCardData(ctxNode, 'json');
                            setContextMenu(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg hover:bg-primary/10 text-left"
                        >
                          Exportar como JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            exportCardData(ctxNode, 'md');
                            setContextMenu(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg hover:bg-primary/10 text-left"
                        >
                          Exportar como Markdown
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="my-1 border-t border-border/60" />

                  <button
                    type="button"
                    onClick={() => {
                      zoomToNode(ctxNode);
                      setContextMenu(null);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="center_focus_strong" className="w-4 h-4 text-muted-foreground" />
                    <span>Acercar a tarjeta</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const sub = getDescendants(ctxNode.id);
                      sub.add(ctxNode.id);
                      setSelectedSubtreeIds(sub);
                      setContextMenu(null);
                      notify(`${sub.size} tarjeta(s) seleccionada(s)`);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="account_tree" className="w-4 h-4 text-muted-foreground" />
                    <span>Seleccionar rama</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSaveToPocket?.(ctxNode);
                      setContextMenu(null);
                      notify('Guardado en el Bolsillo');
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="bookmarks" className="w-4 h-4 text-muted-foreground" />
                    <span>Guardar en Bolsillo</span>
                  </button>

                  {otherWeaves.length > 0 && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setContextMenu((m) =>
                            m ? { ...m, sub: m.sub === 'stitch' ? undefined : 'stitch' } : null
                          )
                        }
                        className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-primary/10 text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon name="open_in_new" className="w-4 h-4 text-muted-foreground" />
                          <span>Enviar a otro Hilo...</span>
                        </span>
                        <Icon name="chevron_right" className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>
                      {contextMenu.sub === 'stitch' && (
                        <div className="mx-3 my-1 max-h-36 overflow-y-auto p-1 rounded-xl bg-background/80 border border-border/70 text-[12px] space-y-0.5">
                          {otherWeaves.map((ow) => (
                            <button
                              key={ow.id}
                              type="button"
                              onClick={() => {
                                onStitchToWeave?.(ow.id, ctxNode);
                                setContextMenu(null);
                                notify(`Enviada a ${ow.title}`);
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-primary/10 text-left truncate"
                            >
                              {ow.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      saveCardPreset(ctxNode);
                      setContextMenu(null);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-primary/10 text-left"
                  >
                    <Icon name="bookmark" className="w-4 h-4 text-muted-foreground" />
                    <span>Guardar como ajuste</span>
                  </button>

                  <div className="my-1 border-t border-border/60" />

                  <button
                    type="button"
                    onClick={() => {
                      if (selectedSubtreeIds.size > 1 && selectedSubtreeIds.has(ctxNode.id)) {
                        const nextNodes = nodes.filter((n) => !selectedSubtreeIds.has(n.id));
                        const nextEdges = edges.filter(
                          (e) => !selectedSubtreeIds.has(e.source) && !selectedSubtreeIds.has(e.target)
                        );
                        onChange(nextNodes, nextEdges, strokes, view);
                        setSelectedSubtreeIds(new Set());
                        setSelectedId(null);
                      } else {
                        deleteNode(ctxNode.id);
                      }
                      setContextMenu(null);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 text-red-600 hover:bg-red-500/10 text-left font-medium"
                  >
                    <Icon name="delete" className="w-4 h-4" />
                    <span>Eliminar tarjeta(s)</span>
                  </button>
                </div>

                  {contextMenu.sub === 'appearance' && (
                    <div
                      style={{
                        left:
                          typeof window !== 'undefined' && contextMenu.x + 230 + 272 > window.innerWidth
                            ? Math.max(8, contextMenu.x - 278)
                            : contextMenu.x + 230,
                        top: Math.max(
                          8,
                          Math.min(
                            contextMenu.y,
                            (typeof window !== 'undefined' ? window.innerHeight : 900) - 440
                          )
                        ),
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      onWheel={(e) => e.stopPropagation()}
                      className="fixed z-50 w-[268px] max-h-[min(82vh,500px)] overflow-y-auto rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl p-3.5 space-y-3 text-[12px] text-foreground"
                    >
                      {/* Color Grid */}
                      <div className="grid grid-cols-6 gap-2 items-center">
                        <button
                          type="button"
                          title="Color predeterminado"
                          onClick={() => updateNode(ctxNode.id, { color: '#f4e8d0' })}
                          className={`w-7 h-7 rounded-full border border-dashed flex items-center justify-center text-[11px] font-bold transition-transform hover:scale-105 ${
                            ctxNode.color === '#f4e8d0'
                              ? 'border-primary text-primary bg-primary/10'
                              : 'border-border text-muted-foreground'
                          }`}
                        >
                          A
                        </button>
                        {APPEARANCE_PALETTE.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => updateNode(ctxNode.id, { color: c })}
                            style={{ backgroundColor: c }}
                            className={`w-7 h-7 rounded-full border transition-transform hover:scale-110 ${
                              ctxNode.color.toLowerCase() === c.toLowerCase()
                                ? 'border-[#29170a] ring-2 ring-primary/40'
                                : 'border-black/15'
                            }`}
                          />
                        ))}
                        <label
                          title="Color personalizado"
                          className="w-7 h-7 rounded-full border border-black/15 cursor-pointer hover:scale-110 transition-transform overflow-hidden block"
                          style={{
                            background:
                              'conic-gradient(#ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
                          }}
                        >
                          <input
                            type="color"
                            value={ctxNode.color || '#f4e8d0'}
                            onChange={(e) => updateNode(ctxNode.id, { color: e.target.value })}
                            className="opacity-0 w-full h-full cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="border-t border-border/60" />

                      {/* Card Shape */}
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              { id: 'circle' as CardShape, label: 'Círculo' },
                              { id: 'rounded' as CardShape, label: 'Redondeada' },
                              { id: 'pill' as CardShape, label: 'Píldora' },
                              { id: 'square' as CardShape, label: 'Cuadrada' },
                            ]
                          ).map((shape) => {
                            const active = (ctxNode.cardShape ?? 'rounded') === shape.id;
                            return (
                              <button
                                key={shape.id}
                                type="button"
                                title={shape.label}
                                onClick={() => updateNode(ctxNode.id, { cardShape: shape.id })}
                                className={`h-8 rounded-full border flex items-center justify-center transition-colors ${
                                  active
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border hover:bg-black/5 text-muted-foreground'
                                }`}
                              >
                                {shape.id === 'circle' && (
                                  <span className="w-3.5 h-3.5 rounded-full border-2 border-current" />
                                )}
                                {shape.id === 'rounded' && (
                                  <span className="w-4 h-3 rounded-[4px] border-2 border-current" />
                                )}
                                {shape.id === 'pill' && (
                                  <span className="w-4 h-2.5 rounded-full border-2 border-current" />
                                )}
                                {shape.id === 'square' && (
                                  <span className="w-3.5 h-3.5 rounded-[1px] border-2 border-current" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {ctxNode.cardShape && ctxNode.cardShape !== 'rounded' && (
                          <button
                            type="button"
                            onClick={() => updateNode(ctxNode.id, { cardShape: 'rounded' })}
                            className="text-[11px] text-primary hover:underline"
                          >
                            Restablecer forma predeterminada
                          </button>
                        )}
                      </div>

                      {/* Fill Style */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'none' as CardFillStyle, label: 'Sin relleno' },
                            { id: 'soft' as CardFillStyle, label: 'Relleno suave' },
                            { id: 'solid' as CardFillStyle, label: 'Relleno sólido' },
                          ]
                        ).map((fill) => {
                          const active = (ctxNode.fillStyle ?? 'solid') === fill.id;
                          return (
                            <button
                              key={fill.id}
                              type="button"
                              title={fill.label}
                              onClick={() => updateNode(ctxNode.id, { fillStyle: fill.id })}
                              className={`h-8 rounded-full border flex items-center justify-center transition-colors ${
                                active
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-border hover:bg-black/5 text-muted-foreground'
                              }`}
                            >
                              {fill.id === 'none' && (
                                <span className="w-3.5 h-3.5 rounded-full border border-current relative overflow-hidden">
                                  <span className="absolute inset-0 border-t border-current rotate-45 translate-y-1.5" />
                                </span>
                              )}
                              {fill.id === 'soft' && (
                                <span className="w-3.5 h-3.5 rounded-full border border-current bg-current/25" />
                              )}
                              {fill.id === 'solid' && (
                                <span className="w-3.5 h-3.5 rounded-full bg-current" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Border Style */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: 'none' as CardBorderStyle, label: 'Sin borde' },
                            { id: 'solid' as CardBorderStyle, label: 'Borde sólido' },
                            { id: 'dashed' as CardBorderStyle, label: 'Borde discontinuo' },
                            { id: 'dotted' as CardBorderStyle, label: 'Borde punteado' },
                          ]
                        ).map((b) => {
                          const active = (ctxNode.borderStyle ?? 'solid') === b.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              title={b.label}
                              onClick={() => updateNode(ctxNode.id, { borderStyle: b.id })}
                              className={`h-8 rounded-full border flex items-center justify-center transition-colors ${
                                active
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-border hover:bg-black/5 text-muted-foreground'
                              }`}
                            >
                              {b.id === 'none' && <span className="text-[11px] font-semibold">∅</span>}
                              {b.id === 'solid' && <span className="w-4 border-t-2 border-current" />}
                              {b.id === 'dashed' && <span className="w-4 border-t-2 border-dashed border-current" />}
                              {b.id === 'dotted' && <span className="w-4 border-t-2 border-dotted border-current" />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="border-t border-border/60" />

                      {/* Icon */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground w-12 shrink-0">Ícono</span>
                        <select
                          value={ctxNode.cardIcon ?? ''}
                          onChange={(e) => updateNode(ctxNode.id, { cardIcon: e.target.value || undefined })}
                          className="flex-1 min-w-0 h-7 px-2 rounded-full bg-background border border-border text-[11px] font-medium outline-none focus:border-primary"
                        >
                          {CARD_ICON_OPTIONS.map((opt) => (
                            <option key={opt.label} value={opt.value}>
                              {opt.value ? `${opt.value} ${opt.label}` : opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          title="Restablecer ícono"
                          onClick={() => updateNode(ctxNode.id, { cardIcon: undefined, hideIcon: false })}
                          className="w-7 h-7 rounded-full border border-dashed border-border flex items-center justify-center text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          A
                        </button>
                        <button
                          type="button"
                          title={ctxNode.hideIcon ? 'Mostrar ícono' : 'Ocultar ícono'}
                          onClick={() => updateNode(ctxNode.id, { hideIcon: !ctxNode.hideIcon })}
                          className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center text-muted-foreground"
                        >
                          <Icon name={ctxNode.hideIcon ? 'visibility_off' : 'visibility'} className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Header Size & Visibility */}
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] text-muted-foreground w-12 shrink-0">Título</span>
                        <div className="flex items-center gap-1">
                          {(['S', 'M', 'L', 'XL'] as CardTextSize[]).map((sz) => {
                            const active = (ctxNode.headerSize ?? 'M') === sz;
                            return (
                              <button
                                key={sz}
                                type="button"
                                onClick={() => updateNode(ctxNode.id, { headerSize: sz })}
                                className={`w-6 h-6 rounded-full text-[10px] font-bold border transition-colors ${
                                  active
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border text-muted-foreground hover:bg-black/5'
                                }`}
                              >
                                {sz}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          title="Restablecer título"
                          onClick={() => updateNode(ctxNode.id, { headerSize: 'M', hideHeader: false })}
                          className="w-6 h-6 rounded-full border border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground hover:text-foreground"
                        >
                          A
                        </button>
                        <button
                          type="button"
                          title={ctxNode.hideHeader ? 'Mostrar título' : 'Ocultar título'}
                          onClick={() => updateNode(ctxNode.id, { hideHeader: !ctxNode.hideHeader })}
                          className="w-6 h-6 rounded-full hover:bg-black/5 flex items-center justify-center text-muted-foreground"
                        >
                          <Icon name={ctxNode.hideHeader ? 'visibility_off' : 'visibility'} className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Body Size & Visibility */}
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] text-muted-foreground w-12 shrink-0">Cuerpo</span>
                        <div className="flex items-center gap-1">
                          {(['S', 'M', 'L', 'XL'] as CardTextSize[]).map((sz) => {
                            const active = (ctxNode.bodySize ?? 'M') === sz;
                            return (
                              <button
                                key={sz}
                                type="button"
                                onClick={() => updateNode(ctxNode.id, { bodySize: sz })}
                                className={`w-6 h-6 rounded-full text-[10px] font-bold border transition-colors ${
                                  active
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border text-muted-foreground hover:bg-black/5'
                                }`}
                              >
                                {sz}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          title="Restablecer cuerpo"
                          onClick={() => updateNode(ctxNode.id, { bodySize: 'M', hideBody: false })}
                          className="w-6 h-6 rounded-full border border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground hover:text-foreground"
                        >
                          A
                        </button>
                        <button
                          type="button"
                          title={ctxNode.hideBody ? 'Mostrar cuerpo' : 'Ocultar cuerpo'}
                          onClick={() => updateNode(ctxNode.id, { hideBody: !ctxNode.hideBody })}
                          className="w-6 h-6 rounded-full hover:bg-black/5 flex items-center justify-center text-muted-foreground"
                        >
                          <Icon name={ctxNode.hideBody ? 'visibility_off' : 'visibility'} className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            {/* Marquee Selection Rectangle (Picture 21) */}
            {marqueeRect &&
              (Math.abs(marqueeRect.curX - marqueeRect.startX) > 4 ||
                Math.abs(marqueeRect.curY - marqueeRect.startY) > 4) && (
                <div
                  style={{
                    left: Math.min(marqueeRect.startX, marqueeRect.curX),
                    top: Math.min(marqueeRect.startY, marqueeRect.curY),
                    width: Math.abs(marqueeRect.curX - marqueeRect.startX),
                    height: Math.abs(marqueeRect.curY - marqueeRect.startY),
                  }}
                  className="absolute z-40 pointer-events-none border-2 border-dashed border-primary bg-primary/10 rounded-md"
                />
              )}

            {/* Multi-Selection Action Bar (Picture 21) */}
            {selectedIds.size > 1 && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-xl border border-border shadow-[0_8px_28px_rgba(70,63,57,0.18)] text-[12px]"
              >
                <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary font-bold">
                  {selectedIds.size}
                </span>
                <button
                  type="button"
                  title="Fijar / Desfijar selección"
                  onClick={() => {
                    const selNodes = nodes.filter((n) => selectedIds.has(n.id));
                    const allPinned = selNodes.every((n) => n.pinned);
                    const nextNodes = nodes.map((n) =>
                      selectedIds.has(n.id) ? { ...n, pinned: !allPinned } : n
                    );
                    onChange(nextNodes, edges, strokes, view);
                    notify(allPinned ? 'Selección desfijada' : 'Selección fijada');
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 text-foreground"
                >
                  <Icon name="push_pin" className="w-4 h-4" />
                </button>
                <div className="relative">
                  <button
                    type="button"
                    title="Color de selección"
                    onClick={() => setMultiColorOpen((v) => !v)}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                      multiColorOpen ? 'bg-primary text-[#29170a]' : 'hover:bg-black/5 text-foreground'
                    }`}
                  >
                    <Icon name="palette" className="w-4 h-4" />
                  </button>
                  {multiColorOpen && (
                    <div className="absolute bottom-11 left-1/2 -translate-x-1/2 p-2 rounded-2xl bg-white border border-border shadow-xl grid grid-cols-6 gap-1.5 w-44">
                      {NODE_COLORS.slice(0, 12).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            const nextNodes = nodes.map((n) =>
                              selectedIds.has(n.id) ? { ...n, color: c } : n
                            );
                            onChange(nextNodes, edges, strokes, view);
                            setMultiColorOpen(false);
                          }}
                          style={{ backgroundColor: c }}
                          className="w-5 h-5 rounded-full border border-black/15 hover:scale-110 transition-transform"
                        />
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  title="Eliminar tarjetas seleccionadas"
                  onClick={() => {
                    const nextNodes = nodes.filter((n) => !selectedIds.has(n.id));
                    const nextEdges = edges.filter(
                      (ed) => !selectedIds.has(ed.source) && !selectedIds.has(ed.target)
                    );
                    onChange(nextNodes, nextEdges, strokes, view);
                    setSelectedIds(new Set());
                    setSelectedId(null);
                    notify('Tarjetas seleccionadas eliminadas');
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-red-600 hover:bg-red-500/10"
                >
                  <Icon name="delete" className="w-4 h-4" />
                </button>
                <div className="w-px h-4 bg-border mx-0.5" />
                <button
                  type="button"
                  title="Limpiar selección"
                  onClick={() => {
                    setSelectedIds(new Set());
                    setSelectedId(null);
                    setMultiColorOpen(false);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 text-muted-foreground"
                >
                  <Icon name="close" className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Connector Editor Popover (Picture 31) */}
            {selectedEdgeId && edgePopupPos && (() => {
              const activeEdge = edges.find((ed) => ed.id === selectedEdgeId);
              if (!activeEdge) return null;
              const kind = activeEdge.kind ?? 'arrow';
              const anchor = activeEdge.anchor ?? 'center';
              const curve = activeEdge.curve ?? 'curved';
              const strokeStyle = activeEdge.strokeStyle ?? 'dashed';
              const strokeWidth = activeEdge.strokeWidth ?? 2;
              const endCap = activeEdge.endCap ?? (kind === 'branch' ? 'none' : 'arrow');
              return (
                <div
                  data-menu-root
                  style={{ left: edgePopupPos.x, top: edgePopupPos.y }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="fixed z-50 w-[276px] rounded-2xl bg-white/95 backdrop-blur-xl border border-border shadow-2xl p-3 space-y-2.5 text-[12px] text-foreground"
                >
                  {/* Row 1: Arrow | Branch */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateEdge(activeEdge.id, { kind: 'arrow', endCap: 'arrow' })}
                      className={`h-8 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        kind === 'arrow'
                          ? 'bg-primary/12 border-primary text-primary'
                          : 'border-border text-muted-foreground hover:bg-black/5'
                      }`}
                    >
                      <Icon name="arrow_forward" className="w-3.5 h-3.5" />
                      <span>Flecha</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateEdge(activeEdge.id, { kind: 'branch', endCap: 'none' })}
                      className={`h-8 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        kind === 'branch'
                          ? 'bg-primary/12 border-primary text-primary'
                          : 'border-border text-muted-foreground hover:bg-black/5'
                      }`}
                    >
                      <Icon name="account_tree" className="w-3.5 h-3.5" />
                      <span>Rama</span>
                    </button>
                  </div>

                  {/* Label text input (Picture 52) */}
                  <div>
                    <input
                      type="text"
                      value={activeEdge.label ?? ''}
                      onChange={(e) => updateEdge(activeEdge.id, { label: e.target.value })}
                      placeholder="Agregar etiqueta..."
                      className="w-full px-2.5 py-1.5 rounded-xl bg-background/80 border border-border text-[12px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                    />
                  </div>

                  {/* Row 2: Anchor (Center | Edge) + Curve (Straight | Curved | Elbow) */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {(['center', 'edge'] as const).map((anc) => (
                        <button
                          key={anc}
                          type="button"
                          onClick={() => updateEdge(activeEdge.id, { anchor: anc })}
                          className={`px-2.5 h-7 rounded-lg border text-[11px] font-semibold transition-colors ${
                            anchor === anc
                              ? 'bg-primary/12 border-primary text-primary'
                              : 'border-border text-muted-foreground hover:bg-black/5'
                          }`}
                        >
                          {anc === 'center' ? 'Centro' : 'Borde'}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'straight', label: '—', title: 'Recta' },
                          { id: 'curved', label: '∿', title: 'Curva' },
                          { id: 'elbow', label: '↳', title: 'Ortogonal' },
                        ] as const
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.title}
                          onClick={() => updateEdge(activeEdge.id, { curve: c.id })}
                          className={`w-7 h-7 rounded-lg border text-[13px] font-bold flex items-center justify-center transition-colors ${
                            curve === c.id
                              ? 'bg-primary/12 border-primary text-primary'
                              : 'border-border text-muted-foreground hover:bg-black/5'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Row 3: Stroke Style (Solid | Dashed | Dotted) + Thickness (- N +) */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'solid', title: 'Sólida', cls: 'border-t-2 border-current' },
                          { id: 'dashed', title: 'Discontinua', cls: 'border-t-2 border-dashed border-current' },
                          { id: 'dotted', title: 'Punteada', cls: 'border-t-2 border-dotted border-current' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          title={st.title}
                          onClick={() => updateEdge(activeEdge.id, { strokeStyle: st.id })}
                          className={`w-8 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                            strokeStyle === st.id
                              ? 'bg-primary/12 border-primary text-primary'
                              : 'border-border text-muted-foreground hover:bg-black/5'
                          }`}
                        >
                          <span className={`w-4 ${st.cls}`} />
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 px-2 h-7 rounded-lg border border-border bg-background/60">
                      <button
                        type="button"
                        onClick={() =>
                          updateEdge(activeEdge.id, { strokeWidth: Math.max(1, strokeWidth - 1) })
                        }
                        className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5 font-bold"
                      >
                        −
                      </button>
                      <span className="w-4 text-center font-semibold text-[11px]">{strokeWidth}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateEdge(activeEdge.id, { strokeWidth: Math.min(8, strokeWidth + 1) })
                        }
                        className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5 font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Row 4: End Cap + Color */}
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground font-medium">
                        Punta:{' '}
                        <span className="text-foreground">
                          {endCap === 'tbar'
                            ? 'Tope T'
                            : endCap === 'none'
                              ? 'Ninguna'
                              : endCap === 'arrow'
                                ? 'Flecha'
                                : endCap === 'circle'
                                  ? 'Círculo'
                                  : 'Rombo'}
                        </span>
                      </span>
                      <div className="relative flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Restablecer predeterminado"
                          onClick={() => updateEdge(activeEdge.id, { color: undefined, endCap: kind === 'branch' ? 'none' : 'arrow' })}
                          className="w-6 h-6 rounded-full border border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground hover:text-foreground"
                        >
                          A
                        </button>
                        <button
                          type="button"
                          title="Color del conector"
                          onClick={() => setEdgeColorOpen((v) => !v)}
                          style={{ backgroundColor: activeEdge.color || '#756357' }}
                          className="w-6 h-6 rounded-full border border-black/20 shadow-sm hover:scale-110 transition-transform"
                        />
                        {edgeColorOpen && (
                          <div className="absolute right-0 top-8 z-50 w-52 p-2.5 rounded-2xl bg-white border border-border shadow-2xl space-y-2">
                            <div className="flex items-center justify-between gap-1">
                              <button
                                type="button"
                                title="Color automático"
                                onClick={() => {
                                  updateEdge(activeEdge.id, { color: undefined });
                                  setEdgeColorOpen(false);
                                }}
                                className="w-6 h-6 rounded-full border border-dashed border-border flex items-center justify-center text-[10px] font-bold text-muted-foreground hover:text-foreground"
                              >
                                A
                              </button>
                              {['#8b5cf6', '#ec4899', '#f97316', '#eab308', '#22c55e', '#14b8a6'].map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => {
                                    updateEdge(activeEdge.id, { color: c });
                                    setEdgeColorOpen(false);
                                  }}
                                  style={{ backgroundColor: c }}
                                  className="w-6 h-6 rounded-full border border-black/15 hover:scale-110 transition-transform"
                                />
                              ))}
                            </div>
                            <label className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground cursor-pointer pt-1 border-t border-border/60">
                              <span>Color personalizado</span>
                              <input
                                type="color"
                                value={activeEdge.color || '#ee7c2b'}
                                onChange={(e) => updateEdge(activeEdge.id, { color: e.target.value })}
                                className="w-8 h-6 rounded cursor-pointer border-0 bg-transparent"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {(
                        [
                          { id: 'none', label: 'Ning.' },
                          { id: 'arrow', label: 'Flecha' },
                          { id: 'circle', label: 'Círc.' },
                          { id: 'tbar', label: 'Tope' },
                          { id: 'diamond', label: 'Rombo' },
                        ] as const
                      ).map((cap) => (
                        <button
                          key={cap.id}
                          type="button"
                          onClick={() => updateEdge(activeEdge.id, { endCap: cap.id })}
                          className={`px-1 h-6 rounded-md text-[10px] font-semibold border transition-colors ${
                            endCap === cap.id
                              ? 'bg-primary/12 border-primary text-primary'
                              : 'border-border text-muted-foreground hover:bg-black/5'
                          }`}
                        >
                          {cap.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-border/60" />

                  {/* Delete connection */}
                  <button
                    type="button"
                    onClick={() => deleteEdge(activeEdge.id)}
                    className="w-full py-1.5 rounded-xl flex items-center justify-center gap-1.5 text-red-600 hover:bg-red-500/10 font-semibold transition-colors"
                  >
                    <Icon name="delete" className="w-4 h-4" />
                    <span>Eliminar conexión</span>
                  </button>
                </div>
              );
            })()}

            {/* Toast feedback */}
            {toastMsg && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-[#29170a] text-white text-[12px] font-medium shadow-lg pointer-events-none">
                {toastMsg}
              </div>
            )}

            {/* Connect Mode Banner (Arrow vs Branch) */}
            {connectFromId && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute top-12 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-xl border border-border shadow-lg text-[12px]"
              >
                <span className="text-muted-foreground font-medium">Haz clic en la tarjeta destino:</span>
                <button
                  type="button"
                  onClick={() => setConnectKind('arrow')}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold transition-colors ${
                    connectKind === 'arrow'
                      ? 'bg-primary text-[#29170a]'
                      : 'text-muted-foreground hover:bg-black/5'
                  }`}
                >
                  <Icon name="arrow_forward" className="w-3 h-3" />
                  <span>Flecha</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConnectKind('branch')}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold transition-colors ${
                    connectKind === 'branch'
                      ? 'bg-primary text-[#29170a]'
                      : 'text-muted-foreground hover:bg-black/5'
                  }`}
                >
                  <Icon name="account_tree" className="w-3 h-3" />
                  <span>Rama</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConnectFromId(null)}
                  className="ml-1 p-1 rounded-full hover:bg-black/5 text-muted-foreground"
                  title="Cancelar conexión"
                >
                  <Icon name="close" className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Vertical Left Toolbar (Picture 3) */}
            {toolbarPosition === 'left' && (
              <>
                <div className="absolute left-3 top-4 z-30 flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.16)]">
                  <button
                    type="button"
                    aria-label="Agregar al mapa"
                    title="Agregar tarjeta o widget"
                    onClick={() => {
                      setAddMenuOpen((v) => !v);
                      setWidgetMenuOpen(false);
                      setOptionsOpen(false);
                      setCanvasSearchOpen(false);
                    }}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-foreground hover:bg-primary/15"
                  >
                    <Icon name="add_circle" className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Dibujo libre"
                    title="Dibujo libre"
                    onClick={() => setTool((t) => (t === 'draw' ? 'select' : 'draw'))}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      tool === 'draw' ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-primary/15'
                    }`}
                  >
                    <Icon name="gesture" className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Borrador"
                    title="Borrador"
                    onClick={() => setTool((t) => (t === 'erase' ? 'select' : 'erase'))}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      tool === 'erase' ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-primary/15'
                    }`}
                  >
                    <Icon name="ink_eraser" className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Ordenar tarjetas"
                    title="Ordenar mapa automáticamente"
                    onClick={autoLayoutNodes}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-foreground hover:bg-primary/15"
                  >
                    <Icon name="hub" className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Opciones del mapa"
                    title="Opciones del mapa"
                    onClick={() => {
                      setOptionsOpen((v) => !v);
                      setAddMenuOpen(false);
                      setWidgetMenuOpen(false);
                      setCanvasSearchOpen(false);
                    }}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      optionsOpen ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-primary/15'
                    }`}
                  >
                    <Icon name="tune" className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Buscar tarjeta"
                    title="Buscar tarjetas en el mapa"
                    onClick={() => {
                      setCanvasSearchOpen((v) => !v);
                      setAddMenuOpen(false);
                      setWidgetMenuOpen(false);
                      setOptionsOpen(false);
                    }}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      canvasSearchOpen ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-primary/15'
                    }`}
                  >
                    <Icon name="search" className="w-5 h-5" />
                  </button>

                  {leftToolbarSlot && (
                    <>
                      <div className="w-6 h-px bg-border/80 my-0.5" />
                      {leftToolbarSlot}
                    </>
                  )}

                  {addMenuOpen && (
                    <div className="absolute left-12 top-0 w-52 rounded-2xl bg-white border border-border shadow-xl p-1.5 text-[12px]">
                      <button
                        type="button"
                        onClick={() => addCardNode('card')}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                      >
                        <Icon name="note_add" className="w-4 h-4 text-primary" />
                        <span>Tarjeta de texto</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addCardNode('link')}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                      >
                        <Icon name="link" className="w-4 h-4 text-primary" />
                        <span>Tarjeta de enlace</span>
                      </button>
                      <div className="my-1 border-t border-border/60" />
                      {(
                        [
                          ['pomodoro', 'timer', 'Pomodoro'],
                          ['calendar', 'calendar_month', 'Calendario'],
                          ['calculator', 'calculate', 'Calculadora'],
                          ['checklist', 'checklist', 'Lista de enfoque'],
                        ] as const
                      ).map(([wk, icon, label]) => (
                        <button
                          key={wk}
                          type="button"
                          onClick={() => addCardNode('widget', wk)}
                          className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                        >
                          <Icon name={icon} className="w-4 h-4 text-primary" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {optionsOpen && (
                    <div className="absolute left-12 top-36 w-52 rounded-2xl bg-white border border-border shadow-xl p-2 text-[12px] space-y-1">
                      <button
                        type="button"
                        onClick={() => setShowGrid((g) => !g)}
                        className="w-full px-3 py-2 rounded-xl flex items-center justify-between hover:bg-primary/10"
                      >
                        <span>Mostrar cuadrícula</span>
                        <span className="font-bold text-primary">{showGrid ? 'Sí' : 'No'}</span>
                      </button>
                      {copiedNode && (
                        <button
                          type="button"
                          onClick={() => {
                            pasteCopiedNode();
                            setOptionsOpen(false);
                          }}
                          className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                        >
                          <Icon name="content_paste" className="w-4 h-4 text-primary" />
                          <span>Pegar "{copiedNode.title.slice(0, 14)}"</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onChange(
                            nodes.map((n) => ({ ...n, collapsed: false })),
                            edges,
                            strokes,
                            view
                          );
                          setOptionsOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl hover:bg-primary/10 text-left"
                      >
                        Expandir todas las ramas
                      </button>
                    </div>
                  )}

                  {canvasSearchOpen && (
                    <div className="absolute left-12 bottom-0 w-60 rounded-2xl bg-white border border-border shadow-xl p-2.5 text-[12px] space-y-2">
                      <input
                        type="search"
                        autoFocus
                        value={canvasSearchQuery}
                        onChange={(e) => setCanvasSearchQuery(e.target.value)}
                        placeholder="Ir a tarjeta..."
                        className="w-full h-8 px-2.5 rounded-xl bg-background border border-border outline-none focus:border-primary"
                      />
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {nodes
                          .filter((n) =>
                            n.title.toLowerCase().includes(canvasSearchQuery.trim().toLowerCase())
                          )
                          .slice(0, 8)
                          .map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setSelectedId(n.id);
                                zoomToNode(n);
                                setCanvasSearchOpen(false);
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-primary/10 text-left truncate"
                            >
                              {n.title}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom-Right Zoom & Status Pill (Picture 3) */}
                <div className="absolute bottom-3 right-3 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-xl border border-border shadow-[0_6px_24px_0_rgba(180,110,40,0.16)] text-[12px]">
                  <span className="inline-flex items-center gap-1 pr-1.5 text-muted-foreground font-semibold">
                    <Icon name="hub" className="w-3.5 h-3.5" />
                    <span>{nodes.length}</span>
                  </span>
                  <button
                    type="button"
                    aria-label="Alejar"
                    onClick={() => setZoom((z) => Math.max(0.3, Math.round((z - 0.1) * 10) / 10))}
                    className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5"
                  >
                    <Icon name="remove" className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={0.25}
                    max={2.0}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    aria-label="Nivel de zoom"
                    className="w-16 accent-[#ee7c2b] cursor-pointer hidden sm:block"
                  />
                  <button
                    type="button"
                    aria-label="Acercar"
                    onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 10) / 10))}
                    className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5"
                  >
                    <Icon name="add" className="w-3.5 h-3.5" />
                  </button>
                  <div className="h-3.5 w-px bg-border mx-0.5" />
                  <button
                    type="button"
                    aria-label="Alternar cuadrícula"
                    title="Alternar cuadrícula"
                    onClick={() => setShowGrid((g) => !g)}
                    className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      showGrid ? 'text-primary' : 'text-muted-foreground hover:bg-black/5'
                    }`}
                  >
                    <Icon name="grid_on" className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Ajustar a pantalla"
                    title="Ajustar a pantalla"
                    onClick={() => {
                      const fit = getResponsiveFit(window.innerWidth);
                      setZoom(fit.zoom);
                      setPan(fit.pan);
                    }}
                    className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5"
                  >
                    <Icon name="center_focus_strong" className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}

            {/* Bottom Floating Canvas Toolbar (for LandingPage) */}
            {toolbarPosition === 'bottom' && (
            <div className="absolute bottom-3 left-0 right-0 z-30 flex justify-center px-3 pointer-events-none">
              <div className="pointer-events-auto relative flex items-center gap-1 p-1.5 rounded-full bg-[#fff3e6]/60 backdrop-blur-xl border border-white/60 shadow-[0_6px_24px_0_rgba(180,110,40,0.2)]">
                <button
                  type="button"
                  aria-label="Agregar al mapa"
                  title="Agregar al mapa"
                  onClick={() => {
                    setAddMenuOpen((v) => !v);
                    setWidgetMenuOpen(false);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-primary/15"
                >
                  <Icon name="add_circle" className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  aria-label="Dibujo libre"
                  title="Dibujo libre (D)"
                  onClick={() => setTool((t) => (t === 'draw' ? 'select' : 'draw'))}
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    tool === 'draw' ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-primary/15'
                  }`}
                >
                  <Icon name="gesture" className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  aria-label="Borrador"
                  title="Borrador (E)"
                  onClick={() => setTool((t) => (t === 'erase' ? 'select' : 'erase'))}
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    tool === 'erase' ? 'bg-primary text-[#29170a]' : 'text-foreground hover:bg-primary/15'
                  }`}
                >
                  <Icon name="ink_eraser" className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  aria-label="Biblioteca de widgets"
                  title="Biblioteca de widgets"
                  onClick={() => {
                    setWidgetMenuOpen((v) => !v);
                    setAddMenuOpen(false);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-primary/15"
                >
                  <Icon name="widgets" className="w-[18px] h-[18px]" />
                </button>

                <div className="h-4 w-px bg-border mx-1" />

                <button
                  type="button"
                  aria-label="Alejar"
                  title="Alejar"
                  onClick={() => setZoom((z) => Math.max(0.3, Math.round((z - 0.1) * 10) / 10))}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-primary/15"
                >
                  <Icon name="remove" className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  aria-label="Ajustar a pantalla"
                  title="Ajustar a pantalla"
                  onClick={() => {
                    const fit = getResponsiveFit(window.innerWidth);
                    setZoom(fit.zoom);
                    setPan(fit.pan);
                  }}
                  className="px-2 h-8 rounded-full flex items-center gap-1 justify-center text-foreground hover:bg-primary/15"
                >
                  <Icon name="center_focus_strong" className="w-[18px] h-[18px]" />
                  <span className="text-[9px] font-bold text-[#29170a]">{Math.round(zoom * 100)}%</span>
                </button>
                <button
                  type="button"
                  aria-label="Acercar"
                  title="Acercar"
                  onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 10) / 10))}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-primary/15"
                >
                  <Icon name="add" className="w-[18px] h-[18px]" />
                </button>

                {/* Add to canvas popover */}
                {addMenuOpen && (
                  <div className="absolute bottom-12 left-0 w-48 rounded-2xl bg-card border border-border shadow-xl p-1.5 text-[12px]">
                    <button
                      type="button"
                      onClick={() => addCardNode('card')}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                    >
                      <Icon name="note_add" className="w-4 h-4 text-primary" />
                      <span>Tarjeta de texto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addCardNode('link')}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                    >
                      <Icon name="link" className="w-4 h-4 text-primary" />
                      <span>Enlace de referencia</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addCardNode('widget', 'checklist')}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                    >
                      <Icon name="checklist" className="w-4 h-4 text-primary" />
                      <span>Widget de lista</span>
                    </button>
                  </div>
                )}

                {/* Widget library popover */}
                {widgetMenuOpen && (
                  <div className="absolute bottom-12 left-16 w-52 rounded-2xl bg-card border border-border shadow-xl p-1.5 text-[12px]">
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Insertar widget
                    </div>
                    {(
                      [
                        ['pomodoro', 'timer', 'Temporizador Pomodoro'],
                        ['checklist', 'checklist', 'Lista de enfoque'],
                        ['calendar', 'calendar_month', 'Mini calendario'],
                        ['calculator', 'calculate', 'Calculadora'],
                      ] as const
                    ).map(([kind, icon, label]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => addCardNode('widget', kind)}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/10 text-left"
                      >
                        <Icon name={icon} className="w-4 h-4 text-primary" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            )}
          </div>
        )}

        {view === 'doc' && (() => {
          const docCustomPropNames = Array.from(
            new Set(nodes.flatMap((n) => (n.properties ?? []).map((p) => p.name)))
          );
          const docLabelChoices = Array.from(
            new Set(['Card', ...labels.map((l) => l.name), ...nodes.map((n) => n.label || 'Card')])
          );
          const matchesDocFilter = (n: WeaveCardNode) => {
            if (!docFilterValue.trim()) return true;
            const val = docFilterValue.trim().toLowerCase();
            let match = false;
            if (docFilterField === 'label') {
              match = (n.label || 'Card').toLowerCase() === val;
            } else if (docFilterField === 'status') {
              match = n.status.toLowerCase() === val;
            } else if (docFilterField === 'priority') {
              match = n.priority.toLowerCase() === val;
            } else if (docFilterField === 'tag') {
              match = n.tags.some((t) => t.toLowerCase().includes(val));
            } else if (docFilterField.startsWith('prop:')) {
              const pName = docFilterField.slice(5);
              const prop = (n.properties ?? []).find((p) => p.name === pName);
              if (prop) {
                const raw = Array.isArray(prop.value)
                  ? prop.value.join(',').toLowerCase()
                  : String(prop.value ?? '').toLowerCase();
                match = raw.includes(val);
              }
            }
            return docFilterOp === 'is' ? match : !match;
          };

          const docSidebarItems = buildDocTree(nodes, edges, true).filter((item) =>
            matchesDocFilter(item.node)
          );
          const docItems = buildDocTree(nodes, edges, false).filter((item) =>
            matchesDocFilter(item.node)
          );
          return (
            <div className="w-full h-full flex flex-col overflow-hidden bg-[rgba(250,244,235,0.85)]">
              {/* Doc Top Toolbar (Picture 26) */}
              <div className="relative z-30 px-4 py-2.5 border-b border-border/60 bg-white/75 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDocPagesOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-bold transition-colors ${
                      docPagesOpen ? 'bg-primary/12 text-primary' : 'text-foreground hover:bg-black/5'
                    }`}
                  >
                    <Icon name="description" className="w-4 h-4" />
                    <span>Documento</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocFullWidth((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium border transition-colors ${
                      docFullWidth
                        ? 'bg-primary/12 border-primary text-primary'
                        : 'bg-white border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon name="open_in_full" className="w-3.5 h-3.5" />
                    <span>{docFullWidth ? 'Centrado' : 'Ancho completo'}</span>
                  </button>

                  {/* Doc Filter Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setDocFilterOpen((v) => !v)}
                      className={`h-7 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        docFilterOpen || docFilterValue.trim()
                          ? 'bg-primary/12 border-primary text-primary'
                          : 'bg-white border-border text-foreground hover:bg-muted'
                      }`}
                    >
                      <Icon name="tune" className="w-3.5 h-3.5" />
                      <span>Filtro</span>
                    </button>
                    {docFilterOpen && (
                      <div className="absolute left-0 top-9 z-50 w-72 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Filtrar secciones
                          </span>
                          {docFilterValue && (
                            <button
                              type="button"
                              onClick={() => setDocFilterValue('')}
                              className="text-[11px] text-primary hover:underline font-semibold"
                            >
                              Limpiar
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={docFilterField}
                            onChange={(e) => {
                              setDocFilterField(e.target.value);
                              setDocFilterValue('');
                            }}
                            className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                          >
                            <option value="label">Etiqueta</option>
                            <option value="status">Estado</option>
                            <option value="priority">Prioridad</option>
                            <option value="tag">Tag</option>
                            {docCustomPropNames.map((pn) => (
                              <option key={pn} value={`prop:${pn}`}>
                                Prop.: {pn}
                              </option>
                            ))}
                          </select>
                          <select
                            value={docFilterOp}
                            onChange={(e) => setDocFilterOp(e.target.value as 'is' | 'is_not')}
                            className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                          >
                            <option value="is">es</option>
                            <option value="is_not">no es</option>
                          </select>
                        </div>
                        {docFilterField === 'label' ? (
                          <select
                            value={docFilterValue}
                            onChange={(e) => setDocFilterValue(e.target.value)}
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                          >
                            <option value="">Todas las etiquetas...</option>
                            {docLabelChoices.map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                          </select>
                        ) : docFilterField === 'status' ? (
                          <select
                            value={docFilterValue}
                            onChange={(e) => setDocFilterValue(e.target.value)}
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                          >
                            <option value="">Todos los estados...</option>
                            <option value="Backlog">{getStatusLabel('Backlog')}</option>
                            <option value="In Progress">{getStatusLabel('In Progress')}</option>
                            <option value="Done">{getStatusLabel('Done')}</option>
                          </select>
                        ) : docFilterField === 'priority' ? (
                          <select
                            value={docFilterValue}
                            onChange={(e) => setDocFilterValue(e.target.value)}
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                          >
                            <option value="">Todas las prioridades...</option>
                            <option value="Low">{getPriorityLabel('Low')}</option>
                            <option value="Medium">{getPriorityLabel('Medium')}</option>
                            <option value="High">{getPriorityLabel('High')}</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={docFilterValue}
                            onChange={(e) => setDocFilterValue(e.target.value)}
                            placeholder={
                              docFilterField.startsWith('prop:')
                                ? 'Valor (ej. sí, 100, texto)...'
                                : 'Escribe un tag...'
                            }
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px] outline-none focus:border-primary"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {docFilterValue.trim() && (
                    <button
                      type="button"
                      onClick={() => setDocFilterValue('')}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25"
                    >
                      <span>
                        {docFilterField.startsWith('prop:')
                          ? docFilterField.slice(5)
                          : docFilterField === 'label'
                            ? 'Etiqueta'
                            : docFilterField === 'status'
                              ? 'Estado'
                              : docFilterField === 'priority'
                                ? 'Prioridad'
                                : 'Tag'}{' '}
                        {docFilterOp === 'is' ? 'es' : 'no es'} "
                        {docFilterField === 'status'
                          ? getStatusLabel(docFilterValue as NodeStatus)
                          : docFilterField === 'priority'
                            ? getPriorityLabel(docFilterValue as NodePriority)
                            : docFilterValue}
                        "
                      </span>
                      <Icon name="close" className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => addCardNode('card')}
                  className="px-3.5 py-1.5 rounded-full bg-primary text-white text-[12px] font-semibold inline-flex items-center gap-1 hover:opacity-90"
                >
                  <Icon name="add" className="w-3.5 h-3.5" />
                  <span>Agregar sección</span>
                </button>
              </div>

              {/* Doc Split Area: PAGES Outline Sidebar + Markdown Sheet */}
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {docPagesOpen && (
                  <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-border/60 bg-white/80 backdrop-blur-md p-3 overflow-y-auto">
                    <div className="flex items-center justify-between px-1.5 pb-2 mb-2 border-b border-border/50">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        Páginas
                      </span>
                      <button
                        type="button"
                        onClick={() => setDocPagesOpen(false)}
                        className="p-1 rounded hover:bg-black/5 text-muted-foreground"
                        title="Ocultar esquema"
                      >
                        <Icon name="dock_to_left" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="space-y-0.5">
                      {docSidebarItems.map(({ node, depth, childIds }) => {
                        const lbl = getLabelDef(node.label);
                        const isCollapsed = docCollapsedIds.has(node.id);
                        const isActive = docActiveId === node.id;
                        return (
                          <div
                            key={node.id}
                            style={{ paddingLeft: `${8 + Math.min(depth, 4) * 14}px` }}
                            className={`flex items-center justify-between gap-1.5 pr-2 py-1.5 rounded-xl text-[12px] cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-primary/12 text-foreground font-semibold'
                                : 'text-muted-foreground hover:bg-black/5 hover:text-foreground'
                            }`}
                            onClick={() => {
                              setDocActiveId(node.id);
                              document
                                .getElementById(`doc-sec-${node.id}`)
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {childIds.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDocCollapsedIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(node.id)) next.delete(node.id);
                                      else next.add(node.id);
                                      return next;
                                    });
                                  }}
                                  className="w-4 h-4 flex items-center justify-center rounded hover:bg-black/10 shrink-0"
                                >
                                  <Icon
                                    name={isCollapsed ? 'chevron_right' : 'expand_more'}
                                    className="w-3 h-3"
                                  />
                                </button>
                              ) : (
                                <span className="w-4 shrink-0" />
                              )}
                              <span
                                style={{ backgroundColor: lbl.color }}
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                              />
                              <span className="truncate">{node.title}</span>
                            </div>
                            {childIds.length > 0 && (
                              <span className="text-[10px] font-bold text-muted-foreground shrink-0">
                                {childIds.length}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </aside>
                )}

                {/* Markdown Document Sheet */}
                <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
                  <div
                    className={`mx-auto rounded-3xl bg-white/95 border border-border/80 shadow-[0_8px_32px_rgba(70,63,57,0.08)] p-6 md:p-10 space-y-6 transition-all ${
                      docFullWidth ? 'max-w-none' : 'max-w-3xl'
                    }`}
                  >
                    {docItems.map(({ node, depth }) => {
                      const lbl = getLabelDef(node.label);
                      const isEditing = docActiveId === node.id;
                      const headingLevel =
                        docHeadingOverrides[node.id] ??
                        (depth === 0 ? 'H1' : depth === 1 ? 'H2' : 'H3');
                      const titleCls =
                        headingLevel === 'H1'
                          ? 'text-2xl md:text-3xl font-extrabold'
                          : headingLevel === 'H2'
                          ? 'text-xl font-bold'
                          : 'text-[16px] font-bold';

                      return (
                        <div
                          key={node.id}
                          id={`doc-sec-${node.id}`}
                          data-comment-card-id={node.id}
                          draggable
                          onDragStart={() => setDocDragId(node.id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (!docDragId || docDragId === node.id) return;
                            const nextNodes = [...nodes];
                            const fromIdx = nextNodes.findIndex((item) => item.id === docDragId);
                            const toIdx = nextNodes.findIndex((item) => item.id === node.id);
                            if (fromIdx === -1 || toIdx === -1) return;
                            const [moved] = nextNodes.splice(fromIdx, 1);
                            nextNodes.splice(toIdx, 0, moved);
                            onChange(nextNodes, edges, strokes, view);
                            setDocDragId(null);
                          }}
                          onDragEnd={() => setDocDragId(null)}
                          onClick={() => setDocActiveId(node.id)}
                          style={{ marginLeft: `${Math.min(depth, 3) * 18}px` }}
                          className={`group relative rounded-2xl p-3 -mx-3 transition-colors ${
                            highlightedCardId === node.id
                              ? 'bg-[#ee7c2b]/10 ring-2 ring-[#ee7c2b]'
                              : docDragId === node.id
                                ? 'opacity-50 bg-primary/10'
                                : isEditing
                                  ? 'bg-primary/[0.04] ring-1 ring-primary/25'
                                  : 'hover:bg-black/[0.02]'
                          }`}
                        >
                          {/* Floating Markdown Formatting Toolbar (Picture 26) */}
                          {isEditing && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="mb-2.5 inline-flex flex-wrap items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-border shadow-md text-[12px]"
                            >
                              <button
                                type="button"
                                title="Negrita"
                                onClick={() => applyDocMarkdownFormat(node, 'bold')}
                                className="w-7 h-7 rounded-full hover:bg-black/5 font-bold"
                              >
                                B
                              </button>
                              <button
                                type="button"
                                title="Cursiva"
                                onClick={() => applyDocMarkdownFormat(node, 'italic')}
                                className="w-7 h-7 rounded-full hover:bg-black/5 italic font-serif"
                              >
                                I
                              </button>
                              <button
                                type="button"
                                title="Código en línea"
                                onClick={() => applyDocMarkdownFormat(node, 'code')}
                                className="w-7 h-7 rounded-full hover:bg-black/5 font-mono text-[11px]"
                              >
                                {'<>'}
                              </button>
                              <div className="w-px h-4 bg-border mx-0.5" />
                              {(['H1', 'H2', 'H3'] as const).map((hl) => (
                                <button
                                  key={hl}
                                  type="button"
                                  onClick={() =>
                                    setDocHeadingOverrides((prev) => ({ ...prev, [node.id]: hl }))
                                  }
                                  className={`px-2 h-7 rounded-full text-[11px] font-bold transition-colors ${
                                    headingLevel === hl
                                      ? 'bg-primary/15 text-primary'
                                      : 'hover:bg-black/5 text-muted-foreground'
                                  }`}
                                >
                                  {hl}
                                </button>
                              ))}
                              <div className="w-px h-4 bg-border mx-0.5" />
                              <button
                                type="button"
                                title="Lista con viñetas"
                                onClick={() => applyDocMarkdownFormat(node, 'bullet')}
                                className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center"
                              >
                                <Icon name="list" className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Lista de verificación"
                                onClick={() => applyDocMarkdownFormat(node, 'check')}
                                className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center"
                              >
                                <Icon name="checklist" className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Enlace"
                                onClick={() => applyDocMarkdownFormat(node, 'link')}
                                className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center"
                              >
                                <Icon name="link" className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Insertar tabla"
                                onClick={() => applyDocMarkdownFormat(node, 'table')}
                                className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center"
                              >
                                <Icon name="table_chart" className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {/* Heading with Drag Handle + Icon/Dot */}
                          <div className="flex items-center gap-2">
                            <span
                              title="Arrastrar sección para reordenar"
                              className="opacity-30 group-hover:opacity-100 cursor-grab active:cursor-grabbing text-muted-foreground select-none text-[12px] shrink-0"
                            >
                              ⋮⋮
                            </span>
                            <span
                              style={{ backgroundColor: node.color !== '#f4e8d0' ? node.color : lbl.color }}
                              className="w-4 h-4 rounded-full shrink-0 border border-black/15 flex items-center justify-center text-[10px]"
                            >
                              {!node.hideIcon && node.cardIcon ? node.cardIcon : ''}
                            </span>
                            <input
                              type="text"
                              value={node.title}
                              onChange={(e) => updateNode(node.id, { title: e.target.value })}
                              className={`w-full ${titleCls} text-foreground bg-transparent outline-none border-b border-transparent focus:border-primary/40`}
                            />
                          </div>

                          {/* Shared Label, Date, Tags, and Properties pills */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">
                            <span
                              style={{ backgroundColor: `${lbl.color}22`, color: lbl.color }}
                              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                            >
                              {lbl.name}
                            </span>
                            {node.dueDate && (
                              <span className="px-2.5 py-0.5 rounded-full bg-pink-500/10 text-pink-700 text-[11px] font-semibold">
                                {node.dueDate}
                              </span>
                            )}
                            {node.tags.map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-semibold"
                              >
                                #{tag}
                              </span>
                            ))}
                            {(node.properties ?? []).slice(0, 3).map((p) => (
                              <span
                                key={p.id}
                                className="px-2 py-0.5 rounded-full bg-background border border-border text-[10px] font-medium text-foreground"
                              >
                                {p.name}: {String(p.value ?? '—')}
                              </span>
                            ))}
                            {onOpenCardComments && (
                              <CardCommentBadge
                                cardId={node.id}
                                cardTitle={node.title}
                                comments={comments}
                                onOpenCardComments={onOpenCardComments}
                              />
                            )}
                          </div>

                          {/* Markdown Notes Body (editable when active, rendered Markdown otherwise) */}
                          <div className="mt-2.5 pl-6 text-[13px] text-foreground/85">
                            {isEditing ? (
                              <textarea
                                rows={Math.max(2, node.notes.split('\n').length)}
                                value={node.notes}
                                onChange={(e) => updateNode(node.id, { notes: e.target.value })}
                                placeholder="Escribe notas en Markdown (**negrita**, *cursiva*, `código`, - lista, - [ ] tarea)..."
                                className="w-full p-2.5 rounded-xl bg-background/70 border border-border text-[13px] text-foreground outline-none focus:border-primary resize-y font-sans"
                              />
                            ) : (
                              <div className="space-y-1 cursor-text">
                                {renderMarkdownLines(node.notes)}
                              </div>
                            )}

                            {/* Interactive Embedded Tables (Picture 1b) */}
                            {(node.docTables ?? []).map((tbl) => {
                              const updateTbl = (nextTbl: DocTable) => {
                                updateNode(node.id, {
                                  docTables: (node.docTables ?? []).map((t) =>
                                    t.id === tbl.id ? nextTbl : t
                                  ),
                                });
                              };
                              const removeTbl = () => {
                                updateNode(node.id, {
                                  docTables: (node.docTables ?? []).filter((t) => t.id !== tbl.id),
                                });
                              };
                              return (
                                <div
                                  key={tbl.id}
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-3 rounded-xl border border-border bg-white overflow-hidden shadow-sm"
                                >
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-[12px] border-collapse">
                                      <thead className="bg-muted/45 border-b border-border">
                                        <tr>
                                          {tbl.headers.map((h, ci) => (
                                            <th
                                              key={ci}
                                              className="p-1.5 border-r border-border/60 min-w-[110px]"
                                            >
                                              <input
                                                type="text"
                                                value={h}
                                                onChange={(e) => {
                                                  const nextHeaders = [...tbl.headers];
                                                  nextHeaders[ci] = e.target.value;
                                                  updateTbl({ ...tbl, headers: nextHeaders });
                                                }}
                                                placeholder={`Columna ${ci + 1}`}
                                                className="w-full px-1.5 py-0.5 bg-transparent font-bold text-foreground outline-none focus:bg-white rounded"
                                              />
                                            </th>
                                          ))}
                                          <th className="w-8 p-1 text-center">
                                            <button
                                              type="button"
                                              title="Agregar columna"
                                              onClick={() =>
                                                updateTbl({
                                                  ...tbl,
                                                  headers: [
                                                    ...tbl.headers,
                                                    `Columna ${tbl.headers.length + 1}`,
                                                  ],
                                                  rows: tbl.rows.map((r) => [...r, '']),
                                                })
                                              }
                                              className="w-6 h-6 rounded hover:bg-primary/15 text-primary font-bold"
                                            >
                                              +
                                            </button>
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-border/60">
                                        {tbl.rows.map((row, ri) => (
                                          <tr key={ri} className="hover:bg-black/[0.015]">
                                            {tbl.headers.map((_, ci) => (
                                              <td
                                                key={ci}
                                                className="p-1.5 border-r border-border/50"
                                              >
                                                <input
                                                  type="text"
                                                  value={row[ci] ?? ''}
                                                  onChange={(e) => {
                                                    const nextRows = tbl.rows.map((r, rIdx) =>
                                                      rIdx === ri
                                                        ? r.map((cell, cIdx) =>
                                                            cIdx === ci ? e.target.value : cell
                                                          )
                                                        : r
                                                    );
                                                    updateTbl({ ...tbl, rows: nextRows });
                                                  }}
                                                  placeholder="..."
                                                  className="w-full px-1.5 py-0.5 bg-transparent text-foreground outline-none focus:bg-background rounded"
                                                />
                                              </td>
                                            ))}
                                            <td className="w-8 p-1 text-center">
                                              {tbl.rows.length > 1 && (
                                                <button
                                                  type="button"
                                                  title="Eliminar fila"
                                                  onClick={() =>
                                                    updateTbl({
                                                      ...tbl,
                                                      rows: tbl.rows.filter((_, rIdx) => rIdx !== ri),
                                                    })
                                                  }
                                                  className="w-6 h-6 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-600 text-[11px]"
                                                >
                                                  ×
                                                </button>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                  <div className="px-2.5 py-1.5 bg-muted/25 border-t border-border/60 flex items-center justify-between text-[11px]">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateTbl({
                                            ...tbl,
                                            rows: [
                                              ...tbl.rows,
                                              new Array(tbl.headers.length).fill(''),
                                            ],
                                          })
                                        }
                                        className="px-2 py-0.5 rounded-full bg-primary/12 text-primary font-semibold hover:bg-primary/20"
                                      >
                                        + Agregar fila
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateTbl({
                                            ...tbl,
                                            headers: [
                                              ...tbl.headers,
                                              `Columna ${tbl.headers.length + 1}`,
                                            ],
                                            rows: tbl.rows.map((r) => [...r, '']),
                                          })
                                        }
                                        className="px-2 py-0.5 rounded-full bg-background border border-border text-foreground font-semibold hover:bg-muted"
                                      >
                                        + Agregar columna
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={removeTbl}
                                      className="text-red-600 hover:underline font-medium"
                                    >
                                      Eliminar tabla
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {view === 'table' && (() => {
          const propColDefs = collectTablePropertyColumns(nodes, labels, tableCustomCols);
          const propColById = new Map(propColDefs.map((p) => [p.id, p]));
          const allColDefs = [
            { id: 'title', label: 'Nombre' },
            { id: 'description', label: 'Descripción' },
            { id: 'label', label: 'Etiqueta' },
            { id: 'status', label: 'Estado' },
            { id: 'priority', label: 'Prioridad' },
            { id: 'dueDate', label: 'Vencimiento' },
            { id: 'tags', label: 'Tags' },
            { id: 'connections', label: 'Conexiones' },
            ...propColDefs.map((p) => ({ id: p.id, label: p.name })),
          ];
          const orderedCols = [
            ...tableColOrder
              .map((id) => allColDefs.find((c) => c.id === id))
              .filter((c): c is { id: string; label: string } => Boolean(c)),
            ...allColDefs.filter((c) => !tableColOrder.includes(c.id)),
          ];
          const visibleCols = orderedCols.filter((c) => !tableHiddenCols.has(c.id));

          const filteredTableNodes = sortedNodes.filter((n) => {
            if (!tableFilterValue.trim()) return true;
            const val = tableFilterValue.trim().toLowerCase();
            let match = false;
            if (tableFilterField === 'label') {
              match = (n.label || 'Tarjeta').toLowerCase() === val;
            } else if (tableFilterField === 'status') {
              match = n.status.toLowerCase() === val;
            } else if (tableFilterField === 'priority') {
              match = n.priority.toLowerCase() === val;
            } else if (tableFilterField === 'tag') {
              match = n.tags.some((t) => t.toLowerCase().includes(val));
            }
            return tableFilterOp === 'is' ? match : !match;
          });

          const labelChoices = Array.from(
            new Set(['Tarjeta', ...labels.map((l) => l.name), ...nodes.map((n) => n.label || 'Tarjeta')])
          );

          return (
            <div className="w-full h-full overflow-auto px-4 py-6 bg-[rgba(250,244,235,0.85)]">
              <div className="max-w-6xl mx-auto rounded-3xl bg-white/95 border border-border/80 shadow-[0_8px_32px_rgba(70,63,57,0.08)] overflow-visible">
                {/* Table Top Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b border-border/70">
                  <div className="flex items-center gap-2.5">
                    <Icon name="table_chart" className="w-4 h-4 text-primary" />
                    <h2 className="text-[15px] font-bold text-foreground">
                      Tabla
                    </h2>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-semibold">
                      {filteredTableNodes.length} / {nodes.length}
                    </span>
                    {tableFilterValue.trim() && (
                      <button
                        type="button"
                        onClick={() => setTableFilterValue('')}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25"
                      >
                        <span>
                          {tableFilterField === 'label'
                            ? 'Etiqueta'
                            : tableFilterField === 'status'
                              ? 'Estado'
                              : tableFilterField === 'priority'
                                ? 'Prioridad'
                                : 'Tag'}{' '}
                          {tableFilterOp === 'is' ? 'es' : 'no es'} "
                          {tableFilterField === 'status'
                            ? getStatusLabel(tableFilterValue as NodeStatus)
                            : tableFilterField === 'priority'
                              ? getPriorityLabel(tableFilterValue as NodePriority)
                              : tableFilterValue}
                          "
                        </span>
                        <Icon name="close" className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Filter Popover Button */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setTableFilterOpen((v) => !v);
                          setTableColsMenuOpen(false);
                        }}
                        className={`h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          tableFilterOpen || tableFilterValue.trim()
                            ? 'bg-primary/12 border-primary text-primary'
                            : 'bg-background border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        <Icon name="tune" className="w-3.5 h-3.5" />
                        <span>Filtro</span>
                      </button>
                      {tableFilterOpen && (
                        <div
                          data-menu-root
                          className="absolute right-0 top-10 z-50 w-72 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              Filtrar tarjetas
                            </span>
                            {tableFilterValue && (
                              <button
                                type="button"
                                onClick={() => setTableFilterValue('')}
                                className="text-[11px] text-primary hover:underline font-semibold"
                              >
                                Limpiar
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={tableFilterField}
                              onChange={(e) => {
                                setTableFilterField(
                                  e.target.value as 'label' | 'status' | 'priority' | 'tag'
                                );
                                setTableFilterValue('');
                              }}
                              className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                            >
                              <option value="label">Etiqueta</option>
                              <option value="status">Estado</option>
                              <option value="priority">Prioridad</option>
                              <option value="tag">Tag</option>
                            </select>
                            <select
                              value={tableFilterOp}
                              onChange={(e) => setTableFilterOp(e.target.value as 'is' | 'is_not')}
                              className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                            >
                              <option value="is">es</option>
                              <option value="is_not">no es</option>
                            </select>
                          </div>
                          {tableFilterField === 'label' ? (
                            <select
                              value={tableFilterValue}
                              onChange={(e) => setTableFilterValue(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                            >
                              <option value="">Todas las etiquetas...</option>
                              {labelChoices.map((l) => (
                                <option key={l} value={l}>
                                  {l}
                                </option>
                              ))}
                            </select>
                          ) : tableFilterField === 'status' ? (
                            <select
                              value={tableFilterValue}
                              onChange={(e) => setTableFilterValue(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                            >
                              <option value="">Todos los estados...</option>
                              <option value="Backlog">{getStatusLabel('Backlog')}</option>
                              <option value="In Progress">{getStatusLabel('In Progress')}</option>
                              <option value="Done">{getStatusLabel('Done')}</option>
                            </select>
                          ) : tableFilterField === 'priority' ? (
                            <select
                              value={tableFilterValue}
                              onChange={(e) => setTableFilterValue(e.target.value)}
                              className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                            >
                              <option value="">Todas las prioridades...</option>
                              <option value="Low">{getPriorityLabel('Low')}</option>
                              <option value="Medium">{getPriorityLabel('Medium')}</option>
                              <option value="High">{getPriorityLabel('High')}</option>
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={tableFilterValue}
                              onChange={(e) => setTableFilterValue(e.target.value)}
                              placeholder="Escribe un tag..."
                              className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px] outline-none focus:border-primary"
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Columns Visibility Dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setTableColsMenuOpen((v) => !v);
                          setTableFilterOpen(false);
                        }}
                        className={`h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          tableColsMenuOpen
                            ? 'bg-primary/12 border-primary text-primary'
                            : 'bg-background border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        <Icon name="visibility" className="w-3.5 h-3.5" />
                        <span>Columnas</span>
                      </button>
                      {tableColsMenuOpen && (
                        <div
                          data-menu-root
                          className="absolute right-0 top-10 z-50 w-60 max-h-96 overflow-y-auto rounded-2xl bg-white border border-border shadow-2xl p-2 space-y-1 text-[12px]"
                        >
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Mostrar columnas
                          </div>
                          {orderedCols.map((col) => {
                            const visible = !tableHiddenCols.has(col.id);
                            const propDef = propColById.get(col.id);
                            return (
                              <label
                                key={col.id}
                                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-primary/5 cursor-pointer"
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span className="truncate font-medium text-foreground">{col.label}</span>
                                  {propDef && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold shrink-0">
                                      Prop.
                                    </span>
                                  )}
                                </span>
                                <input
                                  type="checkbox"
                                  checked={visible}
                                  onChange={() => {
                                    setTableHiddenCols((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(col.id)) next.delete(col.id);
                                      else if (visibleCols.length > 1) next.add(col.id);
                                      return next;
                                    });
                                  }}
                                  className="rounded border-border text-primary"
                                />
                              </label>
                            );
                          })}
                          <NewTablePropertyForm
                            onCreate={(name, propType) => {
                              const newCol: TablePropertyColDef = {
                                id: `prop:${name}`,
                                name,
                                type: propType,
                                options:
                                  propType === 'select' || propType === 'multiselect'
                                    ? ['Opción 1', 'Opción 2', 'Opción 3']
                                    : undefined,
                                isSystem: isSystemPropertyType(propType),
                              };
                              setTableCustomCols((prev) => {
                                if (prev.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
                                  return prev;
                                }
                                return [...prev, newCol];
                              });
                              setTableHiddenCols((prev) => {
                                const next = new Set(prev);
                                next.delete(newCol.id);
                                return next;
                              });
                              setTableColOrder((prev) =>
                                prev.includes(newCol.id) ? prev : [...prev, newCol.id]
                              );
                            }}
                          />
                        </div>
                      )}
                    </div>

                    <select
                      value={sortKey}
                      onChange={(e) =>
                        setSortKey(
                          e.target.value as 'manual' | 'title' | 'status' | 'priority' | 'dueDate'
                        )
                      }
                      className="h-8 text-[12px] px-3 rounded-full bg-background border border-border font-medium"
                    >
                      <option value="manual">Orden: Manual (arrastrar)</option>
                      <option value="dueDate">Orden: Vencimiento</option>
                      <option value="title">Orden: Título</option>
                      <option value="status">Orden: Estado</option>
                      <option value="priority">Orden: Prioridad</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => addCardNode('card')}
                      className="h-8 px-3.5 rounded-full bg-primary text-white text-[12px] font-semibold inline-flex items-center gap-1 hover:opacity-90"
                    >
                      <Icon name="add" className="w-3.5 h-3.5" />
                      <span>Agregar fila</span>
                    </button>
                  </div>
                </div>

                {/* Database Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px] border-collapse">
                    <thead className="bg-muted/45 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border/80">
                      <tr>
                        <th className="w-9 py-2.5 px-2 text-center border-r border-border/50" title="Arrastra filas para reordenar">
                          ⋮⋮
                        </th>
                        {visibleCols.map((col) => (
                          <th
                            key={col.id}
                            draggable
                            onDragStart={() => setDragColId(col.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (!dragColId || dragColId === col.id) return;
                              const ids = orderedCols.map((c) => c.id);
                              const fromIdx = ids.indexOf(dragColId);
                              const toIdx = ids.indexOf(col.id);
                              if (fromIdx === -1 || toIdx === -1) return;
                              const next = [...ids];
                              const [moved] = next.splice(fromIdx, 1);
                              next.splice(toIdx, 0, moved);
                              setTableColOrder(next);
                              setDragColId(null);
                            }}
                            onDragEnd={() => setDragColId(null)}
                            className={`py-2.5 px-3.5 font-bold border-r border-border/50 last:border-r-0 cursor-grab active:cursor-grabbing select-none hover:bg-black/[0.04] transition-colors ${
                              dragColId === col.id ? 'opacity-50 bg-primary/10' : ''
                            }`}
                            title="Arrastra columna para reordenar"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <span className="opacity-40 text-[10px]">⋮⋮</span>
                              <span>{col.label}</span>
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {filteredTableNodes.map((n) => {
                        const lblDef = getLabelDef(n.label);
                        const connCount = edges.filter(
                          (ed) => ed.source === n.id || ed.target === n.id
                        ).length;
                        return (
                          <tr
                            key={n.id}
                            draggable
                            onDragStart={() => setDragRowId(n.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (!dragRowId || dragRowId === n.id) return;
                              const nextNodes = [...nodes];
                              const fromIdx = nextNodes.findIndex((item) => item.id === dragRowId);
                              const toIdx = nextNodes.findIndex((item) => item.id === n.id);
                              if (fromIdx === -1 || toIdx === -1) return;
                              const [moved] = nextNodes.splice(fromIdx, 1);
                              nextNodes.splice(toIdx, 0, moved);
                              setSortKey('manual');
                              onChange(nextNodes, edges, strokes, view);
                              setDragRowId(null);
                            }}
                            onDragEnd={() => setDragRowId(null)}
                            data-comment-card-id={n.id}
                            className={`hover:bg-primary/[0.03] transition-colors ${
                              highlightedCardId === n.id
                                ? 'bg-[#ee7c2b]/12 ring-2 ring-inset ring-[#ee7c2b]'
                                : dragRowId === n.id
                                  ? 'opacity-50 bg-primary/10'
                                  : ''
                            }`}
                          >
                            <td
                              className="py-2.5 px-2 text-center text-muted-foreground/60 hover:text-foreground cursor-grab active:cursor-grabbing border-r border-border/40 select-none"
                              title="Arrastra fila para reordenar"
                            >
                              ⋮⋮
                            </td>
                            {visibleCols.map((col) => {
                              if (col.id === 'title') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3.5 font-semibold border-r border-border/40 min-w-[200px]">
                                    <div className="flex items-center gap-2">
                                      <span
                                        style={{
                                          backgroundColor:
                                            n.color !== '#f4e8d0' ? n.color : lblDef.color,
                                        }}
                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                      />
                                      <input
                                        type="text"
                                        value={n.title}
                                        onChange={(e) => updateNode(n.id, { title: e.target.value })}
                                        className="w-full bg-transparent outline-none focus:text-primary"
                                      />
                                      {onOpenCardComments && (
                                        <CardCommentBadge
                                          cardId={n.id}
                                          cardTitle={n.title}
                                          comments={comments}
                                          onOpenCardComments={onOpenCardComments}
                                          compact
                                        />
                                      )}
                                    </div>
                                  </td>
                                );
                              }
                              if (col.id === 'description') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3.5 border-r border-border/40 min-w-[240px] max-w-[340px]">
                                    <input
                                      type="text"
                                      value={n.notes}
                                      onChange={(e) => updateNode(n.id, { notes: e.target.value })}
                                      placeholder="Agregar descripción..."
                                      className="w-full bg-transparent text-[12px] text-muted-foreground outline-none focus:text-foreground focus:bg-background/70 px-1.5 py-0.5 rounded-lg"
                                    />
                                  </td>
                                );
                              }
                              if (col.id === 'label') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3 border-r border-border/40">
                                    <select
                                      value={n.label || 'Tarjeta'}
                                      onChange={(e) => {
                                        const found = getLabelDef(e.target.value);
                                        assignLabelToNode(n, found);
                                      }}
                                      style={{
                                        backgroundColor: `${lblDef.color}20`,
                                        color: lblDef.color,
                                      }}
                                      className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-transparent outline-none cursor-pointer"
                                    >
                                      {labelChoices.map((l) => (
                                        <option key={l} value={l} className="text-foreground bg-white">
                                          {l}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                );
                              }
                              if (col.id === 'status') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3 border-r border-border/40">
                                    <select
                                      value={n.status}
                                      onChange={(e) =>
                                        updateNode(n.id, { status: e.target.value as NodeStatus })
                                      }
                                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-border/60 outline-none ${
                                        n.status === 'Done'
                                          ? 'bg-emerald-500/15 text-emerald-700'
                                          : n.status === 'In Progress'
                                          ? 'bg-amber-500/15 text-amber-800'
                                          : 'bg-slate-500/10 text-slate-700'
                                      }`}
                                    >
                                      <option value="Backlog">{getStatusLabel('Backlog')}</option>
                                      <option value="In Progress">{getStatusLabel('In Progress')}</option>
                                      <option value="Done">{getStatusLabel('Done')}</option>
                                    </select>
                                  </td>
                                );
                              }
                              if (col.id === 'priority') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3 border-r border-border/40">
                                    <select
                                      value={n.priority}
                                      onChange={(e) =>
                                        updateNode(n.id, { priority: e.target.value as NodePriority })
                                      }
                                      className="px-2.5 py-0.5 rounded-full bg-background border border-border text-[11px] font-semibold outline-none"
                                    >
                                      <option value="Low">{getPriorityLabel('Low')}</option>
                                      <option value="Medium">{getPriorityLabel('Medium')}</option>
                                      <option value="High">{getPriorityLabel('High')}</option>
                                    </select>
                                  </td>
                                );
                              }
                              if (col.id === 'dueDate') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3 border-r border-border/40">
                                    <input
                                      type="date"
                                      value={n.dueDate}
                                      onChange={(e) => updateNode(n.id, { dueDate: e.target.value })}
                                      className="px-2 py-0.5 rounded-lg bg-background border border-border text-[11px]"
                                    />
                                  </td>
                                );
                              }
                              if (col.id === 'tags') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3 border-r border-border/40">
                                    <div className="flex flex-wrap gap-1">
                                      {n.tags.length === 0 ? (
                                        <span className="text-[11px] text-muted-foreground/50">—</span>
                                      ) : (
                                        n.tags.map((t) => (
                                          <span
                                            key={t}
                                            className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-semibold"
                                          >
                                            #{t}
                                          </span>
                                        ))
                                      )}
                                    </div>
                                  </td>
                                );
                              }
                              if (col.id === 'connections') {
                                return (
                                  <td key={col.id} className="py-2.5 px-3 border-r border-border/40 text-[12px] text-muted-foreground font-semibold">
                                    {connCount}
                                  </td>
                                );
                              }
                              const propDef = propColById.get(col.id) ?? {
                                id: col.id,
                                name: col.id.slice(5),
                                type: 'text' as const,
                                isSystem: false,
                              };
                              return (
                                <TablePropertyCell
                                  key={col.id}
                                  node={n}
                                  allNodes={nodes}
                                  edges={edges}
                                  colDef={propDef}
                                  onUpdateProperties={(nodeId, nextProps) =>
                                    updateNode(nodeId, { properties: nextProps })
                                  }
                                />
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {view === 'kanban' && (() => {
          const boardFilteredNodes = sortedNodes.filter((n) =>
            matchesNodeFilter(n, boardFilterField, boardFilterOp, boardFilterValue)
          );
          const statusCols: { id: NodeStatus; label: string; color: string; bg: string }[] = [
            { id: 'Backlog', label: getStatusLabel('Backlog'), color: '#f97316', bg: 'rgba(249, 115, 22, 0.08)' },
            { id: 'In Progress', label: getStatusLabel('In Progress'), color: '#10b981', bg: 'rgba(16, 185, 129, 0.08)' },
            { id: 'Done', label: getStatusLabel('Done'), color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' },
          ];
          const labelNames = Array.from(
            new Set([
              'Tarjeta',
              ...labels.map((l) => l.name),
              ...nodes.map((n) => n.label || 'Tarjeta'),
            ])
          );

          return (
            <div className="w-full h-full flex flex-col overflow-hidden bg-[rgba(250,244,235,0.85)]">
              {/* Board Top Bar (Picture 21) */}
              <div className="relative z-30 px-4 py-2.5 border-b border-border/60 bg-white/75 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 text-[13px] font-bold text-foreground">
                    <Icon name="view_kanban" className="w-4 h-4 text-primary" />
                    <span>Tablero</span>
                  </div>
                  {renderViewFilter({
                    title: 'Filtrar tarjetas del tablero',
                    open: boardFilterOpen,
                    setOpen: (v) => {
                      setBoardFilterOpen(v);
                      if (v) setBoardSettingsOpen(false);
                    },
                    field: boardFilterField,
                    setField: setBoardFilterField,
                    op: boardFilterOp,
                    setOp: setBoardFilterOp,
                    value: boardFilterValue,
                    setValue: setBoardFilterValue,
                  })}
                  <div className="flex items-center p-0.5 rounded-full bg-white border border-border text-[11px]">
                    <button
                      type="button"
                      onClick={() => setBoardGroupBy('status')}
                      className={`px-2.5 py-0.5 rounded-full font-semibold transition-colors ${
                        boardGroupBy === 'status' ? 'bg-primary text-white' : 'text-muted-foreground'
                      }`}
                    >
                      Por estado
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoardGroupBy('label')}
                      className={`px-2.5 py-0.5 rounded-full font-semibold transition-colors ${
                        boardGroupBy === 'label' ? 'bg-primary text-white' : 'text-muted-foreground'
                      }`}
                    >
                      Por etiqueta
                    </button>
                  </div>
                </div>

                {/* View Settings Button + Popover (Picture 21) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setBoardSettingsOpen((v) => !v)}
                    className={`h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      boardSettingsOpen
                        ? 'bg-primary/12 border-primary text-primary'
                        : 'bg-white border-border text-foreground hover:bg-muted'
                    }`}
                  >
                    <Icon name="tune" className="w-3.5 h-3.5" />
                    <span>Ajustes de vista</span>
                  </button>
                  {boardSettingsOpen && (
                    <div className="absolute right-0 top-10 z-50 w-64 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Ajustes de vista
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Agrupar por</span>
                        <select
                          value={boardGroupBy}
                          onChange={(e) => setBoardGroupBy(e.target.value as 'status' | 'label')}
                          className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold"
                        >
                          <option value="status">Estado</option>
                          <option value="label">Etiqueta</option>
                        </select>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Etiqueta</span>
                        <select
                          value={boardFilterField === 'label' ? boardFilterValue : ''}
                          onChange={(e) => {
                            setBoardFilterField('label');
                            setBoardFilterOp('is');
                            setBoardFilterValue(e.target.value);
                          }}
                          className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold max-w-[120px]"
                        >
                          <option value="">Todas</option>
                          {labelNames.map((ln) => (
                            <option key={ln} value={ln}>
                              {ln}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Ordenar</span>
                        <select
                          value={sortKey}
                          onChange={(e) =>
                            setSortKey(
                              e.target.value as 'manual' | 'title' | 'status' | 'priority' | 'dueDate'
                            )
                          }
                          className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold"
                        >
                          <option value="manual">Manual</option>
                          <option value="dueDate">Vencimiento</option>
                          <option value="title">Título</option>
                          <option value="priority">Prioridad</option>
                        </select>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Propiedades</span>
                        <button
                          type="button"
                          onClick={() => setBoardShowProps((v) => !v)}
                          className="px-2.5 h-7 rounded-lg bg-background border border-border text-[11px] font-semibold"
                        >
                          {boardShowProps ? 'Todas' : 'Mínimas'}
                        </button>
                      </div>
                      <label className="flex items-center justify-between cursor-pointer pt-1 border-t border-border/60">
                        <span className="text-muted-foreground">Mostrar columnas vacías</span>
                        <input
                          type="checkbox"
                          checked={boardShowEmpty}
                          onChange={(e) => setBoardShowEmpty(e.target.checked)}
                          className="rounded border-border text-primary"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Board Columns with Drag & Drop (Picture 22) */}
              <div className="flex-1 overflow-x-auto overflow-y-auto px-4 py-5">
                {boardGroupBy === 'label' ? (
                  <div className="flex items-start gap-4 min-w-max pb-4">
                    {labelNames
                      .filter((lblName) =>
                        boardShowEmpty
                          ? true
                          : boardFilteredNodes.some((n) => (n.label || 'Tarjeta') === lblName)
                      )
                      .map((lblName) => {
                        const lblDef = getLabelDef(lblName);
                        const colNodes = boardFilteredNodes.filter(
                          (n) => (n.label || 'Tarjeta') === lblName
                        );
                        return (
                          <div
                            key={lblName}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (!boardDragNodeId) return;
                              const dragged = nodes.find((n) => n.id === boardDragNodeId);
                              if (dragged) {
                                assignLabelToNode(dragged, lblDef);
                                notify(`Movida a ${lblDef.name}`);
                              }
                              setBoardDragNodeId(null);
                            }}
                            style={{ backgroundColor: `${lblDef.color}12` }}
                            className="w-72 shrink-0 rounded-2xl border border-border/80 p-3 flex flex-col gap-3 min-h-[240px]"
                          >
                            <div className="flex items-center justify-between px-1">
                              <div className="flex items-center gap-2">
                                <span
                                  style={{ backgroundColor: lblDef.color }}
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                />
                                <span
                                  style={{ color: lblDef.color }}
                                  className="font-bold text-[12px] uppercase tracking-wider"
                                >
                                  {lblDef.name}
                                </span>
                                <span className="text-[11px] font-bold text-muted-foreground">
                                  {colNodes.length}
                                </span>
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              {colNodes.map((n) => (
                                <div
                                  key={n.id}
                                  data-comment-card-id={n.id}
                                  draggable
                                  onDragStart={() => setBoardDragNodeId(n.id)}
                                  onDragEnd={() => setBoardDragNodeId(null)}
                                  className={`rounded-2xl bg-white border border-border p-3 shadow-sm space-y-2 cursor-grab active:cursor-grabbing hover:border-primary/50 transition-all ${
                                    highlightedCardId === n.id
                                      ? 'ring-2 ring-[#ee7c2b] border-[#ee7c2b]'
                                      : boardDragNodeId === n.id
                                        ? 'opacity-50 scale-[0.98]'
                                        : ''
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="font-bold text-[13px] text-foreground">{n.title}</div>
                                    {onOpenCardComments && (
                                      <CardCommentBadge
                                        cardId={n.id}
                                        cardTitle={n.title}
                                        comments={comments}
                                        onOpenCardComments={onOpenCardComments}
                                        compact
                                      />
                                    )}
                                  </div>
                                  {boardShowProps && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {n.dueDate && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-700 text-[10px] font-semibold">
                                          📅 {n.dueDate}
                                        </span>
                                      )}
                                      <span
                                        style={{ backgroundColor: lblDef.color }}
                                        className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                      >
                                        {lblDef.name}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                const todayIso = new Date().toISOString().slice(0, 10);
                                onChange(
                                  [
                                    ...nodes,
                                    {
                                      id: 'n-' + Date.now(),
                                      title: `Nueva ${lblDef.name}`,
                                      notes: '',
                                      x: 300,
                                      y: 200,
                                      color: '#f4e8d0',
                                      status: 'Backlog',
                                      priority: 'Medium',
                                      startDate: todayIso,
                                      dueDate: todayIso,
                                      label: lblDef.name,
                                      tags: [],
                                      kind: 'card',
                                    },
                                  ],
                                  edges,
                                  strokes,
                                  view
                                );
                              }}
                              className="w-full py-1.5 rounded-xl text-left px-2 text-[12px] font-medium text-muted-foreground hover:text-foreground hover:bg-black/5"
                            >
                              + Nueva {lblDef.name}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
                    {statusCols
                      .filter((col) =>
                        boardShowEmpty
                          ? true
                          : boardFilteredNodes.some((n) => n.status === col.id)
                      )
                      .map((col) => {
                        const colNodes = boardFilteredNodes.filter((n) => n.status === col.id);
                        return (
                          <div
                            key={col.id}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (!boardDragNodeId) return;
                              updateNode(boardDragNodeId, { status: col.id });
                              notify(`Movida a ${col.label}`);
                              setBoardDragNodeId(null);
                            }}
                            style={{ backgroundColor: col.bg }}
                            className="rounded-2xl border border-border/80 p-3.5 flex flex-col gap-3 min-h-[260px]"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span
                                  style={{ backgroundColor: col.color }}
                                  className="w-2.5 h-2.5 rounded-full"
                                />
                                <span className="font-bold text-[13px] uppercase tracking-wider text-foreground">
                                  {col.label}
                                </span>
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/80 text-muted-foreground font-semibold">
                                  {colNodes.length}
                                </span>
                              </div>
                            </div>
                            <div className="space-y-2.5">
                              {colNodes.map((n) => {
                                const lbl = getLabelDef(n.label);
                                return (
                                  <div
                                    key={n.id}
                                    data-comment-card-id={n.id}
                                    draggable
                                    onDragStart={() => setBoardDragNodeId(n.id)}
                                    onDragEnd={() => setBoardDragNodeId(null)}
                                    className={`rounded-2xl bg-white border border-border p-3 shadow-sm space-y-2 cursor-grab active:cursor-grabbing hover:border-primary/50 transition-all ${
                                      highlightedCardId === n.id
                                        ? 'ring-2 ring-[#ee7c2b] border-[#ee7c2b]'
                                        : boardDragNodeId === n.id
                                          ? 'opacity-50 scale-[0.98]'
                                          : ''
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="font-bold text-[13px] text-foreground">{n.title}</div>
                                      {onOpenCardComments && (
                                        <CardCommentBadge
                                          cardId={n.id}
                                          cardTitle={n.title}
                                          comments={comments}
                                          onOpenCardComments={onOpenCardComments}
                                          compact
                                        />
                                      )}
                                    </div>
                                    {boardShowProps && (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {n.dueDate && (
                                          <span className="px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-700 text-[10px] font-semibold">
                                            📅 {n.dueDate}
                                          </span>
                                        )}
                                        <span
                                          style={{ backgroundColor: lbl.color }}
                                          className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                        >
                                          {lbl.name}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-semibold">
                                          {getPriorityLabel(n.priority)}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const todayIso = new Date().toISOString().slice(0, 10);
                                onChange(
                                  [
                                    ...nodes,
                                    {
                                      id: 'n-' + Date.now(),
                                      title: `Nueva tarjeta (${col.label})`,
                                      notes: '',
                                      x: 300,
                                      y: 200,
                                      color: '#f4e8d0',
                                      status: col.id,
                                      priority: 'Medium',
                                      startDate: todayIso,
                                      dueDate: todayIso,
                                      tags: [],
                                      kind: 'card',
                                    },
                                  ],
                                  edges,
                                  strokes,
                                  view
                                );
                              }}
                              className="w-full py-1.5 rounded-xl text-left px-2 text-[12px] font-medium text-muted-foreground hover:text-foreground hover:bg-black/5"
                            >
                              + Nueva en {col.label}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {view === 'gantt' && (() => {
          const fmtIso = (d: Date) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
              d.getDate()
            ).padStart(2, '0')}`;
          const parseIsoMs = (iso: string) => new Date(iso + 'T00:00:00').getTime();
          const addDaysIso = (iso: string, delta: number) => {
            const d = new Date(iso + 'T00:00:00');
            d.setDate(d.getDate() + delta);
            return fmtIso(d);
          };

          // Build hierarchical tree respecting ganttCollapsedIds
          const nodeMap = new Map(nodes.map((n) => [n.id, n]));
          const childrenMap = new Map<string, string[]>();
          const hasParent = new Set<string>();
          for (const ed of edges) {
            if (nodeMap.has(ed.source) && nodeMap.has(ed.target) && ed.source !== ed.target) {
              const list = childrenMap.get(ed.source) ?? [];
              if (!list.includes(ed.target)) list.push(ed.target);
              childrenMap.set(ed.source, list);
              hasParent.add(ed.target);
            }
          }
          const roots = nodes.filter((n) => !hasParent.has(n.id));
          const visited = new Set<string>();
          const ganttRows: { node: WeaveCardNode; depth: number; childIds: string[] }[] = [];
          const markSub = (id: string) => {
            if (visited.has(id)) return;
            visited.add(id);
            for (const cid of childrenMap.get(id) ?? []) markSub(cid);
          };
          const visitGantt = (id: string, depth: number) => {
            if (visited.has(id)) return;
            const n = nodeMap.get(id);
            if (!n) return;
            visited.add(id);
            const cIds = (childrenMap.get(id) ?? []).filter((cid) => !visited.has(cid));
            ganttRows.push({ node: n, depth, childIds: cIds });
            if (ganttCollapsedIds.has(id)) {
              for (const cid of cIds) markSub(cid);
            } else {
              for (const cid of cIds) visitGantt(cid, depth + 1);
            }
          };
          for (const r of roots) visitGantt(r.id, 0);
          for (const n of nodes) visitGantt(n.id, 0);

          const filteredRows = ganttRows.filter((r) =>
            matchesNodeFilter(r.node, ganttFilterField, ganttFilterOp, ganttFilterValue)
          );

          // Roll up min/max dates for parent nodes across all descendants
          const getSubtreeIds = (rootId: string): string[] => {
            const res: string[] = [];
            const seen = new Set<string>([rootId]);
            const q = [...(childrenMap.get(rootId) ?? [])];
            while (q.length) {
              const cur = q.shift()!;
              if (seen.has(cur)) continue;
              seen.add(cur);
              res.push(cur);
              for (const nxt of childrenMap.get(cur) ?? []) q.push(nxt);
            }
            return res;
          };

          const getEffectiveRange = (n: WeaveCardNode): { start: string; end: string; isParent: boolean } | null => {
            const descIds = getSubtreeIds(n.id);
            if (descIds.length > 0) {
              const dates: string[] = [];
              if (n.startDate) dates.push(n.startDate);
              if (n.dueDate) dates.push(n.dueDate);
              for (const did of descIds) {
                const dn = nodeMap.get(did);
                if (dn?.startDate) dates.push(dn.startDate);
                if (dn?.dueDate) dates.push(dn.dueDate);
              }
              if (dates.length > 0) {
                dates.sort();
                return { start: dates[0], end: dates[dates.length - 1], isParent: true };
              }
              return null;
            }
            if (!n.startDate && !n.dueDate) return null;
            const s = n.startDate || n.dueDate;
            const e = n.dueDate || n.startDate;
            return s <= e ? { start: s, end: e, isParent: false } : { start: e, end: s, isParent: false };
          };

          // Build timeline columns & window based on ganttZoom
          const columns: { key: string; label: string; subLabel?: string; year?: string; startMs: number; endMs: number; clickIso: string }[] = [];
          if (ganttZoom === 'hour') {
            const dayIso = fmtIso(ganttCursor);
            for (let h = 0; h < 24; h += 2) {
              const s = new Date(`${dayIso}T${String(h).padStart(2, '0')}:00:00`).getTime();
              columns.push({
                key: `h-${h}`,
                label: `${String(h).padStart(2, '0')}:00`,
                year: dayIso,
                startMs: s,
                endMs: s + 2 * 3600000,
                clickIso: dayIso,
              });
            }
          } else if (ganttZoom === 'day') {
            const start = new Date(ganttCursor);
            start.setDate(start.getDate() - 5);
            for (let i = 0; i < 18; i++) {
              const d = new Date(start);
              d.setDate(start.getDate() + i);
              const iso = fmtIso(d);
              columns.push({
                key: iso,
                label: `${d.getDate()}`,
                subLabel: d.toLocaleDateString('es', { weekday: 'short' }),
                year: d.toLocaleDateString('es', { month: 'short', year: 'numeric' }),
                startMs: new Date(iso + 'T00:00:00').getTime(),
                endMs: new Date(iso + 'T00:00:00').getTime() + 86400000,
                clickIso: iso,
              });
            }
          } else if (ganttZoom === 'week') {
            const start = new Date(ganttCursor);
            start.setDate(start.getDate() - 14);
            for (let w = 0; w < 8; w++) {
              const d = new Date(start);
              d.setDate(start.getDate() + w * 7);
              const iso = fmtIso(d);
              columns.push({
                key: iso,
                label: d.toLocaleDateString('es', { month: 'short', day: 'numeric' }),
                year: String(d.getFullYear()),
                startMs: new Date(iso + 'T00:00:00').getTime(),
                endMs: new Date(iso + 'T00:00:00').getTime() + 7 * 86400000,
                clickIso: iso,
              });
            }
          } else {
            const startMonth = new Date(ganttCursor.getFullYear(), ganttCursor.getMonth() - 1, 1);
            for (let m = 0; m < 6; m++) {
              const d = new Date(startMonth.getFullYear(), startMonth.getMonth() + m, 1);
              const nextD = new Date(d.getFullYear(), d.getMonth() + 1, 1);
              const iso = fmtIso(d);
              columns.push({
                key: iso,
                label: d.toLocaleDateString('es', { month: 'short' }),
                year: String(d.getFullYear()),
                startMs: d.getTime(),
                endMs: nextD.getTime(),
                clickIso: iso,
              });
            }
          }

          const winStartMs = columns[0].startMs;
          const winEndMs = columns[columns.length - 1].endMs;
          const winSpanMs = Math.max(1, winEndMs - winStartMs);
          const totalDaysInWin = Math.max(1, winSpanMs / 86400000);

          const handleGanttPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
            if (!ganttDrag) return;
            const dx = e.clientX - ganttDrag.startX;
            const deltaDays = Math.round(dx / Math.max(2, ganttDrag.pxPerDay));
            if (deltaDays === 0 && ganttDrag.origStart === (nodeMap.get(ganttDrag.nodeId)?.startDate || '')) return;

            if (ganttDrag.mode === 'move-branch') {
              const idsToMove = new Set([ganttDrag.nodeId, ...getSubtreeIds(ganttDrag.nodeId)]);
              const nextNodes = nodes.map((n) => {
                if (!idsToMove.has(n.id)) return n;
                if (!n.startDate && !n.dueDate) return n;
                const s = n.startDate || n.dueDate;
                const eDate = n.dueDate || n.startDate;
                return {
                  ...n,
                  startDate: addDaysIso(s, deltaDays),
                  dueDate: addDaysIso(eDate, deltaDays),
                };
              });
              onChange(nextNodes, edges, strokes, view);
              setGanttDrag((g) => (g ? { ...g, startX: g.startX + deltaDays * g.pxPerDay } : null));
              return;
            }

            if (ganttDrag.mode === 'move') {
              updateNode(ganttDrag.nodeId, {
                startDate: addDaysIso(ganttDrag.origStart, deltaDays),
                dueDate: addDaysIso(ganttDrag.origEnd, deltaDays),
              });
            } else if (ganttDrag.mode === 'resize-start') {
              const nextStart = addDaysIso(ganttDrag.origStart, deltaDays);
              if (nextStart <= ganttDrag.origEnd) {
                updateNode(ganttDrag.nodeId, { startDate: nextStart });
              }
            } else if (ganttDrag.mode === 'resize-end') {
              const nextEnd = addDaysIso(ganttDrag.origEnd, deltaDays);
              if (nextEnd >= ganttDrag.origStart) {
                updateNode(ganttDrag.nodeId, { dueDate: nextEnd });
              }
            }
          };

          return (
            <div
              onPointerMove={handleGanttPointerMove}
              onPointerUp={() => setGanttDrag(null)}
              className="w-full h-full flex flex-col overflow-hidden bg-[rgba(250,244,235,0.85)] select-none"
            >
              {/* Gantt Top Toolbar (Picture 1a) */}
              <div className="relative z-30 px-4 py-2.5 border-b border-border/60 bg-white/75 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 text-[13px] font-bold text-foreground">
                    <Icon name="calendar_view_week" className="w-4 h-4 text-primary" />
                    <span>Gantt</span>
                  </div>
                  {renderViewFilter({
                    title: 'Filtrar tareas de Gantt',
                    open: ganttFilterOpen,
                    setOpen: setGanttFilterOpen,
                    field: ganttFilterField,
                    setField: setGanttFilterField,
                    op: ganttFilterOp,
                    setOp: setGanttFilterOp,
                    value: ganttFilterValue,
                    setValue: setGanttFilterValue,
                  })}
                  <button
                    type="button"
                    onClick={() => setGanttCursor(new Date())}
                    className="h-7 px-3 rounded-full bg-white border border-border text-[12px] font-semibold hover:bg-muted"
                  >
                    Hoy
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Escala
                    </span>
                    <div className="flex items-center p-0.5 rounded-full bg-white border border-border text-[11px]">
                      {(
                        [
                          ['hour', 'Hora'],
                          ['day', 'Día'],
                          ['week', 'Semana'],
                          ['month', 'Mes'],
                        ] as const
                      ).map(([z, zLabel]) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => setGanttZoom(z)}
                          className={`px-2.5 py-0.5 rounded-full font-semibold transition-colors ${
                            ganttZoom === z ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {zLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Split Gantt Container */}
              <div className="flex-1 min-h-0 p-4 overflow-hidden flex flex-col">
                <div className="flex-1 min-h-0 rounded-2xl bg-white/95 border border-border/80 shadow-sm flex overflow-hidden">
                  {/* Left Hierarchical Tasks Sidebar */}
                  <div className="w-64 md:w-72 shrink-0 border-r border-border/70 flex flex-col overflow-hidden bg-white">
                    <div className="h-12 px-3.5 border-b border-border/70 flex items-center text-[12px] font-bold text-muted-foreground">
                      Tareas
                    </div>
                    <div className="flex-1 overflow-y-auto divide-y divide-border/40">
                      {filteredRows.map(({ node, depth, childIds }) => {
                        const lbl = getLabelDef(node.label);
                        const isCollapsed = ganttCollapsedIds.has(node.id);
                        return (
                          <div
                            key={node.id}
                            style={{ paddingLeft: `${10 + Math.min(depth, 4) * 14}px` }}
                            className="h-12 pr-3 flex items-center gap-1.5 hover:bg-primary/[0.03]"
                          >
                            {childIds.length > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setGanttCollapsedIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(node.id)) next.delete(node.id);
                                    else next.add(node.id);
                                    return next;
                                  })
                                }
                                className="w-4 h-4 rounded flex items-center justify-center hover:bg-black/10 shrink-0"
                              >
                                <Icon
                                  name={isCollapsed ? 'chevron_right' : 'expand_more'}
                                  className="w-3 h-3 text-muted-foreground"
                                />
                              </button>
                            ) : (
                              <span className="w-4 shrink-0" />
                            )}
                            <span
                              style={{ backgroundColor: node.color !== '#f4e8d0' ? node.color : lbl.color }}
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[12px] font-semibold text-foreground truncate">
                                {node.title}
                              </div>
                              <div className="text-[10px] text-muted-foreground truncate">
                                {childIds.length > 0
                                  ? `${childIds.length} ${childIds.length === 1 ? 'elemento' : 'elementos'}`
                                  : node.dueDate || node.startDate
                                  ? `${node.startDate || node.dueDate} → ${node.dueDate || node.startDate}`
                                  : `${lbl.name} · sin fecha`}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Timeline Grid */}
                  <div ref={ganttTimelineRef} className="flex-1 flex flex-col overflow-x-auto overflow-y-hidden">
                    <div className="min-w-[680px] flex-1 flex flex-col overflow-hidden">
                      {/* Column Headers */}
                      <div
                        style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
                        className="h-12 grid border-b border-border/70 bg-muted/25 shrink-0"
                      >
                        {columns.map((c, idx) => {
                          const showYear = idx === 0 || columns[idx - 1].year !== c.year;
                          return (
                            <div
                              key={c.key}
                              className="px-2 py-1 border-r border-border/50 last:border-r-0 flex flex-col justify-center"
                            >
                              <span className="text-[9px] font-semibold text-muted-foreground h-3">
                                {showYear ? c.year : ''}
                              </span>
                              <span className="text-[11px] font-bold text-foreground truncate">
                                {c.subLabel ? `${c.subLabel} ${c.label}` : c.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Timeline Rows */}
                      <div className="flex-1 overflow-y-auto divide-y divide-border/40">
                        {filteredRows.map(({ node }) => {
                          const range = getEffectiveRange(node);
                          const lbl = getLabelDef(node.label);
                          const barColor =
                            node.color && node.color !== '#f4e8d0' ? node.color : lbl.color;

                          let barLeftPct = 0;
                          let barWidthPct = 0;
                          let barVisible = false;
                          if (range) {
                            const sMs = parseIsoMs(range.start);
                            const eMs = parseIsoMs(range.end) + 86400000;
                            const clampedStart = Math.max(sMs, winStartMs);
                            const clampedEnd = Math.min(eMs, winEndMs);
                            if (clampedEnd > clampedStart) {
                              barLeftPct = ((clampedStart - winStartMs) / winSpanMs) * 100;
                              barWidthPct = Math.max(
                                2.5,
                                ((clampedEnd - clampedStart) / winSpanMs) * 100
                              );
                              barVisible = true;
                            }
                          }

                          const startPxPerDay = () =>
                            (ganttTimelineRef.current?.clientWidth ?? 720) / totalDaysInWin;

                          return (
                            <div
                              key={node.id}
                              style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
                              className="h-12 grid relative hover:bg-primary/[0.02]"
                            >
                              {columns.map((c) => (
                                <div
                                  key={c.key}
                                  onClick={() => {
                                    if (!range) {
                                      const endIso = addDaysIso(c.clickIso, 6);
                                      updateNode(node.id, { startDate: c.clickIso, dueDate: endIso });
                                      notify(`Programada "${node.title}" desde ${c.clickIso}`);
                                    }
                                  }}
                                  className="h-full border-r border-border/40 last:border-r-0 flex items-center justify-center group/cell cursor-pointer"
                                >
                                  {!range && (
                                    <span className="opacity-0 group-hover/cell:opacity-100 px-2 py-0.5 rounded-full border border-dashed border-primary/50 bg-primary/5 text-primary text-[10px] font-semibold transition-opacity">
                                      + {c.label}
                                    </span>
                                  )}
                                </div>
                              ))}

                              {barVisible && range && (
                                range.isParent ? (
                                  /* Parent Summary Bar (Pictures 1a, 1c) */
                                  <div
                                    style={{ left: `${barLeftPct}%`, width: `${barWidthPct}%` }}
                                    title={`${range.start} → ${range.end} — arrastra para mover toda la rama`}
                                    onPointerDown={(e) => {
                                      e.stopPropagation();
                                      setGanttDrag({
                                        nodeId: node.id,
                                        mode: 'move-branch',
                                        startX: e.clientX,
                                        origStart: range.start,
                                        origEnd: range.end,
                                        pxPerDay: startPxPerDay(),
                                      });
                                    }}
                                    className="absolute top-1/2 -translate-y-1/2 h-5 flex items-center cursor-grab active:cursor-grabbing z-10"
                                  >
                                    <span
                                      style={{ backgroundColor: barColor }}
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                    />
                                    <span
                                      style={{ backgroundColor: barColor }}
                                      className="flex-1 h-1 opacity-60"
                                    />
                                    <span
                                      style={{ backgroundColor: barColor }}
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                    />
                                  </div>
                                ) : (
                                  /* Leaf Task Pill Bar with Move + Stretch Handles (Picture 1d) */
                                  <div
                                    style={{
                                      left: `${barLeftPct}%`,
                                      width: `${barWidthPct}%`,
                                      backgroundColor: `${barColor}28`,
                                      borderColor: barColor,
                                    }}
                                    title={`${node.title}: ${range.start} → ${range.end}`}
                                    onPointerDown={(e) => {
                                      e.stopPropagation();
                                      setGanttDrag({
                                        nodeId: node.id,
                                        mode: 'move',
                                        startX: e.clientX,
                                        origStart: range.start,
                                        origEnd: range.end,
                                        pxPerDay: startPxPerDay(),
                                      });
                                    }}
                                    className="absolute top-2 bottom-2 rounded-full border-2 flex items-center justify-between px-1 cursor-grab active:cursor-grabbing z-10 group/bar"
                                  >
                                    <span
                                      onPointerDown={(e) => {
                                        e.stopPropagation();
                                        setGanttDrag({
                                          nodeId: node.id,
                                          mode: 'resize-start',
                                          startX: e.clientX,
                                          origStart: range.start,
                                          origEnd: range.end,
                                          pxPerDay: startPxPerDay(),
                                        });
                                      }}
                                      title="Arrastra para ajustar fecha de inicio"
                                      className="w-2 h-4 rounded-full bg-white/90 border border-black/20 cursor-ew-resize shrink-0 opacity-70 group-hover/bar:opacity-100"
                                    />
                                    <span className="px-1.5 text-[10px] font-bold text-foreground truncate pointer-events-none">
                                      {node.title}
                                    </span>
                                    <span
                                      onPointerDown={(e) => {
                                        e.stopPropagation();
                                        setGanttDrag({
                                          nodeId: node.id,
                                          mode: 'resize-end',
                                          startX: e.clientX,
                                          origStart: range.start,
                                          origEnd: range.end,
                                          pxPerDay: startPxPerDay(),
                                        });
                                      }}
                                      title="Arrastra para ajustar fecha de fin"
                                      className="w-2 h-4 rounded-full bg-white/90 border border-black/20 cursor-ew-resize shrink-0 opacity-70 group-hover/bar:opacity-100"
                                    />
                                  </div>
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {view === 'calendar' && (() => {
          const fmtIso = (d: Date) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
              d.getDate()
            ).padStart(2, '0')}`;

          const calFilteredNodes = nodes.filter((n) =>
            matchesNodeFilter(n, calFilterField, calFilterOp, calFilterValue)
          );
          const unscheduledNodes = calFilteredNodes.filter((n) => !n.dueDate && !n.startDate);
          const scheduledNodes = calFilteredNodes.filter((n) => Boolean(n.dueDate || n.startDate));

          const dayHeaders =
            calWeekStart === 'monday'
              ? ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM']
              : ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];

          const gridDays: Date[] = [];
          if (calMode === 'month') {
            const firstOfMonth = new Date(calCursor.getFullYear(), calCursor.getMonth(), 1);
            const rawDow = firstOfMonth.getDay();
            const offset = calWeekStart === 'monday' ? (rawDow === 0 ? 6 : rawDow - 1) : rawDow;
            const startCell = new Date(firstOfMonth);
            startCell.setDate(firstOfMonth.getDate() - offset);
            for (let i = 0; i < 35; i++) {
              const d = new Date(startCell);
              d.setDate(startCell.getDate() + i);
              gridDays.push(d);
            }
          } else {
            const rawDow = calCursor.getDay();
            const offset = calWeekStart === 'monday' ? (rawDow === 0 ? 6 : rawDow - 1) : rawDow;
            const startWeek = new Date(calCursor);
            startWeek.setDate(calCursor.getDate() - offset);
            for (let i = 0; i < 7; i++) {
              const d = new Date(startWeek);
              d.setDate(startWeek.getDate() + i);
              gridDays.push(d);
            }
          }

          const cellMinH =
            calMode === 'week'
              ? 'min-h-[320px]'
              : calRowHeight === 'compact'
              ? 'min-h-[84px]'
              : calRowHeight === 'tall'
              ? 'min-h-[150px]'
              : 'min-h-[112px]';

          const scheduleNodeToDate = (nodeId: string, targetIso: string) => {
            const target = nodes.find((n) => n.id === nodeId);
            if (!target) return;
            if (target.startDate && target.dueDate && target.startDate !== target.dueDate) {
              const sMs = new Date(target.startDate + 'T00:00:00').getTime();
              const eMs = new Date(target.dueDate + 'T00:00:00').getTime();
              const diffDays = Math.max(0, Math.round((eMs - sMs) / 86400000));
              const nextEnd = new Date(targetIso + 'T00:00:00');
              nextEnd.setDate(nextEnd.getDate() + diffDays);
              updateNode(nodeId, { startDate: targetIso, dueDate: fmtIso(nextEnd) });
            } else {
              updateNode(nodeId, { startDate: targetIso, dueDate: targetIso });
            }
          };

          const labelNames = Array.from(
            new Set(['Tarjeta', ...labels.map((l) => l.name), ...nodes.map((n) => n.label || 'Tarjeta')])
          );

          return (
            <div className="w-full h-full flex flex-col overflow-hidden bg-[rgba(250,244,235,0.85)]">
              {/* Calendar Top Header (Pictures 11-12) */}
              <div className="relative z-30 px-4 py-2.5 border-b border-border/60 bg-white/75 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-[13px] font-bold text-foreground">
                    <Icon name="calendar_month" className="w-4 h-4 text-primary" />
                    <span>Calendario</span>
                  </div>
                  {renderViewFilter({
                    title: 'Filtrar eventos del calendario',
                    open: calFilterOpen,
                    setOpen: (v) => {
                      setCalFilterOpen(v);
                      if (v) setCalSettingsOpen(false);
                    },
                    field: calFilterField,
                    setField: setCalFilterField,
                    op: calFilterOp,
                    setOp: setCalFilterOp,
                    value: calFilterValue,
                    setValue: setCalFilterValue,
                  })}
                </div>

                {/* View Settings Popover (Picture 12) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setCalSettingsOpen((v) => !v)}
                    className={`h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      calSettingsOpen
                        ? 'bg-primary/12 border-primary text-primary'
                        : 'bg-white border-border text-foreground hover:bg-muted'
                    }`}
                  >
                    <Icon name="tune" className="w-3.5 h-3.5" />
                    <span>Ajustes de vista</span>
                  </button>
                  {calSettingsOpen && (
                    <div className="absolute right-0 top-10 z-50 w-64 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Ajustes de vista
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Etiqueta</span>
                        <select
                          value={calFilterField === 'label' ? calFilterValue : ''}
                          onChange={(e) => {
                            setCalFilterField('label');
                            setCalFilterOp('is');
                            setCalFilterValue(e.target.value);
                          }}
                          className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold max-w-[120px]"
                        >
                          <option value="">Todas</option>
                          {labelNames.map((ln) => (
                            <option key={ln} value={ln}>
                              {ln}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Inicio de semana</span>
                        <select
                          value={calWeekStart}
                          onChange={(e) => setCalWeekStart(e.target.value as 'monday' | 'sunday')}
                          className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold"
                        >
                          <option value="monday">Lunes</option>
                          <option value="sunday">Domingo</option>
                        </select>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Alto de fila</span>
                        <select
                          value={calRowHeight}
                          onChange={(e) =>
                            setCalRowHeight(e.target.value as 'compact' | 'medium' | 'tall')
                          }
                          className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold"
                        >
                          <option value="compact">Compacto</option>
                          <option value="medium">Medio</option>
                          <option value="tall">Alto</option>
                        </select>
                      </div>
                      <label className="flex items-center justify-between cursor-pointer pt-1 border-t border-border/60">
                        <span className="text-muted-foreground">Mostrar sin programar</span>
                        <input
                          type="checkbox"
                          checked={calShowUnscheduled}
                          onChange={(e) => setCalShowUnscheduled(e.target.checked)}
                          className="rounded border-border text-primary"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Navigation & Month/Week Toggle Row */}
              <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(calCursor);
                      if (calMode === 'month') d.setMonth(d.getMonth() - 1);
                      else d.setDate(d.getDate() - 7);
                      setCalCursor(d);
                    }}
                    className="w-7 h-7 rounded-full bg-white border border-border flex items-center justify-center hover:bg-muted"
                  >
                    <Icon name="chevron_left" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(calCursor);
                      if (calMode === 'month') d.setMonth(d.getMonth() + 1);
                      else d.setDate(d.getDate() + 7);
                      setCalCursor(d);
                    }}
                    className="w-7 h-7 rounded-full bg-white border border-border flex items-center justify-center hover:bg-muted"
                  >
                    <Icon name="chevron_right" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalCursor(new Date())}
                    className="px-3 h-7 rounded-full bg-white border border-border text-[12px] font-semibold hover:bg-muted"
                  >
                    Hoy
                  </button>
                  <span className="text-[15px] font-bold text-foreground ml-1 capitalize">
                    {calCursor.toLocaleDateString('es', { month: 'long', year: 'numeric' })}
                  </span>
                </div>

                <div className="flex items-center p-0.5 rounded-full bg-white border border-border text-[12px]">
                  <button
                    type="button"
                    onClick={() => setCalMode('month')}
                    className={`px-3.5 py-1 rounded-full font-semibold transition-colors ${
                      calMode === 'month' ? 'bg-primary text-white' : 'text-muted-foreground'
                    }`}
                  >
                    Mes
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalMode('week')}
                    className={`px-3.5 py-1 rounded-full font-semibold transition-colors ${
                      calMode === 'week' ? 'bg-primary text-white' : 'text-muted-foreground'
                    }`}
                  >
                    Semana
                  </button>
                </div>
              </div>

              {/* Calendar Grid + Unscheduled Sidebar */}
              <div className="flex-1 min-h-0 flex overflow-hidden px-4 pb-4 gap-4">
                <div className="flex-1 overflow-y-auto rounded-2xl bg-white/95 border border-border/80 shadow-sm">
                  {calMode === 'week' ? (
                    /* Week View with All-Day Strips + Hourly Time Rows (Picture 12) */
                    (() => {
                      const weekDays = gridDays.slice(0, 7);
                      const weekStartIso = fmtIso(weekDays[0]);
                      const weekEndIso = fmtIso(weekDays[6]);
                      const allDayEvents = scheduledNodes.filter((n) => {
                        if (n.startTime) return false;
                        const s = n.startDate || n.dueDate;
                        const e = n.dueDate || n.startDate;
                        return s <= weekEndIso && e >= weekStartIso;
                      });
                      const hours = Array.from({ length: 13 }, (_, idx) => idx + 8); // 08:00 .. 20:00

                      return (
                        <div className="min-w-[640px] flex flex-col">
                          {/* Day Header Row */}
                          <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border/70 bg-muted/30 sticky top-0 z-10">
                            <div className="px-2 py-2 text-[10px] font-bold text-muted-foreground border-r border-border/40 text-center">
                              HORA
                            </div>
                            {weekDays.map((d, di) => {
                              const iso = fmtIso(d);
                              const isToday = iso === fmtIso(new Date());
                              return (
                                <div
                                  key={iso}
                                  className="px-2 py-2 text-[10px] font-bold tracking-wider text-muted-foreground border-r border-border/40 last:border-r-0 flex items-center justify-between"
                                >
                                  <span>{dayHeaders[di]}</span>
                                  <span
                                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
                                      isToday ? 'bg-primary text-white' : 'text-foreground'
                                    }`}
                                  >
                                    {d.getDate()}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          {/* All-Day / Multi-Day Continuous Strips Row */}
                          <div className="grid grid-cols-[56px_1fr] border-b border-border/70 bg-background/40">
                            <div className="px-1.5 py-2 text-[9px] font-bold uppercase text-muted-foreground border-r border-border/40 flex items-center justify-center">
                              Todo el día
                            </div>
                            <div className="relative min-h-[42px]">
                              <div className="grid grid-cols-7 h-full min-h-[42px]">
                                {weekDays.map((d) => {
                                  const iso = fmtIso(d);
                                  return (
                                    <div
                                      key={iso}
                                      onDragOver={(e) => e.preventDefault()}
                                      onDrop={() => {
                                        if (!calDragNodeId) return;
                                        scheduleNodeToDate(calDragNodeId, iso);
                                        updateNode(calDragNodeId, { startTime: undefined });
                                        notify(`Programada para el ${iso}`);
                                        setCalDragNodeId(null);
                                      }}
                                      className="border-r border-border/40 last:border-r-0 hover:bg-primary/[0.03]"
                                    />
                                  );
                                })}
                              </div>
                              <div className="relative z-10 px-0.5 py-1 space-y-1 pointer-events-none">
                                {allDayEvents.map((n) => {
                                  const s = n.startDate || n.dueDate;
                                  const e = n.dueDate || n.startDate;
                                  const startCol = s <= weekStartIso ? 0 : weekDays.findIndex((d) => fmtIso(d) === s);
                                  const endCol = e >= weekEndIso ? 6 : weekDays.findIndex((d) => fmtIso(d) === e);
                                  if (startCol < 0 || endCol < startCol) return null;
                                  const span = endCol - startCol + 1;
                                  const lbl = getLabelDef(n.label);
                                  const stripColor =
                                    n.color && n.color !== '#f4e8d0' ? n.color : lbl.color;
                                  const roundCls = `${s >= weekStartIso ? 'rounded-l-full' : ''} ${
                                    e <= weekEndIso ? 'rounded-r-full' : ''
                                  }`;
                                  return (
                                    <div
                                      key={n.id}
                                      style={{
                                        marginLeft: `${(startCol / 7) * 100}%`,
                                        width: `${(span / 7) * 100}%`,
                                      }}
                                      className="px-0.5 pointer-events-auto"
                                    >
                                      <div
                                        draggable
                                        onDragStart={() => setCalDragNodeId(n.id)}
                                        onDragEnd={() => setCalDragNodeId(null)}
                                        style={{ backgroundColor: stripColor }}
                                        title={`${n.title} (${s} → ${e})`}
                                        className={`${roundCls} px-2.5 py-0.5 text-[10px] font-bold text-white truncate cursor-grab active:cursor-grabbing shadow-sm`}
                                      >
                                        {n.title}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {/* Hourly Time Rows (08:00 .. 20:00) */}
                          <div className="divide-y divide-border/40">
                            {hours.map((hr) => {
                              const hrStr = `${String(hr).padStart(2, '0')}:00`;
                              const labelHr =
                                hr === 12
                                  ? '12 PM'
                                  : hr > 12
                                  ? `${hr - 12} PM`
                                  : `${hr} AM`;
                              return (
                                <div
                                  key={hr}
                                  className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] min-h-[44px]"
                                >
                                  <div className="px-1.5 py-1 text-[10px] font-semibold text-muted-foreground border-r border-border/40 text-right">
                                    {labelHr}
                                  </div>
                                  {weekDays.map((d) => {
                                    const iso = fmtIso(d);
                                    const slotItems = scheduledNodes.filter(
                                      (n) =>
                                        n.startTime === hrStr &&
                                        (n.startDate || n.dueDate) === iso
                                    );
                                    return (
                                      <div
                                        key={`${iso}-${hrStr}`}
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={() => {
                                          if (!calDragNodeId) return;
                                          updateNode(calDragNodeId, {
                                            startDate: iso,
                                            dueDate: iso,
                                            startTime: hrStr,
                                          });
                                          notify(`Programada para el ${iso} a las ${labelHr}`);
                                          setCalDragNodeId(null);
                                        }}
                                        className="p-1 border-r border-border/40 last:border-r-0 hover:bg-primary/[0.04] space-y-1"
                                      >
                                        {slotItems.map((n) => {
                                          const lbl = getLabelDef(n.label);
                                          const stripColor =
                                            n.color && n.color !== '#f4e8d0' ? n.color : lbl.color;
                                          return (
                                            <div
                                              key={n.id}
                                              draggable
                                              onDragStart={() => setCalDragNodeId(n.id)}
                                              onDragEnd={() => setCalDragNodeId(null)}
                                              style={{ backgroundColor: stripColor }}
                                              className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-white truncate cursor-grab active:cursor-grabbing shadow-sm"
                                            >
                                              {n.title}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    /* Month View with Continuous Week-Row Event Strips (Picture 11) */
                    <>
                      <div className="grid grid-cols-7 border-b border-border/70 bg-muted/30">
                        {dayHeaders.map((dh) => (
                          <div
                            key={dh}
                            className="px-2.5 py-2 text-[10px] font-bold tracking-wider text-muted-foreground border-r border-border/40 last:border-r-0"
                          >
                            {dh}
                          </div>
                        ))}
                      </div>
                      <div className="divide-y divide-border/50">
                        {[0, 1, 2, 3, 4].map((weekIdx) => {
                          const weekDays = gridDays.slice(weekIdx * 7, weekIdx * 7 + 7);
                          const weekStartIso = fmtIso(weekDays[0]);
                          const weekEndIso = fmtIso(weekDays[6]);
                          const weekEvents = scheduledNodes
                            .filter((n) => {
                              const s = n.startDate || n.dueDate;
                              const e = n.dueDate || n.startDate;
                              return s && e && s <= weekEndIso && e >= weekStartIso;
                            })
                            .sort((a, b) =>
                              (a.startDate || a.dueDate).localeCompare(b.startDate || b.dueDate)
                            );

                          return (
                            <div key={weekIdx} className={`relative ${cellMinH}`}>
                              {/* 7-column day cell drop targets & day numbers */}
                              <div className="grid grid-cols-7 h-full absolute inset-0">
                                {weekDays.map((dayObj) => {
                                  const dayIso = fmtIso(dayObj);
                                  const isCurMonth = dayObj.getMonth() === calCursor.getMonth();
                                  const isToday = dayIso === fmtIso(new Date());
                                  return (
                                    <div
                                      key={dayIso}
                                      onDragOver={(e) => e.preventDefault()}
                                      onDrop={() => {
                                        if (!calDragNodeId) return;
                                        scheduleNodeToDate(calDragNodeId, dayIso);
                                        notify(`Programada para el ${dayIso}`);
                                        setCalDragNodeId(null);
                                      }}
                                      className={`p-1.5 border-r border-border/50 last:border-r-0 transition-colors hover:bg-primary/[0.03] ${
                                        !isCurMonth ? 'bg-muted/20 text-muted-foreground/60' : ''
                                      }`}
                                    >
                                      <span
                                        className={`text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center ${
                                          isToday ? 'bg-primary text-white' : ''
                                        }`}
                                      >
                                        {dayObj.getDate()}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Continuous Week-Spanning Event Lanes */}
                              <div className="relative z-10 pt-7 pb-1.5 space-y-1 pointer-events-none">
                                {weekEvents.map((n) => {
                                  const s = n.startDate || n.dueDate;
                                  const e = n.dueDate || n.startDate;
                                  const startCol =
                                    s <= weekStartIso
                                      ? 0
                                      : weekDays.findIndex((d) => fmtIso(d) === s);
                                  const endCol =
                                    e >= weekEndIso
                                      ? 6
                                      : weekDays.findIndex((d) => fmtIso(d) === e);
                                  if (startCol < 0 || endCol < startCol) return null;
                                  const span = endCol - startCol + 1;
                                  const lbl = getLabelDef(n.label);
                                  const stripColor =
                                    n.color && n.color !== '#f4e8d0' ? n.color : lbl.color;
                                  const roundCls = `${
                                    s >= weekStartIso ? 'rounded-l-full' : ''
                                  } ${e <= weekEndIso ? 'rounded-r-full' : ''}`;
                                  return (
                                    <div
                                      key={n.id}
                                      style={{
                                        marginLeft: `${(startCol / 7) * 100}%`,
                                        width: `${(span / 7) * 100}%`,
                                      }}
                                      className="px-0.5 pointer-events-auto"
                                    >
                                      <div
                                        draggable
                                        onDragStart={() => setCalDragNodeId(n.id)}
                                        onDragEnd={() => setCalDragNodeId(null)}
                                        style={{ backgroundColor: stripColor }}
                                        title={`${n.title} (${s} → ${e})`}
                                        className={`${roundCls} px-2.5 py-0.5 text-[10px] font-bold text-white truncate cursor-grab active:cursor-grabbing shadow-sm`}
                                      >
                                        {n.title}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                {/* Unscheduled Cards Sidebar (Picture 11) */}
                {calShowUnscheduled && (
                  <aside
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!calDragNodeId) return;
                      updateNode(calDragNodeId, { startDate: '', dueDate: '' });
                      notify('Movida a Sin programar');
                      setCalDragNodeId(null);
                    }}
                    className="hidden md:flex w-60 shrink-0 flex-col rounded-2xl bg-white/85 border border-border/80 p-3 overflow-y-auto space-y-2"
                  >
                    <div className="flex items-center justify-between pb-1.5 border-b border-border/60">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Sin programar
                      </span>
                      <span className="text-[11px] font-bold text-primary">
                        {unscheduledNodes.length}
                      </span>
                    </div>
                    {unscheduledNodes.length === 0 ? (
                      <p className="text-[11px] italic text-muted-foreground py-4 text-center">
                        ¡Todas las tarjetas están programadas! Arrastra una tarjeta aquí para quitar su fecha.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {unscheduledNodes.map((n) => {
                          const lbl = getLabelDef(n.label);
                          return (
                            <div
                              key={n.id}
                              draggable
                              onDragStart={() => setCalDragNodeId(n.id)}
                              onDragEnd={() => setCalDragNodeId(null)}
                              style={{ borderLeftColor: lbl.color, borderLeftWidth: 3 }}
                              title="Arrastra sobre un día para programar"
                              className="px-2.5 py-1.5 rounded-xl bg-background border border-border text-[11px] font-semibold text-foreground truncate cursor-grab active:cursor-grabbing hover:border-primary/60"
                            >
                              {n.title}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </aside>
                )}
              </div>
            </div>
          );
        })()}

        {view === 'gallery' && (() => {
          const labelNames = Array.from(
            new Set(['Tarjeta', ...labels.map((l) => l.name), ...nodes.map((n) => n.label || 'Tarjeta')])
          );
          const galleryNodes = sortedNodes.filter((n) => {
            const q = gallerySearch.trim().toLowerCase();
            if (q && !`${n.title} ${n.notes} ${n.label ?? ''}`.toLowerCase().includes(q)) {
              return false;
            }
            if (!galleryFilterValue.trim()) return true;
            const val = galleryFilterValue.trim().toLowerCase();
            let match = false;
            if (galleryFilterField === 'label') {
              match = (n.label || 'Tarjeta').toLowerCase() === val;
            } else if (galleryFilterField === 'status') {
              match = n.status.toLowerCase() === val;
            } else if (galleryFilterField === 'priority') {
              match = n.priority.toLowerCase() === val;
            } else if (galleryFilterField === 'media') {
              const mKind = n.media?.kind ?? (n.imageUrl ? 'image' : 'none');
              match = mKind.toLowerCase() === val;
            } else if (galleryFilterField === 'tag') {
              match = n.tags.some((t) => t.toLowerCase().includes(val));
            }
            return galleryFilterOp === 'is' ? match : !match;
          });

          const gridColsCls =
            galleryCardSize === 'small'
              ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
              : galleryCardSize === 'large'
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

          const previewHeightCls =
            galleryCardSize === 'small'
              ? 'h-32'
              : galleryCardSize === 'large'
              ? 'h-56'
              : 'h-44';

          return (
            <div className="w-full h-full flex flex-col overflow-hidden bg-[rgba(250,244,235,0.85)]">
              {/* Gallery Top Toolbar (Picture 45) */}
              <div className="relative z-30 px-4 py-2.5 border-b border-border/60 bg-white/75 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5 text-[13px] font-bold text-foreground">
                    <Icon name="image" className="w-4 h-4 text-primary" />
                    <span>Galería</span>
                  </div>

                  {/* Filter Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setGalleryFilterOpen((v) => !v);
                        setGallerySettingsOpen(false);
                      }}
                      className={`h-7 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        galleryFilterOpen || galleryFilterValue.trim()
                          ? 'bg-primary/12 border-primary text-primary'
                          : 'bg-white border-border text-foreground hover:bg-muted'
                      }`}
                    >
                      <Icon name="tune" className="w-3.5 h-3.5" />
                      <span>Filtro</span>
                    </button>
                    {galleryFilterOpen && (
                      <div className="absolute left-0 top-9 z-50 w-72 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Filtrar galería
                          </span>
                          {galleryFilterValue && (
                            <button
                              type="button"
                              onClick={() => setGalleryFilterValue('')}
                              className="text-[11px] text-primary hover:underline font-semibold"
                            >
                              Limpiar
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={galleryFilterField}
                            onChange={(e) => {
                              setGalleryFilterField(
                                e.target.value as 'label' | 'status' | 'priority' | 'media' | 'tag'
                              );
                              setGalleryFilterValue('');
                            }}
                            className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                          >
                            <option value="label">Etiqueta</option>
                            <option value="status">Estado</option>
                            <option value="priority">Prioridad</option>
                            <option value="media">Tipo de archivo</option>
                            <option value="tag">Tag</option>
                          </select>
                          <select
                            value={galleryFilterOp}
                            onChange={(e) => setGalleryFilterOp(e.target.value as 'is' | 'is_not')}
                            className="h-8 px-2 rounded-xl bg-background border border-border text-[12px] font-medium"
                          >
                            <option value="is">es</option>
                            <option value="is_not">no es</option>
                          </select>
                        </div>
                        {galleryFilterField === 'label' ? (
                          <select
                            value={galleryFilterValue}
                            onChange={(e) => setGalleryFilterValue(e.target.value)}
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                          >
                            <option value="">Todas las etiquetas...</option>
                            {labelNames.map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                          </select>
                        ) : galleryFilterField === 'status' ? (
                          <select
                            value={galleryFilterValue}
                            onChange={(e) => setGalleryFilterValue(e.target.value)}
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                          >
                            <option value="">Todos los estados...</option>
                            <option value="Backlog">{getStatusLabel('Backlog')}</option>
                            <option value="In Progress">{getStatusLabel('In Progress')}</option>
                            <option value="Done">{getStatusLabel('Done')}</option>
                          </select>
                        ) : galleryFilterField === 'priority' ? (
                          <select
                            value={galleryFilterValue}
                            onChange={(e) => setGalleryFilterValue(e.target.value)}
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                          >
                            <option value="">Todas las prioridades...</option>
                            <option value="Low">{getPriorityLabel('Low')}</option>
                            <option value="Medium">{getPriorityLabel('Medium')}</option>
                            <option value="High">{getPriorityLabel('High')}</option>
                          </select>
                        ) : galleryFilterField === 'media' ? (
                          <select
                            value={galleryFilterValue}
                            onChange={(e) => setGalleryFilterValue(e.target.value)}
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px]"
                          >
                            <option value="">Todos los tipos...</option>
                            <option value="image">Imagen</option>
                            <option value="video">Video</option>
                            <option value="pdf">PDF</option>
                            <option value="model3d">Modelo 3D (.glb)</option>
                            <option value="embed">Embebido web</option>
                            <option value="none">Sin archivo</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={galleryFilterValue}
                            onChange={(e) => setGalleryFilterValue(e.target.value)}
                            placeholder="Escribe un tag..."
                            className="w-full h-8 px-2.5 rounded-xl bg-background border border-border text-[12px] outline-none focus:border-primary"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {galleryFilterValue.trim() && (
                    <button
                      type="button"
                      onClick={() => setGalleryFilterValue('')}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25"
                    >
                      <span>
                        {galleryFilterField === 'label'
                          ? 'Etiqueta'
                          : galleryFilterField === 'status'
                            ? 'Estado'
                            : galleryFilterField === 'priority'
                              ? 'Prioridad'
                              : galleryFilterField === 'media'
                                ? 'Archivo'
                                : 'Tag'}{' '}
                        {galleryFilterOp === 'is' ? 'es' : 'no es'} "
                        {galleryFilterField === 'status'
                          ? getStatusLabel(galleryFilterValue as NodeStatus)
                          : galleryFilterField === 'priority'
                            ? getPriorityLabel(galleryFilterValue as NodePriority)
                            : galleryFilterValue}
                        "
                      </span>
                      <Icon name="close" className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Right: Search + View Settings */}
                <div className="flex items-center gap-2">
                  {gallerySearchOpen ? (
                    <div className="relative w-44 sm:w-56">
                      <Icon
                        name="search"
                        className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2"
                      />
                      <input
                        type="search"
                        value={gallerySearch}
                        onChange={(e) => setGallerySearch(e.target.value)}
                        placeholder="Buscar en galería..."
                        autoFocus
                        className="w-full h-8 pl-8 pr-2.5 rounded-full bg-white border border-border text-[12px] outline-none focus:border-primary"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setGallerySearchOpen(true)}
                      className="w-8 h-8 rounded-full bg-white border border-border flex items-center justify-center hover:bg-muted text-foreground"
                      title="Buscar en galería"
                    >
                      <Icon name="search" className="w-4 h-4" />
                    </button>
                  )}

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setGallerySettingsOpen((v) => !v);
                        setGalleryFilterOpen(false);
                      }}
                      className={`h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        gallerySettingsOpen
                          ? 'bg-primary/12 border-primary text-primary'
                          : 'bg-white border-border text-foreground hover:bg-muted'
                      }`}
                    >
                      <Icon name="tune" className="w-3.5 h-3.5" />
                      <span>Ajustes de vista</span>
                    </button>
                    {gallerySettingsOpen && (
                      <div className="absolute right-0 top-10 z-50 w-64 rounded-2xl bg-white border border-border shadow-2xl p-3 space-y-2.5 text-[12px]">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Ajustes de vista
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Tamaño de tarjeta</span>
                          <select
                            value={galleryCardSize}
                            onChange={(e) =>
                              setGalleryCardSize(e.target.value as 'small' | 'medium' | 'large')
                            }
                            className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold"
                          >
                            <option value="small">Pequeño</option>
                            <option value="medium">Mediano</option>
                            <option value="large">Grande</option>
                          </select>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Ordenar</span>
                          <select
                            value={sortKey}
                            onChange={(e) =>
                              setSortKey(
                                e.target.value as 'manual' | 'title' | 'status' | 'priority' | 'dueDate'
                              )
                            }
                            className="h-7 px-2 rounded-lg bg-background border border-border text-[11px] font-semibold"
                          >
                            <option value="manual">Manual</option>
                            <option value="dueDate">Vencimiento</option>
                            <option value="title">Título</option>
                            <option value="priority">Prioridad</option>
                          </select>
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span className="text-muted-foreground">Ajustar imagen (cubrir)</span>
                          <input
                            type="checkbox"
                            checked={galleryFitCover}
                            onChange={(e) => setGalleryFitCover(e.target.checked)}
                            className="rounded border-border text-primary"
                          />
                        </label>
                        <label className="flex items-center justify-between cursor-pointer pt-1 border-t border-border/60">
                          <span className="text-muted-foreground">Mostrar propiedades</span>
                          <input
                            type="checkbox"
                            checked={galleryShowProps}
                            onChange={(e) => setGalleryShowProps(e.target.checked)}
                            className="rounded border-border text-primary"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Gallery Cards Grid */}
              <div className="flex-1 overflow-y-auto p-4 md:p-6">
                {galleryNodes.length === 0 ? (
                  <div className="max-w-md mx-auto mt-12 rounded-2xl border border-dashed border-border bg-white/70 p-8 text-center space-y-2">
                    <p className="font-bold text-foreground">No hay tarjetas coincidentes</p>
                    <p className="text-[12px] text-muted-foreground">
                      Prueba limpiar el filtro o la búsqueda de la Galería.
                    </p>
                  </div>
                ) : (
                  <div className={`max-w-7xl mx-auto grid ${gridColsCls} gap-4`}>
                    {galleryNodes.map((n) => {
                      const lbl = getLabelDef(n.label);
                      const parentEdge = edges.find((ed) => ed.target === n.id);
                      const parentNode = parentEdge
                        ? nodes.find((p) => p.id === parentEdge.source)
                        : null;
                      const media =
                        n.media ?? (n.imageUrl ? { kind: 'image' as const, url: n.imageUrl } : undefined);
                      const tint =
                        n.color && n.color !== '#f4e8d0' ? n.color : lbl.color;

                      return (
                        <div
                          key={n.id}
                          data-comment-card-id={n.id}
                          onClick={() => {
                            setSelectedId(n.id);
                            setViewAndNotify('mindmap');
                            setInspectorOpen(true);
                          }}
                          className={`rounded-2xl bg-white/95 border p-3 shadow-sm hover:shadow-md hover:border-primary/50 transition-all cursor-pointer flex flex-col gap-3 ${
                            highlightedCardId === n.id
                              ? 'border-[#ee7c2b] ring-2 ring-[#ee7c2b]'
                              : 'border-border/80'
                          }`}
                        >
                          {/* Top Preview Box */}
                          <div
                            style={{
                              background: `linear-gradient(135deg, ${tint}14, ${tint}06)`,
                            }}
                            className={`${previewHeightCls} rounded-xl border border-border/60 overflow-hidden flex flex-col justify-between p-3`}
                          >
                            {media && media.kind === 'image' ? (
                              <img
                                src={media.url}
                                alt={n.title}
                                className={`w-full h-full rounded-lg ${
                                  galleryFitCover ? 'object-cover' : 'object-contain'
                                }`}
                              />
                            ) : media && media.kind === 'video' ? (
                              <video
                                src={media.url}
                                controls
                                onClick={(e) => e.stopPropagation()}
                                className="w-full h-full rounded-lg bg-black object-cover"
                              />
                            ) : media && media.kind === 'pdf' ? (
                              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-primary">
                                <Icon name="picture_as_pdf" className="w-8 h-8" />
                                <span className="text-[11px] font-bold truncate max-w-full px-2">
                                  {media.name || 'Documento PDF'}
                                </span>
                              </div>
                            ) : media && media.kind === 'model3d' ? (
                              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-primary">
                                <Icon name="view_in_ar" className="w-8 h-8" />
                                <span className="text-[11px] font-bold truncate max-w-full px-2">
                                  {media.name || 'Modelo 3D (.glb)'}
                                </span>
                              </div>
                            ) : media && media.kind === 'embed' ? (
                              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-primary">
                                <Icon name="language" className="w-8 h-8" />
                                <span className="text-[11px] font-medium underline truncate max-w-full px-2">
                                  {media.url}
                                </span>
                              </div>
                            ) : (
                              <p className="text-[12px] text-muted-foreground leading-relaxed line-clamp-5">
                                {n.notes || n.title}
                              </p>
                            )}
                          </div>

                          {/* Card Footer Metadata */}
                          <div className="space-y-1.5 px-0.5">
                            {parentNode && (
                              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                                ↳ {parentNode.title}
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-bold text-[14px] text-foreground truncate">
                                {!n.hideIcon && n.cardIcon ? `${n.cardIcon} ` : ''}
                                {n.title}
                              </h3>
                              {onOpenCardComments && (
                                <CardCommentBadge
                                  cardId={n.id}
                                  cardTitle={n.title}
                                  comments={comments}
                                  onOpenCardComments={onOpenCardComments}
                                  compact
                                />
                              )}
                            </div>
                            {galleryShowProps && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <span
                                  style={{ backgroundColor: lbl.color }}
                                  className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white"
                                >
                                  {lbl.name}
                                </span>
                                {n.dueDate && (
                                  <span className="px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-700 text-[10px] font-semibold">
                                    📅 {n.dueDate}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-semibold">
                                  {getStatusLabel(n.status)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {view === 'deck' && (
          <div className="w-full h-full overflow-auto bg-[rgba(250,244,235,0.88)] canvas-grid-dots p-4 md:p-6 space-y-4">
            {/* Deck Toolbar / Layout Manager (Picture 51) */}
            {deckEditMode ? (
              <div className="relative z-30 border-2 border-dashed border-primary/25 rounded-2xl px-4 py-2.5 bg-white/65 backdrop-blur-md flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setDeckAddOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-border text-[12px] font-semibold text-foreground hover:border-primary hover:text-primary shadow-sm transition-colors"
                    >
                      <Icon name="add" className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>

                    {deckAddOpen && (
                      <div className="absolute left-0 top-10 z-50 w-52 rounded-2xl bg-white border border-border shadow-2xl p-1.5 space-y-0.5 text-[12px]">
                        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Agregar vista al Deck
                        </div>
                        {DECK_VIEW_OPTIONS.map((opt) => {
                          const countInDeck = deckPanels.filter((p) => p.view === opt.id).length;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setDeckPanels((prev) => [
                                  ...prev,
                                  {
                                    id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                    view: opt.id,
                                    width: 380,
                                    height: 480,
                                  },
                                ]);
                                setDeckAddOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-primary/10 text-foreground transition-colors"
                            >
                              <span className="flex items-center gap-2">
                                <Icon name={opt.icon} className="w-4 h-4 text-muted-foreground" />
                                <span className="font-medium">{opt.label}</span>
                              </span>
                              {countInDeck > 0 && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-primary/15 text-primary">
                                  {countInDeck}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setDeckPanels(DEFAULT_DECK_PANELS);
                      setDeckAddOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-border text-[12px] font-semibold text-foreground hover:bg-muted shadow-sm transition-colors"
                  >
                    <Icon name="refresh" className="w-3.5 h-3.5" />
                    <span>Restablecer</span>
                  </button>

                  <span className="hidden sm:inline-block text-[11px] text-muted-foreground pl-1">
                    Arrastra cabeceras para reordenar · Arrastra la esquina para redimensionar
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDeckEditMode(false);
                    setDeckAddOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary text-[#29170a] text-[12px] font-semibold shadow-sm hover:opacity-90 transition-opacity"
                >
                  <Icon name="check" className="w-3.5 h-3.5" />
                  <span>Listo</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <Icon name="dashboard" className="w-4 h-4 text-primary" />
                  <span className="text-[13px] font-bold text-foreground">Deck</span>
                  <span className="text-[11px] text-muted-foreground">
                    ({deckPanels.length} {deckPanels.length === 1 ? 'vista' : 'vistas'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeckEditMode(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-border text-[12px] font-semibold text-foreground hover:border-primary hover:text-primary shadow-sm transition-colors"
                >
                  <Icon name="tune" className="w-3.5 h-3.5" />
                  <span>Personalizar Deck</span>
                </button>
              </div>
            )}

            {/* Combined Panels Area */}
            {deckPanels.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-border bg-white/70 p-10 text-center space-y-3">
                <p className="text-[14px] font-semibold text-foreground">Todavía no hay vistas en tu Deck</p>
                <p className="text-[12px] text-muted-foreground">
                  Haz clic en Agregar para combinar Mapa, Documento, Tablero, Tabla, Gantt, Calendario, Galería o Presentación.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-start gap-4">
                {deckPanels.map((panel, idx) => {
                  const opt = DECK_VIEW_OPTIONS.find((o) => o.id === panel.view) ?? DECK_VIEW_OPTIONS[0];
                  return (
                    <div
                      key={panel.id}
                      onDragOver={(e) => {
                        if (deckDragId && deckDragId !== panel.id) {
                          e.preventDefault();
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (!deckDragId || deckDragId === panel.id) return;
                        setDeckPanels((prev) => {
                          const fromIdx = prev.findIndex((p) => p.id === deckDragId);
                          const toIdx = prev.findIndex((p) => p.id === panel.id);
                          if (fromIdx === -1 || toIdx === -1) return prev;
                          const next = [...prev];
                          const [moved] = next.splice(fromIdx, 1);
                          next.splice(toIdx, 0, moved);
                          return next;
                        });
                        setDeckDragId(null);
                      }}
                      style={{
                        width: `${panel.width}px`,
                        height: `${panel.height}px`,
                        maxWidth: '100%',
                      }}
                      className={`relative flex flex-col rounded-2xl bg-white/95 backdrop-blur-md shadow-sm overflow-hidden transition-shadow ${
                        deckEditMode
                          ? 'border-2 border-primary/25 ring-2 ring-primary/10'
                          : 'border border-border'
                      } ${deckDragId === panel.id ? 'opacity-60' : ''}`}
                    >
                      {/* Panel Header (Draggable to reorder) */}
                      <div
                        draggable
                        onDragStart={() => setDeckDragId(panel.id)}
                        onDragEnd={() => setDeckDragId(null)}
                        className="px-3 py-2 border-b border-border/70 bg-[#faf4eb]/85 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing shrink-0"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Icon name={opt.icon} className="w-4 h-4 text-primary shrink-0" />
                          <span className="text-[12px] font-semibold text-foreground truncate">
                            {opt.label}
                          </span>
                        </div>

                        {deckEditMode && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              title="Mover a la izquierda"
                              onClick={() => {
                                if (idx === 0) return;
                                setDeckPanels((prev) => {
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                });
                              }}
                              className="p-1 rounded-lg hover:bg-black/5 text-muted-foreground disabled:opacity-30"
                            >
                              <Icon name="chevron_left" className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === deckPanels.length - 1}
                              title="Mover a la derecha"
                              onClick={() => {
                                if (idx === deckPanels.length - 1) return;
                                setDeckPanels((prev) => {
                                  const next = [...prev];
                                  [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                  return next;
                                });
                              }}
                              className="p-1 rounded-lg hover:bg-black/5 text-muted-foreground disabled:opacity-30"
                            >
                              <Icon name="chevron_right" className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Quitar vista del Deck"
                              onClick={() =>
                                setDeckPanels((prev) => prev.filter((p) => p.id !== panel.id))
                              }
                              className="p-1 rounded-full bg-white border border-border hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-muted-foreground transition-colors"
                            >
                              <Icon name="close" className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Embedded Live View */}
                      <div className="relative flex-1 min-h-0 overflow-hidden">
                        <InteractiveWorkspace
                          embeddedView={panel.view}
                          nodes={nodes}
                          edges={edges}
                          strokes={strokes}
                          onChange={(nextNodes, nextEdges, nextStrokes) =>
                            onChange(nextNodes, nextEdges, nextStrokes, view)
                          }
                          cardLabels={labels}
                          onCardLabelsChange={setLabels}
                          compactTopPadding
                          includeAllLenses={false}
                          toolbarPosition="bottom"
                          onSaveToPocket={onSaveToPocket}
                          otherWeaves={otherWeaves}
                          onStitchToWeave={onStitchToWeave}
                        />
                      </div>

                      {/* Bottom-Right Resize Handle */}
                      {deckEditMode && (
                        <button
                          type="button"
                          title="Arrastra para redimensionar el panel"
                          aria-label="Redimensionar panel"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDeckResizing({
                              id: panel.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              startW: panel.width,
                              startH: panel.height,
                            });
                          }}
                          className="absolute bottom-2 right-2 z-30 w-7 h-7 rounded-full bg-white/95 border border-border shadow-md flex items-center justify-center cursor-nwse-resize text-muted-foreground hover:text-primary hover:border-primary transition-colors"
                        >
                          <Icon name="code" className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {view === 'slide' && (
          <div className="w-full h-full overflow-auto px-4 py-8 bg-[rgba(250,244,235,0.85)] flex flex-col items-center justify-center">
            {nodes.length > 0 && (
              <div className="w-full max-w-2xl ws-card p-8 md:p-10 space-y-5">
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>
                    Diapositiva {Math.min(slideIdx, nodes.length - 1) + 1} de {nodes.length}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary font-semibold">
                    {getStatusLabel(nodes[Math.min(slideIdx, nodes.length - 1)].status)}
                  </span>
                </div>
                <h2 className="text-2xl md:text-3xl font-bold text-foreground">
                  {nodes[Math.min(slideIdx, nodes.length - 1)].title}
                </h2>
                <p className="text-[15px] leading-relaxed text-muted-foreground">
                  {nodes[Math.min(slideIdx, nodes.length - 1)].notes}
                </p>
                <div className="pt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                    className="px-4 py-1.5 rounded-full bg-muted text-foreground text-[13px] font-semibold hover:bg-accent"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((i) => Math.min(nodes.length - 1, i + 1))}
                    className="px-4 py-1.5 rounded-full bg-primary text-white text-[13px] font-semibold hover:opacity-90"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

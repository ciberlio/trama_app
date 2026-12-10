import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { ConnectorEditorPopover } from '../connectors/ConnectorEditorPopover';
import { ConnectorSvgLayer, type RenderableConnector } from '../connectors/ConnectorSvgLayer';
import { CommentPinLayer, type PendingCommentPin } from '../comments/CommentPinLayer';
import { CommentsDrawer } from '../comments/CommentsDrawer';
import {
  DEFAULT_CARD_LABELS,
  DEFAULT_DECK_PANELS,
  formatRelativeTime,
  type CardLabelDef,
  type DeckPanelItem,
  type WeaveFolder,
  type WeaveProject,
  type WeaveSpace,
} from '../../data/store';
import { useCanvasViewport } from '../../hooks/useCanvasViewport';
import { useOutsideMenuDismiss, useWorkspaceShortcuts } from '../../hooks/useWorkspaceShortcuts';
import { t } from '../../i18n/es';
import { tp } from '../../i18n/projectsUiEs';
import type {
  CommentAnchorTarget,
  ConnectorStyle,
  EntramadoConnection,
  EntramadoPortal,
  EntramadoPortalMode,
  EntramadoPosition,
  EntramadoState,
} from '../../types/lienzo';
import {
  addReplyInList,
  computeCenterViewportForPoint,
  countOpenComments,
  createWorkspaceComment,
  editCommentInList,
  removeCommentInList,
  removeReplyInList,
  resolveCommentPins,
  toggleResolveCommentInList,
  type CommentAnchorRect,
  type ResolvedCommentPin,
} from '../../utils/commentsOps';
import {
  computeDefaultEntramadoPositions,
  computeEntramadoFreeOrigin,
  ENTRAMADO_FRAME_PAD_BOTTOM,
  ENTRAMADO_FRAME_PAD_TOP,
  ENTRAMADO_FRAME_PAD_X,
  ENTRAMADO_NODE_H,
  ENTRAMADO_NODE_W,
  ENTRAMADO_UNFILED_KEY,
} from '../../utils/entramadoLayout';
import { newId } from '../../utils/ids';
import {
  getUnfiledFrameKey,
  matchesProjectFilter,
  PROJECT_FILTER_ALL,
  PROJECT_FILTER_UNASSIGNED,
  resolveHiloProjectId,
  type HubProjectFilter,
} from '../../utils/projectScope';
import { EntramadoPortalCard, PORTAL_MODE_OPTIONS } from './EntramadoPortalCard';

export interface EntramadoViewProps {
  weaves: WeaveSpace[];
  folders: WeaveFolder[];
  projects?: WeaveProject[];
  activeProjectId?: HubProjectFilter;
  cardLabels?: CardLabelDef[];
  deckPanels?: DeckPanelItem[];
  entramado: EntramadoState;
  onUpdateEntramado: (updater: (prev: EntramadoState) => EntramadoState) => void;
  onOpenHilo: (hiloId: string) => void;
  onRestoreHilo: (hiloId: string) => void;
  onNewHilo: () => void;
  focusFolderId?: string | null;
  focusNonce?: number;
  onOpenPatternsCatalog?: () => void;
  onSaveFolderAsPattern?: (folderId: string) => void;
}

const NODE_W = ENTRAMADO_NODE_W;
const NODE_H = ENTRAMADO_NODE_H;
const PORTAL_DEFAULT_W = 520;
const PORTAL_DEFAULT_H = 340;
const PORTAL_MIN_W = 340;
const PORTAL_MIN_H = 240;
const FRAME_PAD_X = ENTRAMADO_FRAME_PAD_X;
const FRAME_PAD_TOP = ENTRAMADO_FRAME_PAD_TOP;
const FRAME_PAD_BOTTOM = ENTRAMADO_FRAME_PAD_BOTTOM;
const UNFILED_KEY = ENTRAMADO_UNFILED_KEY;

export function EntramadoView({
  weaves,
  folders,
  projects = [],
  activeProjectId = PROJECT_FILTER_ALL,
  cardLabels = DEFAULT_CARD_LABELS,
  deckPanels = DEFAULT_DECK_PANELS,
  entramado,
  onUpdateEntramado,
  onOpenHilo,
  onRestoreHilo,
  onNewHilo,
  focusFolderId,
  focusNonce,
  onOpenPatternsCatalog,
  onSaveFolderAsPattern,
}: EntramadoViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedNonceRef = useRef<number>(0);
  const activeScopeKeyRef = useRef<HubProjectFilter>(activeProjectId);
  activeScopeKeyRef.current = activeProjectId;
  const prevScopeKeyRef = useRef<HubProjectFilter>(activeProjectId);

  const foldersById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const allActiveWeaves = useMemo(() => weaves.filter((w) => !w.trashed), [weaves]);
  const activeWeaves = useMemo(
    () =>
      activeProjectId === PROJECT_FILTER_ALL
        ? allActiveWeaves
        : allActiveWeaves.filter((w) =>
            matchesProjectFilter(resolveHiloProjectId(w, foldersById), activeProjectId)
          ),
    [allActiveWeaves, foldersById, activeProjectId]
  );
  const visibleWeaveIdSet = useMemo(() => new Set(activeWeaves.map((w) => w.id)), [activeWeaves]);
  const visibleFolders = useMemo(
    () =>
      activeProjectId === PROJECT_FILTER_ALL
        ? folders
        : folders.filter((f) => matchesProjectFilter(f.projectId ?? null, activeProjectId)),
    [folders, activeProjectId]
  );
  const weaveById = useMemo(() => {
    const map = new Map<string, WeaveSpace>();
    for (const w of weaves) map.set(w.id, w);
    return map;
  }, [weaves]);

  const trashedById = useMemo(() => {
    const map = new Map<string, WeaveSpace>();
    for (const w of weaves) {
      if (w.trashed) map.set(w.id, w);
    }
    return map;
  }, [weaves]);

  const allPortals = entramado.portals ?? [];
  const portals = useMemo(
    () =>
      activeProjectId === PROJECT_FILTER_ALL
        ? allPortals
        : allPortals.filter((p) => visibleWeaveIdSet.has(p.hiloId)),
    [allPortals, activeProjectId, visibleWeaveIdSet]
  );
  const allComments = entramado.comments ?? [];

  const initialScopedViewport =
    activeProjectId !== PROJECT_FILTER_ALL && entramado.projectViewports?.[activeProjectId]
      ? entramado.projectViewports[activeProjectId]
      : entramado.viewport;

  const {
    viewport,
    isPanning,
    handleBackgroundPointerDown,
    handleBackgroundPointerMove,
    handleBackgroundPointerUp,
    handleNativeWheel,
    zoomBy,
    resetViewport,
    fitToBounds,
    setViewportCommitted,
  } = useCanvasViewport({
    initialViewport: initialScopedViewport,
    onCommit: (nextVp) => {
      const scopeKey = activeScopeKeyRef.current;
      onUpdateEntramado((prev) =>
        scopeKey === PROJECT_FILTER_ALL
          ? { ...prev, viewport: nextVp }
          : {
              ...prev,
              projectViewports: {
                ...(prev.projectViewports ?? {}),
                [scopeKey]: nextVp,
              },
            }
      );
    },
  });

  // C10: Listener nativo de rueda con { passive: false } para evitar scroll simultáneo de la ventana
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      handleNativeWheel(e, el);
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [handleNativeWheel, activeWeaves.length]);

  // O4-C1.2: Calcular defaultPositions SIEMPRE sobre el espacio mundial global para cero colisiones entre Proyectos
  const defaultPositions = useMemo(
    () => computeDefaultEntramadoPositions(allActiveWeaves, folders),
    [allActiveWeaves, folders]
  );

  // Estado transitorio de arrastre de nodo Hilo (commit solo en pointerUp)
  const [dragging, setDragging] = useState<{
    hiloId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    dx: number;
    dy: number;
  } | null>(null);

  // C11 + U-4: Estado transitorio de arrastre de cuadro de Carpeta en bloque (Hilos + Portales + marco)
  const [draggingFolder, setDraggingFolder] = useState<{
    folderId: string;
    hiloIds: string[];
    portalIds: string[];
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origPositions: Record<string, EntramadoPosition>;
    origPortalPositions: Record<string, EntramadoPosition>;
    origCustomFrame?: { x: number; y: number; width: number; height: number };
    dx: number;
    dy: number;
  } | null>(null);

  // U-4: Estado transitorio de redimensión del marco punteado de Carpeta (commit solo en pointerUp)
  const [resizingFolder, setResizingFolder] = useState<{
    folderId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origRect: { x: number; y: number; width: number; height: number };
    minRight: number;
    minBottom: number;
    dw: number;
    dh: number;
  } | null>(null);

  // C12: Estados transitorios de Portales (mover y escalar con commit solo en pointerUp)
  const [draggingPortal, setDraggingPortal] = useState<{
    portalId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    dx: number;
    dy: number;
  } | null>(null);

  const [resizingPortal, setResizingPortal] = useState<{
    portalId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
    dw: number;
    dh: number;
  } | null>(null);

  const [selectedPortalId, setSelectedPortalId] = useState<string | null>(null);
  const [insertPortalOpen, setInsertPortalOpen] = useState(false);
  const [insertPortalHiloId, setInsertPortalHiloId] = useState<string>('');
  const [insertPortalMode, setInsertPortalMode] = useState<EntramadoPortalMode>('lienzo');

  // Modo "Conectar Hilos / Portales" y selección de línea conectora (R2)
  const [connectMode, setConnectMode] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [pendingEdge, setPendingEdge] = useState<{ fromId: string; toId: string } | null>(null);
  const [edgeLabelInput, setEdgeLabelInput] = useState('');
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [connectionPopupPos, setConnectionPopupPos] = useState<{ x: number; y: number } | null>(
    null
  );

  // Etapa 6c: Comentarios con pines en Entramado (capa de anotación, solo visualización interna)
  const [commentsDrawerOpen, setCommentsDrawerOpen] = useState(false);
  const [commentMode, setCommentMode] = useState(false);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [pendingCommentPin, setPendingCommentPin] = useState<PendingCommentPin | null>(null);

  const resolvedPositions = useMemo(() => {
    const map: Record<string, EntramadoPosition> = {};
    const folderDragSet = draggingFolder ? new Set(draggingFolder.hiloIds) : null;
    for (const w of activeWeaves) {
      const base = entramado.positions[w.id] ?? defaultPositions[w.id] ?? { x: 80, y: 90 };
      if (dragging && dragging.hiloId === w.id) {
        map[w.id] = {
          x: Math.round(base.x + dragging.dx),
          y: Math.round(base.y + dragging.dy),
        };
      } else if (draggingFolder && folderDragSet?.has(w.id)) {
        const orig = draggingFolder.origPositions[w.id] ?? base;
        map[w.id] = {
          x: Math.round(orig.x + draggingFolder.dx),
          y: Math.round(orig.y + draggingFolder.dy),
        };
      } else {
        map[w.id] = base;
      }
    }
    return map;
  }, [activeWeaves, entramado.positions, defaultPositions, dragging, draggingFolder]);

  const resolvedPortals = useMemo<EntramadoPortal[]>(() => {
    const folderPortalSet = draggingFolder ? new Set(draggingFolder.portalIds) : null;
    return portals.map((p) => {
      if (draggingPortal && draggingPortal.portalId === p.id) {
        return {
          ...p,
          x: Math.round(draggingPortal.origX + draggingPortal.dx),
          y: Math.round(draggingPortal.origY + draggingPortal.dy),
        };
      }
      if (draggingFolder && folderPortalSet?.has(p.id)) {
        const orig = draggingFolder.origPortalPositions[p.id] ?? { x: p.x, y: p.y };
        return {
          ...p,
          x: Math.round(orig.x + draggingFolder.dx),
          y: Math.round(orig.y + draggingFolder.dy),
        };
      }
      if (resizingPortal && resizingPortal.portalId === p.id) {
        return {
          ...p,
          width: Math.max(PORTAL_MIN_W, Math.round(resizingPortal.origW + resizingPortal.dw)),
          height: Math.max(PORTAL_MIN_H, Math.round(resizingPortal.origH + resizingPortal.dh)),
        };
      }
      return p;
    });
  }, [portals, draggingPortal, draggingFolder, resizingPortal]);

  // Marcos dinámicos por carpeta (U-4 + O4-C1.3: particiona sin carpeta por Proyecto efectivo)
  const folderFrames = useMemo(() => {
    const groups = new Map<
      string,
      { id: string; name: string; color: string; items: WeaveSpace[]; projectTag?: string }
    >();

    for (const folder of visibleFolders) {
      const items = activeWeaves.filter((w) => w.folderId === folder.id);
      if (items.length > 0) {
        const proj = folder.projectId ? projectsById.get(folder.projectId) : undefined;
        groups.set(folder.id, {
          id: folder.id,
          name: folder.name,
          color: folder.color,
          items,
          ...(activeProjectId === PROJECT_FILTER_ALL && proj ? { projectTag: proj.name } : {}),
        });
      }
    }

    const unfiled = activeWeaves.filter(
      (w) => !w.folderId || !foldersById.has(w.folderId)
    );
    const unfiledByProj = new Map<string, WeaveSpace[]>();
    for (const w of unfiled) {
      const key = getUnfiledFrameKey(w.projectId ?? null);
      const list = unfiledByProj.get(key) ?? [];
      list.push(w);
      unfiledByProj.set(key, list);
    }
    for (const [key, items] of unfiledByProj.entries()) {
      if (items.length === 0) continue;
      const projId = items[0].projectId ?? null;
      const proj = projId ? projectsById.get(projId) : undefined;
      groups.set(key, {
        id: key,
        name: proj ? tp('proj.entramado.directFrame', { project: proj.name }) : t('entramado.unfiled'),
        color: proj ? proj.color : '#8f7868',
        items,
      });
    }

    return Array.from(groups.values()).map((grp) => {
      const hiloIdSet = new Set(grp.items.map((w) => w.id));
      const groupPortals = resolvedPortals.filter((p) => hiloIdSet.has(p.hiloId));

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const w of grp.items) {
        const pos = resolvedPositions[w.id];
        if (!pos) continue;
        if (pos.x < minX) minX = pos.x;
        if (pos.y < minY) minY = pos.y;
        if (pos.x + NODE_W > maxX) maxX = pos.x + NODE_W;
        if (pos.y + NODE_H > maxY) maxY = pos.y + NODE_H;
      }
      for (const p of groupPortals) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x + p.width > maxX) maxX = p.x + p.width;
        if (p.y + p.height > maxY) maxY = p.y + p.height;
      }

      const natX = minX - FRAME_PAD_X;
      const natY = minY - FRAME_PAD_TOP;
      const natRight = maxX + FRAME_PAD_X;
      const natBottom = maxY + FRAME_PAD_BOTTOM;

      const rawSaved = entramado.folderFrames?.[grp.id];
      const saved =
        rawSaved && draggingFolder?.folderId === grp.id
          ? {
              ...rawSaved,
              x: Math.round(rawSaved.x + draggingFolder.dx),
              y: Math.round(rawSaved.y + draggingFolder.dy),
            }
          : rawSaved;

      const x = saved ? Math.min(saved.x, natX) : natX;
      const y = saved ? Math.min(saved.y, natY) : natY;
      let right = saved ? Math.max(saved.x + saved.width, natRight) : natRight;
      let bottom = saved ? Math.max(saved.y + saved.height, natBottom) : natBottom;

      if (resizingFolder && resizingFolder.folderId === grp.id) {
        right = Math.max(
          natRight,
          Math.round(resizingFolder.origRect.x + resizingFolder.origRect.width + resizingFolder.dw)
        );
        bottom = Math.max(
          natBottom,
          Math.round(resizingFolder.origRect.y + resizingFolder.origRect.height + resizingFolder.dh)
        );
      }

      return {
        ...grp,
        portals: groupPortals,
        x,
        y,
        width: right - x,
        height: bottom - y,
        minRight: natRight,
        minBottom: natBottom,
      };
    });
  }, [
    activeWeaves,
    visibleFolders,
    foldersById,
    projectsById,
    activeProjectId,
    resolvedPositions,
    resolvedPortals,
    entramado.folderFrames,
    draggingFolder,
    resizingFolder,
  ]);

  // Mapa unificado de rectángulos conectables (Hilos activos + Portales)
  const connectableRects = useMemo(() => {
    const map = new Map<string, { x: number; y: number; width: number; height: number; title: string }>();
    for (const w of activeWeaves) {
      const pos = resolvedPositions[w.id];
      if (!pos) continue;
      map.set(w.id, { x: pos.x, y: pos.y, width: NODE_W, height: NODE_H, title: w.title });
    }
    for (const p of resolvedPortals) {
      const targetHilo = weaveById.get(p.hiloId);
      map.set(p.id, {
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        title: `Portal: ${targetHilo?.title ?? 'Hilo'}`,
      });
    }
    return map;
  }, [activeWeaves, resolvedPositions, resolvedPortals, weaveById]);

  const commentAnchorRects = useMemo(() => {
    const map = new Map<string, CommentAnchorRect>();
    for (const [id, rect] of connectableRects.entries()) {
      map.set(id, { ...rect, label: rect.title });
    }
    for (const frame of folderFrames) {
      map.set(frame.id, {
        x: frame.x,
        y: frame.y,
        width: frame.width,
        height: frame.height,
        label: frame.name,
      });
    }
    return map;
  }, [connectableRects, folderFrames]);

  const comments = useMemo(() => {
    if (activeProjectId === PROJECT_FILTER_ALL) return allComments;
    return allComments.filter((cmt) => {
      if (cmt.anchor) {
        return commentAnchorRects.has(cmt.anchor.targetId);
      }
      if (activeProjectId === PROJECT_FILTER_UNASSIGNED) {
        return !cmt.projectId || cmt.projectId === PROJECT_FILTER_UNASSIGNED;
      }
      return cmt.projectId === activeProjectId;
    });
  }, [allComments, activeProjectId, commentAnchorRects]);

  const resolvedCommentPins = useMemo(
    () => resolveCommentPins(comments, commentAnchorRects),
    [comments, commentAnchorRects]
  );

  const openCommentsCount = useMemo(() => countOpenComments(comments), [comments]);

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return getViewportWorldCenter();
    return {
      x: Math.round((clientX - rect.left - viewport.x) / viewport.zoom),
      y: Math.round((clientY - rect.top - viewport.y) / viewport.zoom),
    };
  };

  const openPendingPinOnTarget = (
    e: React.PointerEvent<HTMLDivElement>,
    kind: CommentAnchorTarget['kind'],
    targetId: string,
    targetRect: { x: number; y: number; width: number; height: number },
    targetLabel: string
  ) => {
    const world = clientToWorld(e.clientX, e.clientY);
    const offsetX = Math.max(10, Math.min(targetRect.width - 10, world.x - targetRect.x));
    const offsetY = Math.max(10, Math.min(targetRect.height - 10, world.y - targetRect.y));
    setActiveCommentId(null);
    setPendingCommentPin({
      x: Math.round(targetRect.x + offsetX),
      y: Math.round(targetRect.y + offsetY),
      anchor: { kind, targetId, offsetX, offsetY },
      targetLabel,
    });
  };

  const handleCreateComment = (text: string, pin?: PendingCommentPin | null) => {
    const center = getViewportWorldCenter();
    const baseComment = createWorkspaceComment({
      x: pin ? pin.x : center.x,
      y: pin ? pin.y : center.y,
      text,
      anchor: pin?.anchor,
    });
    const nextComment =
      !pin?.anchor && activeProjectId !== PROJECT_FILTER_ALL
        ? { ...baseComment, projectId: activeProjectId }
        : baseComment;
    onUpdateEntramado((prev) => ({
      ...prev,
      comments: [...(prev.comments ?? []), nextComment],
    }));
    setActiveCommentId(nextComment.id);
    setPendingCommentPin(null);
    setCommentMode(false);
  };

  const handleEditComment = (id: string, text: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      comments: editCommentInList(prev.comments ?? [], id, text),
    }));
  };

  const handleToggleResolveComment = (id: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      comments: toggleResolveCommentInList(prev.comments ?? [], id),
    }));
  };

  const handleDeleteComment = (id: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      comments: removeCommentInList(prev.comments ?? [], id),
    }));
    setActiveCommentId((prev) => (prev === id ? null : prev));
  };

  const handleAddCommentReply = (commentId: string, text: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      comments: addReplyInList(prev.comments ?? [], commentId, text),
    }));
  };

  const handleDeleteCommentReply = (commentId: string, replyId: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      comments: removeReplyInList(prev.comments ?? [], commentId, replyId),
    }));
  };

  const handleFocusCommentPin = (pin: ResolvedCommentPin) => {
    setActiveCommentId(pin.comment.id);
    setPendingCommentPin(null);
    const rect = containerRef.current?.getBoundingClientRect();
    const w = rect?.width || 960;
    const h = rect?.height || 540;
    setViewportCommitted(computeCenterViewportForPoint(pin.x, pin.y, w, h, viewport.zoom));
  };

  const activeConnections = useMemo(
    () =>
      entramado.connections.filter(
        (c) => connectableRects.has(c.fromHiloId) && connectableRects.has(c.toHiloId)
      ),
    [entramado.connections, connectableRects]
  );

  // O4-M2.3: filtrar banner de papelera al ámbito activo
  const trashedReferencedHilos = useMemo(() => {
    const ids = new Set<string>();
    const matchesScope = (hilo: WeaveSpace) =>
      activeProjectId === PROJECT_FILTER_ALL ||
      matchesProjectFilter(resolveHiloProjectId(hilo, foldersById), activeProjectId);
    for (const c of entramado.connections) {
      const fromTrashed = trashedById.get(c.fromHiloId);
      const toTrashed = trashedById.get(c.toHiloId);
      if (fromTrashed && (matchesScope(fromTrashed) || visibleWeaveIdSet.has(c.toHiloId))) {
        ids.add(fromTrashed.id);
      }
      if (toTrashed && (matchesScope(toTrashed) || visibleWeaveIdSet.has(c.fromHiloId))) {
        ids.add(toTrashed.id);
      }
    }
    for (const p of allPortals) {
      const trashed = trashedById.get(p.hiloId);
      if (trashed && matchesScope(trashed)) {
        ids.add(trashed.id);
      }
    }
    return Array.from(ids)
      .map((id) => trashedById.get(id))
      .filter((w): w is WeaveSpace => Boolean(w));
  }, [entramado.connections, allPortals, trashedById, activeProjectId, foldersById, visibleWeaveIdSet]);

  const handleFitView = (customPositions?: Record<string, EntramadoPosition>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const width = rect?.width || 960;
    const height = rect?.height || 540;
    const posSource = customPositions ?? resolvedPositions;
    const entries = Object.values(posSource);
    if (entries.length === 0 && resolvedPortals.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of entries) {
      if (p.x - FRAME_PAD_X < minX) minX = p.x - FRAME_PAD_X;
      if (p.y - FRAME_PAD_TOP < minY) minY = p.y - FRAME_PAD_TOP;
      if (p.x + NODE_W + FRAME_PAD_X > maxX) maxX = p.x + NODE_W + FRAME_PAD_X;
      if (p.y + NODE_H + FRAME_PAD_BOTTOM > maxY) maxY = p.y + NODE_H + FRAME_PAD_BOTTOM;
    }
    for (const portal of resolvedPortals) {
      if (portal.x < minX) minX = portal.x;
      if (portal.y < minY) minY = portal.y;
      if (portal.x + portal.width > maxX) maxX = portal.x + portal.width;
      if (portal.y + portal.height > maxY) maxY = portal.y + portal.height;
    }
    fitToBounds({ minX, minY, maxX, maxY }, width, height, 48);
  };

  // O4-C1.1: Auto-ordenar seguro por ámbito (merge no destructivo cuando hay Proyecto activo)
  const handleAutoOrganize = () => {
    if (activeProjectId === PROJECT_FILTER_ALL) {
      const nextPositions = computeDefaultEntramadoPositions(allActiveWeaves, folders);
      onUpdateEntramado((prev) => ({
        ...prev,
        positions: nextPositions,
        folderFrames: {},
      }));
      handleFitView(nextPositions);
      return;
    }

    const relativeLayout = computeDefaultEntramadoPositions(activeWeaves, visibleFolders);
    // Anclar al (minX, minY) actual del ámbito o a zona libre respecto a los Hilos fuera del ámbito
    const outsideWeaves = allActiveWeaves.filter((w) => !visibleWeaveIdSet.has(w.id));
    const outsideFolders = folders.filter(
      (f) => !matchesProjectFilter(f.projectId ?? null, activeProjectId)
    );
    let anchorX = Number.POSITIVE_INFINITY;
    let anchorY = Number.POSITIVE_INFINITY;
    for (const w of activeWeaves) {
      const explicit = entramado.positions[w.id];
      if (explicit) {
        anchorX = Math.min(anchorX, explicit.x);
        anchorY = Math.min(anchorY, explicit.y);
      }
    }
    if (!Number.isFinite(anchorX)) {
      const free = computeEntramadoFreeOrigin(
        outsideWeaves,
        outsideFolders,
        entramado,
        160,
        projects
      );
      anchorX = free.x;
      anchorY = free.y;
    }

    const offsetX = anchorX - 80;
    const offsetY = anchorY - 90;
    const scopedPositions: Record<string, EntramadoPosition> = {};
    for (const [id, pos] of Object.entries(relativeLayout)) {
      scopedPositions[id] = {
        x: Math.round(pos.x + offsetX),
        y: Math.round(pos.y + offsetY),
      };
    }

    const reorganizedFrameKeys = new Set<string>([
      ...visibleFolders.map((f) => f.id),
      getUnfiledFrameKey(
        activeProjectId === PROJECT_FILTER_UNASSIGNED ? null : activeProjectId
      ),
    ]);

    onUpdateEntramado((prev) => {
      const nextFrames = { ...(prev.folderFrames ?? {}) };
      for (const fk of reorganizedFrameKeys) {
        delete nextFrames[fk];
      }
      return {
        ...prev,
        positions: {
          ...prev.positions,
          ...scopedPositions,
        },
        folderFrames: nextFrames,
      };
    });
    handleFitView(scopedPositions);
  };

  // O4-M2.1 + O4-M2.2: Restaurar viewport del Proyecto al cambiar activeProjectId (cediendo prioridad a focusNonce)
  useEffect(() => {
    if (prevScopeKeyRef.current === activeProjectId) return;
    prevScopeKeyRef.current = activeProjectId;

    // Si hay un focusFolderId pendiente (p. ej. tras aplicar Patrón), ceder prioridad al efecto de focusNonce
    const hasPendingFocus = Boolean(
      focusFolderId && focusNonce && lastFocusedNonceRef.current !== focusNonce
    );
    if (hasPendingFocus) {
      resetViewport(viewport);
      return;
    }

    const saved =
      activeProjectId === PROJECT_FILTER_ALL
        ? entramado.viewport
        : entramado.projectViewports?.[activeProjectId];
    if (saved) {
      resetViewport(saved);
    } else if (activeWeaves.length > 0) {
      const rafId = window.requestAnimationFrame(() => {
        handleFitView();
      });
      return () => window.cancelAnimationFrame(rafId);
    } else {
      resetViewport({ x: 40, y: 40, zoom: 1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProjectId]);

  // A3: Auto-encuadre seguro tras carga Suspense al aplicar un Patrón (se dispara exactamente una vez por focusNonce)
  useEffect(() => {
    if (!focusFolderId || !focusNonce || lastFocusedNonceRef.current === focusNonce) return;
    const frame = folderFrames.find((f) => f.id === focusFolderId);
    if (!frame) return;

    lastFocusedNonceRef.current = focusNonce;
    const rafId = window.requestAnimationFrame(() => {
      const rect = containerRef.current?.getBoundingClientRect();
      const width = rect && rect.width > 0 ? rect.width : 960;
      const height = rect && rect.height > 0 ? rect.height : 540;
      fitToBounds(
        {
          minX: frame.x,
          minY: frame.y,
          maxX: frame.x + frame.width,
          maxY: frame.y + frame.height,
        },
        width,
        height,
        56
      );
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusFolderId, focusNonce, folderFrames, fitToBounds]);

  const getViewportWorldCenter = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    const w = rect?.width || 960;
    const h = rect?.height || 540;
    return {
      x: Math.round((w / 2 - viewport.x) / viewport.zoom),
      y: Math.round((h / 2 - viewport.y) / viewport.zoom),
    };
  };

  const handleInsertPortal = (
    hiloId: string,
    mode: EntramadoPortalMode = 'lienzo',
    preferredPos?: { x: number; y: number }
  ) => {
    const existingCount = portals.length;
    const center = preferredPos ?? getViewportWorldCenter();
    const offset = (existingCount % 5) * 28;
    const newPortal: EntramadoPortal = {
      id: newId('portal'),
      hiloId,
      mode,
      x: Math.round(
        preferredPos
          ? preferredPos.x + offset
          : center.x - PORTAL_DEFAULT_W / 2 + offset
      ),
      y: Math.round(
        preferredPos
          ? preferredPos.y + offset
          : center.y - PORTAL_DEFAULT_H / 2 + offset
      ),
      width: PORTAL_DEFAULT_W,
      height: PORTAL_DEFAULT_H,
    };

    onUpdateEntramado((prev) => ({
      ...prev,
      portals: [...(prev.portals ?? []), newPortal],
    }));
    setSelectedPortalId(newPortal.id);
    setInsertPortalOpen(false);
  };

  const handleChangePortalMode = (portalId: string, mode: EntramadoPortalMode) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      portals: (prev.portals ?? []).map((p) => (p.id === portalId ? { ...p, mode } : p)),
    }));
  };

  const handleRemovePortal = (portalId: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      portals: (prev.portals ?? []).filter((p) => p.id !== portalId),
      connections: prev.connections.filter(
        (c) => c.fromHiloId !== portalId && c.toHiloId !== portalId
      ),
    }));
    setSelectedPortalId((prev) => (prev === portalId ? null : prev));
  };

  const handleConnectClick = (targetId: string) => {
    if (!connectFromId) {
      setConnectFromId(targetId);
    } else if (connectFromId === targetId) {
      setConnectFromId(null);
    } else {
      setPendingEdge({ fromId: connectFromId, toId: targetId });
      setEdgeLabelInput('');
    }
  };

  // Arrastre de tarjeta de Hilo
  const handleNodePointerDown = (e: React.PointerEvent<HTMLDivElement>, hilo: WeaveSpace) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    setSelectedConnectionId(null);
    setConnectionPopupPos(null);
    setSelectedPortalId(null);

    if (commentMode) {
      const pos = resolvedPositions[hilo.id] ?? { x: 80, y: 90 };
      openPendingPinOnTarget(
        e,
        'hilo',
        hilo.id,
        { x: pos.x, y: pos.y, width: NODE_W, height: NODE_H },
        hilo.title
      );
      return;
    }

    if (connectMode) {
      handleConnectClick(hilo.id);
      return;
    }

    const pos = resolvedPositions[hilo.id] ?? { x: 80, y: 90 };
    setDragging({
      hiloId: hilo.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      dx: 0,
      dy: 0,
    });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
  };

  const handleNodePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragging.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = (e.clientX - dragging.startClientX) / viewport.zoom;
    const dy = (e.clientY - dragging.startClientY) / viewport.zoom;
    setDragging((cur) => (cur ? { ...cur, dx, dy } : null));
  };

  const handleNodePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragging.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const finalX = Math.round(dragging.origX + dragging.dx);
    const finalY = Math.round(dragging.origY + dragging.dy);
    const moved = Math.abs(dragging.dx) > 2 || Math.abs(dragging.dy) > 2;
    const targetId = dragging.hiloId;
    setDragging(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    if (moved) {
      onUpdateEntramado((prev) => ({
        ...prev,
        positions: {
          ...prev.positions,
          [targetId]: { x: finalX, y: finalY },
        },
      }));
    }
  };

  // C11: Arrastre de cuadro de Carpeta en bloque (desplaza todos sus Hilos sin cambiar folderId)
  const handleFolderPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    folderId: string,
    items: WeaveSpace[],
    folderPortals: EntramadoPortal[]
  ) => {
    e.stopPropagation();
    if (e.button !== 0 || connectMode) return;

    if (commentMode) {
      const frame = folderFrames.find((f) => f.id === folderId);
      if (frame) {
        openPendingPinOnTarget(
          e,
          'folder',
          frame.id,
          { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
          frame.name
        );
      }
      return;
    }

    setSelectedConnectionId(null);
    setConnectionPopupPos(null);
    setSelectedPortalId(null);

    const origPositions: Record<string, EntramadoPosition> = {};
    const hiloIds: string[] = [];
    for (const item of items) {
      const pos = resolvedPositions[item.id] ?? { x: 80, y: 90 };
      origPositions[item.id] = { x: pos.x, y: pos.y };
      hiloIds.push(item.id);
    }

    const origPortalPositions: Record<string, EntramadoPosition> = {};
    const portalIds: string[] = [];
    for (const p of folderPortals) {
      origPortalPositions[p.id] = { x: p.x, y: p.y };
      portalIds.push(p.id);
    }

    const origCustomFrame = entramado.folderFrames?.[folderId];

    setDraggingFolder({
      folderId,
      hiloIds,
      portalIds,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPositions,
      origPortalPositions,
      origCustomFrame,
      dx: 0,
      dy: 0,
    });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
  };

  const handleFolderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingFolder || draggingFolder.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = (e.clientX - draggingFolder.startClientX) / viewport.zoom;
    const dy = (e.clientY - draggingFolder.startClientY) / viewport.zoom;
    setDraggingFolder((cur) => (cur ? { ...cur, dx, dy } : null));
  };

  const handleFolderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingFolder || draggingFolder.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const moved = Math.abs(draggingFolder.dx) > 2 || Math.abs(draggingFolder.dy) > 2;
    const {
      folderId,
      hiloIds,
      portalIds,
      origPositions,
      origPortalPositions,
      origCustomFrame,
      dx,
      dy,
    } = draggingFolder;
    setDraggingFolder(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    if (moved) {
      const portalIdSet = new Set(portalIds);
      onUpdateEntramado((prev) => {
        const nextPositions = { ...prev.positions };
        for (const hid of hiloIds) {
          const orig = origPositions[hid];
          if (orig) {
            nextPositions[hid] = {
              x: Math.round(orig.x + dx),
              y: Math.round(orig.y + dy),
            };
          }
        }
        const nextPortals = (prev.portals ?? []).map((p) => {
          if (!portalIdSet.has(p.id)) return p;
          const orig = origPortalPositions[p.id];
          return orig
            ? { ...p, x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) }
            : p;
        });
        const nextFolderFrames = { ...(prev.folderFrames ?? {}) };
        if (origCustomFrame) {
          nextFolderFrames[folderId] = {
            ...origCustomFrame,
            x: Math.round(origCustomFrame.x + dx),
            y: Math.round(origCustomFrame.y + dy),
          };
        }
        return {
          ...prev,
          positions: nextPositions,
          portals: nextPortals,
          folderFrames: nextFolderFrames,
        };
      });
    }
  };

  const handleFolderResizeDown = (
    e: React.PointerEvent<HTMLDivElement>,
    frame: { id: string; x: number; y: number; width: number; height: number; minRight: number; minBottom: number }
  ) => {
    e.stopPropagation();
    if (e.button !== 0 || connectMode || commentMode) return;
    setResizingFolder({
      folderId: frame.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origRect: { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
      minRight: frame.minRight,
      minBottom: frame.minBottom,
      dw: 0,
      dh: 0,
    });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
  };

  const handleFolderResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizingFolder || resizingFolder.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dw = (e.clientX - resizingFolder.startClientX) / viewport.zoom;
    const dh = (e.clientY - resizingFolder.startClientY) / viewport.zoom;
    setResizingFolder((cur) => (cur ? { ...cur, dw, dh } : null));
  };

  const handleFolderResizeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizingFolder || resizingFolder.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const { folderId, origRect, minRight, minBottom, dw, dh } = resizingFolder;
    setResizingFolder(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    const nextRight = Math.max(minRight, Math.round(origRect.x + origRect.width + dw));
    const nextBottom = Math.max(minBottom, Math.round(origRect.y + origRect.height + dh));
    const nextRect = {
      x: origRect.x,
      y: origRect.y,
      width: Math.max(200, nextRight - origRect.x),
      height: Math.max(160, nextBottom - origRect.y),
    };
    onUpdateEntramado((prev) => ({
      ...prev,
      folderFrames: {
        ...(prev.folderFrames ?? {}),
        [folderId]: nextRect,
      },
    }));
  };

  // C12: Arrastre y escalado de Portales independientes
  const handlePortalPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    portal: EntramadoPortal
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    setSelectedConnectionId(null);
    setConnectionPopupPos(null);

    if (commentMode) {
      const targetHilo = weaveById.get(portal.hiloId);
      openPendingPinOnTarget(
        e,
        'portal',
        portal.id,
        { x: portal.x, y: portal.y, width: portal.width, height: portal.height },
        `Portal: ${targetHilo?.title ?? 'Hilo'}`
      );
      return;
    }

    if (connectMode) {
      handleConnectClick(portal.id);
      return;
    }

    setSelectedPortalId(portal.id);
    setDraggingPortal({
      portalId: portal.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: portal.x,
      origY: portal.y,
      dx: 0,
      dy: 0,
    });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
  };

  const handlePortalPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPortal || draggingPortal.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = (e.clientX - draggingPortal.startClientX) / viewport.zoom;
    const dy = (e.clientY - draggingPortal.startClientY) / viewport.zoom;
    setDraggingPortal((cur) => (cur ? { ...cur, dx, dy } : null));
  };

  const handlePortalPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPortal || draggingPortal.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const moved = Math.abs(draggingPortal.dx) > 2 || Math.abs(draggingPortal.dy) > 2;
    const { portalId, origX, origY, dx, dy } = draggingPortal;
    setDraggingPortal(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    if (moved) {
      onUpdateEntramado((prev) => ({
        ...prev,
        portals: (prev.portals ?? []).map((p) =>
          p.id === portalId
            ? { ...p, x: Math.round(origX + dx), y: Math.round(origY + dy) }
            : p
        ),
      }));
    }
  };

  const handlePortalResizeDown = (
    e: React.PointerEvent<HTMLDivElement>,
    portal: EntramadoPortal
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setSelectedPortalId(portal.id);
    setResizingPortal({
      portalId: portal.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origW: portal.width,
      origH: portal.height,
      dw: 0,
      dh: 0,
    });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
  };

  const handlePortalResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizingPortal || resizingPortal.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dw = (e.clientX - resizingPortal.startClientX) / viewport.zoom;
    const dh = (e.clientY - resizingPortal.startClientY) / viewport.zoom;
    setResizingPortal((cur) => (cur ? { ...cur, dw, dh } : null));
  };

  const handlePortalResizeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizingPortal || resizingPortal.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const { portalId, origW, origH, dw, dh } = resizingPortal;
    setResizingPortal(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    const nextW = Math.max(PORTAL_MIN_W, Math.round(origW + dw));
    const nextH = Math.max(PORTAL_MIN_H, Math.round(origH + dh));
    if (nextW !== origW || nextH !== origH) {
      onUpdateEntramado((prev) => ({
        ...prev,
        portals: (prev.portals ?? []).map((p) =>
          p.id === portalId ? { ...p, width: nextW, height: nextH } : p
        ),
      }));
    }
  };

  const handleConfirmConnection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEdge) return;
    const newConn: EntramadoConnection = {
      id: newId('econn'),
      fromHiloId: pendingEdge.fromId,
      toHiloId: pendingEdge.toId,
      label: edgeLabelInput.trim() || undefined,
    };
    onUpdateEntramado((prev) => ({
      ...prev,
      connections: [...prev.connections, newConn],
    }));
    setPendingEdge(null);
    setConnectFromId(null);
    setEdgeLabelInput('');
  };

  const handlePatchConnection = (connId: string, patch: Partial<ConnectorStyle>) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      connections: prev.connections.map((c) => (c.id === connId ? { ...c, ...patch } : c)),
    }));
  };

  const handleDeleteConnection = (connId: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      connections: prev.connections.filter((c) => c.id !== connId),
    }));
    setSelectedConnectionId((prev) => (prev === connId ? null : prev));
    setConnectionPopupPos(null);
  };

  useOutsideMenuDismiss(Boolean(selectedConnectionId || insertPortalOpen), () => {
    setSelectedConnectionId(null);
    setConnectionPopupPos(null);
    setInsertPortalOpen(false);
  });

  useWorkspaceShortcuts({
    enabled: true,
    onDelete: () => {
      if (selectedConnectionId) {
        handleDeleteConnection(selectedConnectionId);
        return;
      }
      if (selectedPortalId) {
        handleRemovePortal(selectedPortalId);
      }
    },
    onEscape: () => {
      if (pendingCommentPin || activeCommentId) {
        setPendingCommentPin(null);
        setActiveCommentId(null);
        return;
      }
      if (commentMode) {
        setCommentMode(false);
        return;
      }
      if (commentsDrawerOpen) {
        setCommentsDrawerOpen(false);
        return;
      }
      if (insertPortalOpen || selectedConnectionId) {
        setInsertPortalOpen(false);
        setSelectedConnectionId(null);
        setConnectionPopupPos(null);
        return;
      }
      if (pendingEdge) {
        setPendingEdge(null);
        setConnectFromId(null);
        return;
      }
      if (connectMode) {
        setConnectMode(false);
        setConnectFromId(null);
        return;
      }
      if (selectedPortalId) {
        setSelectedPortalId(null);
      }
    },
  });

  const selectedConnection =
    activeConnections.find((c) => c.id === selectedConnectionId) ?? null;

  const renderableConnections = useMemo<RenderableConnector[]>(() => {
    const list: RenderableConnector[] = [];
    for (const conn of activeConnections) {
      const from = connectableRects.get(conn.fromHiloId);
      const to = connectableRects.get(conn.toHiloId);
      if (!from || !to) continue;
      list.push({
        id: conn.id,
        fromRect: { x: from.x, y: from.y, width: from.width, height: from.height },
        toRect: { x: to.x, y: to.y, width: to.width, height: to.height },
        style: conn,
      });
    }
    return list;
  }, [activeConnections, connectableRects]);

  const connectFromTitle = connectFromId
    ? connectableRects.get(connectFromId)?.title ?? ''
    : '';

  const effectivePortalHiloId = insertPortalHiloId || activeWeaves[0]?.id || '';

  return (
    <section className="rounded-2xl hub-glass p-4 md:p-5 space-y-3">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2a9d8f]/15 text-[#1d786d] text-[10px] font-bold uppercase tracking-wider">
              <Icon name="hub" className="w-3.5 h-3.5" />
              <span>{t('hub.entramado.badge')}</span>
            </span>
            {activeProjectId !== PROJECT_FILTER_ALL && (() => {
              const activeProj =
                activeProjectId === PROJECT_FILTER_UNASSIGNED
                  ? null
                  : projectsById.get(activeProjectId) ?? null;
              return (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-card border border-border text-[10.5px] font-bold text-foreground">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: activeProj ? activeProj.color : '#8f7868' }}
                  />
                  <span>
                    {activeProj ? activeProj.name : tp('proj.entramado.unassignedBadge')}
                  </span>
                </span>
              );
            })()}
            <span className="text-[11px] font-semibold text-muted-foreground">
              {t('hub.entramado.summary', {
                hilos: activeWeaves.length,
                folders: visibleFolders.length,
              })}
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground mt-0.5">{t('hub.entramado.title')}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInsertPortalOpen(false);
              setCommentMode(false);
              setPendingCommentPin(null);
              setConnectMode((v) => {
                if (v) {
                  setConnectFromId(null);
                  setPendingEdge(null);
                }
                return !v;
              });
            }}
            className={`px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              connectMode
                ? 'bg-[#2a9d8f] border-[#2a9d8f] text-white shadow-sm'
                : 'bg-card border-border text-foreground hover:border-[#2a9d8f]/60'
            }`}
          >
            <Icon name="link" className="w-3.5 h-3.5" />
            <span>{t('entramado.connectMode')}</span>
          </button>

          {/* M6: Botón Aplicar Patrón -> navega a Hub -> Plantillas -> Patrones de Sistema (0 kB extra) */}
          {onOpenPatternsCatalog && (
            <button
              type="button"
              onClick={onOpenPatternsCatalog}
              className="px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border bg-[#ee7c2b]/12 border-[#ee7c2b]/45 text-[#b85410] hover:bg-[#ee7c2b] hover:text-white transition-colors"
            >
              <Icon name="account_tree" className="w-3.5 h-3.5" />
              <span>{t('patterns.applyFromEntramado')}</span>
            </button>
          )}

          {/* C12: Botón Insertar Portal junto a Conectar Hilos */}
          <div className="relative" data-menu-root>
            <button
              type="button"
              disabled={activeWeaves.length === 0}
              onClick={() => {
                if (!insertPortalHiloId && activeWeaves[0]) {
                  setInsertPortalHiloId(activeWeaves[0].id);
                }
                setInsertPortalOpen((v) => !v);
              }}
              className={`px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border transition-colors disabled:opacity-45 ${
                insertPortalOpen
                  ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white shadow-sm'
                  : 'bg-card border-border text-foreground hover:border-[#ee7c2b]/60'
              }`}
            >
              <Icon name="space_dashboard" className="w-3.5 h-3.5" />
              <span>{t('entramado.portal.insertBtn')}</span>
            </button>

            {insertPortalOpen && activeWeaves.length > 0 && (
              <div
                data-menu-root
                className="absolute right-0 top-10 z-50 w-72 rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl p-3 space-y-2.5 text-[12px]"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                  {t('entramado.portal.insertTitle')}
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#68594e]">
                    {t('entramado.portal.hiloLabel')}
                  </label>
                  <select
                    value={effectivePortalHiloId}
                    onChange={(e) => setInsertPortalHiloId(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-xl bg-white border border-[#e2cfb0] text-[12px] font-medium outline-none focus:border-[#ee7c2b]"
                  >
                    {activeWeaves.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#68594e]">
                    {t('entramado.portal.viewLabel')}
                  </label>
                  <select
                    value={insertPortalMode}
                    onChange={(e) => setInsertPortalMode(e.target.value as EntramadoPortalMode)}
                    className="w-full h-8 px-2.5 rounded-xl bg-white border border-[#e2cfb0] text-[12px] font-medium outline-none focus:border-[#ee7c2b]"
                  >
                    {PORTAL_MODE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setInsertPortalOpen(false)}
                    className="px-2.5 py-1.5 rounded-xl bg-[#f4e8d0] text-[#463f39] text-[11.5px] font-semibold"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      effectivePortalHiloId &&
                      handleInsertPortal(effectivePortalHiloId, insertPortalMode)
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#ee7c2b] text-white text-[11.5px] font-semibold hover:opacity-90"
                  >
                    {t('entramado.portal.confirmInsert')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Etapa 6c: Comentarios y modo Colocar pin en Entramado */}
          <button
            type="button"
            onClick={() => {
              setConnectMode(false);
              setConnectFromId(null);
              setPendingEdge(null);
              setInsertPortalOpen(false);
              setPendingCommentPin(null);
              setCommentMode((v) => !v);
            }}
            className={`px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              commentMode
                ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white shadow-sm'
                : 'bg-card border-border text-foreground hover:border-[#ee7c2b]/60'
            }`}
          >
            <Icon name="push_pin" className="w-3.5 h-3.5" />
            <span>{commentMode ? t('comments.pinModeActive') : t('comments.placePin')}</span>
          </button>

          <button
            type="button"
            onClick={() => setCommentsDrawerOpen((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              commentsDrawerOpen
                ? 'bg-[#2f2419] border-[#2f2419] text-[#fffaf2] shadow-sm'
                : 'bg-card border-border text-foreground hover:border-[#2f2419]/50'
            }`}
          >
            <Icon name="comment" className="w-3.5 h-3.5" />
            <span>{t('comments.title')}</span>
            {openCommentsCount > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  commentsDrawerOpen
                    ? 'bg-[#ee7c2b] text-white'
                    : 'bg-[#ee7c2b]/15 text-[#c45b12]'
                }`}
              >
                {openCommentsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleAutoOrganize}
            disabled={activeWeaves.length === 0}
            className="px-3 py-1.5 rounded-full bg-card border border-border text-foreground hover:border-primary/60 text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Icon name="auto_awesome_mosaic" className="w-3.5 h-3.5 text-primary" />
            <span>{t('entramado.autoLayout')}</span>
          </button>

          <div className="flex items-center rounded-full bg-card border border-border p-0.5">
            <button
              type="button"
              onClick={() => zoomBy(0.85, containerRef.current?.getBoundingClientRect())}
              aria-label="Alejar"
              className="w-7 h-7 rounded-full hover:bg-muted flex items-center justify-center text-foreground text-sm font-bold"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => handleFitView()}
              title={t('entramado.fitView')}
              className="px-2 text-[11px] font-bold text-muted-foreground hover:text-foreground"
            >
              {Math.round(viewport.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => zoomBy(1.18, containerRef.current?.getBoundingClientRect())}
              aria-label="Acercar"
              className="w-7 h-7 rounded-full hover:bg-muted flex items-center justify-center text-foreground text-sm font-bold"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={onNewHilo}
            className="px-3.5 py-1.5 rounded-full bg-primary text-white text-[12px] font-semibold inline-flex items-center gap-1 hover:opacity-90"
          >
            <Icon name="add" className="w-4 h-4" />
            <span>{t('hub.newHilo')}</span>
          </button>
        </div>
      </div>

      {/* Contextual pin-placement banner */}
      {commentMode && (
        <div className="rounded-xl bg-[#ee7c2b]/12 border border-[#ee7c2b]/35 px-3.5 py-2 flex items-center justify-between gap-3 text-[12px] text-[#9a4308] font-medium">
          <span>{t('comments.pinModeHint')}</span>
          <button
            type="button"
            onClick={() => {
              setCommentMode(false);
              setPendingCommentPin(null);
            }}
            className="text-[11px] font-bold underline"
          >
            {t('common.cancel')}
          </button>
        </div>
      )}

      {/* Contextual connect banner */}
      {connectMode && !pendingEdge && (
        <div className="rounded-xl bg-[#2a9d8f]/12 border border-[#2a9d8f]/35 px-3.5 py-2 flex items-center justify-between gap-3 text-[12px] text-[#1d786d] font-medium">
          <span>
            {connectFromId
              ? t('entramado.connectTargetHint', { title: connectFromTitle })
              : t('entramado.connectHint')}
          </span>
          <button
            type="button"
            onClick={() => {
              setConnectMode(false);
              setConnectFromId(null);
            }}
            className="text-[11px] font-bold underline"
          >
            {t('common.cancel')}
          </button>
        </div>
      )}

      {/* Pending edge label form */}
      {pendingEdge && (
        <form
          onSubmit={handleConfirmConnection}
          className="rounded-xl bg-[#fffaf2] border border-[#2a9d8f] px-3.5 py-2.5 flex flex-wrap items-center gap-2 shadow-sm"
        >
          <span className="text-[12px] font-bold text-[#2f2419]">
            {connectableRects.get(pendingEdge.fromId)?.title} →{' '}
            {connectableRects.get(pendingEdge.toId)?.title}
          </span>
          <input
            type="text"
            autoFocus
            value={edgeLabelInput}
            onChange={(e) => setEdgeLabelInput(e.target.value)}
            placeholder={t('entramado.connectLabelPlaceholder')}
            className="flex-1 min-w-[200px] h-8 px-3 rounded-lg bg-white border border-[#e2cfb0] text-[12px] outline-none focus:border-[#2a9d8f]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-[#2a9d8f] text-white text-[12px] font-semibold"
          >
            {t('entramado.connectConfirm')}
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingEdge(null);
              setConnectFromId(null);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#f4e8d0] text-[#2f2419] text-[12px] font-semibold"
          >
            {t('common.cancel')}
          </button>
        </form>
      )}

      {/* Trashed referenced Hilos notice ("En papelera · Restaurar") */}
      {trashedReferencedHilos.length > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-300/80 px-3.5 py-2 flex flex-wrap items-center gap-2 text-[12px] text-amber-950">
          <span className="font-semibold">Referencias a Hilos en papelera:</span>
          {trashedReferencedHilos.map((tw) => (
            <button
              key={tw.id}
              type="button"
              onClick={() => onRestoreHilo(tw.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-amber-400 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
            >
              <span>{tw.title}</span>
              <span className="text-amber-700">· {t('entramado.trashedRef')}</span>
            </button>
          ))}
        </div>
      )}

      {/* Interactive Panoramic Canvas */}
      {activeWeaves.length === 0 && resolvedPortals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center space-y-3 bg-card/60">
          <Icon name="hub" className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="text-[14px] font-semibold text-foreground">{t('entramado.empty')}</p>
          <button
            type="button"
            onClick={onNewHilo}
            className="px-4 py-2 rounded-full bg-primary text-white text-[12px] font-semibold"
          >
            {t('hub.newHilo')}
          </button>
        </div>
      ) : (
        <div
          ref={containerRef}
          onPointerDown={(e) => {
            if (commentMode && e.button === 0) {
              const world = clientToWorld(e.clientX, e.clientY);
              setActiveCommentId(null);
              setPendingCommentPin({ x: world.x, y: world.y });
              return;
            }
            setSelectedConnectionId(null);
            setConnectionPopupPos(null);
            setSelectedPortalId(null);
            setInsertPortalOpen(false);
            setActiveCommentId(null);
            setPendingCommentPin(null);
            handleBackgroundPointerDown(e);
          }}
          onPointerMove={handleBackgroundPointerMove}
          onPointerUp={handleBackgroundPointerUp}
          className={`relative h-[64vh] min-h-[480px] rounded-2xl border border-[#e2cfb0] bg-[#f2e1c1] canvas-grid-dots overflow-hidden overscroll-contain select-none touch-none ${
            isPanning
              ? 'cursor-grabbing'
              : connectMode || commentMode
                ? 'cursor-crosshair'
                : 'cursor-grab'
          }`}
        >
          {/* World transform layer */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              transformOrigin: '0 0',
            }}
          >
            {/* 1. Folder Frames (C11 + U-4: arrastrable en bloque y redimensionable con mínimo envolvente) */}
            {folderFrames.map((frame) => {
              const isDraggingThisFolder = draggingFolder?.folderId === frame.id;
              const isResizingThisFolder = resizingFolder?.folderId === frame.id;
              return (
                <div
                  key={frame.id}
                  style={{
                    position: 'absolute',
                    left: frame.x,
                    top: frame.y,
                    width: frame.width,
                    height: frame.height,
                    borderColor:
                      isDraggingThisFolder || isResizingThisFolder
                        ? frame.color
                        : `${frame.color}66`,
                    backgroundColor: `${frame.color}14`,
                  }}
                  className="rounded-3xl border-2 border-dashed pointer-events-none"
                >
                  <div
                    title={t('entramado.dragFolderHint')}
                    onPointerDown={(e) =>
                      handleFolderPointerDown(e, frame.id, frame.items, frame.portals)
                    }
                    onPointerMove={handleFolderPointerMove}
                    onPointerUp={handleFolderPointerUp}
                    onPointerCancel={handleFolderPointerUp}
                    className={`pointer-events-auto px-4 py-2.5 flex items-center justify-between rounded-t-3xl transition-colors ${
                      connectMode
                        ? 'cursor-default'
                        : isDraggingThisFolder
                          ? 'cursor-grabbing bg-black/5'
                          : 'cursor-grab hover:bg-black/[0.03]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-[#2f2419]">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: frame.color }}
                      />
                      <span>{frame.name}</span>
                      {frame.projectTag && (
                        <span className="text-[9.5px] font-bold normal-case tracking-normal px-2 py-0.5 rounded-full bg-[#2f2419]/10 text-[#5e4d3c]">
                          {frame.projectTag}
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {onSaveFolderAsPattern &&
                        !frame.id.startsWith(UNFILED_KEY) &&
                        frame.items.length > 0 &&
                        !connectMode &&
                        !commentMode && (
                          <button
                            type="button"
                            title={t('patterns.saveFolderAsPattern')}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSaveFolderAsPattern(frame.id);
                            }}
                            className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-[#fffaf2]/95 text-[#2a9d8f] border border-[#2a9d8f]/40 hover:bg-[#2a9d8f] hover:text-white transition-colors"
                          >
                            {t('patterns.saveFolderAsPattern')}
                          </button>
                        )}
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#fffaf2]/90 text-[#7a6855] border border-[#e2cfb0]">
                        {frame.items.length}
                      </span>
                    </div>
                  </div>

                  {/* Tirador inferior derecho para redimensionar el marco punteado (U-4) */}
                  {!connectMode && !commentMode && (
                    <div
                      title={t('entramado.resizeFolderHint')}
                      onPointerDown={(e) => handleFolderResizeDown(e, frame)}
                      onPointerMove={handleFolderResizeMove}
                      onPointerUp={handleFolderResizeUp}
                      onPointerCancel={handleFolderResizeUp}
                      style={{ borderColor: frame.color }}
                      className="pointer-events-auto absolute right-2 bottom-2 w-4 h-4 rounded-br-xl border-r-2 border-b-2 opacity-60 hover:opacity-100 cursor-nwse-resize transition-opacity"
                    />
                  )}
                </div>
              );
            })}

            {/* 2. Capa compartida de líneas conectoras con paridad Mapa (R2) */}
            <ConnectorSvgLayer
              instanceId="entramado"
              connectors={renderableConnections}
              selectedId={selectedConnectionId}
              defaultStyle={{
                kind: 'arrow',
                anchor: 'edge',
                curve: 'curved',
                strokeStyle: 'solid',
                strokeWidth: 2.4,
                endCap: 'arrow',
                color: '#2a9d8f',
              }}
              clientToWorld={clientToWorld}
              onDragLabelStart={() => {
                setConnectionPopupPos(null);
              }}
              onCommitLabelT={(connId, labelT) => {
                handlePatchConnection(connId, { labelT });
              }}
              onSelect={(connId, clientPos) => {
                setSelectedPortalId(null);
                setSelectedConnectionId(connId);
                setConnectionPopupPos(clientPos);
              }}
            />

            {/* 3. Live Hilo Nodes */}
            {activeWeaves.map((hilo) => {
              const pos = resolvedPositions[hilo.id] ?? { x: 80, y: 90 };
              const folder = folders.find((f) => f.id === hilo.folderId);
              const totalCards = hilo.nodes.length;
              const doneCards = hilo.nodes.filter((n) => n.status === 'Done').length;
              const pct = totalCards > 0 ? Math.round((doneCards / totalCards) * 100) : 0;
              const lienzoObjs = hilo.lienzo?.objects.length ?? 0;
              const isSource = connectFromId === hilo.id;
              const isDraggingThis = dragging?.hiloId === hilo.id;

              return (
                <div
                  key={hilo.id}
                  onPointerDown={(e) => handleNodePointerDown(e, hilo)}
                  onPointerMove={handleNodePointerMove}
                  onPointerUp={handleNodePointerUp}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!connectMode) onOpenHilo(hilo.id);
                  }}
                  style={{
                    position: 'absolute',
                    left: pos.x,
                    top: pos.y,
                    width: NODE_W,
                    height: NODE_H,
                  }}
                  className={`rounded-2xl bg-[#fffaf2] border p-3.5 flex flex-col justify-between transition-shadow ${
                    isSource
                      ? 'border-[#2a9d8f] ring-4 ring-[#2a9d8f]/25 shadow-lg'
                      : isDraggingThis
                        ? 'border-[#ee7c2b] shadow-2xl z-30 cursor-grabbing'
                        : 'border-[#e2cfb0] shadow-md hover:border-[#ee7c2b]/70 hover:shadow-lg cursor-grab z-20'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7a6855] truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: folder?.color ?? '#8f7868' }}
                        />
                        <span className="truncate">{folder?.name ?? t('entramado.unfiled')}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() =>
                            handleInsertPortal(hilo.id, 'lienzo', {
                              x: pos.x + NODE_W + 42,
                              y: pos.y,
                            })
                          }
                          title={t('entramado.portal.quickHint')}
                          className="px-2 py-0.5 rounded-full bg-[#2a9d8f]/14 text-[#1d786d] hover:bg-[#2a9d8f]/24 text-[10px] font-bold"
                        >
                          + {t('entramado.portal.quickBtn')}
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => onOpenHilo(hilo.id)}
                          title={t('entramado.openHint')}
                          className="px-2 py-0.5 rounded-full bg-[#ee7c2b]/12 text-[#c45b12] hover:bg-[#ee7c2b]/22 text-[10px] font-bold"
                        >
                          Abrir →
                        </button>
                      </div>
                    </div>
                    <h3 className="font-bold text-[14px] text-[#2f2419] truncate">
                      {hilo.title}
                    </h3>
                  </div>

                  {/* Live progress bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[#7a6855]">
                      <span>
                        {t('entramado.cardsCount', { count: totalCards })} ·{' '}
                        {t('entramado.lienzoCount', { count: lienzoObjs })}
                      </span>
                      <span className="text-[#2a9d8f] font-bold">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#e9d9bc] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2a9d8f] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#8f7868]">
                      <span>{formatRelativeTime(hilo.updatedAt)}</span>
                      <span>{t('entramado.openHint')}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* 4. C12: Portales independientes de Lienzo / Vistas (solo visualización) */}
            {resolvedPortals.map((portal) => (
              <EntramadoPortalCard
                key={portal.id}
                portal={portal}
                hilo={weaveById.get(portal.hiloId)}
                allWeaves={weaves}
                folders={folders}
                cardLabels={cardLabels}
                deckPanels={deckPanels}
                selected={selectedPortalId === portal.id}
                isConnectSource={connectFromId === portal.id}
                connectMode={connectMode}
                isDragging={draggingPortal?.portalId === portal.id}
                onCardPointerDown={handlePortalPointerDown}
                onCardPointerMove={handlePortalPointerMove}
                onCardPointerUp={handlePortalPointerUp}
                onResizePointerDown={handlePortalResizeDown}
                onResizePointerMove={handlePortalResizeMove}
                onResizePointerUp={handlePortalResizeUp}
                onChangeMode={handleChangePortalMode}
                onRemove={handleRemovePortal}
                onOpenHilo={onOpenHilo}
                onRestoreHilo={onRestoreHilo}
              />
            ))}

            {/* 5. Etapa 6c: Pines de comentarios anclados o libres */}
            <CommentPinLayer
              pins={resolvedCommentPins}
              activeCommentId={activeCommentId}
              pendingPin={pendingCommentPin}
              zoom={viewport.zoom}
              onSelectPin={(id) => {
                setPendingCommentPin(null);
                setActiveCommentId(id);
              }}
              onSubmitPendingPin={(text) => handleCreateComment(text, pendingCommentPin)}
              onCancelPendingPin={() => setPendingCommentPin(null)}
              onEditComment={handleEditComment}
              onToggleResolve={handleToggleResolveComment}
              onDeleteComment={handleDeleteComment}
              onAddReply={handleAddCommentReply}
              onDeleteReply={handleDeleteCommentReply}
            />
          </div>

          {/* Drawer flotante de Comentarios en Entramado */}
          {commentsDrawerOpen && (
            <CommentsDrawer
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                zIndex: 70,
                maxHeight: 'calc(100% - 24px)',
              }}
              pins={resolvedCommentPins}
              activeCommentId={activeCommentId}
              pinMode={commentMode}
              onTogglePinMode={() => {
                setConnectMode(false);
                setPendingCommentPin(null);
                setCommentMode((v) => !v);
              }}
              onClose={() => {
                setCommentsDrawerOpen(false);
                setCommentMode(false);
              }}
              onCreateComment={(text) => handleCreateComment(text, null)}
              onFocusComment={handleFocusCommentPin}
              onEditComment={handleEditComment}
              onToggleResolve={handleToggleResolveComment}
              onDeleteComment={handleDeleteComment}
              onAddReply={handleAddCommentReply}
              onDeleteReply={handleDeleteCommentReply}
            />
          )}

          {/* Bottom hint pill */}
          <div className="pointer-events-none absolute bottom-3 left-3 px-3 py-1 rounded-full bg-[#fffaf2]/90 border border-[#e2cfb0] text-[11px] font-medium text-[#7a6855] shadow-sm">
            Arrastra el fondo para desplazarte · Rueda para zoom · Arrastra carpetas o portales · Supr borra conexión/portal seleccionado
          </div>
        </div>
      )}

      {/* Editor flotante de propiedades de línea conectora (Paridad Mapa — R2) */}
      {selectedConnection && connectionPopupPos && (
        <ConnectorEditorPopover
          connector={selectedConnection}
          defaultStyle={{
            kind: 'arrow',
            anchor: 'edge',
            curve: 'curved',
            strokeStyle: 'solid',
            strokeWidth: 2.4,
            endCap: 'arrow',
            color: '#2a9d8f',
          }}
          position={connectionPopupPos}
          hasVisibleLabelPill={Boolean((selectedConnection.label ?? '').trim())}
          onPatch={(patch) => handlePatchConnection(selectedConnection.id, patch)}
          onDelete={() => handleDeleteConnection(selectedConnection.id)}
        />
      )}
    </section>
  );
}

export default EntramadoView;

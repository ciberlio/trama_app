import {
  createEmptyLienzoState,
  type EntramadoState,
  type HiloLienzoState,
  type LienzoCommand,
  type LienzoObject,
  type LienzoViewport,
  type WorkspaceComment,
} from '../types/lienzo';
import type {
  CustomPatternDefinition,
  InstantiatedPatternPayload,
  PatternApplyReceipt,
} from '../types/patterns';
import type {
  NudoCardDeltaRevert,
  NudoRuleApplyReceipt,
  NudoRuleRevertResult,
  ResolvedNudoAction,
} from '../types/nudos';
import { computeDefaultEntramadoPositions } from '../utils/entramadoLayout';
import { newId, remapIds } from '../utils/ids';
import { getUnfiledFrameKey, resolveHiloProjectId } from '../utils/projectScope';
import {
  cloneCardLabels,
  type CardLabelDef,
  type CardProperty,
  type DeckPanelItem,
  type HiloViewMode,
  type ViewLens,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveProject,
  type WeaveSpace,
  type WeaveStroke,
  type WorkspaceState,
} from './store';

export type CardPatchOrUpdater =
  | Partial<WeaveCardNode>
  | ((prev: WeaveCardNode) => WeaveCardNode);

function updateHiloById(
  state: WorkspaceState,
  hiloId: string,
  updater: (hilo: WeaveSpace) => WeaveSpace
): WorkspaceState {
  let changed = false;
  const nextWeaves = state.weaves.map((hilo) => {
    if (hilo.id !== hiloId) return hilo;
    const next = updater(hilo);
    if (next !== hilo) changed = true;
    return next;
  });
  return changed ? { ...state, weaves: nextWeaves } : state;
}

export function updateCardOp(
  state: WorkspaceState,
  hiloId: string,
  cardId: string,
  patchOrUpdater: CardPatchOrUpdater,
  now: number = Date.now()
): WorkspaceState {
  return updateHiloById(state, hiloId, (hilo) => {
    let found = false;
    const nextNodes = hilo.nodes.map((node) => {
      if (node.id !== cardId) return node;
      found = true;
      const updated =
        typeof patchOrUpdater === 'function'
          ? patchOrUpdater(node)
          : { ...node, ...patchOrUpdater };
      return { ...updated, updatedAt: now };
    });
    if (!found) return hilo;
    return { ...hilo, nodes: nextNodes, updatedAt: now };
  });
}

export function addCardsOp(
  state: WorkspaceState,
  hiloId: string,
  cards: WeaveCardNode[],
  now: number = Date.now()
): WorkspaceState {
  if (cards.length === 0) return state;
  return updateHiloById(state, hiloId, (hilo) => {
    const existingIds = new Set(hilo.nodes.map((n) => n.id));
    const toAdd = cards
      .filter((c) => !existingIds.has(c.id))
      .map((c) => ({ ...c, createdAt: c.createdAt ?? now, updatedAt: now }));
    if (toAdd.length === 0) return hilo;
    return {
      ...hilo,
      nodes: [...hilo.nodes, ...toAdd],
      updatedAt: now,
    };
  });
}

export function removeCardsOp(
  state: WorkspaceState,
  hiloId: string,
  cardIds: string[],
  now: number = Date.now()
): WorkspaceState {
  if (cardIds.length === 0) return state;
  const removeSet = new Set(cardIds);
  return updateHiloById(state, hiloId, (hilo) => {
    const nextNodes = hilo.nodes.filter((n) => !removeSet.has(n.id));
    if (nextNodes.length === hilo.nodes.length) return hilo;
    const nextEdges = hilo.edges.filter(
      (e) => !removeSet.has(e.source) && !removeSet.has(e.target)
    );
    return {
      ...hilo,
      nodes: nextNodes,
      edges: nextEdges,
      updatedAt: now,
    };
  });
}

/**
 * Devuelve la operación inversa exacta de un LienzoCommand (Regla H1).
 * Al aplicarse sobre el estado más reciente nunca sobrescribe escrituras externas intercaladas.
 */
export function invertLienzoCommand(command: LienzoCommand): LienzoCommand {
  switch (command.type) {
    case 'addObjects':
      return { type: 'removeObjects', objects: command.objects };
    case 'removeObjects':
      return { type: 'addObjects', objects: command.objects };
    case 'moveObjects':
      return { type: 'moveObjects', ids: command.ids, dx: -command.dx, dy: -command.dy };
    case 'patchObject':
      return {
        type: 'patchObject',
        id: command.id,
        before: command.after,
        after: command.before,
      };
    case 'reorderObject':
      return {
        type: 'reorderObject',
        id: command.id,
        fromIndex: command.toIndex,
        toIndex: command.fromIndex,
      };
    case 'addConnector':
      return { type: 'removeConnector', connector: command.connector };
    case 'removeConnector':
      return { type: 'addConnector', connector: command.connector };
    case 'patchConnector':
      return {
        type: 'patchConnector',
        id: command.id,
        before: command.after,
        after: command.before,
      };
    case 'addComment':
      return { type: 'removeComment', comment: command.comment };
    case 'removeComment':
      return { type: 'addComment', comment: command.comment };
    case 'patchComment':
      return {
        type: 'patchComment',
        id: command.id,
        before: command.after,
        after: command.before,
      };
    case 'addSpace':
      return { type: 'removeSpace', space: command.space };
    case 'removeSpace':
      return { type: 'addSpace', space: command.space };
    case 'patchSpace':
      return {
        type: 'patchSpace',
        id: command.id,
        before: command.after,
        after: command.before,
      };
    case 'setSpaceMode':
      return { type: 'setSpaceMode', before: command.after, after: command.before };
    case 'batch':
      return {
        type: 'batch',
        commands: command.commands.slice().reverse().map(invertLienzoCommand),
        ...(command.label ? { label: command.label } : {}),
      };
  }
}

export function applyLienzoCommand(
  lienzo: HiloLienzoState,
  command: LienzoCommand
): HiloLienzoState {
  switch (command.type) {
    case 'addObjects': {
      if (command.objects.length === 0) return lienzo;
      const existing = new Set(lienzo.objects.map((o) => o.id));
      const additions = command.objects.filter((o) => !existing.has(o.id));
      if (additions.length === 0) return lienzo;
      return { ...lienzo, objects: [...lienzo.objects, ...additions] };
    }
    case 'removeObjects': {
      if (command.objects.length === 0) return lienzo;
      const removeIds = new Set(command.objects.map((o) => o.id));
      const nextObjects = lienzo.objects.filter((o) => !removeIds.has(o.id));
      if (nextObjects.length === lienzo.objects.length) return lienzo;
      return { ...lienzo, objects: nextObjects };
    }
    case 'moveObjects': {
      if (command.ids.length === 0 || (command.dx === 0 && command.dy === 0)) return lienzo;
      const idSet = new Set(command.ids);
      let moved = false;
      const nextObjects = lienzo.objects.map((o) => {
        if (!idSet.has(o.id)) return o;
        moved = true;
        return { ...o, x: o.x + command.dx, y: o.y + command.dy };
      });
      return moved ? { ...lienzo, objects: nextObjects } : lienzo;
    }
    case 'patchObject': {
      let patched = false;
      const nextObjects = lienzo.objects.map((o) => {
        if (o.id !== command.id) return o;
        patched = true;
        return { ...o, ...command.after };
      });
      return patched ? { ...lienzo, objects: nextObjects } : lienzo;
    }
    case 'reorderObject': {
      const currentIdx = lienzo.objects.findIndex((o) => o.id === command.id);
      if (currentIdx === -1) return lienzo;
      const targetIdx = Math.max(0, Math.min(lienzo.objects.length - 1, command.toIndex));
      if (currentIdx === targetIdx) return lienzo;
      const nextObjects = lienzo.objects.slice();
      const [item] = nextObjects.splice(currentIdx, 1);
      nextObjects.splice(targetIdx, 0, item);
      return { ...lienzo, objects: nextObjects };
    }
    case 'addConnector': {
      if (lienzo.connectors.some((c) => c.id === command.connector.id)) return lienzo;
      return { ...lienzo, connectors: [...lienzo.connectors, command.connector] };
    }
    case 'removeConnector': {
      const next = lienzo.connectors.filter((c) => c.id !== command.connector.id);
      if (next.length === lienzo.connectors.length) return lienzo;
      return { ...lienzo, connectors: next };
    }
    case 'patchConnector': {
      let patched = false;
      const nextConnectors = lienzo.connectors.map((c) => {
        if (c.id !== command.id) return c;
        patched = true;
        return { ...c, ...command.after };
      });
      return patched ? { ...lienzo, connectors: nextConnectors } : lienzo;
    }
    case 'addComment': {
      if (lienzo.comments.some((c) => c.id === command.comment.id)) return lienzo;
      return { ...lienzo, comments: [...lienzo.comments, command.comment] };
    }
    case 'removeComment': {
      const next = lienzo.comments.filter((c) => c.id !== command.comment.id);
      if (next.length === lienzo.comments.length) return lienzo;
      return { ...lienzo, comments: next };
    }
    case 'patchComment': {
      let patched = false;
      const nextComments = lienzo.comments.map((c) => {
        if (c.id !== command.id) return c;
        patched = true;
        return { ...c, ...command.after };
      });
      return patched ? { ...lienzo, comments: nextComments } : lienzo;
    }
    case 'addSpace': {
      if (lienzo.spaces.some((s) => s.id === command.space.id)) return lienzo;
      return { ...lienzo, spaces: [...lienzo.spaces, command.space] };
    }
    case 'removeSpace': {
      const next = lienzo.spaces.filter((s) => s.id !== command.space.id);
      if (next.length === lienzo.spaces.length) return lienzo;
      return { ...lienzo, spaces: next };
    }
    case 'patchSpace': {
      let patched = false;
      const nextSpaces = lienzo.spaces.map((s) => {
        if (s.id !== command.id) return s;
        patched = true;
        return { ...s, ...command.after };
      });
      return patched ? { ...lienzo, spaces: nextSpaces } : lienzo;
    }
    case 'setSpaceMode': {
      if (lienzo.spaceMode === command.after) return lienzo;
      return { ...lienzo, spaceMode: command.after };
    }
    case 'batch': {
      return command.commands.reduce(
        (acc, subCmd) => applyLienzoCommand(acc, subCmd),
        lienzo
      );
    }
  }
}

export function applyLienzoCommandOp(
  state: WorkspaceState,
  hiloId: string,
  command: LienzoCommand,
  now: number = Date.now()
): WorkspaceState {
  return updateHiloById(state, hiloId, (hilo) => {
    const currentLienzo = hilo.lienzo ?? createEmptyLienzoState();
    const nextLienzo = applyLienzoCommand(currentLienzo, command);
    if (nextLienzo === currentLienzo) return hilo;
    return { ...hilo, lienzo: nextLienzo, updatedAt: now };
  });
}

export function updateLienzoOp(
  state: WorkspaceState,
  hiloId: string,
  updater: (prev: HiloLienzoState) => HiloLienzoState,
  now: number = Date.now()
): WorkspaceState {
  return updateHiloById(state, hiloId, (hilo) => {
    const currentLienzo = hilo.lienzo ?? createEmptyLienzoState();
    const nextLienzo = updater(currentLienzo);
    if (nextLienzo === currentLienzo) return hilo;
    return { ...hilo, lienzo: nextLienzo, updatedAt: now };
  });
}

export interface HiloUiPrefsPatch {
  lastView?: ViewLens;
  lastMode?: HiloViewMode;
  lienzoViewport?: LienzoViewport;
}

/**
 * Actualiza preferencias visuales del Hilo SIN alterar `updatedAt`.
 */
export function setHiloUiPrefsOp(
  state: WorkspaceState,
  hiloId: string,
  prefs: HiloUiPrefsPatch
): WorkspaceState {
  return updateHiloById(state, hiloId, (hilo) => {
    let changed = false;
    let nextView = hilo.lastView;
    let nextMode = hilo.lastMode;
    let nextLienzo = hilo.lienzo;

    if (prefs.lastView !== undefined && prefs.lastView !== hilo.lastView) {
      nextView = prefs.lastView;
      changed = true;
    }
    if (prefs.lastMode !== undefined && prefs.lastMode !== hilo.lastMode) {
      nextMode = prefs.lastMode;
      changed = true;
    }
    if (prefs.lienzoViewport !== undefined) {
      const current = hilo.lienzo ?? createEmptyLienzoState();
      const vp = current.viewport;
      const nextVp = prefs.lienzoViewport;
      if (vp.x !== nextVp.x || vp.y !== nextVp.y || vp.zoom !== nextVp.zoom) {
        nextLienzo = { ...current, viewport: { ...nextVp } };
        changed = true;
      }
    }

    if (!changed) return hilo;
    return {
      ...hilo,
      lastView: nextView,
      lastMode: nextMode,
      lienzo: nextLienzo,
    };
  });
}

export function updateWeaveNodesAndEdgesOp(
  state: WorkspaceState,
  hiloId: string,
  nodes: WeaveCardNode[],
  edges: WeaveEdge[],
  strokes?: WeaveStroke[],
  lastView?: ViewLens,
  now: number = Date.now()
): WorkspaceState {
  return updateHiloById(state, hiloId, (hilo) => ({
    ...hilo,
    nodes,
    edges,
    strokes: strokes ?? hilo.strokes,
    lastView: lastView ?? hilo.lastView,
    updatedAt: now,
  }));
}

export function duplicateHiloOp(
  state: WorkspaceState,
  hiloId: string,
  now: number = Date.now()
): { state: WorkspaceState; duplicated: WeaveSpace | null } {
  const src = state.weaves.find((w) => w.id === hiloId);
  if (!src) return { state, duplicated: null };

  const newHiloId = newId('wv');
  const nodeIdMap: Record<string, string> = {};
  const originBlockMap: Record<string, string> = {};
  const remapOriginBlockId = (oldId?: string): string | undefined => {
    if (!oldId) return undefined;
    if (!originBlockMap[oldId]) {
      originBlockMap[oldId] = newId('blk');
    }
    return originBlockMap[oldId];
  };

  const clonedNodes: WeaveCardNode[] = src.nodes.map((node) => {
    const nextNodeId = newId('n');
    nodeIdMap[node.id] = nextNodeId;
    return {
      ...node,
      id: nextNodeId,
      originBlockId: remapOriginBlockId(node.originBlockId),
      tags: [...node.tags],
      media: node.media ? { ...node.media } : undefined,
      properties: node.properties
        ? node.properties.map((p) => ({
            ...p,
            id: newId('prop'),
            value: Array.isArray(p.value) ? [...p.value] : p.value,
            options: p.options ? [...p.options] : undefined,
          }))
        : undefined,
      docTables: node.docTables
        ? node.docTables.map((t) => ({
            ...t,
            id: newId('tbl'),
            headers: [...t.headers],
            rows: t.rows.map((r) => [...r]),
          }))
        : undefined,
      checklist: node.checklist
        ? node.checklist.map((item) => ({ ...item, id: newId('chk') }))
        : undefined,
      createdAt: now,
      updatedAt: now,
    };
  });

  const clonedEdges: WeaveEdge[] = src.edges.map((edge) => ({
    ...edge,
    id: newId('e'),
    source: nodeIdMap[edge.source] ?? edge.source,
    target: nodeIdMap[edge.target] ?? edge.target,
  }));

  const clonedStrokes: WeaveStroke[] = src.strokes.map((stroke) => ({
    ...stroke,
    id: newId('str'),
    points: stroke.points.map((p) => ({ ...p })),
  }));

  const srcLienzo = src.lienzo ?? createEmptyLienzoState();
  const remapped = remapIds(srcLienzo.objects, srcLienzo.connectors);

  const remappedLienzoObjects: LienzoObject[] = remapped.objects.map((obj) => {
    const next = { ...obj };
    if (next.type === 'hilo-card' && next.targetCardId && nodeIdMap[next.targetCardId]) {
      next.targetCardId = nodeIdMap[next.targetCardId];
    }
    if (next.sourceHiloId === src.id) {
      next.sourceHiloId = newHiloId;
    }
    if (next.originBlockId) {
      next.originBlockId = remapOriginBlockId(next.originBlockId);
    }
    if (next.chartBinding) {
      const nextBinding = { ...next.chartBinding };
      if (nextBinding.sourceHiloId === src.id) {
        nextBinding.sourceHiloId = newHiloId;
      }
      if (nextBinding.originBlockId) {
        nextBinding.originBlockId = remapOriginBlockId(nextBinding.originBlockId);
      }
      next.chartBinding = nextBinding;
    }
    return next;
  });

  const clonedLienzo: HiloLienzoState = {
    objects: remappedLienzoObjects,
    connectors: remapped.connectors,
    comments: srcLienzo.comments.map((c) => ({
      ...c,
      id: newId('cmt'),
      replies: c.replies ? c.replies.map((r) => ({ ...r, id: newId('rpl') })) : undefined,
    })),
    spaces: srcLienzo.spaces.map((s) => ({ ...s, id: newId('spc') })),
    spaceMode: srcLienzo.spaceMode,
    viewport: { ...srcLienzo.viewport },
  };

  const clonedHiloComments: WorkspaceComment[] = (src.comments ?? []).map((c) => ({
    ...c,
    id: newId('cmt'),
    replies: c.replies ? c.replies.map((r) => ({ ...r, id: newId('rpl') })) : undefined,
    anchor:
      c.anchor && c.anchor.kind === 'card' && nodeIdMap[c.anchor.targetId]
        ? { ...c.anchor, targetId: nodeIdMap[c.anchor.targetId] }
        : c.anchor
          ? { ...c.anchor }
          : undefined,
  }));

  const clonedCardLabels =
    src.cardLabels && src.cardLabels.length > 0
      ? cloneCardLabels(src.cardLabels).map((lbl) => ({ ...lbl, id: newId('lbl') }))
      : undefined;

  const duplicated: WeaveSpace = {
    ...src,
    id: newHiloId,
    title: `${src.title} (Copia)`,
    updatedAt: now,
    nodes: clonedNodes,
    edges: clonedEdges,
    strokes: clonedStrokes,
    comments: clonedHiloComments,
    cardLabels: clonedCardLabels,
    lienzo: clonedLienzo,
  };

  return {
    state: {
      ...state,
      weaves: [duplicated, ...state.weaves],
    },
    duplicated,
  };
}

/**
 * Elimina un Hilo permanentemente manteniendo integridad referencial con Entramado (A5:
 * limpia posiciones, Portales de ese Hilo, conexiones a Hilo/Portales y pines anclados).
 */
export function deleteHiloPermanentlyOp(
  state: WorkspaceState,
  hiloId: string
): WorkspaceState {
  const nextWeaves = state.weaves.filter((w) => w.id !== hiloId);
  const hadPosition = Object.prototype.hasOwnProperty.call(state.entramado.positions, hiloId);

  const prevPortals = state.entramado.portals ?? [];
  const removedPortalIds = new Set<string>();
  const nextPortals = prevPortals.filter((p) => {
    if (p.hiloId === hiloId) {
      removedPortalIds.add(p.id);
      return false;
    }
    return true;
  });

  const removedEndpoints = new Set<string>([hiloId, ...removedPortalIds]);
  const nextConnections = state.entramado.connections.filter(
    (c) => !removedEndpoints.has(c.fromHiloId) && !removedEndpoints.has(c.toHiloId)
  );

  const prevComments = state.entramado.comments ?? [];
  const nextComments = prevComments.filter((cmt) => {
    if (!cmt.anchor) return true;
    if (cmt.anchor.kind === 'hilo' && cmt.anchor.targetId === hiloId) return false;
    if (cmt.anchor.kind === 'portal' && removedPortalIds.has(cmt.anchor.targetId)) return false;
    return true;
  });

  if (
    nextWeaves.length === state.weaves.length &&
    !hadPosition &&
    nextPortals.length === prevPortals.length &&
    nextConnections.length === state.entramado.connections.length &&
    nextComments.length === prevComments.length
  ) {
    return state;
  }

  const nextPositions = { ...state.entramado.positions };
  delete nextPositions[hiloId];

  return {
    ...state,
    weaves: nextWeaves,
    entramado: {
      ...state.entramado,
      positions: nextPositions,
      portals: nextPortals,
      connections: nextConnections,
      comments: nextComments,
    },
  };
}

export function deleteFolderOp(
  state: WorkspaceState,
  folderId: string
): WorkspaceState {
  const deletedFolder = state.folders.find((f) => f.id === folderId);
  if (!deletedFolder) return state;
  const nextFolders = state.folders.filter((f) => f.id !== folderId);
  const inheritedProjectId = deletedFolder.projectId ?? null;

  const prevFrames = state.entramado.folderFrames ?? {};
  const hasFrame = Object.prototype.hasOwnProperty.call(prevFrames, folderId);
  const nextFrames = hasFrame ? { ...prevFrames } : prevFrames;
  if (hasFrame) {
    delete nextFrames[folderId];
  }

  const prevComments = state.entramado.comments ?? [];
  const nextComments = prevComments.filter(
    (cmt) => !(cmt.anchor?.kind === 'folder' && cmt.anchor.targetId === folderId)
  );

  return {
    ...state,
    folders: nextFolders,
    // O4-A1.1: preservar projectId de la Carpeta eliminada en sus Hilos al pasar folderId a null
    weaves: state.weaves.map((w) =>
      w.folderId === folderId
        ? {
            ...w,
            folderId: null,
            ...(inheritedProjectId ? { projectId: inheritedProjectId } : {}),
          }
        : w
    ),
    entramado:
      hasFrame || nextComments.length !== prevComments.length
        ? {
            ...state.entramado,
            folderFrames: nextFrames,
            comments: nextComments,
          }
        : state.entramado,
  };
}

export function setCardLabelsOp(
  state: WorkspaceState,
  updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[])
): WorkspaceState {
  const next = typeof updater === 'function' ? updater(state.cardLabels) : updater;
  return { ...state, cardLabels: next };
}

export function setHiddenViewsOp(
  state: WorkspaceState,
  updater: ViewLens[] | ((prev: ViewLens[]) => ViewLens[])
): WorkspaceState {
  const next = typeof updater === 'function' ? updater(state.hiddenViews) : updater;
  return { ...state, hiddenViews: next };
}

export function setDeckPanelsOp(
  state: WorkspaceState,
  updater: DeckPanelItem[] | ((prev: DeckPanelItem[]) => DeckPanelItem[])
): WorkspaceState {
  const next = typeof updater === 'function' ? updater(state.deckPanels) : updater;
  return { ...state, deckPanels: next };
}

export function updateEntramadoOp(
  state: WorkspaceState,
  updater: (prev: EntramadoState) => EntramadoState
): WorkspaceState {
  const next = updater(state.entramado);
  if (next === state.entramado) return state;
  return { ...state, entramado: next };
}

export function updateHiloCommentsOp(
  state: WorkspaceState,
  hiloId: string,
  updater: (prev: WorkspaceComment[]) => WorkspaceComment[],
  now: number = Date.now()
): WorkspaceState {
  return updateHiloById(state, hiloId, (hilo) => {
    const prevComments = hilo.comments ?? [];
    const nextComments = updater(prevComments);
    if (nextComments === prevComments) return hilo;
    return {
      ...hilo,
      comments: nextComments,
      updatedAt: now,
    };
  });
}

/**
 * Fusiona etiquetas entrantes sobre un conjunto base de etiquetas de Hilo (R2-M1):
 * - Si el nombre no existe (case-insensitive), agrega la etiqueta clonada.
 * - Si ya existe una homónima, conserva su `id` y `color` y fusiona sus `defaultProperties`
 *   deduplicando por `name.toLowerCase()` y uniendo `options`.
 */
export function mergeHiloCardLabels(
  baseLabels: CardLabelDef[],
  incomingLabels: CardLabelDef[]
): CardLabelDef[] {
  const result = cloneCardLabels(baseLabels);
  const indexByName = new Map<string, number>();
  result.forEach((lbl, idx) => {
    const key = lbl.name.trim().toLowerCase();
    if (key && !indexByName.has(key)) {
      indexByName.set(key, idx);
    }
  });

  for (const rawInc of incomingLabels) {
    const inc = cloneCardLabels([rawInc])[0];
    const key = inc.name.trim().toLowerCase();
    if (!key) continue;

    const existingIdx = indexByName.get(key);
    if (existingIdx === undefined) {
      indexByName.set(key, result.length);
      result.push(inc);
      continue;
    }

    const existing = result[existingIdx];
    const incProps = inc.defaultProperties ?? [];
    if (incProps.length === 0) continue;

    const mergedProps = existing.defaultProperties
      ? existing.defaultProperties.map((p) => ({
          ...p,
          ...(p.options ? { options: [...p.options] } : {}),
        }))
      : [];
    const propIdxByName = new Map<string, number>();
    mergedProps.forEach((p, idx) => {
      const pKey = p.name.trim().toLowerCase();
      if (pKey && !propIdxByName.has(pKey)) {
        propIdxByName.set(pKey, idx);
      }
    });

    for (const defProp of incProps) {
      const pKey = defProp.name.trim().toLowerCase();
      if (!pKey) continue;
      const pIdx = propIdxByName.get(pKey);
      if (pIdx === undefined) {
        propIdxByName.set(pKey, mergedProps.length);
        mergedProps.push({
          ...defProp,
          ...(defProp.options ? { options: [...defProp.options] } : {}),
        });
      } else if (defProp.options && defProp.options.length > 0) {
        const currentProp = mergedProps[pIdx];
        mergedProps[pIdx] = {
          ...currentProp,
          options: Array.from(
            new Set([...(currentProp.options ?? []), ...defProp.options])
          ),
        };
      }
    }

    result[existingIdx] = {
      ...existing,
      defaultProperties: mergedProps.length > 0 ? mergedProps : existing.defaultProperties,
    };
  }

  return result;
}

/**
 * Actualiza las etiquetas aisladas de un Hilo (`weave.cardLabels`, C1).
 */
export function setHiloCardLabelsOp(
  state: WorkspaceState,
  hiloId: string,
  updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[]),
  now: number = Date.now()
): WorkspaceState {
  return updateHiloById(state, hiloId, (hilo) => {
    const base = hilo.cardLabels ?? state.cardLabels;
    const next = typeof updater === 'function' ? updater(base) : updater;
    if (next === hilo.cardLabels) return hilo;
    return {
      ...hilo,
      cardLabels: cloneCardLabels(next),
      updatedAt: now,
    };
  });
}

export interface HybridTemplateInsertPayload {
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  lienzo: HiloLienzoState;
  cardLabels: CardLabelDef[];
}

export interface InsertHybridTemplateOptions {
  viewportCenter?: { x: number; y: number };
  now?: number;
}

export interface HybridTemplateInsertReceipt {
  hiloId: string;
  cardIds: string[];
  edgeIds: string[];
  objectIds: string[];
  connectorIds: string[];
  /** Conserva exactamente `undefined` si `targetHilo.cardLabels` era `undefined` (R2-m1). */
  prevCardLabels: CardLabelDef[] | undefined;
}

function computeLienzoCenterForInsert(existingObjects: LienzoObject[]): { x: number; y: number } {
  if (existingObjects.length === 0) {
    return { x: 460, y: 300 };
  }
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const o of existingObjects) {
    if (o.x + o.width > maxX) maxX = o.x + o.width;
    if (o.y < minY) minY = o.y;
    if (o.y + o.height > maxY) maxY = o.y + o.height;
  }
  return {
    x: Math.round(maxX + 420),
    y: Math.round((minY + maxY) / 2),
  };
}

function shiftObjectsToCenter(
  objects: LienzoObject[],
  targetCenter: { x: number; y: number }
): LienzoObject[] {
  if (objects.length === 0) return [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const o of objects) {
    if (o.x < minX) minX = o.x;
    if (o.y < minY) minY = o.y;
    if (o.x + o.width > maxX) maxX = o.x + o.width;
    if (o.y + o.height > maxY) maxY = o.y + o.height;
  }
  const bboxCenterX = (minX + maxX) / 2;
  const bboxCenterY = (minY + maxY) / 2;
  const dx = Math.round(targetCenter.x - bboxCenterX);
  const dy = Math.round(targetCenter.y - bboxCenterY);
  if (dx === 0 && dy === 0) return objects;
  return objects.map((o) => ({
    ...o,
    x: o.x + dx,
    y: o.y + dy,
    ...(o.points ? { points: o.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) } : {}),
  }));
}

/**
 * Inserta atómicamente una plantilla híbrida (tarjetas + edges + etiquetas aisladas + Lienzo)
 * dentro de un Hilo existente sin sobrescribir ni contaminar `state.cardLabels` global (A3 / R2-M1 / R2-m1).
 */
export function insertHybridTemplateIntoHiloOp(
  state: WorkspaceState,
  hiloId: string,
  payload: HybridTemplateInsertPayload,
  options: InsertHybridTemplateOptions = {}
): { state: WorkspaceState; receipt: HybridTemplateInsertReceipt | null } {
  const targetHilo = state.weaves.find((w) => w.id === hiloId);
  if (!targetHilo) return { state, receipt: null };

  const now = options.now ?? Date.now();
  const prevCardLabels =
    targetHilo.cardLabels !== undefined ? cloneCardLabels(targetHilo.cardLabels) : undefined;

  const existingNodeIds = new Set(targetHilo.nodes.map((n) => n.id));
  const nodeOffsetY =
    targetHilo.nodes.length > 0
      ? Math.max(...targetHilo.nodes.map((n) => n.y)) + 220
      : 0;

  const addedNodes: WeaveCardNode[] = payload.nodes
    .filter((n) => !existingNodeIds.has(n.id))
    .map((n) => ({
      ...n,
      y: n.y + nodeOffsetY,
      createdAt: n.createdAt ?? now,
      updatedAt: now,
    }));

  const existingEdgeIds = new Set(targetHilo.edges.map((e) => e.id));
  const validNodeIds = new Set([
    ...targetHilo.nodes.map((n) => n.id),
    ...addedNodes.map((n) => n.id),
  ]);
  const addedEdges: WeaveEdge[] = payload.edges.filter(
    (e) => !existingEdgeIds.has(e.id) && validNodeIds.has(e.source) && validNodeIds.has(e.target)
  );

  const currentLienzo = targetHilo.lienzo ?? createEmptyLienzoState();
  const targetCenter =
    options.viewportCenter ?? computeLienzoCenterForInsert(currentLienzo.objects);
  const existingObjIds = new Set(currentLienzo.objects.map((o) => o.id));
  const freshObjects = payload.lienzo.objects.filter((o) => !existingObjIds.has(o.id));
  const shiftedObjects = shiftObjectsToCenter(freshObjects, targetCenter);

  const existingConnIds = new Set(currentLienzo.connectors.map((c) => c.id));
  const freshConnectors = payload.lienzo.connectors.filter((c) => !existingConnIds.has(c.id));

  const batchCommands: LienzoCommand[] = [];
  if (shiftedObjects.length > 0) {
    batchCommands.push({ type: 'addObjects', objects: shiftedObjects });
  }
  for (const connector of freshConnectors) {
    batchCommands.push({ type: 'addConnector', connector });
  }

  const nextLienzo =
    batchCommands.length > 0
      ? applyLienzoCommand(currentLienzo, { type: 'batch', commands: batchCommands })
      : currentLienzo;

  const nextCardLabels =
    payload.cardLabels.length > 0
      ? mergeHiloCardLabels(targetHilo.cardLabels ?? state.cardLabels, payload.cardLabels)
      : targetHilo.cardLabels;

  const nextState = updateHiloById(state, hiloId, (hilo) => ({
    ...hilo,
    nodes: addedNodes.length > 0 ? [...hilo.nodes, ...addedNodes] : hilo.nodes,
    edges: addedEdges.length > 0 ? [...hilo.edges, ...addedEdges] : hilo.edges,
    cardLabels: nextCardLabels,
    lienzo: nextLienzo,
    updatedAt: now,
  }));

  return {
    state: nextState,
    receipt: {
      hiloId,
      cardIds: addedNodes.map((n) => n.id),
      edgeIds: addedEdges.map((e) => e.id),
      objectIds: shiftedObjects.map((o) => o.id),
      connectorIds: freshConnectors.map((c) => c.id),
      prevCardLabels,
    },
  };
}

/**
 * Revierte atómicamente una inserción híbrida en un Hilo existente,
 * restaurando `prevCardLabels` exacto (incluido `undefined`, R2-m1).
 */
export function revertHybridTemplateInsertOp(
  state: WorkspaceState,
  receipt: HybridTemplateInsertReceipt,
  now: number = Date.now()
): WorkspaceState {
  const cardIdSet = new Set(receipt.cardIds);
  const edgeIdSet = new Set(receipt.edgeIds);
  const objIdSet = new Set(receipt.objectIds);
  const connIdSet = new Set(receipt.connectorIds);

  return updateHiloById(state, receipt.hiloId, (hilo) => {
    const nextNodes =
      cardIdSet.size > 0 ? hilo.nodes.filter((n) => !cardIdSet.has(n.id)) : hilo.nodes;
    const nextEdges =
      edgeIdSet.size > 0 || cardIdSet.size > 0
        ? hilo.edges.filter(
            (e) =>
              !edgeIdSet.has(e.id) && !cardIdSet.has(e.source) && !cardIdSet.has(e.target)
          )
        : hilo.edges;

    const currentLienzo = hilo.lienzo ?? createEmptyLienzoState();
    const removedObjects = currentLienzo.objects.filter((o) => objIdSet.has(o.id));
    const removedConnectors = currentLienzo.connectors.filter((c) => connIdSet.has(c.id));
    const revertCommands: LienzoCommand[] = [
      ...removedConnectors.map((connector) => ({ type: 'removeConnector' as const, connector })),
      ...(removedObjects.length > 0
        ? [{ type: 'removeObjects' as const, objects: removedObjects }]
        : []),
    ];
    const nextLienzo =
      revertCommands.length > 0
        ? applyLienzoCommand(currentLienzo, { type: 'batch', commands: revertCommands })
        : currentLienzo;

    return {
      ...hilo,
      nodes: nextNodes,
      edges: nextEdges,
      cardLabels:
        receipt.prevCardLabels !== undefined
          ? cloneCardLabels(receipt.prevCardLabels)
          : undefined,
      lienzo: nextLienzo,
      updatedAt: now,
    };
  });
}

// ============================================================================
// OPERACIONES PURAS LIVIANAS DE PATRONES (Punto 2 — C2.1 / A1 / M2)
// ============================================================================

/**
 * Aplica de forma estrictamente aditiva y atómica un Patrón ya instanciado:
 * - C2.1: congela primero en `entramado.positions` las posiciones resueltas de los Hilos
 *   preexistentes que no tenían entrada explícita (cero desplazamiento fantasma).
 * - Inserta 1 Carpeta, N Hilos, posiciones, conexiones, Portales y marco opcional.
 */
export function applyPatternToWorkspaceOp(
  state: WorkspaceState,
  payload: InstantiatedPatternPayload,
  now: number = Date.now()
): { state: WorkspaceState; receipt: PatternApplyReceipt } {
  const activeExisting = state.weaves.filter((w) => !w.trashed);
  const defaultPrevPositions = computeDefaultEntramadoPositions(activeExisting, state.folders);

  const nextPositions: Record<string, { x: number; y: number }> = {
    ...state.entramado.positions,
  };
  for (const w of activeExisting) {
    if (!Object.prototype.hasOwnProperty.call(nextPositions, w.id)) {
      const resolved = defaultPrevPositions[w.id];
      if (resolved) {
        nextPositions[w.id] = { x: resolved.x, y: resolved.y };
      }
    }
  }
  for (const [hiloId, pos] of Object.entries(payload.entramadoPositions)) {
    nextPositions[hiloId] = { x: pos.x, y: pos.y };
  }

  const existingProjects = state.projects ?? [];
  let nextProjects = existingProjects;
  let resolvedProjectId: string | null = null;
  let createdProjectId: string | undefined;

  if (payload.createProject) {
    const freshProject: WeaveProject = {
      ...payload.createProject,
      createdAt: payload.createProject.createdAt || now,
      updatedAt: now,
    };
    nextProjects = [...existingProjects, freshProject];
    resolvedProjectId = freshProject.id;
    createdProjectId = freshProject.id;
  } else if (
    payload.targetProjectId &&
    existingProjects.some((p) => p.id === payload.targetProjectId)
  ) {
    resolvedProjectId = payload.targetProjectId;
  }

  const stampedFolder = {
    ...payload.folder,
    ...(resolvedProjectId ? { projectId: resolvedProjectId } : {}),
  };

  const stampedWeaves = payload.weaves.map((w) => {
    const { projectId: _omit, ...rest } = w;
    return {
      ...rest,
      folderId: stampedFolder.id,
      updatedAt: now,
    };
  });

  const nextFolderFrames = { ...(state.entramado.folderFrames ?? {}) };
  if (payload.entramadoFolderFrame) {
    nextFolderFrames[stampedFolder.id] = { ...payload.entramadoFolderFrame };
  }

  const nextState: WorkspaceState = {
    ...state,
    ...(nextProjects.length > 0 ? { projects: nextProjects } : {}),
    folders: [...state.folders, stampedFolder],
    weaves: [...stampedWeaves, ...state.weaves],
    entramado: {
      ...state.entramado,
      positions: nextPositions,
      connections: [...state.entramado.connections, ...payload.entramadoConnections],
      portals: [...(state.entramado.portals ?? []), ...payload.entramadoPortals],
      folderFrames: nextFolderFrames,
    },
  };

  return {
    state: nextState,
    receipt: {
      patternTitle: payload.patternTitle,
      createdFolderId: stampedFolder.id,
      createdHiloIds: stampedWeaves.map((w) => w.id),
      createdPortalIds: payload.entramadoPortals.map((p) => p.id),
      createdConnectionIds: payload.entramadoConnections.map((c) => c.id),
      executiveHiloId: payload.executiveHiloId,
      ...(createdProjectId ? { createdProjectId } : {}),
    },
  };
}

/**
 * Revierte atómicamente un Patrón aplicado sin alterar Hilos o ediciones externas (C2.1 / M2 / D4.6).
 */
export function revertPatternApplyOp(
  state: WorkspaceState,
  receipt: PatternApplyReceipt
): WorkspaceState {
  const hiloIdSet = new Set(receipt.createdHiloIds);
  const portalIdSet = new Set(receipt.createdPortalIds);
  const connIdSet = new Set(receipt.createdConnectionIds);
  const removedEndpoints = new Set<string>([
    ...receipt.createdHiloIds,
    ...receipt.createdPortalIds,
  ]);

  const nextFolders = state.folders.filter((f) => f.id !== receipt.createdFolderId);
  const nextWeaves = state.weaves.filter((w) => !hiloIdSet.has(w.id));

  let nextProjects = state.projects;
  let removedProjectId: string | null = null;
  if (receipt.createdProjectId && state.projects) {
    const hasOtherFolders = nextFolders.some((f) => f.projectId === receipt.createdProjectId);
    const hasOtherWeaves = nextWeaves.some((w) => w.projectId === receipt.createdProjectId);
    if (!hasOtherFolders && !hasOtherWeaves) {
      nextProjects = state.projects.filter((p) => p.id !== receipt.createdProjectId);
      removedProjectId = receipt.createdProjectId;
    }
  }

  const nextPositions = { ...state.entramado.positions };
  for (const id of receipt.createdHiloIds) {
    delete nextPositions[id];
  }

  const nextPortals = (state.entramado.portals ?? []).filter(
    (p) => !portalIdSet.has(p.id) && !hiloIdSet.has(p.hiloId)
  );

  const nextConnections = state.entramado.connections.filter(
    (c) =>
      !connIdSet.has(c.id) &&
      !removedEndpoints.has(c.fromHiloId) &&
      !removedEndpoints.has(c.toHiloId)
  );

  const nextFolderFrames = { ...(state.entramado.folderFrames ?? {}) };
  delete nextFolderFrames[receipt.createdFolderId];
  if (removedProjectId) {
    delete nextFolderFrames[getUnfiledFrameKey(removedProjectId)];
  }

  let nextProjectViewports = state.entramado.projectViewports;
  if (removedProjectId && nextProjectViewports && removedProjectId in nextProjectViewports) {
    const copy = { ...nextProjectViewports };
    delete copy[removedProjectId];
    nextProjectViewports = Object.keys(copy).length > 0 ? copy : undefined;
  }

  const nextComments = (state.entramado.comments ?? []).filter((cmt) => {
    if (!cmt.anchor) return true;
    if (cmt.anchor.kind === 'folder' && cmt.anchor.targetId === receipt.createdFolderId) {
      return false;
    }
    if (
      removedProjectId &&
      cmt.anchor.kind === 'folder' &&
      cmt.anchor.targetId === getUnfiledFrameKey(removedProjectId)
    ) {
      return false;
    }
    if (cmt.anchor.kind === 'hilo' && hiloIdSet.has(cmt.anchor.targetId)) return false;
    if (cmt.anchor.kind === 'portal' && portalIdSet.has(cmt.anchor.targetId)) return false;
    return true;
  });

  const { projects: _prevProjects, ...restState } = state;
  const { projectViewports: _prevPvp, ...restEntramado } = state.entramado;

  return {
    ...restState,
    ...(nextProjects && nextProjects.length > 0 ? { projects: nextProjects } : {}),
    folders: nextFolders,
    weaves: nextWeaves,
    entramado: {
      ...restEntramado,
      positions: nextPositions,
      portals: nextPortals,
      connections: nextConnections,
      folderFrames: nextFolderFrames,
      comments: nextComments,
      ...(nextProjectViewports ? { projectViewports: nextProjectViewports } : {}),
    },
  };
}

export function saveCustomPatternOp(
  state: WorkspaceState,
  pattern: CustomPatternDefinition
): WorkspaceState {
  const prev = state.customPatterns ?? [];
  const exists = prev.some((p) => p.id === pattern.id);
  const next = exists
    ? prev.map((p) => (p.id === pattern.id ? pattern : p))
    : [pattern, ...prev];
  return {
    ...state,
    customPatterns: next,
  };
}

export function deleteCustomPatternOp(
  state: WorkspaceState,
  patternId: string
): WorkspaceState {
  const prev = state.customPatterns ?? [];
  const next = prev.filter((p) => p.id !== patternId);
  if (next.length === prev.length) return state;
  return {
    ...state,
    customPatterns: next.length > 0 ? next : undefined,
  };
}

// ============================================================================
// NUDOS — EJECUCIÓN ATÓMICA POR DELTAS Y REVERTIR CON GUARD OPTIMISTA (C3 / R3-M1)
// ============================================================================

function cloneCardProperty(prop: CardProperty): CardProperty {
  return {
    ...prop,
    ...(prop.options ? { options: [...prop.options] } : {}),
    ...(Array.isArray(prop.value) ? { value: [...prop.value] } : {}),
  };
}

function areCardPropertyValuesEqual(
  a: CardProperty['value'] | undefined,
  b: CardProperty['value'] | undefined
): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => item === b[idx]);
  }
  return a === b;
}

/**
 * Aplica en lote un conjunto de acciones asistidas de Nudos sobre uno o múltiples Hilos,
 * guardando únicamente deltas inversos por campo (con valor `next*` para guard optimista R3-M1).
 */
export function applyNudoRuleActionsOp(
  state: WorkspaceState,
  actions: ResolvedNudoAction[],
  now: number = Date.now()
): { state: WorkspaceState; receipt: NudoRuleApplyReceipt } {
  if (actions.length === 0) {
    return {
      state,
      receipt: { appliedCount: 0, affectedHiloIds: [], deltas: [] },
    };
  }

  const actionsByHilo = new Map<string, ResolvedNudoAction[]>();
  for (const act of actions) {
    const list = actionsByHilo.get(act.targetHiloId) ?? [];
    list.push(act);
    actionsByHilo.set(act.targetHiloId, list);
  }

  const deltas: NudoCardDeltaRevert[] = [];
  const affectedHiloSet = new Set<string>();
  let stateChanged = false;

  const nextWeaves = state.weaves.map((weave) => {
    const hiloActions = actionsByHilo.get(weave.id);
    if (!hiloActions || hiloActions.length === 0) return weave;

    const actionsByCard = new Map<string, ResolvedNudoAction[]>();
    for (const act of hiloActions) {
      const list = actionsByCard.get(act.targetCardId) ?? [];
      list.push(act);
      actionsByCard.set(act.targetCardId, list);
    }

    let weaveChanged = false;
    const nextNodes = weave.nodes.map((card) => {
      const cardActions = actionsByCard.get(card.id);
      if (!cardActions || cardActions.length === 0) return card;

      let nextCard = card;
      let cardChanged = false;

      for (const act of cardActions) {
        if (act.action.kind === 'set-status' && act.coercedStatus) {
          if (nextCard.status !== act.coercedStatus) {
            deltas.push({
              hiloId: weave.id,
              cardId: card.id,
              field: 'status',
              prevStatus: nextCard.status,
              nextStatus: act.coercedStatus,
            });
            nextCard = { ...nextCard, status: act.coercedStatus, updatedAt: now };
            cardChanged = true;
          }
        } else if (act.action.kind === 'set-priority' && act.coercedPriority) {
          if (nextCard.priority !== act.coercedPriority) {
            deltas.push({
              hiloId: weave.id,
              cardId: card.id,
              field: 'priority',
              prevPriority: nextCard.priority,
              nextPriority: act.coercedPriority,
            });
            nextCard = { ...nextCard, priority: act.coercedPriority, updatedAt: now };
            cardChanged = true;
          }
        } else if (act.action.kind === 'shift-due-date' && act.coercedDueDate) {
          if ((nextCard.dueDate ?? '') !== act.coercedDueDate) {
            deltas.push({
              hiloId: weave.id,
              cardId: card.id,
              field: 'dueDate',
              prevDueDate: nextCard.dueDate,
              nextDueDate: act.coercedDueDate,
            });
            nextCard = { ...nextCard, dueDate: act.coercedDueDate, updatedAt: now };
            cardChanged = true;
          }
        } else if (act.action.kind === 'set-property' && act.coercedProperty) {
          const propName = act.coercedProperty.name;
          const propKey = propName.trim().toLowerCase();
          const currentProps = nextCard.properties ?? [];
          const existingIdx = currentProps.findIndex(
            (p) => p.name.trim().toLowerCase() === propKey
          );
          const existing = existingIdx >= 0 ? currentProps[existingIdx] : undefined;
          const nextProp = cloneCardProperty(act.coercedProperty);
          if (existing && areCardPropertyValuesEqual(existing.value, nextProp.value)) {
            continue;
          }

          const updatedProps =
            existingIdx >= 0
              ? currentProps.map((p, idx) =>
                  idx === existingIdx
                    ? { ...p, value: nextProp.value, ...(nextProp.options ? { options: nextProp.options } : {}) }
                    : p
                )
              : [...currentProps, nextProp];

          const persistedProp =
            existingIdx >= 0 ? cloneCardProperty(updatedProps[existingIdx]) : nextProp;

          deltas.push({
            hiloId: weave.id,
            cardId: card.id,
            field: 'property',
            propertyName: propName,
            hadProp: Boolean(existing),
            prevProp: existing ? cloneCardProperty(existing) : undefined,
            nextProp: persistedProp,
          });
          nextCard = { ...nextCard, properties: updatedProps, updatedAt: now };
          cardChanged = true;
        }
      }

      if (cardChanged) {
        weaveChanged = true;
        return nextCard;
      }
      return card;
    });

    if (!weaveChanged) return weave;
    stateChanged = true;
    affectedHiloSet.add(weave.id);
    return {
      ...weave,
      nodes: nextNodes,
      updatedAt: now,
    };
  });

  return {
    state: stateChanged ? { ...state, weaves: nextWeaves } : state,
    receipt: {
      appliedCount: deltas.length,
      affectedHiloIds: Array.from(affectedHiloSet),
      deltas,
    },
  };
}

/**
 * Revierte atómicamente los deltas de una ejecución de Reglas Asistidas con guard optimista (R3-M1):
 * solo revierte un campo si su valor actual sigue coincidiendo con el valor aplicado (`next*`),
 * evitando pisar ediciones manuales posteriores sobre el mismo campo.
 */
export function revertNudoRuleActionsOp(
  state: WorkspaceState,
  receipt: NudoRuleApplyReceipt,
  now: number = Date.now()
): { state: WorkspaceState; result: NudoRuleRevertResult } {
  if (receipt.deltas.length === 0) {
    return { state, result: { revertedCount: 0, skippedCount: 0 } };
  }

  let revertedCount = 0;
  let skippedCount = 0;
  let nextWeaves = state.weaves;
  let anyChanged = false;

  // Recorrer en orden inverso para revertir deltas encadenados correctamente
  for (let i = receipt.deltas.length - 1; i >= 0; i--) {
    const delta = receipt.deltas[i];
    const weaveIdx = nextWeaves.findIndex((w) => w.id === delta.hiloId);
    if (weaveIdx < 0) {
      skippedCount += 1;
      continue;
    }
    const weave = nextWeaves[weaveIdx];
    const cardIdx = weave.nodes.findIndex((n) => n.id === delta.cardId);
    if (cardIdx < 0) {
      skippedCount += 1;
      continue;
    }

    const card = weave.nodes[cardIdx];
    let updatedCard: WeaveCardNode | null = null;

    if (delta.field === 'status') {
      if (card.status === delta.nextStatus && delta.prevStatus) {
        updatedCard = { ...card, status: delta.prevStatus, updatedAt: now };
      }
    } else if (delta.field === 'priority') {
      if (card.priority === delta.nextPriority && delta.prevPriority) {
        updatedCard = { ...card, priority: delta.prevPriority, updatedAt: now };
      }
    } else if (delta.field === 'dueDate') {
      if (card.dueDate === delta.nextDueDate) {
        updatedCard = { ...card, dueDate: delta.prevDueDate ?? '', updatedAt: now };
      }
    } else if (delta.field === 'property' && delta.propertyName) {
      const propKey = delta.propertyName.trim().toLowerCase();
      const props = card.properties ?? [];
      const propIdx = props.findIndex((p) => p.name.trim().toLowerCase() === propKey);
      const currentProp = propIdx >= 0 ? props[propIdx] : undefined;
      if (
        currentProp &&
        delta.nextProp &&
        areCardPropertyValuesEqual(currentProp.value, delta.nextProp.value)
      ) {
        if (delta.hadProp && delta.prevProp) {
          const restored = cloneCardProperty(delta.prevProp);
          const nextProps = props.map((p, idx) => (idx === propIdx ? restored : p));
          updatedCard = { ...card, properties: nextProps, updatedAt: now };
        } else {
          const nextProps = props.filter((_, idx) => idx !== propIdx);
          updatedCard = { ...card, properties: nextProps, updatedAt: now };
        }
      }
    }

    if (!updatedCard) {
      skippedCount += 1;
      continue;
    }

    revertedCount += 1;
    anyChanged = true;
    const nextNodes = weave.nodes.slice();
    nextNodes[cardIdx] = updatedCard;
    if (nextWeaves === state.weaves) {
      nextWeaves = state.weaves.slice();
    }
    nextWeaves[weaveIdx] = {
      ...weave,
      nodes: nextNodes,
      updatedAt: now,
    };
  }

  return {
    state: anyChanged ? { ...state, weaves: nextWeaves } : state,
    result: { revertedCount, skippedCount },
  };
}

// ============================================================================
// OPERACIONES PURAS DE PROYECTOS (Ola 4 — D4.1 / D4.2 / O4-C1)
// ============================================================================

export type DeleteProjectMode = 'unassign' | 'trash-hilos';

export function createProjectOp(
  state: WorkspaceState,
  project: WeaveProject
): WorkspaceState {
  const prev = state.projects ?? [];
  if (prev.some((p) => p.id === project.id)) return state;
  return {
    ...state,
    projects: [...prev, { ...project }],
  };
}

export function updateProjectOp(
  state: WorkspaceState,
  projectId: string,
  patch: Partial<Pick<WeaveProject, 'name' | 'description' | 'color'>>,
  now: number = Date.now()
): WorkspaceState {
  const prev = state.projects ?? [];
  let changed = false;
  const nextProjects = prev.map((p) => {
    if (p.id !== projectId) return p;
    changed = true;
    return {
      ...p,
      ...(patch.name !== undefined ? { name: patch.name.trim() || p.name } : {}),
      ...(patch.description !== undefined
        ? patch.description.trim()
          ? { description: patch.description.trim() }
          : { description: undefined }
        : {}),
      ...(patch.color !== undefined ? { color: patch.color } : {}),
      updatedAt: now,
    };
  });
  return changed ? { ...state, projects: nextProjects } : state;
}

/**
 * Elimina un Proyecto en uno de los 2 modos explícitos (D4.2):
 * - `'unassign'`: sus Carpetas e Hilos pasan a «Sin proyecto» sin borrar datos.
 * - `'trash-hilos'`: todos los Hilos cuya pertenencia efectiva es este Proyecto pasan a Papelera
 *   y las Carpetas se desvinculan (`projectId: null`) para restauración limpia.
 * Limpia también `projectViewports[projectId]`, `folderFrames['__unfiled__:<projectId>']` y comentarios anclados.
 */
export function deleteProjectOp(
  state: WorkspaceState,
  projectId: string,
  mode: DeleteProjectMode = 'unassign',
  now: number = Date.now()
): WorkspaceState {
  const prevProjects = state.projects ?? [];
  if (!prevProjects.some((p) => p.id === projectId)) return state;

  const foldersById = new Map(state.folders.map((f) => [f.id, f]));
  const nextProjects = prevProjects.filter((p) => p.id !== projectId);
  const nextFolders = state.folders.map((f) =>
    f.projectId === projectId ? { ...f, projectId: null } : f
  );

  const nextWeaves = state.weaves.map((w) => {
    const effectiveProjectId = resolveHiloProjectId(w, foldersById);
    if (effectiveProjectId !== projectId) return w;
    const { projectId: _omit, ...rest } = w;
    if (mode === 'trash-hilos') {
      return {
        ...rest,
        trashed: true,
        updatedAt: now,
      };
    }
    return rest;
  });

  const unfiledKey = getUnfiledFrameKey(projectId);
  const prevFrames = state.entramado.folderFrames ?? {};
  const nextFrames = { ...prevFrames };
  delete nextFrames[unfiledKey];

  let nextProjectViewports = state.entramado.projectViewports;
  if (nextProjectViewports && projectId in nextProjectViewports) {
    const copy = { ...nextProjectViewports };
    delete copy[projectId];
    nextProjectViewports = Object.keys(copy).length > 0 ? copy : undefined;
  }

  const nextComments = (state.entramado.comments ?? []).filter(
    (cmt) => !(cmt.anchor?.kind === 'folder' && cmt.anchor.targetId === unfiledKey)
  );

  const { projects: _prevProjects, ...restState } = state;
  const { projectViewports: _prevPvp, ...restEntramado } = state.entramado;

  return {
    ...restState,
    ...(nextProjects.length > 0 ? { projects: nextProjects } : {}),
    folders: nextFolders,
    weaves: nextWeaves,
    entramado: {
      ...restEntramado,
      folderFrames: nextFrames,
      comments: nextComments,
      ...(nextProjectViewports ? { projectViewports: nextProjectViewports } : {}),
    },
  };
}

export function moveFolderToProjectOp(
  state: WorkspaceState,
  folderId: string,
  projectId: string | null
): WorkspaceState {
  if (projectId && !(state.projects ?? []).some((p) => p.id === projectId)) {
    return state;
  }
  let changed = false;
  const nextFolders = state.folders.map((f) => {
    if (f.id !== folderId) return f;
    if ((f.projectId ?? null) === (projectId ?? null)) return f;
    changed = true;
    return { ...f, projectId: projectId ?? null };
  });
  if (!changed) return state;

  // Limpiar projectId redundante en Hilos dentro de esta Carpeta (heredan de la Carpeta)
  const nextWeaves = state.weaves.map((w) => {
    if (w.folderId !== folderId || w.projectId === undefined) return w;
    const { projectId: _omit, ...rest } = w;
    return rest;
  });

  return {
    ...state,
    folders: nextFolders,
    weaves: nextWeaves,
  };
}

export function moveHiloToProjectOp(
  state: WorkspaceState,
  hiloId: string,
  projectId: string | null,
  now: number = Date.now()
): WorkspaceState {
  if (projectId && !(state.projects ?? []).some((p) => p.id === projectId)) {
    return state;
  }
  const foldersById = new Map(state.folders.map((f) => [f.id, f]));
  let changed = false;

  const nextWeaves = state.weaves.map((w) => {
    if (w.id !== hiloId) return w;
    const currentFolder = w.folderId ? foldersById.get(w.folderId) : undefined;
    // Si la carpeta actual ya pertenece al Proyecto destino, no hace falta sacarlo de la carpeta
    if (currentFolder && (currentFolder.projectId ?? null) === (projectId ?? null)) {
      if (w.projectId === undefined) return w;
      changed = true;
      const { projectId: _omit, ...rest } = w;
      return { ...rest, updatedAt: now };
    }
    changed = true;
    const { projectId: _omit, ...rest } = w;
    return {
      ...rest,
      folderId: null,
      ...(projectId ? { projectId } : {}),
      updatedAt: now,
    };
  });

  return changed ? { ...state, weaves: nextWeaves } : state;
}

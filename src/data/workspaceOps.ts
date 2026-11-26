import {
  createEmptyLienzoState,
  type EntramadoState,
  type HiloLienzoState,
  type LienzoCommand,
  type LienzoObject,
  type LienzoViewport,
  type WorkspaceComment,
} from '../types/lienzo';
import { newId, remapIds } from '../utils/ids';
import type {
  CardLabelDef,
  DeckPanelItem,
  HiloViewMode,
  ViewLens,
  WeaveCardNode,
  WeaveEdge,
  WeaveSpace,
  WeaveStroke,
  WorkspaceState,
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

  const clonedNodes: WeaveCardNode[] = src.nodes.map((node) => {
    const nextNodeId = newId('n');
    nodeIdMap[node.id] = nextNodeId;
    return {
      ...node,
      id: nextNodeId,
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
    if (next.chartBinding?.sourceHiloId === src.id) {
      next.chartBinding = { ...next.chartBinding, sourceHiloId: newHiloId };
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

  const duplicated: WeaveSpace = {
    ...src,
    id: newHiloId,
    title: `${src.title} (Copia)`,
    updatedAt: now,
    nodes: clonedNodes,
    edges: clonedEdges,
    strokes: clonedStrokes,
    comments: clonedHiloComments,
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
 * Elimina un Hilo permanentemente manteniendo integridad referencial con Entramado.
 */
export function deleteHiloPermanentlyOp(
  state: WorkspaceState,
  hiloId: string
): WorkspaceState {
  const nextWeaves = state.weaves.filter((w) => w.id !== hiloId);
  const hadPosition = Object.prototype.hasOwnProperty.call(state.entramado.positions, hiloId);
  const nextConnections = state.entramado.connections.filter(
    (c) => c.fromHiloId !== hiloId && c.toHiloId !== hiloId
  );

  if (
    nextWeaves.length === state.weaves.length &&
    !hadPosition &&
    nextConnections.length === state.entramado.connections.length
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
      connections: nextConnections,
    },
  };
}

export function deleteFolderOp(
  state: WorkspaceState,
  folderId: string
): WorkspaceState {
  const nextFolders = state.folders.filter((f) => f.id !== folderId);
  if (nextFolders.length === state.folders.length) return state;
  return {
    ...state,
    folders: nextFolders,
    weaves: state.weaves.map((w) =>
      w.folderId === folderId ? { ...w, folderId: null } : w
    ),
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

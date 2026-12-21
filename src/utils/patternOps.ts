import { isMediaUri } from '../data/mediaStore';
import {
  cloneCardLabels,
  type CardLabelDef,
  type CardProperty,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveFolder,
  type WeaveSpace,
  type WorkspaceState,
} from '../data/store';
import { PRINCIPAL_TEMPLATES } from '../data/templates/catalog';
import type { TemplatePopulateMode } from '../data/templates/types';
import {
  createEmptyLienzoState,
  type EntramadoConnection,
  type EntramadoFolderRect,
  type EntramadoPortal,
  type EntramadoPosition,
  type EntramadoState,
  type HiloLienzoState,
  type LienzoObject,
} from '../types/lienzo';
import type {
  BuiltinPatternDefinition,
  CustomPatternCaptureMode,
  CustomPatternDefinition,
  CustomPatternFolderFrame,
  CustomPatternHiloSnapshot,
  InstantiatedPatternPayload,
  PatternEntramadoConnectionDef,
  PatternEntramadoNodeLayout,
  PatternEntramadoPortalDef,
  TramaPatternExportPayload,
} from '../types/patterns';
import {
  computeDefaultEntramadoPositions,
  computeEntramadoFreeOrigin,
} from './entramadoLayout';
import {
  cloneNudoConnectorFields,
  cloneNudoObjectConfigs,
  newId,
  remapIds,
} from './ids';
import { sanitizeHtml } from './sanitizeHtml';
import { instantiatePrincipalTemplate } from './templateToHilo';

const PRINCIPAL_BY_ID = new Map(PRINCIPAL_TEMPLATES.map((tpl) => [tpl.id, tpl]));

function cloneProperty(prop: CardProperty): CardProperty {
  return {
    ...prop,
    ...(Array.isArray(prop.value) ? { value: [...prop.value] } : {}),
    ...(prop.options ? { options: [...prop.options] } : {}),
  };
}

function neutralizeProperty(prop: CardProperty): CardProperty {
  let neutralValue: CardProperty['value'];
  switch (prop.type) {
    case 'number':
      neutralValue = 0;
      break;
    case 'checkbox':
      neutralValue = false;
      break;
    case 'multiselect':
      neutralValue = [];
      break;
    case 'select':
      neutralValue = prop.options?.[0] ?? '';
      break;
    default:
      neutralValue = '';
      break;
  }
  return {
    ...prop,
    id: newId('prop'),
    value: neutralValue,
    ...(prop.endDate !== undefined ? { endDate: '' } : {}),
    ...(prop.options ? { options: [...prop.options] } : {}),
  };
}

function cloneNodeWithNewId(
  node: WeaveCardNode,
  nextId: string,
  originBlockMap: Record<string, string>,
  now: number
): WeaveCardNode {
  const nextOrigin = node.originBlockId
    ? (originBlockMap[node.originBlockId] ??
      (originBlockMap[node.originBlockId] = newId('blk')))
    : undefined;

  return {
    ...node,
    id: nextId,
    tags: [...(node.tags ?? [])],
    ...(node.media ? { media: { ...node.media } } : {}),
    ...(node.properties ? { properties: node.properties.map(cloneProperty) } : {}),
    ...(node.docTables
      ? {
          docTables: node.docTables.map((tb) => ({
            id: newId('dtbl'),
            headers: [...tb.headers],
            rows: tb.rows.map((r) => [...r]),
          })),
        }
      : {}),
    ...(node.checklist
      ? { checklist: node.checklist.map((c) => ({ ...c, id: newId('chk') })) }
      : {}),
    ...(nextOrigin ? { originBlockId: nextOrigin } : { originBlockId: undefined }),
    createdAt: now,
    updatedAt: now,
  };
}

function remapHiloLienzoForPattern(
  lienzo: HiloLienzoState,
  slotIdMap: Record<string, string>,
  globalNodeIdMap: Record<string, string>,
  originBlockMap: Record<string, string>,
  options: { preserveKnownHiloIds?: Set<string>; preserveKnownCardIds?: Set<string> } = {}
): HiloLienzoState {
  const remapped = remapIds(lienzo.objects ?? [], lienzo.connectors ?? []);
  const mapHiloRef = (refId?: string): string | undefined => {
    if (!refId) return undefined;
    if (slotIdMap[refId]) return slotIdMap[refId];
    if (options.preserveKnownHiloIds?.has(refId)) return refId;
    return undefined;
  };

  const mapOrigin = (oldOrigin?: string): string | undefined => {
    if (!oldOrigin) return undefined;
    if (!originBlockMap[oldOrigin]) {
      originBlockMap[oldOrigin] = newId('blk');
    }
    return originBlockMap[oldOrigin];
  };

  const nextObjects: LienzoObject[] = remapped.objects.map((o) => {
    const next: LienzoObject = { ...o };

    if (next.originBlockId) {
      next.originBlockId = mapOrigin(next.originBlockId);
    }

    if (next.sourceHiloId !== undefined) {
      next.sourceHiloId = mapHiloRef(next.sourceHiloId);
    }

    if (next.targetHiloId !== undefined) {
      next.targetHiloId = mapHiloRef(next.targetHiloId);
    }

    if (next.chartBinding) {
      const nextSourceHiloId =
        next.chartBinding.sourceHiloId !== undefined
          ? mapHiloRef(next.chartBinding.sourceHiloId)
          : undefined;
      const nextOriginBlockId = next.chartBinding.originBlockId
        ? mapOrigin(next.chartBinding.originBlockId)
        : undefined;
      next.chartBinding = {
        ...next.chartBinding,
        ...(nextSourceHiloId !== undefined
          ? { sourceHiloId: nextSourceHiloId }
          : { sourceHiloId: undefined }),
        ...(nextOriginBlockId !== undefined
          ? { originBlockId: nextOriginBlockId }
          : { originBlockId: undefined }),
      };
    }

    if (next.type === 'hilo-card' && next.targetCardId !== undefined) {
      next.targetCardId =
        globalNodeIdMap[next.targetCardId] ??
        (options.preserveKnownCardIds?.has(next.targetCardId) ? next.targetCardId : undefined);
    }

    return next;
  });

  return {
    ...createEmptyLienzoState(),
    objects: nextObjects,
    connectors: remapped.connectors,
    comments: [],
    spaces: (lienzo.spaces ?? []).map((sp) => ({ ...sp, id: newId('spc') })),
    spaceMode: lienzo.spaceMode === 'guided' || lienzo.spaceMode === 'assigned' ? lienzo.spaceMode : 'off',
    viewport: { x: 0, y: 0, zoom: 1 },
  };
}

export interface InstantiatePatternOptions {
  folderName?: string;
  folderColor?: string;
  existingWeaves: WeaveSpace[];
  existingFolders: WeaveFolder[];
  entramado: EntramadoState;
  now?: number;
}

/**
 * Instancia un Patrón Predefinido curado (`BuiltinPatternDefinition`) en una zona libre
 * del Entramado con remapeo conjunto de todos los Hilos, bloques cruzados, gráficos y Portales.
 */
export function instantiateBuiltinPattern(
  pattern: BuiltinPatternDefinition,
  mode: TemplatePopulateMode,
  options: InstantiatePatternOptions
): InstantiatedPatternPayload {
  const now = options.now ?? Date.now();
  const origin = computeEntramadoFreeOrigin(
    options.existingWeaves,
    options.existingFolders,
    options.entramado
  );

  const folder: WeaveFolder = {
    id: newId('fld'),
    name: options.folderName?.trim() || pattern.folderDefaultName,
    color: options.folderColor?.trim() || pattern.folderColor,
  };

  const slotIdMap: Record<string, string> = {};
  const knownHiloIds = new Set<string>();
  for (const slot of pattern.hilos) {
    const hiloId = newId('hilo');
    slotIdMap[slot.slotKey] = hiloId;
    knownHiloIds.add(hiloId);
  }

  // Fase 1: instanciar Hilos basados en Plantillas Principales (#1..#21)
  const slotLabelsByKey: Record<string, CardLabelDef[]> = {};
  const slotNodesByKey: Record<string, WeaveCardNode[]> = {};
  const knownCardIds = new Set<string>();
  const weaveBySlot = new Map<string, WeaveSpace>();
  let executiveHiloId: string | null = null;

  for (const slot of pattern.hilos) {
    if (slot.isExecutivePanel) {
      executiveHiloId = slotIdMap[slot.slotKey];
    }
    if (!slot.templateId) continue;
    const tpl = PRINCIPAL_BY_ID.get(slot.templateId);
    if (!tpl) {
      throw new Error(`Plantilla principal no encontrada para patrón «${pattern.id}»: ${slot.templateId}`);
    }
    const inst = instantiatePrincipalTemplate(tpl, mode, {
      scope: 'new-hilo',
      now,
    });
    slotLabelsByKey[slot.slotKey] = inst.cardLabels;
    slotNodesByKey[slot.slotKey] = inst.nodes;
    for (const node of inst.nodes) {
      knownCardIds.add(node.id);
    }

    weaveBySlot.set(slot.slotKey, {
      id: slotIdMap[slot.slotKey],
      title: slot.title || tpl.title,
      description: slot.description || tpl.description,
      folderId: folder.id,
      starred: false,
      trashed: false,
      updatedAt: now,
      lastView: slot.defaultView ?? inst.defaultView,
      lastMode: slot.defaultMode ?? inst.defaultMode,
      nodes: inst.nodes,
      edges: inst.edges,
      strokes: [],
      comments: [],
      cardLabels: inst.cardLabels,
      lienzo: inst.lienzo,
    });
  }

  // Fase 2: instanciar Hilos dedicados (ej. Panel Ejecutivo con referencias cruzadas vía slotIdMap)
  for (const slot of pattern.hilos) {
    if (weaveBySlot.has(slot.slotKey)) continue;
    if (!slot.buildCustomHilo) continue;

    const built = slot.buildCustomHilo(mode, slotIdMap, slotLabelsByKey, now, slotNodesByKey);
    const originBlockMap: Record<string, string> = {};
    const localNodeMap: Record<string, string> = {};

    const nodes = built.nodes.map((n) => {
      const nextId = newId('n');
      localNodeMap[n.id] = nextId;
      return cloneNodeWithNewId(n, nextId, originBlockMap, now);
    });
    const edges: WeaveEdge[] = built.edges
      .map((e) => ({
        ...e,
        id: newId('e'),
        source: localNodeMap[e.source] ?? e.source,
        target: localNodeMap[e.target] ?? e.target,
      }))
      .filter((e) => Boolean(e.source && e.target));

    const lienzo = remapHiloLienzoForPattern(
      {
        ...createEmptyLienzoState(),
        objects: built.lienzo.objects,
        connectors: built.lienzo.connectors,
        spaces: built.lienzo.spaces ?? [],
      },
      slotIdMap,
      localNodeMap,
      originBlockMap,
      { preserveKnownHiloIds: knownHiloIds, preserveKnownCardIds: knownCardIds }
    );

    const clonedLabels =
      built.cardLabels.length > 0
        ? cloneCardLabels(built.cardLabels).map((lbl) => ({ ...lbl, id: newId('lbl') }))
        : undefined;

    weaveBySlot.set(slot.slotKey, {
      id: slotIdMap[slot.slotKey],
      title: slot.title,
      description: slot.description,
      folderId: folder.id,
      starred: false,
      trashed: false,
      updatedAt: now,
      lastView: slot.defaultView ?? built.defaultView,
      lastMode: slot.defaultMode ?? built.defaultMode,
      nodes,
      edges,
      strokes: [],
      comments: [],
      ...(clonedLabels ? { cardLabels: clonedLabels } : {}),
      lienzo,
    });
  }

  const weaves: WeaveSpace[] = pattern.hilos
    .map((slot) => weaveBySlot.get(slot.slotKey))
    .filter((w): w is WeaveSpace => Boolean(w));

  const entramadoPositions: Record<string, EntramadoPosition> = {};
  for (const pos of pattern.layout) {
    const hiloId = slotIdMap[pos.slotKey];
    if (!hiloId) continue;
    entramadoPositions[hiloId] = {
      x: Math.round(origin.x + pos.x),
      y: Math.round(origin.y + pos.y),
    };
  }

  const portalIdMap: Record<string, string> = {};
  const entramadoPortals: EntramadoPortal[] = [];
  for (const p of pattern.portals) {
    const hiloId = slotIdMap[p.hiloSlotKey];
    if (!hiloId) continue;
    const portalId = newId('prt');
    portalIdMap[p.portalKey] = portalId;
    entramadoPortals.push({
      id: portalId,
      hiloId,
      mode: p.mode,
      x: Math.round(origin.x + p.x),
      y: Math.round(origin.y + p.y),
      width: p.width,
      height: p.height,
    });
  }

  const endpointMap: Record<string, string> = { ...slotIdMap, ...portalIdMap };
  const entramadoConnections: EntramadoConnection[] = [];
  for (const c of pattern.connections) {
    const fromHiloId = endpointMap[c.fromSlot];
    const toHiloId = endpointMap[c.toSlot];
    if (!fromHiloId || !toHiloId || fromHiloId === toHiloId) continue;
    const { fromSlot: _f, toSlot: _t, ...style } = c;
    entramadoConnections.push({
      ...style,
      id: newId('econn'),
      fromHiloId,
      toHiloId,
    });
  }

  return {
    patternTitle: pattern.title,
    folder,
    weaves,
    executiveHiloId: executiveHiloId ?? weaves[0]?.id ?? null,
    entramadoPositions,
    entramadoConnections,
    entramadoPortals,
  };
}

/**
 * Instancia un Patrón Propio (`CustomPatternDefinition`) remapeando de forma conjunta
 * Hilos, tarjetas (`globalNodeIdMap` para `targetCardId`, A4.1), `originBlockId`, Portales,
 * conexiones y `folderFrame` (R2-M3).
 */
export function instantiateCustomPattern(
  pattern: CustomPatternDefinition,
  options: InstantiatePatternOptions
): InstantiatedPatternPayload {
  const now = options.now ?? Date.now();
  const origin = computeEntramadoFreeOrigin(
    options.existingWeaves,
    options.existingFolders,
    options.entramado
  );

  const folder: WeaveFolder = {
    id: newId('fld'),
    name: options.folderName?.trim() || pattern.folderDefaultName || pattern.title,
    color: options.folderColor?.trim() || pattern.folderColor || '#ee7c2b',
  };

  const slotIdMap: Record<string, string> = {};
  const globalNodeIdMap: Record<string, string> = {};
  const originBlockMapsBySlot = new Map<string, Record<string, string>>();
  let executiveHiloId: string | null = null;

  // Fase 1: asignar IDs frescos de Hilos y de todas las tarjetas (globalNodeIdMap, A4.1)
  for (const snap of pattern.hilos) {
    const nextHiloId = newId('hilo');
    slotIdMap[snap.slotKey] = nextHiloId;
    if (snap.isExecutivePanel) {
      executiveHiloId = nextHiloId;
    }
    originBlockMapsBySlot.set(snap.slotKey, {});
    for (const node of snap.nodes) {
      globalNodeIdMap[node.id] = newId('n');
    }
  }

  // Fase 2: construir Hilos con edges y Lienzos remapeados
  const weaves: WeaveSpace[] = pattern.hilos.map((snap) => {
    const nextHiloId = slotIdMap[snap.slotKey];
    const originBlockMap = originBlockMapsBySlot.get(snap.slotKey) ?? {};

    const nodes = snap.nodes.map((node) =>
      cloneNodeWithNewId(node, globalNodeIdMap[node.id] ?? newId('n'), originBlockMap, now)
    );

    const edges: WeaveEdge[] = snap.edges.map((e) => ({
      ...e,
      id: newId('e'),
      source: globalNodeIdMap[e.source] ?? e.source,
      target: globalNodeIdMap[e.target] ?? e.target,
    }));

    const strokes = snap.strokes.map((st) => ({
      ...st,
      id: newId('str'),
      points: st.points.map((pt) => ({ ...pt })),
    }));

    const cardLabels =
      snap.cardLabels && snap.cardLabels.length > 0
        ? cloneCardLabels(snap.cardLabels).map((lbl) => ({ ...lbl, id: newId('lbl') }))
        : undefined;

    const lienzo = remapHiloLienzoForPattern(
      snap.lienzo,
      slotIdMap,
      globalNodeIdMap,
      originBlockMap
    );

    return {
      id: nextHiloId,
      title: snap.title,
      description: snap.description,
      folderId: folder.id,
      starred: false,
      trashed: false,
      updatedAt: now,
      lastView: snap.lastView,
      lastMode: snap.lastMode,
      nodes,
      edges,
      strokes,
      comments: [],
      ...(cardLabels ? { cardLabels } : {}),
      lienzo,
    };
  });

  const entramadoPositions: Record<string, EntramadoPosition> = {};
  for (const pos of pattern.layout) {
    const hiloId = slotIdMap[pos.slotKey];
    if (!hiloId) continue;
    entramadoPositions[hiloId] = {
      x: Math.round(origin.x + pos.x),
      y: Math.round(origin.y + pos.y),
    };
  }

  const portalIdMap: Record<string, string> = {};
  const entramadoPortals: EntramadoPortal[] = [];
  for (const p of pattern.portals) {
    const hiloId = slotIdMap[p.hiloSlotKey];
    if (!hiloId) continue;
    const portalId = newId('prt');
    portalIdMap[p.portalKey] = portalId;
    entramadoPortals.push({
      id: portalId,
      hiloId,
      mode: p.mode,
      x: Math.round(origin.x + p.x),
      y: Math.round(origin.y + p.y),
      width: p.width,
      height: p.height,
    });
  }

  const endpointMap: Record<string, string> = { ...slotIdMap, ...portalIdMap };
  const entramadoConnections: EntramadoConnection[] = [];
  for (const c of pattern.connections) {
    const fromHiloId = endpointMap[c.fromSlot];
    const toHiloId = endpointMap[c.toSlot];
    if (!fromHiloId || !toHiloId || fromHiloId === toHiloId) continue;
    const { fromSlot: _f, toSlot: _t, ...style } = c;
    entramadoConnections.push({
      ...style,
      id: newId('econn'),
      fromHiloId,
      toHiloId,
    });
  }

  const entramadoFolderFrame: EntramadoFolderRect | undefined = pattern.folderFrame
    ? {
        x: Math.round(origin.x + pattern.folderFrame.offsetX),
        y: Math.round(origin.y + pattern.folderFrame.offsetY),
        width: pattern.folderFrame.width,
        height: pattern.folderFrame.height,
      }
    : undefined;

  return {
    patternTitle: pattern.title,
    folder,
    weaves,
    executiveHiloId: executiveHiloId ?? weaves[0]?.id ?? null,
    entramadoPositions,
    entramadoConnections,
    entramadoPortals,
    ...(entramadoFolderFrame ? { entramadoFolderFrame } : {}),
  };
}

export interface CaptureCustomPatternOptions {
  title: string;
  description?: string;
  folderDefaultName?: string;
  folderColor?: string;
  captureMode: CustomPatternCaptureMode;
  sourceKind: 'folder' | 'selection';
  folderId?: string;
  hiloIds?: string[];
  now?: number;
}

/**
 * Construye las tarjetas guía para el modo `structure-only` (A4.2):
 * - No itera sobre `state.cardLabels` global.
 * - Genera 1 tarjeta guía por cada etiqueta efectivamente usada en `hilo.nodes`
 *   (o 1 tarjeta guía sin etiqueta si había tarjetas sin etiqueta, o 0 si estaba vacío).
 * - Conserva definiciones de `CardProperty` con valores neutros y `options` intactas.
 * - Conserva `originBlockId` si algún bloque del Lienzo lo filtra.
 */
function buildStructureOnlyNodes(
  hilo: WeaveSpace,
  todayIso: string,
  now: number
): WeaveCardNode[] {
  const operational = hilo.nodes.filter((n) => n.kind !== 'widget');
  if (operational.length === 0) return [];

  const referencedOriginBlocks = new Set<string>();
  for (const obj of hilo.lienzo?.objects ?? []) {
    if (obj.originBlockId) referencedOriginBlocks.add(obj.originBlockId);
    if (obj.chartBinding?.originBlockId) referencedOriginBlocks.add(obj.chartBinding.originBlockId);
  }

  const byLabelKey = new Map<string, WeaveCardNode>();
  for (const node of operational) {
    const rawLabel = (node.label ?? '').trim();
    const key = rawLabel.toLowerCase();
    if (!byLabelKey.has(key)) {
      byLabelKey.set(key, node);
    }
  }

  const entries = Array.from(byLabelKey.entries());
  const usedLabeledEntries = entries.filter(([key]) => key !== '');
  const selectedSeeds: [string, WeaveCardNode][] =
    usedLabeledEntries.length > 0 ? usedLabeledEntries : [entries[0]];

  return selectedSeeds.map(([key, sample], idx) => {
    const labelName = (sample.label ?? '').trim();
    const keepOrigin =
      sample.originBlockId && referencedOriginBlocks.has(sample.originBlockId)
        ? sample.originBlockId
        : undefined;

    return {
      id: sample.id,
      title: key ? `Ejemplo · ${labelName}` : 'Tarjeta guía inicial',
      notes: '',
      x: 120 + (idx % 3) * 290,
      y: 120 + Math.floor(idx / 3) * 180,
      width: sample.width ?? 250,
      color: sample.color || '#f4e8d0',
      status: 'Backlog',
      priority: 'Medium',
      startDate: todayIso,
      dueDate: todayIso,
      ...(labelName ? { label: labelName } : {}),
      tags: [],
      kind: 'card',
      pinned: false,
      ...(keepOrigin ? { originBlockId: keepOrigin } : {}),
      ...(sample.properties && sample.properties.length > 0
        ? { properties: sample.properties.map(neutralizeProperty) }
        : {}),
      createdAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Captura una Carpeta o una selección de Hilos activos del workspace como un Patrón Propio
 * reutilizable y exportable (A4 + R3 + R2-M3).
 */
export function captureCustomPatternFromWorkspace(
  state: WorkspaceState,
  options: CaptureCustomPatternOptions
): CustomPatternDefinition {
  const now = options.now ?? Date.now();
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const activeWeaves = state.weaves.filter((w) => !w.trashed);

  let selectedHilos: WeaveSpace[];
  let sourceFolder: WeaveFolder | undefined;

  if (options.sourceKind === 'folder') {
    if (!options.folderId) {
      throw new Error('Selecciona una carpeta válida para capturar el Patrón.');
    }
    sourceFolder = state.folders.find((f) => f.id === options.folderId);
    selectedHilos = activeWeaves.filter((w) => w.folderId === options.folderId);
  } else {
    const idSet = new Set(options.hiloIds ?? []);
    selectedHilos = activeWeaves.filter((w) => idSet.has(w.id));
  }

  if (selectedHilos.length === 0) {
    throw new Error('Debes incluir al menos 1 Hilo activo para guardar un Patrón.');
  }

  // Asignar slotKeys determinísticos a los Hilos capturados
  const hiloIdToSlot = new Map<string, string>();
  selectedHilos.forEach((h, idx) => {
    hiloIdToSlot.set(h.id, `h${idx + 1}`);
  });

  // Filtrar Portales cuyos Hilos estén en la captura (A4.4)
  const capturedPortals = (state.entramado.portals ?? []).filter((p) =>
    hiloIdToSlot.has(p.hiloId)
  );
  const portalIdToKey = new Map<string, string>();
  capturedPortals.forEach((p, idx) => {
    portalIdToKey.set(p.id, `p${idx + 1}`);
  });

  // Resolver posiciones actuales (guardadas o fallback computeDefaultEntramadoPositions, R3)
  const defaultPositions = computeDefaultEntramadoPositions(activeWeaves, state.folders);
  const resolvedPosByHilo = new Map<string, EntramadoPosition>();
  for (const h of selectedHilos) {
    const pos = state.entramado.positions[h.id] ?? defaultPositions[h.id] ?? { x: 80, y: 90 };
    resolvedPosByHilo.set(h.id, { x: pos.x, y: pos.y });
  }

  // Calcular origen (minX, minY) sobre la unión de Hilos ∪ Portales capturados (R2-M3)
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  for (const pos of resolvedPosByHilo.values()) {
    minX = Math.min(minX, pos.x);
    minY = Math.min(minY, pos.y);
  }
  for (const p of capturedPortals) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
  }
  if (!Number.isFinite(minX)) minX = 0;
  if (!Number.isFinite(minY)) minY = 0;

  // Fase 1: preparar nodos sobrevivientes por Hilo para poder validar `targetCardId` (A4.1)
  const preparedNodesByHilo = new Map<string, WeaveCardNode[]>();
  const survivingCardIds = new Set<string>();

  for (const h of selectedHilos) {
    const nodes =
      options.captureMode === 'structure-only'
        ? buildStructureOnlyNodes(h, todayIso, now)
        : h.nodes.map((n) => ({
            ...n,
            tags: [...(n.tags ?? [])],
            ...(n.media ? { media: { ...n.media } } : {}),
            ...(n.properties ? { properties: n.properties.map(cloneProperty) } : {}),
            ...(n.docTables
              ? {
                  docTables: n.docTables.map((tb) => ({
                    ...tb,
                    headers: [...tb.headers],
                    rows: tb.rows.map((r) => [...r]),
                  })),
                }
              : {}),
            ...(n.checklist ? { checklist: n.checklist.map((c) => ({ ...c })) } : {}),
          }));
    preparedNodesByHilo.set(h.id, nodes);
    for (const n of nodes) {
      survivingCardIds.add(n.id);
    }
  }

  // Detectar si algún Hilo tiene bloques cruzados para marcarlo como Panel Ejecutivo
  const hasCrossRefByHilo = new Set<string>();
  for (const h of selectedHilos) {
    const objs = h.lienzo?.objects ?? [];
    const hasCross = objs.some(
      (o) =>
        (o.sourceHiloId && o.sourceHiloId !== h.id && hiloIdToSlot.has(o.sourceHiloId)) ||
        (o.targetHiloId && o.targetHiloId !== h.id && hiloIdToSlot.has(o.targetHiloId)) ||
        (o.chartBinding?.sourceHiloId &&
          o.chartBinding.sourceHiloId !== h.id &&
          hiloIdToSlot.has(o.chartBinding.sourceHiloId))
    );
    if (hasCross) hasCrossRefByHilo.add(h.id);
  }

  const translateHiloRef = (refId?: string): string | undefined => {
    if (!refId) return undefined;
    return hiloIdToSlot.get(refId);
  };

  // Fase 2: construir snapshots normalizados de Hilos (sin comments en ambos modos, R3)
  const hilos: CustomPatternHiloSnapshot[] = selectedHilos.map((h) => {
    const slotKey = hiloIdToSlot.get(h.id)!;
    const nodes = preparedNodesByHilo.get(h.id) ?? [];
    const localNodeIds = new Set(nodes.map((n) => n.id));
    const edges: WeaveEdge[] =
      options.captureMode === 'structure-only'
        ? []
        : h.edges
            .filter((e) => localNodeIds.has(e.source) && localNodeIds.has(e.target))
            .map((e) => ({ ...e }));
    const strokes =
      options.captureMode === 'structure-only'
        ? []
        : h.strokes.map((st) => ({ ...st, points: st.points.map((pt) => ({ ...pt })) }));

    const rawLienzo = h.lienzo ?? createEmptyLienzoState();
    const prunedObjectIds = new Set<string>();
    const cleanedObjects: LienzoObject[] = [];
    for (const o of rawLienzo.objects) {
      if (
        options.captureMode === 'structure-only' &&
        o.type === 'hilo-card' &&
        o.advancedMapFrameId &&
        (!o.targetCardId || !survivingCardIds.has(o.targetCardId))
      ) {
        prunedObjectIds.add(o.id);
        continue;
      }

      const next: LienzoObject = {
        ...o,
        ...(o.rows ? { rows: o.rows.map((r) => [...r]) } : {}),
        ...(o.columnOrder ? { columnOrder: [...o.columnOrder] } : {}),
        ...(o.visibleColumns ? { visibleColumns: [...o.visibleColumns] } : {}),
        ...(o.filterLabels ? { filterLabels: [...o.filterLabels] } : {}),
        ...(o.advancedMapFilterStatuses
          ? { advancedMapFilterStatuses: [...o.advancedMapFilterStatuses] }
          : {}),
        ...(o.deckSubViews ? { deckSubViews: [...o.deckSubViews] } : {}),
        ...(o.flowchartArrowDirs ? { flowchartArrowDirs: [...o.flowchartArrowDirs] } : {}),
        ...(o.kanbanColumns
          ? {
              kanbanColumns: o.kanbanColumns.map((col) => ({
                ...col,
                cards: col.cards.map((c) => ({ ...c })),
              })),
            }
          : {}),
        ...(o.ganttTasks ? { ganttTasks: o.ganttTasks.map((t) => ({ ...t })) } : {}),
        ...(o.hubRecords ? { hubRecords: o.hubRecords.map((r) => ({ ...r })) } : {}),
        ...(o.calendarEvents ? { calendarEvents: o.calendarEvents.map((ev) => ({ ...ev })) } : {}),
        ...(o.processNodes ? { processNodes: o.processNodes.map((pn) => ({ ...pn })) } : {}),
        ...(o.processEdges ? { processEdges: o.processEdges.map((pe) => ({ ...pe })) } : {}),
        ...(o.chartSeriesLabels
          ? { chartSeriesLabels: [o.chartSeriesLabels[0], o.chartSeriesLabels[1]] }
          : {}),
        ...(o.chartData ? { chartData: o.chartData.map((d) => ({ ...d })) } : {}),
        ...(o.points ? { points: o.points.map((pt) => ({ ...pt })) } : {}),
      };

      if (next.sourceHiloId !== undefined) {
        next.sourceHiloId = translateHiloRef(next.sourceHiloId);
      }
      if (next.targetHiloId !== undefined) {
        next.targetHiloId = translateHiloRef(next.targetHiloId);
      }
      if (next.chartBinding) {
        next.chartBinding = {
          ...next.chartBinding,
          ...(next.chartBinding.filterLabels
            ? { filterLabels: [...next.chartBinding.filterLabels] }
            : {}),
          ...(next.chartBinding.sourceHiloId !== undefined
            ? { sourceHiloId: translateHiloRef(next.chartBinding.sourceHiloId) }
            : {}),
        };
      }
      if (next.type === 'hilo-card' && next.targetCardId !== undefined) {
        next.targetCardId = survivingCardIds.has(next.targetCardId) ? next.targetCardId : undefined;
      }

      // A5: clonado profundo de configuraciones de receptores Nudo
      cloneNudoObjectConfigs(o, next);

      cleanedObjects.push(next);
    }

    const lienzo: HiloLienzoState = {
      objects: cleanedObjects,
      // A5 + B4: clonado profundo y saneamiento defensivo de conectores Nudo (podando incidentes a tarjetas huérfanas M-4)
      connectors: rawLienzo.connectors
        .filter((c) => !prunedObjectIds.has(c.fromId) && !prunedObjectIds.has(c.toId))
        .map((c) => cloneNudoConnectorFields(c)),
      comments: [],
      spaces: rawLienzo.spaces.map((sp) => ({ ...sp })),
      spaceMode: rawLienzo.spaceMode,
      viewport: { x: 0, y: 0, zoom: 1 },
    };

    return {
      slotKey,
      title: h.title,
      description: h.description,
      lastView: h.lastView,
      lastMode: h.lastMode ?? 'vistas',
      nodes,
      edges,
      strokes,
      ...(h.cardLabels && h.cardLabels.length > 0
        ? { cardLabels: cloneCardLabels(h.cardLabels) }
        : {}),
      lienzo,
      ...(hasCrossRefByHilo.has(h.id) ? { isExecutivePanel: true } : {}),
    };
  });

  const layout: PatternEntramadoNodeLayout[] = selectedHilos.map((h) => {
    const pos = resolvedPosByHilo.get(h.id)!;
    return {
      slotKey: hiloIdToSlot.get(h.id)!,
      x: Math.round(pos.x - minX),
      y: Math.round(pos.y - minY),
    };
  });

  const portals: PatternEntramadoPortalDef[] = capturedPortals.map((p) => ({
    portalKey: portalIdToKey.get(p.id)!,
    hiloSlotKey: hiloIdToSlot.get(p.hiloId)!,
    mode: p.mode,
    x: Math.round(p.x - minX),
    y: Math.round(p.y - minY),
    width: p.width,
    height: p.height,
  }));

  const endpointToSlot = (id: string): string | undefined =>
    hiloIdToSlot.get(id) ?? portalIdToKey.get(id);

  const connections: PatternEntramadoConnectionDef[] = [];
  for (const c of state.entramado.connections) {
    const fromSlot = endpointToSlot(c.fromHiloId);
    const toSlot = endpointToSlot(c.toHiloId);
    if (!fromSlot || !toSlot || fromSlot === toSlot) continue;
    const { id: _id, fromHiloId: _f, toHiloId: _t, ...style } = c;
    connections.push({
      ...style,
      fromSlot,
      toSlot,
    });
  }

  let folderFrame: CustomPatternFolderFrame | undefined;
  if (options.sourceKind === 'folder' && options.folderId) {
    const savedFrame = state.entramado.folderFrames?.[options.folderId];
    if (savedFrame) {
      folderFrame = {
        offsetX: Math.round(savedFrame.x - minX),
        offsetY: Math.round(savedFrame.y - minY),
        width: savedFrame.width,
        height: savedFrame.height,
      };
    }
  }

  const trimmedTitle = options.title.trim() || sourceFolder?.name || 'Patrón propio';
  const defaultFolderName =
    options.folderDefaultName?.trim() || sourceFolder?.name || trimmedTitle;
  const folderColor = options.folderColor?.trim() || sourceFolder?.color || '#ee7c2b';

  return {
    id: newId('pat'),
    title: trimmedTitle,
    description:
      options.description?.trim() ||
      `Patrón propio con ${hilos.length} ${hilos.length === 1 ? 'Hilo' : 'Hilos'}${
        connections.length > 0 ? ` y ${connections.length} conexiones` : ''
      }.`,
    folderDefaultName: defaultFolderName,
    folderColor,
    createdAt: now,
    updatedAt: now,
    captureMode: options.captureMode,
    hilos,
    layout,
    connections,
    portals,
    ...(folderFrame ? { folderFrame } : {}),
  };
}

/**
 * Estima el tamaño serializado en KB de un Patrón propio (M3: aviso > 250 KB).
 */
export function estimatePatternSizeKb(pattern: CustomPatternDefinition): number {
  const serialized = JSON.stringify(pattern);
  const bytes = typeof Blob !== 'undefined' ? new Blob([serialized]).size : serialized.length * 2;
  return Math.max(0.1, Math.round((bytes / 1024) * 10) / 10);
}

/**
 * Recolecta las URIs `media://` locales referenciadas dentro de un Patrón propio.
 */
export function collectPatternLocalMediaUris(pattern: CustomPatternDefinition): string[] {
  const found = new Set<string>();
  for (const h of pattern.hilos) {
    for (const node of h.nodes) {
      if (isMediaUri(node.media?.url)) found.add(node.media.url);
    }
    for (const obj of h.lienzo?.objects ?? []) {
      if (isMediaUri(obj.url)) found.add(obj.url);
    }
  }
  return Array.from(found);
}

/**
 * Construye el payload portable `.json` (`format: 'trama-patron'`, `version: 1`).
 */
export function buildTramaPatternExportPayload(
  pattern: CustomPatternDefinition
): TramaPatternExportPayload {
  return {
    format: 'trama-patron',
    version: 1,
    exportedAt: new Date().toISOString(),
    pattern,
  };
}

export type ParseTramaPatternResult =
  | {
      ok: true;
      pattern: CustomPatternDefinition;
      hasLocalMediaWarning: boolean;
    }
  | {
      ok: false;
      message: string;
    };

function sanitizePatternRichText(lienzo: HiloLienzoState): HiloLienzoState {
  // M4 + GEMINI.md §4.7: sanitizar ÚNICAMENTE `richtext`; JAMÁS `markdown`, `code-snippet` ni `html` widget
  return {
    ...lienzo,
    objects: lienzo.objects.map((obj) =>
      obj.type === 'richtext' && typeof obj.text === 'string'
        ? { ...obj, text: sanitizeHtml(obj.text) }
        : obj
    ),
  };
}

/**
 * Parsea, valida estructuralmente y sanitiza (`richtext`) un archivo `.json` `trama-patron` (A2 / M4).
 * Nunca lanza excepciones no controladas ni muta estado ante archivos inválidos.
 */
export function parseTramaPatternFile(rawText: string): ParseTramaPatternResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      message: 'El archivo no es un JSON válido.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      message: 'El archivo JSON no contiene un Patrón de TRAMA válido.',
    };
  }

  const root = parsed as Record<string, unknown>;
  if (root.format !== 'trama-patron' || root.version !== 1) {
    return {
      ok: false,
      message:
        'Formato no reconocido. Selecciona un archivo exportado como Patrón de TRAMA (.json).',
    };
  }

  const rawPat = root.pattern;
  if (!rawPat || typeof rawPat !== 'object' || Array.isArray(rawPat)) {
    return {
      ok: false,
      message: 'El archivo de Patrón está incompleto (falta el bloque «pattern»).',
    };
  }

  const pat = rawPat as Partial<CustomPatternDefinition>;
  if (!Array.isArray(pat.hilos) || pat.hilos.length === 0) {
    return {
      ok: false,
      message: 'El Patrón no contiene ningún Hilo válido para importar.',
    };
  }

  const now = Date.now();
  const validHilos: CustomPatternHiloSnapshot[] = [];
  const validSlots = new Set<string>();

  pat.hilos.forEach((rawHilo, idx) => {
    if (!rawHilo || typeof rawHilo !== 'object' || Array.isArray(rawHilo)) return;
    const h = rawHilo as Partial<CustomPatternHiloSnapshot>;
    const slotKey =
      typeof h.slotKey === 'string' && h.slotKey.trim()
        ? h.slotKey.trim()
        : `h${idx + 1}`;
    if (validSlots.has(slotKey)) return;
    validSlots.add(slotKey);

    const rawLienzo = h.lienzo && typeof h.lienzo === 'object' ? h.lienzo : createEmptyLienzoState();
    const normalizedLienzo: HiloLienzoState = {
      ...createEmptyLienzoState(),
      objects: Array.isArray(rawLienzo.objects) ? rawLienzo.objects : [],
      // B4: degradación defensiva de conectores kind:'nudo' inválidos en importación trama-patron
      connectors: Array.isArray(rawLienzo.connectors)
        ? rawLienzo.connectors.map((c) => cloneNudoConnectorFields(c))
        : [],
      comments: [],
      spaces: Array.isArray(rawLienzo.spaces) ? rawLienzo.spaces : [],
      spaceMode:
        rawLienzo.spaceMode === 'guided' || rawLienzo.spaceMode === 'assigned'
          ? rawLienzo.spaceMode
          : 'off',
      viewport: { x: 0, y: 0, zoom: 1 },
    };

    validHilos.push({
      slotKey,
      title: typeof h.title === 'string' && h.title.trim() ? h.title.trim() : `Hilo ${idx + 1}`,
      description: typeof h.description === 'string' ? h.description : '',
      lastView: h.lastView ?? 'mindmap',
      lastMode: h.lastMode === 'lienzo' ? 'lienzo' : 'vistas',
      nodes: Array.isArray(h.nodes) ? h.nodes : [],
      edges: Array.isArray(h.edges) ? h.edges : [],
      strokes: Array.isArray(h.strokes) ? h.strokes : [],
      ...(Array.isArray(h.cardLabels) && h.cardLabels.length > 0
        ? { cardLabels: cloneCardLabels(h.cardLabels) }
        : {}),
      lienzo: sanitizePatternRichText(normalizedLienzo),
      ...(h.isExecutivePanel ? { isExecutivePanel: true } : {}),
    });
  });

  if (validHilos.length === 0) {
    return {
      ok: false,
      message: 'Ninguno de los Hilos del archivo de Patrón tiene estructura válida.',
    };
  }

  const layout: PatternEntramadoNodeLayout[] = Array.isArray(pat.layout)
    ? pat.layout.filter(
        (l): l is PatternEntramadoNodeLayout =>
          Boolean(
            l &&
              typeof l.slotKey === 'string' &&
              validSlots.has(l.slotKey) &&
              typeof l.x === 'number' &&
              typeof l.y === 'number' &&
              Number.isFinite(l.x) &&
              Number.isFinite(l.y)
          )
      )
    : [];

  const portals: PatternEntramadoPortalDef[] = Array.isArray(pat.portals)
    ? pat.portals.filter(
        (p): p is PatternEntramadoPortalDef =>
          Boolean(
            p &&
              typeof p.portalKey === 'string' &&
              typeof p.hiloSlotKey === 'string' &&
              validSlots.has(p.hiloSlotKey) &&
              typeof p.x === 'number' &&
              typeof p.y === 'number' &&
              typeof p.width === 'number' &&
              typeof p.height === 'number'
          )
      )
    : [];

  const validEndpoints = new Set<string>([
    ...validSlots,
    ...portals.map((p) => p.portalKey),
  ]);

  const connections: PatternEntramadoConnectionDef[] = Array.isArray(pat.connections)
    ? pat.connections.filter(
        (c): c is PatternEntramadoConnectionDef =>
          Boolean(
            c &&
              typeof c.fromSlot === 'string' &&
              typeof c.toSlot === 'string' &&
              validEndpoints.has(c.fromSlot) &&
              validEndpoints.has(c.toSlot) &&
              c.fromSlot !== c.toSlot
          )
      )
    : [];

  const validFrame =
    pat.folderFrame &&
    typeof pat.folderFrame === 'object' &&
    typeof pat.folderFrame.offsetX === 'number' &&
    typeof pat.folderFrame.offsetY === 'number' &&
    typeof pat.folderFrame.width === 'number' &&
    typeof pat.folderFrame.height === 'number' &&
    Number.isFinite(pat.folderFrame.offsetX) &&
    Number.isFinite(pat.folderFrame.offsetY) &&
    Number.isFinite(pat.folderFrame.width) &&
    Number.isFinite(pat.folderFrame.height)
      ? {
          offsetX: pat.folderFrame.offsetX,
          offsetY: pat.folderFrame.offsetY,
          width: pat.folderFrame.width,
          height: pat.folderFrame.height,
        }
      : undefined;

  const title =
    typeof pat.title === 'string' && pat.title.trim() ? pat.title.trim() : 'Patrón importado';
  const imported: CustomPatternDefinition = {
    id: newId('pat'),
    title,
    description: typeof pat.description === 'string' ? pat.description : '',
    folderDefaultName:
      typeof pat.folderDefaultName === 'string' && pat.folderDefaultName.trim()
        ? pat.folderDefaultName.trim()
        : title,
    folderColor:
      typeof pat.folderColor === 'string' && pat.folderColor.trim()
        ? pat.folderColor.trim()
        : '#ee7c2b',
    createdAt:
      typeof pat.createdAt === 'number' && Number.isFinite(pat.createdAt) ? pat.createdAt : now,
    updatedAt: now,
    captureMode: pat.captureMode === 'structure-only' ? 'structure-only' : 'with-data',
    hilos: validHilos,
    layout,
    connections,
    portals,
    ...(validFrame ? { folderFrame: validFrame } : {}),
  };

  const hasLocalMediaWarning = collectPatternLocalMediaUris(imported).length > 0;

  return {
    ok: true,
    pattern: imported,
    hasLocalMediaWarning,
  };
}

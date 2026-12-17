import type {
  CardLabelDef,
  NodeStatus,
  WeaveCardNode,
  WeaveEdge,
  WeaveSpace,
} from '../data/store';
import { tam } from '../i18n/advancedMapEs';
import type {
  HiloLienzoState,
  LienzoCommand,
  LienzoConnector,
  LienzoObject,
} from '../types/lienzo';
import { filterLiveBlockNodes } from './chartBinding';
import { newId } from './ids';
import { getObjectBounds, isLienzoContainerType } from './lienzoSelection';
import { remapDarkColorOr } from './paletteRemap';

const DEFAULT_CARD_WIDTH = 284;
const MIN_CARD_WIDTH = 264;
const MAX_CARD_WIDTH = 320;
const CARD_HEIGHT_RICH = 236;
const CARD_HEIGHT_COMPACT = 196;
const BASE_OVERLAP_AREA = DEFAULT_CARD_WIDTH * CARD_HEIGHT_RICH;

export const ADVANCED_MAP_GAP_X = 76;
export const ADVANCED_MAP_GAP_Y = 56;
export const ADVANCED_MAP_MIN_GAP = 32;
export const ADVANCED_MAP_PAD_X = 44;
export const ADVANCED_MAP_PAD_TOP = 64;
export const ADVANCED_MAP_PAD_BOTTOM = 44;

const NEUTRAL_CARD_COLORS = new Set([
  '#f4e8d0',
  '#fffaf2',
  '#ffffff',
  '#fffdf8',
  '#f9f1e2',
]);

export interface AdvancedMapSourceFilter {
  originBlockId?: string;
  filterLabels?: string[];
  filterStatuses?: NodeStatus[];
}

export interface AdvancedMapSourceData {
  cards: WeaveCardNode[];
  edges: WeaveEdge[];
}

export interface AdvancedMapCardRect {
  card: WeaveCardNode;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AdvancedMapLayoutResult {
  frame: { x: number; y: number; width: number; height: number };
  rects: AdvancedMapCardRect[];
  usedStructuredFallback: boolean;
}

export interface BuildConvertToAdvancedMapParams {
  mapObj: LienzoObject;
  currentHiloId: string;
  sourceHilo: WeaveSpace;
  lienzo: HiloLienzoState;
  filterLabels?: string[];
  filterStatuses?: NodeStatus[];
  label?: string;
}

export interface BuildConvertToAdvancedMapResult {
  command: LienzoCommand;
  frameId: string;
  cardObjectIds: string[];
  cardsCount: number;
  edgesCount: number;
  removedNudosCount: number;
  usedStructuredFallback: boolean;
}

export interface BuildSyncAdvancedMapParams {
  frameObj: LienzoObject;
  currentHilo: WeaveSpace;
  allWeaves: WeaveSpace[];
  lienzo: HiloLienzoState;
  /** Objetos proyectados (ej. `webpage` colapsadas) para calcular `maxBottomY` con precisión. */
  projectedObjects?: LienzoObject[];
  label?: string;
}

export type BuildSyncAdvancedMapResult =
  | { status: 'unavailable'; sourceHiloId: string }
  | { status: 'trashed'; sourceHiloId: string; sourceHiloTitle: string }
  | { status: 'up-to-date'; frameId: string }
  | {
      status: 'synced';
      command: LienzoCommand;
      addedCardsCount: number;
      addedEdgesCount: number;
      addedCardObjectIds: string[];
    };

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getCardBoxSize(card: WeaveCardNode): { width: number; height: number } {
  const rawW = typeof card.width === 'number' && Number.isFinite(card.width) ? card.width : DEFAULT_CARD_WIDTH;
  const width = clamp(Math.round(rawW), MIN_CARD_WIDTH, MAX_CARD_WIDTH);
  const hasPropsOrChecklist =
    (Array.isArray(card.properties) && card.properties.length > 0) ||
    (Array.isArray(card.checklist) && card.checklist.length > 0);
  const height = hasPropsOrChecklist ? CARD_HEIGHT_RICH : CARD_HEIGHT_COMPACT;
  return { width, height };
}

function resolveCardInheritedColor(
  card: WeaveCardNode,
  cardLabels?: CardLabelDef[]
): string | undefined {
  const rawCardColor = card.color?.trim();
  if (rawCardColor && !NEUTRAL_CARD_COLORS.has(rawCardColor.toLowerCase())) {
    return remapDarkColorOr(rawCardColor, '#ee7c2b');
  }
  const rawLabel = card.label?.trim().toLowerCase();
  if (rawLabel && cardLabels && cardLabels.length > 0) {
    const found = cardLabels.find(
      (l) => l.name.trim().toLowerCase() === rawLabel || l.id.trim().toLowerCase() === rawLabel
    );
    if (found?.color && !NEUTRAL_CARD_COLORS.has(found.color.trim().toLowerCase())) {
      return remapDarkColorOr(found.color, '#ee7c2b');
    }
  }
  return undefined;
}

function buildConnectorFromWeaveEdge(
  edge: WeaveEdge,
  fromId: string,
  toId: string
): LienzoConnector {
  const kind = edge.kind === 'branch' ? 'branch' : 'arrow';
  return {
    id: newId('conn'),
    fromId,
    toId,
    kind,
    anchor: edge.anchor ?? 'edge',
    curve: edge.curve ?? 'curved',
    strokeStyle: edge.strokeStyle ?? 'dashed',
    strokeWidth:
      typeof edge.strokeWidth === 'number' && Number.isFinite(edge.strokeWidth)
        ? edge.strokeWidth
        : 2,
    endCap: edge.endCap ?? (kind === 'branch' ? 'none' : 'arrow'),
    ...(edge.label ? { label: edge.label } : {}),
    ...(edge.color ? { color: remapDarkColorOr(edge.color, '#756357') } : {}),
  };
}

/**
 * Recolecta las tarjetas operativas (excluyendo `widget`) y las aristas internas del Hilo origen
 * respetando `originBlockId`, `filterLabels` y `filterStatuses`.
 */
export function collectAdvancedMapSourceData(
  sourceHilo: WeaveSpace,
  filter?: AdvancedMapSourceFilter
): AdvancedMapSourceData {
  let cards = filterLiveBlockNodes(sourceHilo.nodes, {
    originBlockId: filter?.originBlockId,
    filterLabels: filter?.filterLabels,
  });

  if (filter?.filterStatuses && filter.filterStatuses.length > 0) {
    const allowed = new Set<NodeStatus>(filter.filterStatuses);
    cards = cards.filter((c) => allowed.has(c.status));
  }

  const cardIds = new Set(cards.map((c) => c.id));
  const edges = sourceHilo.edges.filter(
    (e) => e.source !== e.target && cardIds.has(e.source) && cardIds.has(e.target)
  );

  return { cards, edges };
}

interface WorkingRect {
  card: WeaveCardNode;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

function detectDegenerateCluster(cards: WeaveCardNode[]): boolean {
  if (cards.length <= 1) return false;

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const coords = cards.map((c) => {
    const x = Number.isFinite(c.x) ? c.x : 0;
    const y = Number.isFinite(c.y) ? c.y : 0;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return { x, y };
  });

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  if (spanX < 40 && spanY < 40) return true;

  if (cards.length >= 3) {
    let overlappedCount = 0;
    const thresholdArea = 0.4 * BASE_OVERLAP_AREA;
    for (let i = 0; i < coords.length; i++) {
      const a = coords[i];
      let hasHeavyOverlap = false;
      for (let j = 0; j < coords.length; j++) {
        if (i === j) continue;
        const b = coords[j];
        const iw = Math.max(
          0,
          Math.min(a.x + DEFAULT_CARD_WIDTH, b.x + DEFAULT_CARD_WIDTH) - Math.max(a.x, b.x)
        );
        const ih = Math.max(
          0,
          Math.min(a.y + CARD_HEIGHT_RICH, b.y + CARD_HEIGHT_RICH) - Math.max(a.y, b.y)
        );
        if (iw * ih > thresholdArea) {
          hasHeavyOverlap = true;
          break;
        }
      }
      if (hasHeavyOverlap) overlappedCount += 1;
    }

    const overlappedRatio = overlappedCount / cards.length;
    const centerBBoxArea = spanX * spanY;
    if (
      overlappedRatio >= 0.45 &&
      (centerBBoxArea < 0.35 * cards.length * BASE_OVERLAP_AREA || overlappedRatio >= 0.75)
    ) {
      return true;
    }
  }

  return false;
}

function layoutGrid(items: WorkingRect[], maxCols?: number): void {
  if (items.length === 0) return;
  const cols =
    maxCols ?? clamp(Math.ceil(Math.sqrt(items.length)), 2, 4);
  const actualCols = Math.min(cols, items.length);

  const colWidths = new Array<number>(actualCols).fill(0);
  const rowCount = Math.ceil(items.length / actualCols);
  const rowHeights = new Array<number>(rowCount).fill(0);

  items.forEach((item, i) => {
    const col = i % actualCols;
    const row = Math.floor(i / actualCols);
    colWidths[col] = Math.max(colWidths[col], item.width);
    rowHeights[row] = Math.max(rowHeights[row], item.height);
  });

  const colX: number[] = [];
  let cx = 0;
  for (let c = 0; c < actualCols; c++) {
    colX.push(cx);
    cx += colWidths[c] + ADVANCED_MAP_GAP_X;
  }

  const rowY: number[] = [];
  let ry = 0;
  for (let r = 0; r < rowCount; r++) {
    rowY.push(ry);
    ry += rowHeights[r] + ADVANCED_MAP_GAP_Y;
  }

  items.forEach((item, i) => {
    const col = i % actualCols;
    const row = Math.floor(i / actualCols);
    item.x = colX[col];
    item.y = rowY[row];
  });
}

function layoutStructuredBfs(items: WorkingRect[], edges: WeaveEdge[]): void {
  if (edges.length === 0) {
    layoutGrid(items);
    return;
  }

  const byId = new Map(items.map((it) => [it.card.id, it]));
  const outgoing = new Map<string, string[]>();
  const undirected = new Map<string, Set<string>>();
  const inDegree = new Map<string, number>();

  for (const it of items) {
    outgoing.set(it.card.id, []);
    undirected.set(it.card.id, new Set());
    inDegree.set(it.card.id, 0);
  }

  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target) || e.source === e.target) continue;
    outgoing.get(e.source)!.push(e.target);
    undirected.get(e.source)!.add(e.target);
    undirected.get(e.target)!.add(e.source);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  const isolated: WorkingRect[] = [];
  const connectedIds = new Set<string>();
  for (const it of items) {
    if ((undirected.get(it.card.id)?.size ?? 0) === 0) {
      isolated.push(it);
    } else {
      connectedIds.add(it.card.id);
    }
  }

  // Partition connected nodes into components preserving original order
  const seenComp = new Set<string>();
  const components: WorkingRect[][] = [];
  for (const it of items) {
    if (!connectedIds.has(it.card.id) || seenComp.has(it.card.id)) continue;
    const comp: WorkingRect[] = [];
    const q: string[] = [it.card.id];
    seenComp.add(it.card.id);
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.push(byId.get(cur)!);
      for (const nb of undirected.get(cur) ?? []) {
        if (!seenComp.has(nb)) {
          seenComp.add(nb);
          q.push(nb);
        }
      }
    }
    comp.sort((a, b) => a.index - b.index);
    components.push(comp);
  }

  let cursorY = 0;

  for (const comp of components) {
    const levelMap = new Map<string, number>();
    const queue: string[] = [];

    const roots = comp.filter((it) => (inDegree.get(it.card.id) ?? 0) === 0);
    if (roots.length > 0) {
      for (const r of roots) {
        levelMap.set(r.card.id, 0);
        queue.push(r.card.id);
      }
    } else {
      // Componente puramente cíclica: elegir el nodo de menor inDegree
      let best = comp[0];
      let bestDeg = inDegree.get(best.card.id) ?? 0;
      for (const it of comp) {
        const d = inDegree.get(it.card.id) ?? 0;
        if (d < bestDeg) {
          best = it;
          bestDeg = d;
        }
      }
      levelMap.set(best.card.id, 0);
      queue.push(best.card.id);
    }

    const runBfs = () => {
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const curLvl = levelMap.get(cur) ?? 0;
        for (const nxt of outgoing.get(cur) ?? []) {
          if (!levelMap.has(nxt)) {
            levelMap.set(nxt, curLvl + 1);
            queue.push(nxt);
          }
        }
      }
    };

    runBfs();

    // Cubrir nodos aún no visitados dentro de la componente (ciclos parciales o ramas inversas)
    while (levelMap.size < comp.length) {
      let pick: WorkingRect | null = null;
      let pickDeg = Number.POSITIVE_INFINITY;
      let pickLevel = 0;

      for (const it of comp) {
        if (levelMap.has(it.card.id)) continue;
        const d = inDegree.get(it.card.id) ?? 0;
        if (d < pickDeg) {
          pick = it;
          pickDeg = d;
          // Si tiene vecinos ya visitados, ubicarlo cerca de su nivel
          let neighborLvl: number | null = null;
          for (const nb of undirected.get(it.card.id) ?? []) {
            const lvl = levelMap.get(nb);
            if (lvl !== undefined) {
              neighborLvl = neighborLvl === null ? lvl : Math.min(neighborLvl, lvl);
            }
          }
          pickLevel = neighborLvl !== null ? Math.max(0, neighborLvl - 1) : 0;
        }
      }

      if (!pick) break;
      levelMap.set(pick.card.id, pickLevel);
      queue.push(pick.card.id);
      runBfs();
    }

    const levels = new Map<number, WorkingRect[]>();
    for (const it of comp) {
      const lvl = levelMap.get(it.card.id) ?? 0;
      const arr = levels.get(lvl) ?? [];
      arr.push(it);
      levels.set(lvl, arr);
    }

    const sortedLvls = Array.from(levels.keys()).sort((a, b) => a - b);
    let compMaxHeight = 0;
    const colHeights = new Map<number, number>();
    const colWidths = new Map<number, number>();

    for (const lvl of sortedLvls) {
      const colItems = levels.get(lvl)!;
      const w = Math.max(...colItems.map((i) => i.width));
      const h =
        colItems.reduce((acc, i) => acc + i.height, 0) +
        Math.max(0, colItems.length - 1) * ADVANCED_MAP_GAP_Y;
      colWidths.set(lvl, w);
      colHeights.set(lvl, h);
      if (h > compMaxHeight) compMaxHeight = h;
    }

    let colX = 0;
    for (const lvl of sortedLvls) {
      const colItems = levels.get(lvl)!;
      const colH = colHeights.get(lvl) ?? 0;
      let y = cursorY + Math.round((compMaxHeight - colH) / 2);
      for (const it of colItems) {
        it.x = colX;
        it.y = y;
        y += it.height + ADVANCED_MAP_GAP_Y;
      }
      colX += (colWidths.get(lvl) ?? DEFAULT_CARD_WIDTH) + ADVANCED_MAP_GAP_X;
    }

    cursorY += compMaxHeight + Math.round(ADVANCED_MAP_GAP_Y * 1.5);
  }

  // Nodos sueltos (grado 0) debajo en filas equilibradas de hasta 4 columnas
  if (isolated.length > 0) {
    layoutGrid(isolated, Math.min(4, isolated.length));
    for (const it of isolated) {
      it.y += cursorY;
    }
  }
}

function relaxAndSweepNoOverlap(items: WorkingRect[]): void {
  const n = items.length;
  if (n <= 1) return;

  // Relajación iterativa (máx. 64 iteraciones, corte temprano si !moved)
  for (let iter = 0; iter < 64; iter++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = items[i];
        const b = items[j];
        const needX = (a.width + b.width) / 2 + ADVANCED_MAP_MIN_GAP;
        const needY = (a.height + b.height) / 2 + ADVANCED_MAP_MIN_GAP;
        const dx = b.x + b.width / 2 - (a.x + a.width / 2);
        const dy = b.y + b.height / 2 - (a.y + a.height / 2);
        const penX = needX - Math.abs(dx);
        const penY = needY - Math.abs(dy);

        if (penX > 0 && penY > 0) {
          moved = true;
          if (penX <= penY) {
            const sign = dx === 0 ? 1 : dx > 0 ? 1 : -1;
            const shift = penX / 2 + 0.5;
            a.x -= sign * shift;
            b.x += sign * shift;
          } else {
            const sign = dy === 0 ? 1 : dy > 0 ? 1 : -1;
            const shift = penY / 2 + 0.5;
            a.y -= sign * shift;
            b.y += sign * shift;
          }
        }
      }
    }
    if (!moved) break;
  }

  // Redondeo previo al barrido determinista para garantizar MIN_GAP exacto en coordenadas enteras
  for (const it of items) {
    it.x = Math.round(it.x);
    it.y = Math.round(it.y);
  }

  // Pase final determinista de barrido vertical: 0 intersecciones con separación < MIN_GAP
  const order = items.slice().sort((a, b) => a.y - b.y || a.x - b.x || a.index - b.index);
  for (let i = 0; i < order.length; i++) {
    const cur = order[i];
    let adjusted = true;
    while (adjusted) {
      adjusted = false;
      for (let j = 0; j < i; j++) {
        const prev = order[j];
        const overlapX =
          cur.x < prev.x + prev.width + ADVANCED_MAP_MIN_GAP &&
          prev.x < cur.x + cur.width + ADVANCED_MAP_MIN_GAP;
        if (!overlapX) continue;
        const overlapY =
          cur.y < prev.y + prev.height + ADVANCED_MAP_MIN_GAP &&
          prev.y < cur.y + cur.height + ADVANCED_MAP_MIN_GAP;
        if (overlapY) {
          const nextY = prev.y + prev.height + ADVANCED_MAP_MIN_GAP;
          if (nextY > cur.y) {
            cur.y = nextY;
            adjusted = true;
          }
        }
      }
    }
  }
}

/**
 * Calcula un layout libre de solapamientos para las tarjetas del Mapa Avanzado y su Marco envolvente.
 * Garantiza 0 solapamientos (separación mínima `32 px`) y 100% de contención dentro del Marco (`A-1`).
 */
export function computeAdvancedMapLayout(
  cards: WeaveCardNode[],
  edges: WeaveEdge[],
  anchor: { x: number; y: number }
): AdvancedMapLayoutResult {
  const anchorX = Math.round(Number.isFinite(anchor.x) ? anchor.x : 80);
  const anchorY = Math.round(Number.isFinite(anchor.y) ? anchor.y : 80);

  if (cards.length === 0) {
    return {
      frame: { x: anchorX, y: anchorY, width: 380, height: 220 },
      rects: [],
      usedStructuredFallback: false,
    };
  }

  const working: WorkingRect[] = cards.map((card, index) => {
    const { width, height } = getCardBoxSize(card);
    return {
      card,
      index,
      x: Number.isFinite(card.x) ? card.x : 0,
      y: Number.isFinite(card.y) ? card.y : 0,
      width,
      height,
    };
  });

  const usedStructuredFallback = detectDegenerateCluster(cards);

  if (usedStructuredFallback) {
    layoutStructuredBfs(working, edges);
  } else if (working.length > 1) {
    // Normalizar al origen preservando disposición relativa del Mapa
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    for (const it of working) {
      if (it.x < minX) minX = it.x;
      if (it.y < minY) minY = it.y;
    }
    for (const it of working) {
      it.x -= minX;
      it.y -= minY;
    }

    // Escala suave (1.0..1.45) solo si existen pares apretados que se toquen a escala 1.0
    let requiredScale = 1.0;
    for (let i = 0; i < working.length; i++) {
      for (let j = i + 1; j < working.length; j++) {
        const a = working[i];
        const b = working[j];
        const needX = (a.width + b.width) / 2 + ADVANCED_MAP_MIN_GAP;
        const needY = (a.height + b.height) / 2 + ADVANCED_MAP_MIN_GAP;
        const absDx = Math.abs(b.x + b.width / 2 - (a.x + a.width / 2));
        const absDy = Math.abs(b.y + b.height / 2 - (a.y + a.height / 2));
        if (absDx < needX && absDy < needY) {
          const sx = absDx > 20 ? needX / absDx : 1.45;
          const sy = absDy > 20 ? needY / absDy : 1.45;
          const pairScale = Math.min(sx, sy);
          if (pairScale > requiredScale) {
            requiredScale = pairScale;
          }
        }
      }
    }
    const gentleScale = clamp(requiredScale, 1.0, 1.45);
    if (gentleScale > 1.0) {
      for (const it of working) {
        it.x *= gentleScale;
        it.y *= gentleScale;
      }
    }

    relaxAndSweepNoOverlap(working);
  } else {
    working[0].x = 0;
    working[0].y = 0;
  }

  // Normalizar resultado final y anclar dentro del Marco con padding garantizado
  let finalMinX = Number.POSITIVE_INFINITY;
  let finalMinY = Number.POSITIVE_INFINITY;
  for (const it of working) {
    it.x = Math.round(it.x);
    it.y = Math.round(it.y);
    if (it.x < finalMinX) finalMinX = it.x;
    if (it.y < finalMinY) finalMinY = it.y;
  }

  let maxRight = 0;
  let maxBottom = 0;
  const rects: AdvancedMapCardRect[] = working.map((it) => {
    const rx = it.x - finalMinX;
    const ry = it.y - finalMinY;
    if (rx + it.width > maxRight) maxRight = rx + it.width;
    if (ry + it.height > maxBottom) maxBottom = ry + it.height;
    return {
      card: it.card,
      x: anchorX + ADVANCED_MAP_PAD_X + rx,
      y: anchorY + ADVANCED_MAP_PAD_TOP + ry,
      width: it.width,
      height: it.height,
    };
  });

  return {
    frame: {
      x: anchorX,
      y: anchorY,
      width: Math.max(360, maxRight + ADVANCED_MAP_PAD_X * 2),
      height: Math.max(240, maxBottom + ADVANCED_MAP_PAD_TOP + ADVANCED_MAP_PAD_BOTTOM),
    },
    rects,
    usedStructuredFallback,
  };
}

/**
 * Construye el comando `batch` único (1 solo `Ctrl+Z`) para reemplazar un bloque `Mapa vivo`
 * por un Marco `advancedMapFrame` + `N` tarjetas vivas (`hilo-card`) + `M` conectores visuales.
 */
export function buildConvertToAdvancedMapCommand(
  params: BuildConvertToAdvancedMapParams
): BuildConvertToAdvancedMapResult | null {
  const { mapObj, currentHiloId, sourceHilo, lienzo } = params;
  const activeFilterLabels =
    params.filterLabels !== undefined
      ? params.filterLabels.filter(Boolean)
      : mapObj.filterLabels && mapObj.filterLabels.length > 0
        ? [...mapObj.filterLabels]
        : undefined;
  const activeFilterStatuses =
    params.filterStatuses && params.filterStatuses.length > 0
      ? [...params.filterStatuses]
      : undefined;

  const sourceData = collectAdvancedMapSourceData(sourceHilo, {
    originBlockId: mapObj.originBlockId,
    filterLabels: activeFilterLabels,
    filterStatuses: activeFilterStatuses,
  });

  if (sourceData.cards.length === 0) return null;

  const layout = computeAdvancedMapLayout(sourceData.cards, sourceData.edges, {
    x: mapObj.x,
    y: mapObj.y,
  });

  // Regla M-4 / R2-M2: sourceHiloId undefined cuando es auto-referencial
  const effectiveSourceHiloId =
    sourceHilo.id === currentHiloId ? undefined : sourceHilo.id;

  const frameId = newId('obj');
  const frameObj: LienzoObject = {
    id: frameId,
    type: 'frame',
    x: layout.frame.x,
    y: layout.frame.y,
    width: layout.frame.width,
    height: layout.frame.height,
    title: sourceHilo.title || mapObj.title || tam('amap.frame.badge'),
    borderColor: '#2a9d8f',
    borderWidth: 2,
    borderStyle: 'dashed',
    advancedMapFrame: true,
    ...(effectiveSourceHiloId ? { sourceHiloId: effectiveSourceHiloId } : {}),
    ...(mapObj.originBlockId ? { originBlockId: mapObj.originBlockId } : {}),
    ...(activeFilterLabels && activeFilterLabels.length > 0
      ? { filterLabels: [...activeFilterLabels] }
      : {}),
    ...(activeFilterStatuses && activeFilterStatuses.length > 0
      ? { advancedMapFilterStatuses: [...activeFilterStatuses] }
      : {}),
  };

  const cardIdToObjId = new Map<string, string>();
  const cardObjs: LienzoObject[] = layout.rects.map((rect) => {
    const objId = newId('obj');
    cardIdToObjId.set(rect.card.id, objId);
    const inheritedColor = resolveCardInheritedColor(rect.card, sourceHilo.cardLabels);
    return {
      id: objId,
      type: 'hilo-card',
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      title: rect.card.title,
      targetCardId: rect.card.id,
      advancedMapFrameId: frameId,
      ...(effectiveSourceHiloId ? { sourceHiloId: effectiveSourceHiloId } : {}),
      ...(inheritedColor ? { color: inheritedColor } : {}),
    };
  });

  const edgeConnectors: LienzoConnector[] = [];
  for (const edge of sourceData.edges) {
    const fromId = cardIdToObjId.get(edge.source);
    const toId = cardIdToObjId.get(edge.target);
    if (!fromId || !toId || fromId === toId) continue;
    edgeConnectors.push(buildConnectorFromWeaveEdge(edge, fromId, toId));
  }

  const commands: LienzoCommand[] = [];
  let removedNudosCount = 0;

  // 1. Conectores previos sobre mapObj: Nudos se remueven, visuales se re-anclan al Marco
  for (const conn of lienzo.connectors) {
    const hitsFrom = conn.fromId === mapObj.id;
    const hitsTo = conn.toId === mapObj.id;
    if (!hitsFrom && !hitsTo) continue;

    if (conn.kind === 'nudo') {
      commands.push({ type: 'removeConnector', connector: conn });
      removedNudosCount += 1;
    } else {
      const before: Partial<LienzoConnector> = {};
      const after: Partial<LienzoConnector> = {};
      if (hitsFrom) {
        before.fromId = conn.fromId;
        after.fromId = frameId;
      }
      if (hitsTo) {
        before.toId = conn.toId;
        after.toId = frameId;
      }
      commands.push({ type: 'patchConnector', id: conn.id, before, after });
    }
  }

  // 2. Comentarios anclados al bloque Mapa vivo -> re-anclar al Marco
  for (const comment of lienzo.comments) {
    if (comment.anchor?.kind === 'object' && comment.anchor.targetId === mapObj.id) {
      commands.push({
        type: 'patchComment',
        id: comment.id,
        before: { anchor: comment.anchor },
        after: { anchor: { ...comment.anchor, targetId: frameId } },
      });
    }
  }

  // 3. Reemplazar mapObj por Marco + tarjetas vivas + conectores de aristas
  commands.push({ type: 'removeObjects', objects: [mapObj] });
  commands.push({ type: 'addObjects', objects: [frameObj, ...cardObjs] });
  for (const connector of edgeConnectors) {
    commands.push({ type: 'addConnector', connector });
  }

  return {
    command: {
      type: 'batch',
      commands,
      label: params.label ?? tam('amap.convert.cmdLabel'),
    },
    frameId,
    cardObjectIds: cardObjs.map((o) => o.id),
    cardsCount: cardObjs.length,
    edgesCount: edgeConnectors.length,
    removedNudosCount,
    usedStructuredFallback: layout.usedStructuredFallback,
  };
}

/**
 * Sincronización manual estrictamente aditiva de un Marco de Mapa Avanzado (`A-3`):
 * - Sin fallback silencioso si el Hilo externo fue eliminado o está en Papelera.
 * - Calcula `maxBottomY` considerando TODO objeto no-contenedor dentro del Marco (bounds proyectados).
 * - Deduplica aristas paralelas respecto a todos los conectores existentes (incluidos Nudos) y la misma corrida.
 * - 100% reversible con `Ctrl+Z`.
 */
export function buildSyncAdvancedMapCommand(
  params: BuildSyncAdvancedMapParams
): BuildSyncAdvancedMapResult {
  const { frameObj, currentHilo, allWeaves, lienzo } = params;

  // 1. Resolución estricta del Hilo origen sin fallback silencioso (A-3)
  let sourceHilo: WeaveSpace;
  if (!frameObj.sourceHiloId || frameObj.sourceHiloId === currentHilo.id) {
    sourceHilo = currentHilo;
  } else {
    const found = allWeaves.find((w) => w.id === frameObj.sourceHiloId);
    if (!found) {
      return { status: 'unavailable', sourceHiloId: frameObj.sourceHiloId };
    }
    if (found.trashed) {
      return {
        status: 'trashed',
        sourceHiloId: frameObj.sourceHiloId,
        sourceHiloTitle: found.title,
      };
    }
    sourceHilo = found;
  }

  const effectiveSourceHiloId =
    sourceHilo.id === currentHilo.id ? undefined : sourceHilo.id;

  const sourceData = collectAdvancedMapSourceData(sourceHilo, {
    originBlockId: frameObj.originBlockId,
    filterLabels: frameObj.filterLabels,
    filterStatuses: frameObj.advancedMapFilterStatuses,
  });

  // 2. Identificar tarjetas vivas ya presentes para este Marco
  const cardIdToObjId = new Map<string, string>();
  for (const o of lienzo.objects) {
    if (o.type !== 'hilo-card' || !o.targetCardId) continue;
    const linkedByFrame = o.advancedMapFrameId === frameObj.id;
    const sameSource = (o.sourceHiloId ?? currentHilo.id) === sourceHilo.id;
    let containedInFrame = false;
    if (!linkedByFrame && sameSource) {
      const b = getObjectBounds(o);
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      containedInFrame =
        cx >= frameObj.x &&
        cx <= frameObj.x + frameObj.width &&
        cy >= frameObj.y &&
        cy <= frameObj.y + frameObj.height;
    }
    if (linkedByFrame || containedInFrame) {
      if (!cardIdToObjId.has(o.targetCardId)) {
        cardIdToObjId.set(o.targetCardId, o.id);
      }
    }
  }

  const missingCards = sourceData.cards.filter((c) => !cardIdToObjId.has(c.id));

  // 3. Calcular maxBottomY sobre TODO contenido no-contenedor que intersecte el interior del Marco (A-3)
  const boundsObjects = params.projectedObjects ?? lienzo.objects;
  let maxBottomY = frameObj.y + ADVANCED_MAP_PAD_TOP;
  let hasInteriorContent = false;
  const frameRight = frameObj.x + frameObj.width;
  const frameBottom = frameObj.y + frameObj.height;

  for (const o of boundsObjects) {
    if (o.id === frameObj.id || isLienzoContainerType(o.type)) continue;
    const b = getObjectBounds(o);
    const intersects =
      b.x < frameRight &&
      b.x + b.width > frameObj.x &&
      b.y < frameBottom &&
      b.y + b.height > frameObj.y;
    if (intersects) {
      hasInteriorContent = true;
      if (b.y + b.height > maxBottomY) {
        maxBottomY = b.y + b.height;
      }
    }
  }

  // 4. Ubicar tarjetas nuevas debajo del contenido existente sin pisar nada
  const newCardObjs: LienzoObject[] = [];
  let requiredWidth = frameObj.width;
  let requiredHeight = frameObj.height;

  if (missingCards.length > 0) {
    const startY = hasInteriorContent
      ? Math.round(maxBottomY + ADVANCED_MAP_GAP_Y)
      : Math.round(frameObj.y + ADVANCED_MAP_PAD_TOP);
    const availW = Math.max(DEFAULT_CARD_WIDTH, frameObj.width - ADVANCED_MAP_PAD_X * 2);
    const fitCols = Math.max(
      1,
      Math.floor((availW + ADVANCED_MAP_GAP_X) / (DEFAULT_CARD_WIDTH + ADVANCED_MAP_GAP_X))
    );
    const cols = Math.min(missingCards.length, clamp(fitCols, 1, 4));

    let rowY = startY;
    for (let rowStart = 0; rowStart < missingCards.length; rowStart += cols) {
      const slice = missingCards.slice(rowStart, rowStart + cols);
      let cursorX = Math.round(frameObj.x + ADVANCED_MAP_PAD_X);
      let rowMaxH = 0;

      for (const card of slice) {
        const { width, height } = getCardBoxSize(card);
        const objId = newId('obj');
        cardIdToObjId.set(card.id, objId);
        const inheritedColor = resolveCardInheritedColor(card, sourceHilo.cardLabels);

        newCardObjs.push({
          id: objId,
          type: 'hilo-card',
          x: cursorX,
          y: rowY,
          width,
          height,
          title: card.title,
          targetCardId: card.id,
          advancedMapFrameId: frameObj.id,
          ...(effectiveSourceHiloId ? { sourceHiloId: effectiveSourceHiloId } : {}),
          ...(inheritedColor ? { color: inheritedColor } : {}),
        });

        requiredWidth = Math.max(
          requiredWidth,
          cursorX + width + ADVANCED_MAP_PAD_X - frameObj.x
        );
        if (height > rowMaxH) rowMaxH = height;
        cursorX += width + ADVANCED_MAP_GAP_X;
      }

      requiredHeight = Math.max(
        requiredHeight,
        rowY + rowMaxH + ADVANCED_MAP_PAD_BOTTOM - frameObj.y
      );
      rowY += rowMaxH + ADVANCED_MAP_GAP_Y;
    }
  }

  // 5. Deduplicar y crear solo aristas faltantes (A-3)
  const existingPairs = new Set<string>(
    lienzo.connectors.map((c) => `${c.fromId}->${c.toId}`)
  );
  const newConnectors: LienzoConnector[] = [];

  for (const edge of sourceData.edges) {
    const fromId = cardIdToObjId.get(edge.source);
    const toId = cardIdToObjId.get(edge.target);
    if (!fromId || !toId || fromId === toId) continue;
    const pairKey = `${fromId}->${toId}`;
    if (existingPairs.has(pairKey)) continue;
    existingPairs.add(pairKey);
    newConnectors.push(buildConnectorFromWeaveEdge(edge, fromId, toId));
  }

  if (newCardObjs.length === 0 && newConnectors.length === 0) {
    return { status: 'up-to-date', frameId: frameObj.id };
  }

  const commands: LienzoCommand[] = [];
  if (requiredWidth > frameObj.width || requiredHeight > frameObj.height) {
    const before: Partial<LienzoObject> = {};
    const after: Partial<LienzoObject> = {};
    if (requiredWidth > frameObj.width) {
      before.width = frameObj.width;
      after.width = Math.round(requiredWidth);
    }
    if (requiredHeight > frameObj.height) {
      before.height = frameObj.height;
      after.height = Math.round(requiredHeight);
    }
    commands.push({ type: 'patchObject', id: frameObj.id, before, after });
  }
  if (newCardObjs.length > 0) {
    commands.push({ type: 'addObjects', objects: newCardObjs });
  }
  for (const connector of newConnectors) {
    commands.push({ type: 'addConnector', connector });
  }

  return {
    status: 'synced',
    command: {
      type: 'batch',
      commands,
      label: params.label ?? tam('amap.frame.syncCmdLabel'),
    },
    addedCardsCount: newCardObjs.length,
    addedEdgesCount: newConnectors.length,
    addedCardObjectIds: newCardObjs.map((o) => o.id),
  };
}

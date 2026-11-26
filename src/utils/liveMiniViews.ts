import type { DeckPanelItem, WeaveCardNode, WeaveEdge } from '../data/store';
import type { DeckLivePanelKind } from '../types/lienzo';

export const DECK_LIVE_PANEL_OPTIONS: DeckLivePanelKind[] = [
  'mindmap',
  'doc',
  'table',
  'kanban',
  'gantt',
  'calendar',
  'gallery',
];

const VALID_DECK_LIVE_SET = new Set<string>(DECK_LIVE_PANEL_OPTIONS);

/**
 * Resuelve entre 2 y 3 sub-vistas válidas para un bloque vivo `deck`,
 * evitando recursión (`deck` dentro de `deck`) y filtrando vistas no soportadas (`slide`).
 */
export function resolveDeckSubViews(
  customSubViews?: DeckLivePanelKind[],
  hiloDeckPanels?: DeckPanelItem[]
): DeckLivePanelKind[] {
  if (customSubViews && customSubViews.length > 0) {
    const clean = customSubViews.filter((v): v is DeckLivePanelKind =>
      VALID_DECK_LIVE_SET.has(v)
    );
    if (clean.length > 0) return clean.slice(0, 3);
  }

  if (hiloDeckPanels && hiloDeckPanels.length > 0) {
    const mapped = hiloDeckPanels
      .map((p) => p.view)
      .filter((v): v is DeckLivePanelKind => VALID_DECK_LIVE_SET.has(v));
    if (mapped.length > 0) return mapped.slice(0, 3);
  }

  return ['mindmap', 'doc', 'kanban'];
}

export interface MiniMapNodeProjection {
  id: string;
  title: string;
  color: string;
  status: WeaveCardNode['status'];
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MiniMapEdgeProjection {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  dashed: boolean;
}

export interface MiniMapProjection {
  viewBoxWidth: number;
  viewBoxHeight: number;
  nodes: MiniMapNodeProjection[];
  edges: MiniMapEdgeProjection[];
}

export interface MiniMapViewport {
  zoom: number;
  panX: number;
  panY: number;
}

export const MINIMAP_MIN_ZOOM = 0.5;
export const MINIMAP_MAX_ZOOM = 3;
export const DEFAULT_MINIMAP_VIEWPORT: MiniMapViewport = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

export function clampMiniMapZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(MINIMAP_MIN_ZOOM, Math.min(MINIMAP_MAX_ZOOM, Math.round(zoom * 100) / 100));
}

/**
 * Aplica zoom interno al Mini-Mapa manteniendo fijo el punto focal `(focalX, focalY)`
 * en coordenadas del `viewBox`.
 */
export function zoomMiniMapAroundPoint(
  vp: MiniMapViewport,
  factor: number,
  focalX: number,
  focalY: number
): MiniMapViewport {
  const nextZoom = clampMiniMapZoom(vp.zoom * factor);
  if (nextZoom === vp.zoom) return vp;
  const ratio = nextZoom / vp.zoom;
  return {
    zoom: nextZoom,
    panX: Math.round((focalX - (focalX - vp.panX) * ratio) * 100) / 100,
    panY: Math.round((focalY - (focalY - vp.panY) * ratio) * 100) / 100,
  };
}

export function panMiniMap(
  vp: MiniMapViewport,
  dxSvg: number,
  dySvg: number
): MiniMapViewport {
  return {
    ...vp,
    panX: Math.round((vp.panX + dxSvg) * 100) / 100,
    panY: Math.round((vp.panY + dySvg) * 100) / 100,
  };
}

/**
 * Proyecta las tarjetas y conexiones de un Hilo a un plano normalizado ligero
 * para visualización solo lectura (Mini-Mapa en Mini-Deck y Portales del Entramado).
 */
export function computeMiniMapProjection(
  nodes: WeaveCardNode[],
  edges: WeaveEdge[],
  targetWidth = 520,
  targetHeight = 300
): MiniMapProjection {
  const operational = nodes.filter((n) => n.kind !== 'widget');
  if (operational.length === 0) {
    return {
      viewBoxWidth: targetWidth,
      viewBoxHeight: targetHeight,
      nodes: [],
      edges: [],
    };
  }

  const rawRects = operational.map((n) => ({
    node: n,
    x: n.x,
    y: n.y,
    w: n.width ?? 220,
    h: 96,
  }));

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of rawRects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }

  const pad = 40;
  const worldW = Math.max(240, maxX - minX + pad * 2);
  const worldH = Math.max(140, maxY - minY + pad * 2);
  const scale = Math.min((targetWidth - 20) / worldW, (targetHeight - 20) / worldH);
  const offsetX = (targetWidth - worldW * scale) / 2;
  const offsetY = (targetHeight - worldH * scale) / 2;

  const projectedNodes: MiniMapNodeProjection[] = rawRects.map((r) => ({
    id: r.node.id,
    title: r.node.title || 'Sin título',
    color: r.node.color || '#f4e8d0',
    status: r.node.status,
    x: offsetX + (r.x - minX + pad) * scale,
    y: offsetY + (r.y - minY + pad) * scale,
    width: Math.max(44, r.w * scale),
    height: Math.max(22, r.h * scale),
  }));

  const byId = new Map(projectedNodes.map((n) => [n.id, n]));
  const projectedEdges: MiniMapEdgeProjection[] = [];

  for (const ed of edges) {
    const src = byId.get(ed.source);
    const dst = byId.get(ed.target);
    if (!src || !dst) continue;
    projectedEdges.push({
      id: ed.id,
      x1: src.x + src.width / 2,
      y1: src.y + src.height / 2,
      x2: dst.x + dst.width / 2,
      y2: dst.y + dst.height / 2,
      color: ed.color || '#756357',
      dashed: (ed.strokeStyle ?? 'dashed') !== 'solid',
    });
  }

  return {
    viewBoxWidth: targetWidth,
    viewBoxHeight: targetHeight,
    nodes: projectedNodes,
    edges: projectedEdges,
  };
}

export interface CalendarCellData {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  cards: WeaveCardNode[];
}

export interface CalendarMonthGrid {
  cells: CalendarCellData[];
  unscheduledCount: number;
}

function formatIso(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

/**
 * Construye una grilla mensual (Lunes a Domingo) para Mini-Calendario ubicando
 * tarjetas por `dueDate || startDate`.
 */
export function buildCalendarMonthGrid(
  year: number,
  monthIndex: number,
  cards: WeaveCardNode[]
): CalendarMonthGrid {
  const byIso = new Map<string, WeaveCardNode[]>();
  let unscheduledCount = 0;

  for (const card of cards) {
    const raw = (card.dueDate || card.startDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      unscheduledCount += 1;
      continue;
    }
    const list = byIso.get(raw) ?? [];
    list.push(card);
    byIso.set(raw, list);
  }

  const firstDay = new Date(year, monthIndex, 1);
  // Convertir domingo (0) a 6 para semana iniciando en lunes
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: CalendarCellData[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - startOffset + 1;
    const d = new Date(year, monthIndex, dayNum);
    const iso = formatIso(d.getFullYear(), d.getMonth(), d.getDate());
    cells.push({
      iso,
      day: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
      cards: byIso.get(iso) ?? [],
    });
  }

  return { cells, unscheduledCount };
}

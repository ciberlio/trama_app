import type {
  CardLabelDef,
  CardMedia,
  CardProperty,
  CardPropertyType,
  NodePriority,
  NodeStatus,
  WeaveCardNode,
  WeaveEdge,
} from '../store';
import type {
  ChartBindingMode,
  ChartDatum,
  ChartKind,
  DeckLivePanelKind,
  HiloKanbanGroupBy,
  HiloViewKind,
  LienzoConnector,
  LienzoObject,
} from '../../types/lienzo';
import { remapLienzoObjectColors } from '../../utils/paletteRemap';
import type { TemplateBuildResult } from './types';

export const DUNE_COLORS = {
  terracotta: '#ee7c2b',
  teal: '#2a9d8f',
  blue: '#3b7a9e',
  ochre: '#c9a050',
  plum: '#8a5a8b',
  clay: '#c46d5e',
  sage: '#5d9b6f',
  darkSand: '#7a6855',
  cardWarm: '#f4e8d0',
} as const;

export const DUNE_STICKY_PALETTE = ['#f4d58d', '#f2b880', '#a8d5ce', '#e9c89b'];

export const DEFAULT_CURRENCY_OPTIONS = ['$ARS', 'USD'];

export function addDaysIso(baseMs: number, deltaDays: number): string {
  const d = new Date(baseMs);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function withDunePalette(result: TemplateBuildResult): TemplateBuildResult {
  return {
    objects: result.objects.map((o) => remapLienzoObjectColors(o)),
    connectors: result.connectors.map((c) => ({ ...c })),
    ...(result.spaces && result.spaces.length > 0
      ? { spaces: result.spaces.map((s) => ({ ...s })) }
      : {}),
  };
}

export function makeProp(
  id: string,
  name: string,
  type: CardPropertyType,
  value: string | number | boolean | string[],
  options?: string[]
): CardProperty {
  return {
    id,
    name,
    type,
    value: Array.isArray(value) ? [...value] : value,
    ...(options && options.length > 0 ? { options: [...options] } : {}),
  };
}

export interface LabelDefaultPropSpec {
  name: string;
  type: CardPropertyType;
  options?: string[];
}

export function makeLabel(
  id: string,
  name: string,
  color: string,
  defaultProperties?: LabelDefaultPropSpec[]
): CardLabelDef {
  return {
    id,
    name,
    color,
    ...(defaultProperties && defaultProperties.length > 0
      ? {
          defaultProperties: defaultProperties.map((p) => ({
            name: p.name,
            type: p.type,
            ...(p.options && p.options.length > 0 ? { options: [...p.options] } : {}),
          })),
        }
      : {}),
  };
}

export interface MakeCardInput {
  id: string;
  title: string;
  notes?: string;
  x?: number;
  y?: number;
  width?: number;
  color?: string;
  status?: NodeStatus;
  priority?: NodePriority;
  startDelta?: number;
  dueDelta?: number;
  label?: string;
  tags?: string[];
  url?: string;
  media?: CardMedia;
  properties?: CardProperty[];
  checklist?: { text: string; done?: boolean }[];
  now: number;
}

export function makeCard(input: MakeCardInput): WeaveCardNode {
  const startDelta = input.startDelta ?? 0;
  const dueDelta = input.dueDelta ?? Math.max(startDelta, 5);
  return {
    id: input.id,
    title: input.title,
    notes: input.notes ?? '',
    x: input.x ?? 120,
    y: input.y ?? 120,
    width: input.width ?? 250,
    color: input.color ?? DUNE_COLORS.cardWarm,
    status: input.status ?? 'Backlog',
    priority: input.priority ?? 'Medium',
    startDate: addDaysIso(input.now, startDelta),
    dueDate: addDaysIso(input.now, dueDelta),
    ...(input.label ? { label: input.label } : {}),
    tags: input.tags ? [...input.tags] : [],
    kind: 'card',
    ...(input.url ? { url: input.url } : {}),
    ...(input.media ? { media: { ...input.media } } : {}),
    ...(input.properties && input.properties.length > 0
      ? {
          properties: input.properties.map((p) => ({
            ...p,
            value: Array.isArray(p.value) ? [...p.value] : p.value,
            ...(p.options ? { options: [...p.options] } : {}),
          })),
        }
      : {}),
    ...(input.checklist && input.checklist.length > 0
      ? {
          checklist: input.checklist.map((item, idx) => ({
            id: `${input.id}-chk-${idx + 1}`,
            text: item.text,
            done: Boolean(item.done),
          })),
        }
      : {}),
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export function makeEdge(
  id: string,
  source: string,
  target: string,
  extra?: Partial<Omit<WeaveEdge, 'id' | 'source' | 'target'>>
): WeaveEdge {
  return {
    id,
    source,
    target,
    kind: 'arrow',
    ...extra,
  };
}

export interface MakeLiveBlockInput {
  id: string;
  viewKind: HiloViewKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  visibleColumns?: string[];
  filterLabels?: string[];
  groupBy?: HiloKanbanGroupBy;
  columnOrder?: string[];
  deckSubViews?: DeckLivePanelKind[];
}

export function makeLiveBlock(input: MakeLiveBlockInput): LienzoObject {
  return {
    id: input.id,
    type: 'hilo-view',
    viewKind: input.viewKind,
    x: input.x,
    y: input.y,
    width: input.width,
    height: input.height,
    title: input.title,
    ...(input.visibleColumns && input.visibleColumns.length > 0
      ? { visibleColumns: [...input.visibleColumns] }
      : {}),
    ...(input.filterLabels && input.filterLabels.length > 0
      ? { filterLabels: [...input.filterLabels] }
      : {}),
    ...(input.groupBy ? { groupBy: input.groupBy } : {}),
    ...(input.columnOrder && input.columnOrder.length > 0
      ? { columnOrder: [...input.columnOrder] }
      : {}),
    ...(input.deckSubViews && input.deckSubViews.length > 0
      ? { deckSubViews: [...input.deckSubViews] }
      : {}),
  };
}

export interface MakeBoundChartInput {
  id: string;
  chartKind: ChartKind;
  mode: ChartBindingMode;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  filterLabels?: string[];
  chartData?: ChartDatum[];
  chartSeriesLabels?: [string, string];
}

/**
 * Construye un bloque `chart` inicializando SIEMPRE `chartBinding` explícitamente (R2-m3),
 * de modo que `instantiatePrincipalTemplate` (`scope: 'insert-existing'`) lo reconozca sin ambigüedad.
 */
export function makeBoundChart(input: MakeBoundChartInput): LienzoObject {
  return {
    id: input.id,
    type: 'chart',
    chartKind: input.chartKind,
    x: input.x,
    y: input.y,
    width: input.width,
    height: input.height,
    title: input.title,
    chartBinding: {
      mode: input.mode,
      ...(input.filterLabels && input.filterLabels.length > 0
        ? { filterLabels: [...input.filterLabels] }
        : {}),
    },
    ...(input.chartData ? { chartData: input.chartData.map((d) => ({ ...d })) } : {}),
    ...(input.chartSeriesLabels
      ? { chartSeriesLabels: [input.chartSeriesLabels[0], input.chartSeriesLabels[1]] }
      : {}),
  };
}

export interface FrameRect {
  id?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
}

/**
 * Construye un `frame` (insertado primero para quedar en z-order de fondo) y distribuye
 * las notas adhesivas (`sticky`) estrictamente contenidas dentro del rectángulo interno
 * `(x + 14, y + 42, width - 28, height - 54)` sin desbordes ni solapamientos (M-5).
 */
export function makeFrameWithStickies(
  frameRect: FrameRect,
  cols: number,
  title: string,
  items: (string | { text: string; color?: string })[],
  idPrefix = 'grp'
): LienzoObject[] {
  const safeCols = Math.max(1, Math.floor(cols));
  const frameId = frameRect.id ?? `${idPrefix}-frame`;
  const frame: LienzoObject = {
    id: frameId,
    type: 'frame',
    x: frameRect.x,
    y: frameRect.y,
    width: frameRect.width,
    height: frameRect.height,
    title,
    color: frameRect.color ?? '#f7efe2',
  };

  if (items.length === 0) return [frame];

  const padLeft = 14;
  const padRight = 14;
  const padTop = 42;
  const padBottom = 12;
  const innerX = frameRect.x + padLeft;
  const innerY = frameRect.y + padTop;
  const innerW = Math.max(80, frameRect.width - padLeft - padRight);
  const innerH = Math.max(60, frameRect.height - padTop - padBottom);

  const rows = Math.max(1, Math.ceil(items.length / safeCols));
  const gapX = safeCols > 1 ? 10 : 0;
  const gapY = rows > 1 ? 10 : 0;

  const cellW = Math.floor((innerW - gapX * (safeCols - 1)) / safeCols);
  const cellH = Math.floor((innerH - gapY * (rows - 1)) / rows);

  const stickies: LienzoObject[] = items.map((item, idx) => {
    const col = idx % safeCols;
    const row = Math.floor(idx / safeCols);
    const text = typeof item === 'string' ? item : item.text;
    const color =
      typeof item === 'string'
        ? DUNE_STICKY_PALETTE[idx % DUNE_STICKY_PALETTE.length]
        : item.color ?? DUNE_STICKY_PALETTE[idx % DUNE_STICKY_PALETTE.length];

    return {
      id: `${idPrefix}-sticky-${idx + 1}`,
      type: 'sticky',
      x: innerX + col * (cellW + gapX),
      y: innerY + row * (cellH + gapY),
      width: cellW,
      height: cellH,
      text,
      color,
    };
  });

  return [frame, ...stickies];
}

export function makeStickyNote(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  color: string = '#f4d58d'
): LienzoObject {
  return {
    id,
    type: 'sticky',
    x,
    y,
    width,
    height,
    text,
    color,
  };
}

export function makeFlowShapes(
  idPrefix: string,
  steps: string[],
  origin: { x: number; y: number; width: number; height: number },
  orientation: 'horizontal' | 'vertical' = 'horizontal'
): TemplateBuildResult {
  const count = Math.max(1, steps.length);
  const gap = 24;
  const objects: LienzoObject[] = steps.map((step, i) => {
    if (orientation === 'vertical') {
      const h = Math.max(44, Math.floor((origin.height - gap * (count - 1)) / count));
      return {
        id: `${idPrefix}-step-${i + 1}`,
        type: 'shape',
        shapeKind: i === 0 || i === count - 1 ? 'rounded' : 'rect',
        x: origin.x,
        y: origin.y + i * (h + gap),
        width: origin.width,
        height: h,
        text: step,
        color: i === 0 ? DUNE_COLORS.terracotta : DUNE_COLORS.cardWarm,
      };
    }
    const w = Math.max(120, Math.floor((origin.width - gap * (count - 1)) / count));
    return {
      id: `${idPrefix}-step-${i + 1}`,
      type: 'shape',
      shapeKind: i === 0 || i === count - 1 ? 'rounded' : 'rect',
      x: origin.x + i * (w + gap),
      y: origin.y,
      width: w,
      height: origin.height,
      text: step,
      color: i === 0 ? DUNE_COLORS.terracotta : DUNE_COLORS.cardWarm,
    };
  });

  const connectors: LienzoConnector[] = steps.slice(0, -1).map((_, i) => ({
    id: `${idPrefix}-conn-${i + 1}`,
    fromId: `${idPrefix}-step-${i + 1}`,
    toId: `${idPrefix}-step-${i + 2}`,
  }));

  return { objects, connectors };
}

export function makeStaticKanbanObject(
  id: string,
  title: string,
  columns: string[],
  sampleCards: string[][],
  rect: { x: number; y: number; width?: number; height?: number } = { x: 80, y: 80 }
): LienzoObject {
  return {
    id,
    type: 'kanban',
    x: rect.x,
    y: rect.y,
    width: rect.width ?? Math.max(680, columns.length * 190),
    height: rect.height ?? 380,
    title,
    kanbanColumns: columns.map((col, idx) => ({
      id: `${id}-col-${idx + 1}`,
      title: col,
      cards: (sampleCards[idx] || ['Elemento guía']).map((text, ci) => ({
        id: `${id}-card-${idx + 1}-${ci + 1}`,
        text,
      })),
    })),
  };
}

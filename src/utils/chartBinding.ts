import type {
  CardLabelDef,
  NodePriority,
  NodeStatus,
  WeaveCardNode,
  WeaveSpace,
} from '../data/store';
import { getLienzoTypeLabel, getPriorityLabel, getStatusLabel } from '../i18n/es';
import type { ChartBinding, ChartDatum, LienzoObject } from '../types/lienzo';
import { newId } from './ids';

const STATUS_ORDER: NodeStatus[] = ['Backlog', 'In Progress', 'Done'];
const PRIORITY_ORDER: NodePriority[] = ['High', 'Medium', 'Low'];

export interface ChartBindingSourceResolution {
  status: 'ok' | 'trashed' | 'missing';
  nodes: WeaveCardNode[];
  cardLabels?: CardLabelDef[];
  sourceHiloTitle?: string;
  isExternal: boolean;
}

/**
 * Resuelve la fuente real de un `ChartWidget` vinculado en vivo (C1).
 * Soporta gráficos leyendo de otro Hilo vía `obj.chartBinding?.sourceHiloId`,
 * tanto dentro de `LienzoWorkspace` como dentro de Portales estáticos en `EntramadoPortalCard`.
 */
export function resolveChartBindingSource(
  obj: Pick<LienzoObject, 'chartBinding'>,
  localNodes: WeaveCardNode[] | undefined,
  localLabels: CardLabelDef[] | undefined,
  allWeaves?: WeaveSpace[],
  currentHiloId?: string
): ChartBindingSourceResolution {
  const sourceHiloId = obj.chartBinding?.sourceHiloId;
  if (!sourceHiloId || (currentHiloId && sourceHiloId === currentHiloId)) {
    return {
      status: 'ok',
      nodes: localNodes ?? [],
      cardLabels: localLabels,
      isExternal: false,
    };
  }

  const found = allWeaves?.find((w) => w.id === sourceHiloId);
  if (!found) {
    return {
      status: 'missing',
      nodes: [],
      cardLabels: localLabels,
      isExternal: true,
    };
  }

  if (found.trashed) {
    return {
      status: 'trashed',
      nodes: [],
      cardLabels: found.cardLabels ?? localLabels,
      sourceHiloTitle: found.title,
      isExternal: true,
    };
  }

  return {
    status: 'ok',
    nodes: found.nodes,
    cardLabels: found.cardLabels ?? localLabels,
    sourceHiloTitle: found.title,
    isExternal: true,
  };
}

export interface LiveBlockFilterSpec {
  originBlockId?: string;
  filterLabels?: string[];
}

/**
 * Filtro puro único compartido entre `LiveHiloViewWidget`, `chartBinding` y `nudoEngine` (R3-B1).
 * Excluye widgets y aplica `originBlockId` + `filterLabels` de forma idéntica en toda la app.
 */
export function filterLiveBlockNodes(
  nodes: WeaveCardNode[],
  spec?: LiveBlockFilterSpec
): WeaveCardNode[] {
  const filterLabelSet =
    spec?.filterLabels && spec.filterLabels.length > 0
      ? new Set(spec.filterLabels.map((l) => l.trim().toLowerCase()).filter(Boolean))
      : null;

  return nodes.filter((n) => {
    if (n.kind === 'widget') return false;
    if (spec?.originBlockId && n.originBlockId !== spec.originBlockId) return false;
    if (filterLabelSet && filterLabelSet.size > 0) {
      const cardLbl = (n.label ?? '').trim().toLowerCase();
      if (!cardLbl || !filterLabelSet.has(cardLbl)) return false;
    }
    return true;
  });
}

/**
 * Calcula los datos de un ChartWidget vinculado en vivo a las tarjetas operativas del Hilo.
 * Devuelve `null` cuando el gráfico está en modo manual.
 */
export function computeBoundChartData(
  nodes: WeaveCardNode[],
  binding?: ChartBinding,
  cardLabels?: CardLabelDef[]
): ChartDatum[] | null {
  if (!binding || binding.mode === 'manual') return null;

  const operational = filterLiveBlockNodes(nodes, {
    originBlockId: binding.originBlockId,
    filterLabels: binding.filterLabels,
  });

  if (binding.mode === 'by-status') {
    const counts: Record<NodeStatus, number> = {
      Backlog: 0,
      'In Progress': 0,
      Done: 0,
    };
    for (const card of operational) {
      counts[card.status] = (counts[card.status] ?? 0) + 1;
    }
    return STATUS_ORDER.map((status) => ({
      label: getStatusLabel(status),
      value: counts[status],
    }));
  }

  if (binding.mode === 'by-priority') {
    const counts: Record<NodePriority, number> = {
      High: 0,
      Medium: 0,
      Low: 0,
    };
    for (const card of operational) {
      counts[card.priority] = (counts[card.priority] ?? 0) + 1;
    }
    return PRIORITY_ORDER.map((priority) => ({
      label: getPriorityLabel(priority),
      value: counts[priority],
    }));
  }

  // by-label
  if (operational.length === 0) {
    return [{ label: 'Sin tarjetas', value: 0 }];
  }

  const labelLookup = new Map<string, string>();
  for (const def of cardLabels ?? []) {
    labelLookup.set(def.id.toLowerCase(), def.name);
    labelLookup.set(def.name.toLowerCase(), def.name);
  }

  const counts = new Map<string, number>();
  for (const card of operational) {
    const raw = (card.label ?? '').trim();
    const resolved = raw ? (labelLookup.get(raw.toLowerCase()) ?? raw) : 'Sin etiqueta';
    counts.set(resolved, (counts.get(resolved) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value }));
}

/**
 * Calcula una posición cercana al centroide de las tarjetas operativas existentes
 * para ubicar una tarjeta recién promovida desde el Lienzo.
 */
export function computeCardCentroid(nodes: WeaveCardNode[]): { x: number; y: number } {
  const operational = nodes.filter((n) => n.kind !== 'widget');
  if (operational.length === 0) {
    return { x: 260, y: 180 };
  }
  let sumX = 0;
  let sumY = 0;
  for (const n of operational) {
    sumX += n.x;
    sumY += n.y;
  }
  const cx = Math.round(sumX / operational.length);
  const cy = Math.round(sumY / operational.length);
  const offset = (operational.length % 5) * 28;
  return { x: cx + 40 + offset, y: cy + 32 + offset };
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Construye una Tarjeta Operativa (`WeaveCardNode`) a partir de un objeto libre del Lienzo (M7).
 */
export function buildCardFromLienzoObject(
  obj: LienzoObject,
  existingNodes: WeaveCardNode[],
  now: number = Date.now()
): WeaveCardNode {
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const pos = computeCardCentroid(existingNodes);

  let title = '';
  let notes = '';

  if (obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape') {
    const raw = (obj.text || '').trim();
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    title = (lines[0] || obj.title || getLienzoTypeLabel(obj.type)).slice(0, 96);
    notes = lines.length > 1 ? lines.slice(1).join('\n') : '';
  } else if (obj.type === 'richtext') {
    const plain = stripHtmlTags(obj.text || '');
    const lines = plain.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    title = (obj.title || lines[0] || getLienzoTypeLabel(obj.type)).slice(0, 96);
    notes = plain;
  } else {
    title = (obj.title || getLienzoTypeLabel(obj.type)).slice(0, 96);
    notes = (obj.text || '').trim();
  }

  return {
    id: newId('n'),
    title,
    notes,
    x: pos.x,
    y: pos.y,
    width: 250,
    color: '#f4e8d0',
    status: 'Backlog',
    priority: 'Medium',
    startDate: todayIso,
    dueDate: todayIso,
    tags: ['lienzo'],
    kind: 'card',
    createdAt: now,
    updatedAt: now,
  };
}

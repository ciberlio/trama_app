import type { CardLabelDef } from '../store';
import type { HybridTemplatePayload } from '../templates/types';
import type {
  ChartBindingMode,
  ChartKind,
  HiloKanbanGroupBy,
  HiloViewKind,
  LienzoObject,
} from '../../types/lienzo';
import type {
  PatternEntramadoConnectionDef,
  PatternEntramadoNodeLayout,
  PatternEntramadoPortalDef,
} from '../../types/patterns';

export interface CanonicalSlotConnectionSpec {
  slotKey: string;
  label: string;
}

/**
 * Grilla canónica relativa en Entramado (M1):
 * - Operativos: 2 columnas a la izquierda (x = col * 304, y = row * 176)
 * - Panel Ejecutivo (`exec`): x = 648, y = 0
 * - Portal estático (`portal-exec`, mode: 'lienzo'): x = 648, y = 176, 540×340
 */
export function buildCanonicalEntramadoTopology(
  operatives: CanonicalSlotConnectionSpec[],
  execSlotKey: string = 'exec',
  portalKey: string = 'portal-exec'
): {
  layout: PatternEntramadoNodeLayout[];
  portals: PatternEntramadoPortalDef[];
  connections: PatternEntramadoConnectionDef[];
} {
  const layout: PatternEntramadoNodeLayout[] = operatives.map((op, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    return {
      slotKey: op.slotKey,
      x: col * 304,
      y: row * 176,
    };
  });

  layout.push({
    slotKey: execSlotKey,
    x: 648,
    y: 0,
  });

  const portals: PatternEntramadoPortalDef[] = [
    {
      portalKey,
      hiloSlotKey: execSlotKey,
      mode: 'lienzo',
      x: 648,
      y: 176,
      width: 540,
      height: 340,
    },
  ];

  const connections: PatternEntramadoConnectionDef[] = [
    ...operatives.map((op) => ({
      fromSlot: op.slotKey,
      toSlot: execSlotKey,
      label: op.label,
      kind: 'arrow' as const,
      anchor: 'edge' as const,
      curve: 'curved' as const,
      strokeStyle: 'solid' as const,
      strokeWidth: 2,
      endCap: 'arrow' as const,
      color: '#2a9d8f',
    })),
    {
      fromSlot: execSlotKey,
      toSlot: portalKey,
      label: 'Vista viva',
      kind: 'arrow' as const,
      anchor: 'edge' as const,
      curve: 'straight' as const,
      strokeStyle: 'dashed' as const,
      strokeWidth: 2,
      endCap: 'arrow' as const,
      color: '#ee7c2b',
    },
  ];

  return { layout, portals, connections };
}

export type ExecutiveWidgetSpec =
  | {
      kind: 'hilo-view';
      id: string;
      title: string;
      sourceSlotKey: string;
      viewKind: HiloViewKind;
      groupBy?: HiloKanbanGroupBy;
      visibleColumns?: string[];
      filterLabels?: string[];
      /** Si true y viewKind === 'kanban' + groupBy === 'label', puebla columnOrder desde el Hilo destino (R2-M2). */
      autoColumnOrder?: boolean;
    }
  | {
      kind: 'chart';
      id: string;
      title: string;
      sourceSlotKey: string;
      chartKind: ChartKind;
      bindingMode: Exclude<ChartBindingMode, 'manual'>;
      filterLabels?: string[];
    };

export interface ExecutiveRefSpec {
  slotKey: string;
  title: string;
}

/**
 * Construye el Lienzo ejecutivo de 3 filas sin solapamientos (1152×766 px):
 * - Fila 1 (y = 0): N tarjetas `hilo-ref` de acceso rápido a los Hilos operativos
 * - Fila 2 (y = 132): 2 widgets grandes (564×340 c/u)
 * - Fila 3 (y = 496): 2 widgets analíticos / complementarios (564×270 c/u)
 */
export function buildExecutivePanelPayload(
  refs: ExecutiveRefSpec[],
  row2Widgets: [ExecutiveWidgetSpec, ExecutiveWidgetSpec],
  row3Widgets: [ExecutiveWidgetSpec, ExecutiveWidgetSpec],
  slotIdMap: Record<string, string>,
  slotLabelsByKey: Record<string, CardLabelDef[]>
): HybridTemplatePayload {
  const TOTAL_W = 1152;
  const GAP = 24;
  const refCount = Math.max(1, refs.length);
  const refW = Math.floor((TOTAL_W - GAP * (refCount - 1)) / refCount);

  const objects: LienzoObject[] = [];

  refs.forEach((ref, idx) => {
    const targetHiloId = slotIdMap[ref.slotKey];
    objects.push({
      id: `exec-ref-${ref.slotKey}`,
      type: 'hilo-ref',
      x: idx * (refW + GAP),
      y: 0,
      width: refW,
      height: 108,
      title: ref.title,
      targetHiloId,
      color: '#fffaf2',
      borderColor: '#cfae82',
      borderWidth: 1.5,
    });
  });

  const materializeWidget = (
    spec: ExecutiveWidgetSpec,
    x: number,
    y: number,
    width: number,
    height: number
  ): LienzoObject => {
    const sourceHiloId = slotIdMap[spec.sourceSlotKey];
    if (spec.kind === 'hilo-view') {
      const targetLabels = slotLabelsByKey[spec.sourceSlotKey] ?? [];
      const columnOrder =
        spec.viewKind === 'kanban' &&
        spec.groupBy === 'label' &&
        spec.autoColumnOrder !== false &&
        targetLabels.length > 0
          ? targetLabels.map((l) => l.name)
          : undefined;

      return {
        id: spec.id,
        type: 'hilo-view',
        viewKind: spec.viewKind,
        x,
        y,
        width,
        height,
        title: spec.title,
        sourceHiloId,
        ...(spec.groupBy ? { groupBy: spec.groupBy } : {}),
        ...(columnOrder ? { columnOrder } : {}),
        ...(spec.visibleColumns ? { visibleColumns: [...spec.visibleColumns] } : {}),
        ...(spec.filterLabels ? { filterLabels: [...spec.filterLabels] } : {}),
        color: '#fffaf2',
        borderColor: '#d9c2a0',
        borderWidth: 1.5,
      };
    }

    return {
      id: spec.id,
      type: 'chart',
      chartKind: spec.chartKind,
      x,
      y,
      width,
      height,
      title: spec.title,
      chartBinding: {
        mode: spec.bindingMode,
        sourceHiloId,
        ...(spec.filterLabels ? { filterLabels: [...spec.filterLabels] } : {}),
      },
      color: '#fffaf2',
      borderColor: '#d9c2a0',
      borderWidth: 1.5,
    };
  };

  const colW = (TOTAL_W - GAP) / 2; // 564
  objects.push(materializeWidget(row2Widgets[0], 0, 132, colW, 340));
  objects.push(materializeWidget(row2Widgets[1], colW + GAP, 132, colW, 340));
  objects.push(materializeWidget(row3Widgets[0], 0, 496, colW, 270));
  objects.push(materializeWidget(row3Widgets[1], colW + GAP, 496, colW, 270));

  return {
    nodes: [],
    edges: [],
    cardLabels: [],
    lienzo: {
      objects,
      connectors: [],
    },
    defaultView: 'mindmap',
    defaultMode: 'lienzo',
  };
}

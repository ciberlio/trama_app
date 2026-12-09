import type { CardLabelDef } from '../store';
import type { HybridTemplatePayload } from '../templates/types';
import type {
  ChartBindingMode,
  ChartKind,
  ConnectorCurve,
  HiloKanbanGroupBy,
  HiloViewKind,
  LienzoConnector,
  LienzoObject,
} from '../../types/lienzo';
import type {
  ChartNudoConfig,
  NudoAlertsConfig,
  NudoFilterRule,
  NudoRollupConfig,
  NudoRuleConfig,
  NudoTableConfig,
} from '../../types/nudos';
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
      sourceSlotKey?: string;
      chartKind: ChartKind;
      bindingMode?: Exclude<ChartBindingMode, 'manual'>;
      filterLabels?: string[];
      /** Si se define, el gráfico se alimenta mediante Nudos reactivos en lugar de `chartBinding`. */
      nudoChart?: {
        config: ChartNudoConfig;
        cables: ExecutiveNudoCableSpec[];
      };
    };

export interface ExecutiveRefSpec {
  slotKey: string;
  title: string;
}

export interface ExecutiveNudoCableSpec {
  fromObjectId: string;
  label?: string;
  curve?: ConnectorCurve;
  filters?: NudoFilterRule[];
  columnAliases?: Record<string, string>;
}

export interface ExecutiveNudoRuleCableSpec {
  id?: string;
  fromObjectId: string;
  toObjectId: string;
  label?: string;
  curve?: ConnectorCurve;
  rule: NudoRuleConfig;
}

export type ExecutiveBottomStripSpec =
  | {
      kind: 'guide';
      id: string;
      text: string;
      height?: number;
    }
  | {
      kind: 'card-cascade';
      fromCard: {
        id: string;
        title: string;
        sourceSlotKey: string;
        targetCardId?: string;
      };
      toCard: {
        id: string;
        title: string;
        sourceSlotKey: string;
        targetCardId?: string;
      };
      ruleCable: Omit<ExecutiveNudoRuleCableSpec, 'fromObjectId' | 'toObjectId'>;
      guideId: string;
      guideText: string;
      height?: number;
    }
  | {
      kind: 'free-table';
      table: {
        id: string;
        title: string;
        rows: string[][];
      };
      dataCables: Array<{
        toObjectId: string;
        label?: string;
        curve?: ConnectorCurve;
        filters?: NudoFilterRule[];
        columnAliases?: Record<string, string>;
      }>;
      guideId: string;
      guideText: string;
      height?: number;
    };

export interface ExecutivePanelExtras {
  ruleCables?: ExecutiveNudoRuleCableSpec[];
  bottomStrip?: ExecutiveBottomStripSpec;
}

export type ExecutiveNudoWidgetSpec =
  | {
      kind: 'nudo-rollup';
      id: string;
      title: string;
      config: NudoRollupConfig;
      cables: ExecutiveNudoCableSpec[];
    }
  | {
      kind: 'nudo-table';
      id: string;
      title: string;
      config: NudoTableConfig;
      cables: ExecutiveNudoCableSpec[];
    }
  | {
      kind: 'nudo-alerts';
      id: string;
      title: string;
      config: NudoAlertsConfig;
      cables: ExecutiveNudoCableSpec[];
    };

export interface ExecutiveNudoColumnSpec {
  top: ExecutiveNudoWidgetSpec;
  bottom: ExecutiveNudoWidgetSpec;
}

/**
 * Construye el Lienzo ejecutivo de 3 filas sin solapamientos:
 * - Sin 3.ª columna: 1152×766 px
 * - Con 3.ª columna de Síntesis Nudos (`col3`, A1): 1596×766 px (`x = 1176, width = 420`)
 *   - Fila 1 (y = 0, h = 108): N tarjetas `hilo-ref` distribuidas en todo el ancho
 *   - Fila 2 (y = 132, h = 340): Col 1 (564) + Col 2 (564) + Col 3 Superior (420)
 *   - Fila 3 (y = 496, h = 270): Col 1 (564) + Col 2 (564) + Col 3 Inferior (420)
 */
export function buildExecutivePanelPayload(
  refs: ExecutiveRefSpec[],
  row2Widgets: [ExecutiveWidgetSpec, ExecutiveWidgetSpec],
  row3Widgets: [ExecutiveWidgetSpec, ExecutiveWidgetSpec],
  slotIdMap: Record<string, string>,
  slotLabelsByKey: Record<string, CardLabelDef[]>,
  col3?: ExecutiveNudoColumnSpec,
  extras?: ExecutivePanelExtras
): HybridTemplatePayload {
  const GAP = 24;
  const BASE_W = 1152;
  const COL3_W = 420;
  const TOTAL_W = col3 ? BASE_W + GAP + COL3_W : BASE_W; // 1596 con col3
  const refCount = Math.max(1, refs.length);
  const refW = Math.floor((TOTAL_W - GAP * (refCount - 1)) / refCount);

  const objects: LienzoObject[] = [];
  const connectors: LienzoConnector[] = [];
  const deferredChartCables: Array<{ toId: string; cables: ExecutiveNudoCableSpec[] }> = [];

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
    if (spec.kind === 'hilo-view') {
      const sourceHiloId = slotIdMap[spec.sourceSlotKey];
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

    if (spec.nudoChart) {
      deferredChartCables.push({ toId: spec.id, cables: spec.nudoChart.cables });
      return {
        id: spec.id,
        type: 'chart',
        chartKind: spec.chartKind,
        x,
        y,
        width,
        height,
        title: spec.title,
        chartNudoConfig: spec.nudoChart.config,
        color: '#fffaf2',
        borderColor: '#2a9d8f',
        borderWidth: 1.5,
      };
    }

    const sourceHiloId = spec.sourceSlotKey ? slotIdMap[spec.sourceSlotKey] : undefined;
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
        mode: spec.bindingMode ?? 'by-status',
        sourceHiloId,
        ...(spec.filterLabels ? { filterLabels: [...spec.filterLabels] } : {}),
      },
      color: '#fffaf2',
      borderColor: '#d9c2a0',
      borderWidth: 1.5,
    };
  };

  const colW = (BASE_W - GAP) / 2; // 564
  objects.push(materializeWidget(row2Widgets[0], 0, 132, colW, 340));
  objects.push(materializeWidget(row2Widgets[1], colW + GAP, 132, colW, 340));
  objects.push(materializeWidget(row3Widgets[0], 0, 496, colW, 270));
  objects.push(materializeWidget(row3Widgets[1], colW + GAP, 496, colW, 270));

  if (col3) {
    const col3X = BASE_W + GAP; // 1176
    const materializeNudo = (
      spec: ExecutiveNudoWidgetSpec,
      y: number,
      height: number
    ) => {
      const base: LienzoObject = {
        id: spec.id,
        type: spec.kind,
        x: col3X,
        y,
        width: COL3_W,
        height,
        title: spec.title,
        color: '#fffaf2',
        borderColor: '#2a9d8f',
        borderWidth: 1.5,
      };
      if (spec.kind === 'nudo-rollup') {
        base.nudoRollupConfig = spec.config;
      } else if (spec.kind === 'nudo-table') {
        base.nudoTableConfig = spec.config;
      } else {
        base.nudoAlertsConfig = spec.config;
      }
      objects.push(base);

      spec.cables.forEach((cable, idx) => {
        connectors.push({
          id: `${spec.id}-conn-${idx + 1}`,
          fromId: cable.fromObjectId,
          toId: spec.id,
          kind: 'nudo',
          curve: cable.curve ?? 'curved',
          ...(cable.label ? { label: cable.label } : {}),
          nudo: {
            mode: 'data',
            ...(cable.filters ? { filters: cable.filters } : {}),
            ...(cable.columnAliases ? { columnAliases: cable.columnAliases } : {}),
          },
        });
      });
    };

    materializeNudo(col3.top, 132, 340);
    materializeNudo(col3.bottom, 496, 270);
  }

  for (const entry of deferredChartCables) {
    entry.cables.forEach((cable, idx) => {
      connectors.push({
        id: `${entry.toId}-nudo-${idx + 1}`,
        fromId: cable.fromObjectId,
        toId: entry.toId,
        kind: 'nudo',
        curve: cable.curve ?? 'curved',
        ...(cable.label ? { label: cable.label } : {}),
        nudo: {
          mode: 'data',
          ...(cable.filters ? { filters: cable.filters } : {}),
          ...(cable.columnAliases ? { columnAliases: cable.columnAliases } : {}),
        },
      });
    });
  }

  if (extras?.ruleCables) {
    extras.ruleCables.forEach((rc, idx) => {
      connectors.push({
        id: rc.id ?? `exec-rule-${idx + 1}`,
        fromId: rc.fromObjectId,
        toId: rc.toObjectId,
        kind: 'nudo',
        curve: rc.curve ?? 'curved',
        ...(rc.label ? { label: rc.label } : {}),
        nudo: {
          mode: 'rule',
          rule: rc.rule,
        },
      });
    });
  }

  const strip = extras?.bottomStrip;
  if (strip) {
    const stripY = 790;
    if (strip.kind === 'guide') {
      objects.push({
        id: strip.id,
        type: 'sticky',
        x: 0,
        y: stripY,
        width: TOTAL_W,
        height: strip.height ?? 108,
        text: strip.text,
        color: '#fff5dc',
        borderColor: '#d9b574',
        borderWidth: 1.5,
      });
    } else if (strip.kind === 'card-cascade') {
      const h = strip.height ?? 148;
      objects.push({
        id: strip.fromCard.id,
        type: 'hilo-card',
        x: 0,
        y: stripY,
        width: 470,
        height: h,
        title: strip.fromCard.title,
        sourceHiloId: slotIdMap[strip.fromCard.sourceSlotKey],
        ...(strip.fromCard.targetCardId ? { targetCardId: strip.fromCard.targetCardId } : {}),
        color: '#fffaf2',
        borderColor: '#c98b32',
        borderWidth: 1.5,
      });
      objects.push({
        id: strip.toCard.id,
        type: 'hilo-card',
        x: 550,
        y: stripY,
        width: 470,
        height: h,
        title: strip.toCard.title,
        sourceHiloId: slotIdMap[strip.toCard.sourceSlotKey],
        ...(strip.toCard.targetCardId ? { targetCardId: strip.toCard.targetCardId } : {}),
        color: '#fffaf2',
        borderColor: '#c98b32',
        borderWidth: 1.5,
      });
      connectors.push({
        id: strip.ruleCable.id ?? `${strip.fromCard.id}-to-${strip.toCard.id}`,
        fromId: strip.fromCard.id,
        toId: strip.toCard.id,
        kind: 'nudo',
        curve: strip.ruleCable.curve ?? 'straight',
        ...(strip.ruleCable.label ? { label: strip.ruleCable.label } : {}),
        nudo: {
          mode: 'rule',
          rule: strip.ruleCable.rule,
        },
      });
      objects.push({
        id: strip.guideId,
        type: 'sticky',
        x: 1044,
        y: stripY,
        width: TOTAL_W - 1044,
        height: h,
        text: strip.guideText,
        color: '#fff5dc',
        borderColor: '#d9b574',
        borderWidth: 1.5,
      });
    } else if (strip.kind === 'free-table') {
      const h = strip.height ?? 148;
      objects.push({
        id: strip.table.id,
        type: 'table',
        x: 0,
        y: stripY,
        width: 1020,
        height: h,
        title: strip.table.title,
        rows: strip.table.rows.map((r) => [...r]),
        color: '#fffaf2',
        borderColor: '#2a9d8f',
        borderWidth: 1.5,
      });
      strip.dataCables.forEach((cable, idx) => {
        connectors.push({
          id: `${strip.table.id}-nudo-${idx + 1}`,
          fromId: strip.table.id,
          toId: cable.toObjectId,
          kind: 'nudo',
          curve: cable.curve ?? 'elbow',
          ...(cable.label ? { label: cable.label } : {}),
          nudo: {
            mode: 'data',
            ...(cable.filters ? { filters: cable.filters } : {}),
            ...(cable.columnAliases ? { columnAliases: cable.columnAliases } : {}),
          },
        });
      });
      objects.push({
        id: strip.guideId,
        type: 'sticky',
        x: 1044,
        y: stripY,
        width: TOTAL_W - 1044,
        height: h,
        text: strip.guideText,
        color: '#fff5dc',
        borderColor: '#d9b574',
        borderWidth: 1.5,
      });
    }
  }

  return {
    nodes: [],
    edges: [],
    cardLabels: [],
    lienzo: {
      objects,
      connectors,
    },
    defaultView: 'mindmap',
    defaultMode: 'lienzo',
  };
}

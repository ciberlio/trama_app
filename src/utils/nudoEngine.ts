import type { CardLabelDef, WeaveCardNode, WeaveSpace } from '../data/store';
import { getPriorityLabel, getStatusLabel } from '../i18n/es';
import { tn } from '../i18n/nudosEs';
import type { ChartDatum, HiloLienzoState, LienzoConnector, LienzoObject, LienzoObjectType } from '../types/lienzo';
import type {
  ChartNudoConfig,
  NudoAlertRule,
  NudoAlertsConfig,
  NudoConfig,
  NudoMode,
  NudoRollupConfig,
  NudoRollupMetric,
  NudoTableConfig,
  ResolvedNudoAction,
} from '../types/nudos';
import { filterLiveBlockNodes } from './chartBinding';
import { evaluateMathExpression } from './mathEval';
import {
  buildResolvedActionForCard,
  diffLocalCalendarDays,
  evaluateRuleConnectors,
  getNudoRowFieldValue,
  isNudoCellEmpty,
  matchesAllFilters,
  parseBooleanToken,
  parseNudoNumber,
  resolveCardPropertySchema,
  type NudoCellValue,
  type NudoRow,
  type NudoRuleConnectorResult,
} from './nudoRules';

export * from './nudoRules';

export const MAX_DAG_DEPTH = 16;

const RESERVED_MATH_KEYS = new Set([
  'e',
  'pi',
  'sin',
  'cos',
  'tan',
  'sqrt',
  'abs',
  'log',
  'ln',
  'exp',
  'floor',
  'ceil',
  'round',
]);

const NUDO_DATA_SOURCE_TYPES = new Set<LienzoObjectType>([
  'hilo-view',
  'hilo-ref',
  'hilo-card',
  'table',
  'spreadsheet',
  'nudo-table',
]);

const NUDO_DATA_TARGET_TYPES = new Set<LienzoObjectType>([
  'nudo-table',
  'nudo-rollup',
  'chart',
  'nudo-alerts',
]);

const NUDO_RULE_BLOCK_SOURCE_TYPES = new Set<LienzoObjectType>([
  'hilo-view',
  'hilo-ref',
  'nudo-table',
]);

const NUDO_RULE_BLOCK_TARGET_TYPES = new Set<LienzoObjectType>([
  'hilo-view',
  'hilo-ref',
]);

export function isNudoDataSourceType(type: LienzoObjectType): boolean {
  return NUDO_DATA_SOURCE_TYPES.has(type);
}

export function isNudoDataTargetType(type: LienzoObjectType): boolean {
  return NUDO_DATA_TARGET_TYPES.has(type);
}

export function isNudoReceptorType(type: LienzoObjectType): boolean {
  return type === 'nudo-table' || type === 'nudo-rollup' || type === 'nudo-alerts';
}

/**
 * Normaliza una clave de métrica para fórmulas derivadas evitando colisión con `e`, `pi` y funciones
 * de `mathEval.ts` (A3).
 */
export function sanitizeMetricKey(rawKey: string, fallbackIndex: number = 1): string {
  const normalized = rawKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  let key = normalized || `m_${fallbackIndex}`;
  if (/^[0-9]/.test(key)) key = `m_${key}`;
  if (RESERVED_MATH_KEYS.has(key)) key = `m_${key}`;
  return key;
}

/**
 * Comprueba si añadir `fromId -> toId` crearía un ciclo en el subgrafo de `mode` ('data' o 'rule', R3-A1).
 */
export function wouldCreateNudoCycle(
  connectors: LienzoConnector[],
  fromId: string,
  toId: string,
  mode: NudoMode = 'data',
  ignoreConnectorId?: string
): boolean {
  if (fromId === toId) return true;

  const adj = new Map<string, string[]>();
  for (const c of connectors) {
    if (ignoreConnectorId && c.id === ignoreConnectorId) continue;
    if (c.kind !== 'nudo' || c.nudo?.mode !== mode) continue;
    const list = adj.get(c.fromId) ?? [];
    list.push(c.toId);
    adj.set(c.fromId, list);
  }

  // Verificar si ya existe un camino `toId ~> fromId`
  const visited = new Set<string>();
  const stack = [toId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === fromId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const next of adj.get(curr) ?? []) {
      stack.push(next);
    }
  }
  return false;
}

export interface NudoConnectionClassification {
  allowedModes: NudoMode[];
  defaultMode: NudoMode | null;
  ruleScope?: 'card-to-card' | 'match-by-key';
  cycleBlockedModes: NudoMode[];
}

/**
 * Clasifica qué modos de Nudo admite un par `(fromObj, toObj)` validando compatibilidad y ciclos por capa (R3-A1).
 */
export function classifyNudoConnection(
  fromObj: Pick<LienzoObject, 'id' | 'type'>,
  toObj: Pick<LienzoObject, 'id' | 'type'>,
  existingConnectors: LienzoConnector[] = [],
  ignoreConnectorId?: string
): NudoConnectionClassification {
  if (fromObj.id === toObj.id) {
    return { allowedModes: [], defaultMode: null, cycleBlockedModes: [] };
  }

  const allowedModes: NudoMode[] = [];
  const cycleBlockedModes: NudoMode[] = [];
  let ruleScope: 'card-to-card' | 'match-by-key' | undefined;

  if (NUDO_DATA_SOURCE_TYPES.has(fromObj.type) && NUDO_DATA_TARGET_TYPES.has(toObj.type)) {
    if (wouldCreateNudoCycle(existingConnectors, fromObj.id, toObj.id, 'data', ignoreConnectorId)) {
      cycleBlockedModes.push('data');
    } else {
      allowedModes.push('data');
    }
  }

  const isCardRule = fromObj.type === 'hilo-card' && toObj.type === 'hilo-card';
  const isBlockRule =
    NUDO_RULE_BLOCK_SOURCE_TYPES.has(fromObj.type) && NUDO_RULE_BLOCK_TARGET_TYPES.has(toObj.type);

  if (isCardRule || isBlockRule) {
    ruleScope = isCardRule ? 'card-to-card' : 'match-by-key';
    if (wouldCreateNudoCycle(existingConnectors, fromObj.id, toObj.id, 'rule', ignoreConnectorId)) {
      cycleBlockedModes.push('rule');
    } else {
      allowedModes.push('rule');
    }
  }

  const defaultMode: NudoMode | null = allowedModes.includes('data')
    ? 'data'
    : allowedModes.includes('rule')
      ? 'rule'
      : null;

  return {
    allowedModes,
    defaultMode,
    ruleScope,
    cycleBlockedModes,
  };
}

export function createDefaultNudoConfig(
  fromObj: Pick<LienzoObject, 'id' | 'type'>,
  toObj: Pick<LienzoObject, 'id' | 'type'>,
  preferredMode?: NudoMode
): NudoConfig | null {
  const cls = classifyNudoConnection(fromObj, toObj);
  const mode =
    preferredMode && cls.allowedModes.includes(preferredMode) ? preferredMode : cls.defaultMode;
  if (!mode) return null;

  if (mode === 'data') {
    return { mode: 'data', filters: [] };
  }

  return {
    mode: 'rule',
    rule: {
      scope: cls.ruleScope ?? 'match-by-key',
      ...(cls.ruleScope === 'match-by-key' ? { matchKey: 'Código' } : {}),
      conditions: [{ id: 'cond-1', field: 'status', op: 'eq', value: 'Done' }],
      action: { kind: 'set-status', value: 'In Progress' },
    },
  };
}

// ============================================================================
// RESULTADOS DE EVALUACIÓN DEL GRAFO DE NUDOS
// ============================================================================

export type NudoEvalStatus =
  | 'ok'
  | 'empty'
  | 'trashed'
  | 'missing'
  | 'unassigned'
  | 'cycle-error'
  | 'depth-error';

export interface NudoConnectorEvalState {
  connectorId: string;
  mode: NudoMode;
  status: NudoEvalStatus | 'pending' | 'up-to-date' | 'unavailable';
  rowCount: number;
  pendingCount: number;
  pillText: string;
  accentColor: string;
}

export interface NudoTableEvalResult {
  objectId: string;
  status: NudoEvalStatus;
  rows: NudoRow[];
  columns: string[];
  availableColumns: string[];
  sourceCount: number;
  deduplicatedCount: number;
}

export interface NudoRollupMetricValue {
  metric: NudoRollupMetric;
  normalizedKey: string;
  value: number | null;
  formatted: string;
  isWarning: boolean;
}

export interface NudoRollupGroupResult {
  groupKey: string;
  rowCount: number;
  values: NudoRollupMetricValue[];
}

export interface NudoColumnCatalog {
  allColumns: string[];
  numericColumns: string[];
  checkboxColumns: string[];
  hasCardSource: boolean;
}

export interface NudoRollupEvalResult {
  objectId: string;
  status: NudoEvalStatus;
  groupedBy: string | null;
  groups: NudoRollupGroupResult[];
  sourceCount: number;
  totalRows: number;
  availableColumns: string[];
  numericColumns: string[];
  checkboxColumns: string[];
}

export interface NudoChartEvalResult {
  objectId: string;
  status: NudoEvalStatus;
  data: ChartDatum[];
  sourceCount: number;
  seriesLabels?: [string, string];
  availableCurrencies: string[];
  activeCurrency: string | null;
  availableColumns: string[];
  numericColumns: string[];
}

export interface NudoAlertItem {
  id: string;
  ruleId: string;
  ruleLabel: string;
  severity: NudoAlertRule['severity'];
  row: NudoRow;
  detail: string;
  suggestedAction?: ResolvedNudoAction;
}

export interface NudoAlertsEvalResult {
  objectId: string;
  status: NudoEvalStatus;
  items: NudoAlertItem[];
  sourceCount: number;
  totalRows: number;
  availableColumns: string[];
  numericColumns: string[];
  checkboxColumns: string[];
}

export interface LienzoNudosEvaluation {
  connectorStates: Record<string, NudoConnectorEvalState>;
  tableResults: Record<string, NudoTableEvalResult>;
  rollupResults: Record<string, NudoRollupEvalResult>;
  chartResults: Record<string, NudoChartEvalResult>;
  alertsResults: Record<string, NudoAlertsEvalResult>;
  ruleResults: Record<string, NudoRuleConnectorResult>;
  /** Conectores Nudo (data o rule) que entran a cada objeto por `objectId`. */
  incomingByTargetId: Record<string, LienzoConnector[]>;
  /** Conectores Nudo que salen de cada objeto por `objectId`. */
  outgoingBySourceId: Record<string, LienzoConnector[]>;
  /** Catálogo tipado de columnas por `objectId` (O-A2 + R2-O2). */
  sourceColumnsByObjectId: Record<string, NudoColumnCatalog>;
  hasAnyNudo: boolean;
}

// ============================================================================
// ADAPTADORES DE FUENTES Y TRANSFORMACIÓN DEL CABLE
// ============================================================================

function cardToNudoRow(
  card: WeaveCardNode,
  sourceHilo: WeaveSpace,
  sourceObj: LienzoObject,
  sourceCardLabels: CardLabelDef[]
): NudoRow {
  const props: Record<string, NudoCellValue> = {};
  const fieldOriginMap: Record<string, string> = {};

  for (const p of card.properties ?? []) {
    props[p.name] = p.value;
    fieldOriginMap[p.name.trim().toLowerCase()] = p.name;
  }

  return {
    rowKey: `${sourceHilo.id}:${card.id}`,
    originRef: {
      sourceKind: 'card',
      sourceHiloId: sourceHilo.id,
      sourceHiloTitle: sourceHilo.title,
      cardId: card.id,
      sourceObjectId: sourceObj.id,
      sourceObjectTitle: sourceObj.title || sourceHilo.title,
      fieldOriginMap,
    },
    sourceLabel: sourceHilo.title,
    title: card.title,
    status: card.status,
    priority: card.priority,
    dueDate: card.dueDate,
    label: card.label,
    props,
    card,
    sourceCardLabels,
  };
}

function tableObjectToNudoRows(obj: LienzoObject): NudoRow[] {
  const matrix = obj.rows;
  if (!Array.isArray(matrix) || matrix.length <= 1) return [];
  const headers = matrix[0].map((h, idx) => (h && h.trim() ? h.trim() : `Col ${idx + 1}`));
  const colIndexMap: Record<string, number> = {};
  headers.forEach((h, idx) => {
    colIndexMap[h.toLowerCase()] = idx;
  });

  const rows: NudoRow[] = [];
  for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
    const rawRow = matrix[rIdx] ?? [];
    const hasAnyContent = rawRow.some((cell) => typeof cell === 'string' && cell.trim().length > 0);
    if (!hasAnyContent) continue;

    const props: Record<string, NudoCellValue> = {};
    const fieldOriginMap: Record<string, string> = {};
    headers.forEach((h, cIdx) => {
      const cellStr = rawRow[cIdx] ?? '';
      props[h] = cellStr;
      fieldOriginMap[h.toLowerCase()] = h;
    });

    const firstCell = (rawRow[0] ?? '').trim() || `Fila ${rIdx}`;
    rows.push({
      rowKey: `${obj.id}:r${rIdx}`,
      originRef: {
        sourceKind: 'table-row',
        sourceObjectId: obj.id,
        sourceObjectTitle: obj.title || 'Tabla',
        rowIndex: rIdx,
        fieldOriginMap,
      },
      sourceLabel: obj.title || 'Tabla',
      title: firstCell,
      props,
      tableColIndexMap: colIndexMap,
    });
  }
  return rows;
}

function applyCableTransform(rows: NudoRow[], nudo: NudoConfig, now: number): NudoRow[] {
  const filtered =
    nudo.filters && nudo.filters.length > 0
      ? rows.filter((r) => matchesAllFilters(r, nudo.filters, now))
      : rows;

  const aliases = nudo.columnAliases;
  if (!aliases || Object.keys(aliases).length === 0) {
    return filtered;
  }

  const aliasEntries = Object.entries(aliases)
    .map(([from, to]) => [from.trim(), to.trim()] as const)
    .filter(([from, to]) => from.length > 0 && to.length > 0 && from !== to);

  if (aliasEntries.length === 0) return filtered;

  return filtered.map((row) => {
    const nextProps = { ...row.props };
    const nextOriginMap = { ...row.originRef.fieldOriginMap };

    for (const [fromCol, toCol] of aliasEntries) {
      const val = getNudoRowFieldValue(row, fromCol);
      if (val !== undefined) {
        nextProps[toCol] = val;
        const fromLower = fromCol.toLowerCase();
        const realOriginName = row.originRef.fieldOriginMap[fromLower] ?? fromCol;
        nextOriginMap[toCol.toLowerCase()] = realOriginName;
      }
    }

    return {
      ...row,
      props: nextProps,
      originRef: {
        ...row.originRef,
        fieldOriginMap: nextOriginMap,
      },
    };
  });
}

function collectAvailableColumns(rows: NudoRow[]): string[] {
  const seen = new Set<string>();
  const cols: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row.props)) {
      const k = key.trim();
      if (!k) continue;
      const lower = k.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        cols.push(k);
      }
    }
  }
  return cols;
}

export function emptyColumnCatalog(hasCardSource: boolean = false): NudoColumnCatalog {
  return {
    allColumns: [],
    numericColumns: [],
    checkboxColumns: [],
    hasCardSource,
  };
}

function mergeColumnCatalogs(catalogs: NudoColumnCatalog[]): NudoColumnCatalog {
  const allSeen = new Set<string>();
  const numSeen = new Set<string>();
  const chkSeen = new Set<string>();
  const allColumns: string[] = [];
  const numericColumns: string[] = [];
  const checkboxColumns: string[] = [];
  let hasCardSource = false;

  for (const cat of catalogs) {
    if (cat.hasCardSource) hasCardSource = true;
    for (const c of cat.allColumns) {
      const trimmed = c.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!allSeen.has(lower)) {
        allSeen.add(lower);
        allColumns.push(trimmed);
      }
    }
    for (const c of cat.numericColumns) {
      const trimmed = c.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!numSeen.has(lower)) {
        numSeen.add(lower);
        numericColumns.push(trimmed);
      }
    }
    for (const c of cat.checkboxColumns) {
      const trimmed = c.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!chkSeen.has(lower)) {
        chkSeen.add(lower);
        checkboxColumns.push(trimmed);
      }
    }
  }

  return { allColumns, numericColumns, checkboxColumns, hasCardSource };
}

/**
 * Proyecta un catálogo de columnas a través de `columnAliases` de un cable de forma
 * case-insensitive (R2-O2), preservando la clasificación numérica y checkbox incluso con 0 filas.
 */
function projectCatalogWithAliases(
  catalog: NudoColumnCatalog,
  columnAliases?: Record<string, string>
): NudoColumnCatalog {
  if (!columnAliases || Object.keys(columnAliases).length === 0) return catalog;
  const aliasMap = new Map<string, string>();
  for (const [from, to] of Object.entries(columnAliases)) {
    const f = from.trim().toLowerCase();
    const t = to.trim();
    if (f && t) aliasMap.set(f, t);
  }
  if (aliasMap.size === 0) return catalog;

  const mapCol = (c: string) => aliasMap.get(c.trim().toLowerCase()) ?? c;
  return mergeColumnCatalogs([
    {
      allColumns: catalog.allColumns.map(mapCol),
      numericColumns: catalog.numericColumns.map(mapCol),
      checkboxColumns: catalog.checkboxColumns.map(mapCol),
      hasCardSource: catalog.hasCardSource,
    },
  ]);
}

/**
 * Detecta tipos de columnas sobre filas evaluadas (O-A2):
 * - En tarjetas (`card`): traduce primero por `fieldOriginMap` para preservar tipos tras `columnAliases`.
 * - En filas de tabla libre (`table-row`): clasifica como numérica si hay al menos un valor numérico y ningún no-vacío no numérico.
 */
function detectRowColumnsCatalog(
  rows: NudoRow[],
  fallbackHasCardSource: boolean
): NudoColumnCatalog {
  const allSeen = new Set<string>();
  const numSeen = new Set<string>();
  const chkSeen = new Set<string>();
  const allColumns: string[] = [];
  const numericColumns: string[] = [];
  const checkboxColumns: string[] = [];
  let hasCardSource = fallbackHasCardSource;

  // Estadísticas por columna para filas `table-row`
  const tableStats = new Map<string, { display: string; numCount: number; nonNumCount: number }>();

  for (const row of rows) {
    if (row.originRef.sourceKind === 'card') {
      hasCardSource = true;
    }

    for (const key of Object.keys(row.props)) {
      const col = key.trim();
      if (!col) continue;
      const lower = col.toLowerCase();
      if (!allSeen.has(lower)) {
        allSeen.add(lower);
        allColumns.push(col);
      }

      if (row.originRef.sourceKind === 'card' && row.card) {
        const realName = row.originRef.fieldOriginMap[lower] ?? col;
        const schema = resolveCardPropertySchema(row.card, realName, row.sourceCardLabels);
        if (schema.inSchema) {
          if (schema.type === 'number' && !numSeen.has(lower)) {
            numSeen.add(lower);
            numericColumns.push(col);
          } else if (schema.type === 'checkbox' && !chkSeen.has(lower)) {
            chkSeen.add(lower);
            checkboxColumns.push(col);
          }
        }
      } else if (row.originRef.sourceKind === 'table-row') {
        const stat = tableStats.get(lower) ?? { display: col, numCount: 0, nonNumCount: 0 };
        const val = row.props[key];
        if (!isNudoCellEmpty(val)) {
          if (parseNudoNumber(val) !== null) {
            stat.numCount += 1;
          } else {
            stat.nonNumCount += 1;
          }
        }
        tableStats.set(lower, stat);
      }
    }
  }

  for (const [lower, stat] of tableStats.entries()) {
    if (stat.numCount > 0 && stat.nonNumCount === 0 && !numSeen.has(lower)) {
      numSeen.add(lower);
      numericColumns.push(stat.display);
    }
  }

  return { allColumns, numericColumns, checkboxColumns, hasCardSource };
}

function catalogFromCardLabels(
  labels: CardLabelDef[],
  filterLabels?: string[]
): NudoColumnCatalog {
  const filterSet =
    filterLabels && filterLabels.length > 0
      ? new Set(filterLabels.map((l) => l.trim().toLowerCase()))
      : null;

  const allColumns: string[] = [];
  const numericColumns: string[] = [];
  const checkboxColumns: string[] = [];

  for (const lbl of labels) {
    if (filterSet && !filterSet.has(lbl.name.trim().toLowerCase())) continue;
    for (const def of lbl.defaultProperties ?? []) {
      const name = def.name.trim();
      if (!name) continue;
      allColumns.push(name);
      if (def.type === 'number') numericColumns.push(name);
      if (def.type === 'checkbox') checkboxColumns.push(name);
    }
  }

  return mergeColumnCatalogs([
    { allColumns, numericColumns, checkboxColumns, hasCardSource: true },
  ]);
}

function buildPrimitiveSourceCatalog(
  obj: LienzoObject,
  rows: NudoRow[],
  weavesById: Map<string, WeaveSpace>,
  currentHilo: WeaveSpace,
  globalCardLabels: CardLabelDef[]
): NudoColumnCatalog {
  if (obj.type === 'table' || obj.type === 'spreadsheet') {
    const headerCols = (obj.rows?.[0] ?? [])
      .map((h, idx) => (h && h.trim() ? h.trim() : `Col ${idx + 1}`))
      .filter(Boolean);
    const rowCat = detectRowColumnsCatalog(rows, false);
    return mergeColumnCatalogs([
      rowCat,
      { allColumns: headerCols, numericColumns: [], checkboxColumns: [], hasCardSource: false },
    ]);
  }

  if (obj.type === 'hilo-view' || obj.type === 'hilo-ref' || obj.type === 'hilo-card') {
    const rowCat = detectRowColumnsCatalog(rows, true);
    let sourceHilo: WeaveSpace | undefined;
    if (obj.type === 'hilo-ref') {
      sourceHilo = obj.targetHiloId ? weavesById.get(obj.targetHiloId) : undefined;
    } else {
      const hiloId = obj.sourceHiloId ?? currentHilo.id;
      sourceHilo = weavesById.get(hiloId);
    }

    if (!sourceHilo || sourceHilo.trashed) {
      return rowCat;
    }

    const labels = sourceHilo.cardLabels ?? globalCardLabels;
    let labelFilter: string[] | undefined;
    if (obj.type === 'hilo-view' && obj.filterLabels && obj.filterLabels.length > 0) {
      labelFilter = obj.filterLabels;
    } else if (obj.type === 'hilo-card' && obj.targetCardId) {
      const card = sourceHilo.nodes.find((n) => n.id === obj.targetCardId && n.kind !== 'widget');
      if (card?.label) labelFilter = [card.label];
    }

    return mergeColumnCatalogs([rowCat, catalogFromCardLabels(labels, labelFilter)]);
  }

  return emptyColumnCatalog(false);
}

/**
 * Extrae columnas referenciadas en la configuración de receptores terminales para sugerencias
 * de `Col. destino` en `NudoConnectorEditor` (R2-O2).
 */
function extractConfiguredReceptorColumns(obj: LienzoObject): string[] {
  const cols: string[] = [];
  if (obj.type === 'nudo-rollup' && obj.nudoRollupConfig) {
    if (obj.nudoRollupConfig.groupByColumn) cols.push(obj.nudoRollupConfig.groupByColumn);
    if (obj.nudoRollupConfig.autoGroupCurrency !== false) cols.push('Moneda');
    for (const m of obj.nudoRollupConfig.metrics) {
      if (m.column) cols.push(m.column);
      if (m.columnB) cols.push(m.columnB);
      for (const f of m.filters ?? []) {
        if (f.field) cols.push(f.field);
      }
    }
  } else if (obj.type === 'chart' && obj.chartNudoConfig) {
    const g = obj.chartNudoConfig.groupBy;
    if (g && !['sourceHilo', 'status', 'priority', 'label'].includes(g)) cols.push(g);
    if (obj.chartNudoConfig.valueColumn) cols.push(obj.chartNudoConfig.valueColumn);
    if (obj.chartNudoConfig.value2Column) cols.push(obj.chartNudoConfig.value2Column);
  } else if (obj.type === 'nudo-table' && obj.nudoTableConfig?.visibleColumns) {
    cols.push(...obj.nudoTableConfig.visibleColumns);
  } else if (obj.type === 'nudo-alerts' && obj.nudoAlertsConfig) {
    for (const r of obj.nudoAlertsConfig.rules) {
      if (r.field) cols.push(r.field);
      if (r.compareField) cols.push(r.compareField);
      for (const f of r.filters ?? []) {
        if (f.field) cols.push(f.field);
      }
    }
  }
  return cols;
}

// ============================================================================
// EVALUADORES DE LOS 4 RECEPTORES
// ============================================================================

function formatMetricValue(
  value: number | null,
  metric: NudoRollupMetric,
  groupCurrencyLabel?: string
): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const fmt = metric.format ?? 'number';

  if (fmt === 'integer') {
    const base = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(Math.round(value));
    return metric.unit ? `${base} ${metric.unit}` : base;
  }
  if (fmt === 'percent') {
    const base = new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(value);
    return `${base}%`;
  }
  if (fmt === 'currency') {
    const base = new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
    const prefix =
      groupCurrencyLabel &&
      groupCurrencyLabel !== tn('nudo.noCurrency') &&
      groupCurrencyLabel !== tn('nudo.rollup.general')
        ? `${groupCurrencyLabel} `
        : '';
    return `${prefix}${base}`;
  }

  const base = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(value);
  return metric.unit ? `${base} ${metric.unit}` : base;
}

function evaluateRollupObject(
  obj: LienzoObject,
  rows: NudoRow[],
  sourceCount: number,
  catalog: NudoColumnCatalog,
  now: number
): NudoRollupEvalResult {
  const cfg: NudoRollupConfig = obj.nudoRollupConfig ?? {
    autoGroupCurrency: true,
    metrics: [
      { id: 'def-count', key: 'total_filas', label: 'Total registros', kind: 'aggregate', op: 'count', format: 'integer' },
    ],
  };

  if (sourceCount === 0) {
    return {
      objectId: obj.id,
      status: 'empty',
      groupedBy: null,
      groups: [],
      sourceCount: 0,
      totalRows: 0,
      availableColumns: [],
      numericColumns: [],
      checkboxColumns: [],
    };
  }

  // Determinar columna de agrupación (autoGroupCurrency detecta 'Moneda')
  let groupCol: string | null = null;
  if (typeof cfg.groupByColumn === 'string') {
    const trimmed = cfg.groupByColumn.trim();
    groupCol = trimmed.length > 0 ? trimmed : null;
  } else if (cfg.autoGroupCurrency !== false) {
    const hasMoneda = rows.some((r) => !isNudoCellEmpty(getNudoRowFieldValue(r, 'Moneda')));
    if (hasMoneda) groupCol = 'Moneda';
  }

  const groupedRows = new Map<string, NudoRow[]>();
  if (!groupCol) {
    groupedRows.set(tn('nudo.rollup.general'), rows);
  } else {
    const noGroupLabel =
      groupCol.toLowerCase() === 'moneda' ? tn('nudo.noCurrency') : 'Sin especificar';
    for (const r of rows) {
      const raw = getNudoRowFieldValue(r, groupCol);
      const label = isNudoCellEmpty(raw) ? noGroupLabel : String(raw).trim();
      const list = groupedRows.get(label) ?? [];
      list.push(r);
      groupedRows.set(label, list);
    }
    if (groupedRows.size === 0) {
      groupedRows.set(noGroupLabel, []);
    }
  }

  const groups: NudoRollupGroupResult[] = [];
  for (const [groupKey, gRows] of groupedRows.entries()) {
    const vars: Record<string, number> = {};
    const validVarKeys = new Set<string>();
    const values: NudoRollupMetricValue[] = [];

    cfg.metrics.forEach((metric, idx) => {
      const normKey = sanitizeMetricKey(metric.key || metric.label, idx + 1);
      let computed: number | null = null;

      if (metric.kind === 'aggregate') {
        const filtered =
          metric.filters && metric.filters.length > 0
            ? gRows.filter((r) => matchesAllFilters(r, metric.filters, now))
            : gRows;
        const op = metric.op ?? 'count';

        if (op === 'count') {
          computed = filtered.length;
        } else if (op === 'sum_product') {
          let total = 0;
          const colA = metric.column ?? '';
          const colB = metric.columnB ?? '';
          for (const r of filtered) {
            const a = parseNudoNumber(getNudoRowFieldValue(r, colA));
            const b = parseNudoNumber(getNudoRowFieldValue(r, colB));
            if (a !== null && b !== null) {
              total += a * b;
            }
          }
          computed = total;
        } else {
          const col = metric.column ?? '';
          const nums: number[] = [];
          for (const r of filtered) {
            const n = parseNudoNumber(getNudoRowFieldValue(r, col));
            if (n !== null) nums.push(n);
          }
          if (op === 'sum') {
            computed = nums.reduce((acc, v) => acc + v, 0);
          } else if (nums.length === 0) {
            // A3: AVG / MIN / MAX sobre 0 filas devuelve null ('—')
            computed = null;
          } else if (op === 'avg') {
            computed = nums.reduce((acc, v) => acc + v, 0) / nums.length;
          } else if (op === 'min') {
            computed = Math.min(...nums);
          } else if (op === 'max') {
            computed = Math.max(...nums);
          }
        }
      } else if (metric.kind === 'formula' && metric.formula) {
        // M7: evaluar fórmula dentro del grupo actual usando mathEval.ts (0 eval)
        // Normalizar referencias de claves en la fórmula a las claves saneadas cuando corresponda
        const res = evaluateMathExpression(metric.formula, vars);
        computed = res !== null && Number.isFinite(res) ? res : null;
      }

      if (computed !== null && Number.isFinite(computed)) {
        vars[normKey] = computed;
        validVarKeys.add(normKey);
        const rawLower = (metric.key ?? '').trim().toLowerCase();
        if (rawLower && !RESERVED_MATH_KEYS.has(rawLower)) {
          vars[rawLower] = computed;
        }
      }

      const isWarning =
        computed !== null &&
        ((metric.warnWhen === 'negative' && computed < 0) ||
          (metric.warnWhen === 'positive' && computed > 0) ||
          (metric.warnWhen === 'gt100' && computed > 100));

      values.push({
        metric,
        normalizedKey: normKey,
        value: computed,
        formatted: formatMetricValue(
          computed,
          metric,
          groupCol?.toLowerCase() === 'moneda' ? groupKey : undefined
        ),
        isWarning,
      });
    });

    // Evitar variable sin usar
    void validVarKeys;

    groups.push({
      groupKey,
      rowCount: gRows.length,
      values,
    });
  }

  return {
    objectId: obj.id,
    status: 'ok',
    groupedBy: groupCol,
    groups,
    sourceCount,
    totalRows: rows.length,
    availableColumns: catalog.allColumns,
    numericColumns: catalog.numericColumns,
    checkboxColumns: catalog.checkboxColumns,
  };
}

function evaluateChartObject(
  obj: LienzoObject,
  rows: NudoRow[],
  sourceCount: number,
  catalog: NudoColumnCatalog
): NudoChartEvalResult {
  const cfg: ChartNudoConfig = obj.chartNudoConfig ?? {
    groupBy: 'sourceHilo',
    valueOp: 'count',
  };

  const availableColumns =
    catalog.allColumns.length > 0 ? catalog.allColumns : collectAvailableColumns(rows);
  const currencySet = new Set<string>();
  for (const r of rows) {
    const cur = getNudoRowFieldValue(r, 'Moneda');
    if (!isNudoCellEmpty(cur)) {
      currencySet.add(String(cur).trim());
    }
  }
  const availableCurrencies = Array.from(currencySet);

  let activeCurrency: string | null = null;
  let scopedRows = rows;

  if (cfg.valueOp !== 'count' && availableCurrencies.length > 0) {
    const preferred = cfg.currencyFilter?.trim();
    activeCurrency =
      preferred && availableCurrencies.includes(preferred) ? preferred : availableCurrencies[0];
    scopedRows = rows.filter(
      (r) => String(getNudoRowFieldValue(r, 'Moneda') ?? '').trim() === activeCurrency
    );
  }

  const groupField = cfg.groupBy || 'sourceHilo';
  const buckets = new Map<string, NudoRow[]>();

  for (const r of scopedRows) {
    let keyStr: string;
    const lower = groupField.toLowerCase();
    if (lower === 'sourcehilo' || lower === 'origen') {
      keyStr = r.sourceLabel || 'Origen';
    } else if (lower === 'status' || lower === 'estado') {
      keyStr = r.status ? getStatusLabel(r.status) : 'Sin estado';
    } else if (lower === 'priority' || lower === 'prioridad') {
      keyStr = r.priority ? getPriorityLabel(r.priority) : 'Sin prioridad';
    } else if (lower === 'label' || lower === 'etiqueta') {
      keyStr = r.label?.trim() || 'Sin etiqueta';
    } else {
      const val = getNudoRowFieldValue(r, groupField);
      keyStr = isNudoCellEmpty(val) ? 'Sin especificar' : String(val).trim();
    }
    const list = buckets.get(keyStr) ?? [];
    list.push(r);
    buckets.set(keyStr, list);
  }

  const data: ChartDatum[] = [];
  for (const [label, bRows] of buckets.entries()) {
    let v1 = 0;
    let v2: number | undefined;

    if (cfg.valueOp === 'count') {
      v1 = bRows.length;
    } else {
      const col1 = cfg.valueColumn ?? '';
      const nums1 = bRows
        .map((r) => parseNudoNumber(getNudoRowFieldValue(r, col1)))
        .filter((n): n is number => n !== null);
      v1 =
        nums1.length === 0
          ? 0
          : cfg.valueOp === 'avg'
            ? nums1.reduce((a, b) => a + b, 0) / nums1.length
            : nums1.reduce((a, b) => a + b, 0);

      if (cfg.value2Column) {
        const nums2 = bRows
          .map((r) => parseNudoNumber(getNudoRowFieldValue(r, cfg.value2Column!)))
          .filter((n): n is number => n !== null);
        v2 =
          nums2.length === 0
            ? 0
            : cfg.valueOp === 'avg'
              ? nums2.reduce((a, b) => a + b, 0) / nums2.length
              : nums2.reduce((a, b) => a + b, 0);
      }
    }

    data.push({
      label,
      value: Math.round(v1 * 100) / 100,
      ...(v2 !== undefined ? { value2: Math.round(v2 * 100) / 100 } : {}),
    });
  }

  const seriesLabels: [string, string] | undefined =
    cfg.valueColumn && cfg.value2Column ? [cfg.valueColumn, cfg.value2Column] : undefined;

  return {
    objectId: obj.id,
    status: data.length > 0 ? 'ok' : 'empty',
    data: data.length > 0 ? data : [{ label: 'Sin datos', value: 0 }],
    sourceCount,
    seriesLabels,
    availableCurrencies,
    activeCurrency,
    availableColumns,
    numericColumns: catalog.numericColumns,
  };
}

function evaluateAlertsObject(
  obj: LienzoObject,
  rows: NudoRow[],
  sourceCount: number,
  catalog: NudoColumnCatalog,
  weavesById: Map<string, WeaveSpace>,
  globalCardLabels: CardLabelDef[],
  now: number
): NudoAlertsEvalResult {
  if (sourceCount === 0) {
    return {
      objectId: obj.id,
      status: 'empty',
      items: [],
      sourceCount: 0,
      totalRows: 0,
      availableColumns: [],
      numericColumns: [],
      checkboxColumns: [],
    };
  }

  const cfg: NudoAlertsConfig = obj.nudoAlertsConfig ?? {
    rules: [
      { id: 'def-overdue', label: 'Vencidos', kind: 'overdue', severity: 'critical' },
      { id: 'def-soon', label: 'Próximos 7 días', kind: 'due-soon', daysAhead: 7, severity: 'warning' },
    ],
  };

  const items: NudoAlertItem[] = [];

  for (const rule of cfg.rules) {
    // R1: filtros previos de la regla de alerta (ej. Stock mínimo > 0)
    const eligibleRows =
      rule.filters && rule.filters.length > 0
        ? rows.filter((r) => matchesAllFilters(r, rule.filters, now))
        : rows;

    for (const row of eligibleRows) {
      let triggered = false;
      let detail = '';

      if (rule.kind === 'overdue') {
        // M5: excluir status === 'Done'
        if (row.status !== 'Done') {
          const diff = diffLocalCalendarDays(row.dueDate, now);
          if (diff !== null && diff < 0) {
            triggered = true;
            detail = `Vencido hace ${Math.abs(diff)} d (${row.dueDate})`;
          }
        }
      } else if (rule.kind === 'due-soon') {
        if (row.status !== 'Done') {
          const ahead = rule.daysAhead ?? 7;
          const diff = diffLocalCalendarDays(row.dueDate, now);
          if (diff !== null && diff >= 0 && diff <= ahead) {
            triggered = true;
            detail = diff === 0 ? `Vence hoy (${row.dueDate})` : `Vence en ${diff} d (${row.dueDate})`;
          }
        }
      } else if (rule.kind === 'blocked-owner') {
        if (row.status !== 'Done') {
          const ownerField = rule.field?.trim() || 'En poder de';
          const ownerVal = getNudoRowFieldValue(row, ownerField);
          if (!isNudoCellEmpty(ownerVal)) {
            triggered = true;
            detail = `${ownerField}: ${String(ownerVal).trim()}`;
          }
        }
      } else if (rule.kind === 'gate-pending') {
        const field = (rule.field ?? '').trim();
        if (field) {
          // A1.1: solo disparar si la propiedad checkbox existe en la tarjeta o en defaultProperties de su etiqueta
          if (row.card) {
            const schema = resolveCardPropertySchema(
              row.card,
              field,
              row.sourceCardLabels ?? globalCardLabels
            );
            if (schema.inSchema && schema.type === 'checkbox') {
              const currentBool = parseBooleanToken(schema.existingProp?.value);
              if (currentBool !== true) {
                triggered = true;
                detail = `${schema.canonicalName}: pendiente`;
              }
            }
          } else {
            const rawVal = getNudoRowFieldValue(row, field);
            if (rawVal !== undefined) {
              const boolVal = parseBooleanToken(rawVal);
              if (boolVal === false) {
                triggered = true;
                detail = `${field}: pendiente`;
              }
            }
          }
        }
      } else if (rule.kind === 'threshold') {
        const field = (rule.field ?? '').trim();
        if (field) {
          const leftNum = parseNudoNumber(getNudoRowFieldValue(row, field));
          const rightNum = rule.compareField
            ? parseNudoNumber(getNudoRowFieldValue(row, rule.compareField))
            : parseNudoNumber(rule.value);
          if (leftNum !== null && rightNum !== null) {
            const op = rule.op ?? 'lte';
            const match =
              op === 'lt'
                ? leftNum < rightNum
                : op === 'gt'
                  ? leftNum > rightNum
                  : op === 'gte'
                    ? leftNum >= rightNum
                    : leftNum <= rightNum;
            if (match) {
              triggered = true;
              const rightLabel = rule.compareField ? `${rule.compareField} (${rightNum})` : String(rightNum);
              detail = `${field}: ${leftNum} / ${rightLabel}`;
            }
          }
        }
      }

      if (!triggered) continue;

      let suggestedAction: ResolvedNudoAction | undefined;
      if (rule.suggestedAction && row.card && row.originRef.sourceHiloId) {
        const targetHilo = weavesById.get(row.originRef.sourceHiloId);
        if (targetHilo) {
          const built = buildResolvedActionForCard({
            idPrefix: `alert-${obj.id}-${rule.id}`,
            targetHilo,
            targetCard: row.card,
            targetCardLabels: targetHilo.cardLabels ?? globalCardLabels,
            action: rule.suggestedAction,
            originDueDate: row.dueDate,
          });
          if (built.action) suggestedAction = built.action;
        }
      }

      items.push({
        id: `${obj.id}:${rule.id}:${row.rowKey}`,
        ruleId: rule.id,
        ruleLabel: rule.label,
        severity: rule.severity,
        row,
        detail,
        suggestedAction,
      });
    }
  }

  // Ordenar por severidad: critical -> warning -> info
  const sevRank: Record<NudoAlertRule['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  items.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);

  return {
    objectId: obj.id,
    status: 'ok',
    items,
    sourceCount,
    totalRows: rows.length,
    availableColumns: catalog.allColumns,
    numericColumns: catalog.numericColumns,
    checkboxColumns: catalog.checkboxColumns,
  };
}

// ============================================================================
// EVALUADOR PRINCIPAL DEL GRAFO DE NUDOS DEL LIENZO (R3-A1 + R3-M3 + R3-B5)
// ============================================================================

export function evaluateLienzoNudos(
  lienzo: HiloLienzoState,
  currentHilo: WeaveSpace,
  allWeaves: WeaveSpace[],
  globalCardLabels: CardLabelDef[],
  now: number = Date.now()
): LienzoNudosEvaluation {
  const objectsById = new Map<string, LienzoObject>();
  for (const o of lienzo.objects) objectsById.set(o.id, o);

  const weavesById = new Map<string, WeaveSpace>();
  for (const w of allWeaves) weavesById.set(w.id, w);
  if (!weavesById.has(currentHilo.id)) {
    weavesById.set(currentHilo.id, currentHilo);
  }

  const incomingByTargetId: Record<string, LienzoConnector[]> = {};
  const outgoingBySourceId: Record<string, LienzoConnector[]> = {};
  const dataConnectors: LienzoConnector[] = [];
  const ruleConnectors: LienzoConnector[] = [];

  for (const c of lienzo.connectors) {
    if (c.kind !== 'nudo' || !c.nudo) continue;
    (incomingByTargetId[c.toId] ??= []).push(c);
    (outgoingBySourceId[c.fromId] ??= []).push(c);
    if (c.nudo.mode === 'data') {
      dataConnectors.push(c);
    } else if (c.nudo.mode === 'rule') {
      ruleConnectors.push(c);
    }
  }

  const hasAnyNudo = dataConnectors.length > 0 || ruleConnectors.length > 0;
  const connectorStates: Record<string, NudoConnectorEvalState> = {};
  const tableResults: Record<string, NudoTableEvalResult> = {};
  const rollupResults: Record<string, NudoRollupEvalResult> = {};
  const chartResults: Record<string, NudoChartEvalResult> = {};
  const alertsResults: Record<string, NudoAlertsEvalResult> = {};

  // --- Pasada 1: DAG exclusivamente sobre `mode: 'data'` (Kahn + MAX_DAG_DEPTH, R3-A1 + R3-B5) ---
  const dataNodeIds = new Set<string>();
  const inDegree = new Map<string, number>();
  const dataAdj = new Map<string, LienzoConnector[]>();
  const dataIncoming = new Map<string, LienzoConnector[]>();

  for (const o of lienzo.objects) {
    if (isNudoReceptorType(o.type)) {
      dataNodeIds.add(o.id);
      inDegree.set(o.id, 0);
    }
  }

  for (const c of dataConnectors) {
    if (!objectsById.has(c.fromId) || !objectsById.has(c.toId)) continue;
    dataNodeIds.add(c.fromId);
    dataNodeIds.add(c.toId);
    if (!inDegree.has(c.fromId)) inDegree.set(c.fromId, 0);
    inDegree.set(c.toId, (inDegree.get(c.toId) ?? 0) + 1);
    const outList = dataAdj.get(c.fromId) ?? [];
    outList.push(c);
    dataAdj.set(c.fromId, outList);
    const inList = dataIncoming.get(c.toId) ?? [];
    inList.push(c);
    dataIncoming.set(c.toId, inList);
  }

  const queue: string[] = [];
  const depthByNode = new Map<string, number>();
  for (const id of dataNodeIds) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
      depthByNode.set(id, 0);
    }
  }

  const topoOrder: string[] = [];
  let qIdx = 0;
  while (qIdx < queue.length) {
    const id = queue[qIdx++];
    topoOrder.push(id);
    const currDepth = depthByNode.get(id) ?? 0;
    for (const c of dataAdj.get(id) ?? []) {
      const nextDepth = Math.max(depthByNode.get(c.toId) ?? 0, currDepth + 1);
      depthByNode.set(c.toId, nextDepth);
      const deg = (inDegree.get(c.toId) ?? 1) - 1;
      inDegree.set(c.toId, deg);
      if (deg === 0) queue.push(c.toId);
    }
  }

  const cycleNodeIds = new Set<string>();
  for (const id of dataNodeIds) {
    if (!topoOrder.includes(id)) {
      cycleNodeIds.add(id);
    }
  }

  // Caché de datasets y catálogos tipados de columnas por nodo fuente / nudo-table (O-A2 + R2-O2)
  const nodeDatasetCache = new Map<
    string,
    { status: NudoEvalStatus; rows: NudoRow[] }
  >();
  const sourceColumnsByObjectId: Record<string, NudoColumnCatalog> = {};

  const resolvePrimitiveSource = (
    obj: LienzoObject
  ): { status: NudoEvalStatus; rows: NudoRow[] } => {
    if (obj.type === 'hilo-view') {
      const sourceHiloId = obj.sourceHiloId ?? currentHilo.id;
      const sourceHilo = weavesById.get(sourceHiloId);
      if (!sourceHilo) return { status: 'missing', rows: [] };
      if (sourceHilo.trashed) return { status: 'trashed', rows: [] };
      const labels = sourceHilo.cardLabels ?? globalCardLabels;
      const filtered = filterLiveBlockNodes(sourceHilo.nodes, {
        originBlockId: obj.originBlockId,
        filterLabels: obj.filterLabels,
      });
      return {
        status: 'ok',
        rows: filtered.map((card) => cardToNudoRow(card, sourceHilo, obj, labels)),
      };
    }

    if (obj.type === 'hilo-ref') {
      if (!obj.targetHiloId) return { status: 'unassigned', rows: [] };
      const targetHilo = weavesById.get(obj.targetHiloId);
      if (!targetHilo) return { status: 'missing', rows: [] };
      if (targetHilo.trashed) return { status: 'trashed', rows: [] };
      const labels = targetHilo.cardLabels ?? globalCardLabels;
      const operational = filterLiveBlockNodes(targetHilo.nodes);
      return {
        status: 'ok',
        rows: operational.map((card) => cardToNudoRow(card, targetHilo, obj, labels)),
      };
    }

    if (obj.type === 'hilo-card') {
      if (!obj.targetCardId) return { status: 'unassigned', rows: [] };
      const sourceHiloId = obj.sourceHiloId ?? currentHilo.id;
      const sourceHilo = weavesById.get(sourceHiloId);
      if (!sourceHilo) return { status: 'missing', rows: [] };
      if (sourceHilo.trashed) return { status: 'trashed', rows: [] };
      const card = sourceHilo.nodes.find((n) => n.id === obj.targetCardId && n.kind !== 'widget');
      if (!card) return { status: 'missing', rows: [] };
      const labels = sourceHilo.cardLabels ?? globalCardLabels;
      return {
        status: 'ok',
        rows: [cardToNudoRow(card, sourceHilo, obj, labels)],
      };
    }

    if (obj.type === 'table' || obj.type === 'spreadsheet') {
      return {
        status: 'ok',
        rows: tableObjectToNudoRows(obj),
      };
    }

    return { status: 'empty', rows: [] };
  };

  // Evaluar nodos en orden topológico
  for (const nodeId of topoOrder) {
    const obj = objectsById.get(nodeId);
    if (!obj) continue;

    const depth = depthByNode.get(nodeId) ?? 0;
    const incoming = dataIncoming.get(nodeId) ?? [];

    if (depth > MAX_DAG_DEPTH) {
      nodeDatasetCache.set(nodeId, { status: 'depth-error', rows: [] });
      for (const c of incoming) {
        connectorStates[c.id] = {
          connectorId: c.id,
          mode: 'data',
          status: 'depth-error',
          rowCount: 0,
          pendingCount: 0,
          pillText: `⚠ ${tn('nudo.pill.depthError')}`,
          accentColor: '#c84b31',
        };
      }
      if (obj.type === 'nudo-table') {
        tableResults[nodeId] = {
          objectId: nodeId,
          status: 'depth-error',
          rows: [],
          columns: [],
          availableColumns: [],
          sourceCount: incoming.length,
          deduplicatedCount: 0,
        };
      } else if (obj.type === 'nudo-rollup') {
        rollupResults[nodeId] = {
          objectId: nodeId,
          status: 'depth-error',
          groupedBy: null,
          groups: [],
          sourceCount: incoming.length,
          totalRows: 0,
          availableColumns: [],
          numericColumns: [],
          checkboxColumns: [],
        };
      } else if (obj.type === 'chart' && incoming.length > 0) {
        chartResults[nodeId] = {
          objectId: nodeId,
          status: 'depth-error',
          data: [{ label: tn('nudo.pill.depthError'), value: 0 }],
          sourceCount: incoming.length,
          availableCurrencies: [],
          activeCurrency: null,
          availableColumns: [],
          numericColumns: [],
        };
      } else if (obj.type === 'nudo-alerts') {
        alertsResults[nodeId] = {
          objectId: nodeId,
          status: 'depth-error',
          items: [],
          sourceCount: incoming.length,
          totalRows: 0,
          availableColumns: [],
          numericColumns: [],
          checkboxColumns: [],
        };
      }
      continue;
    }

    if (!NUDO_DATA_TARGET_TYPES.has(obj.type)) {
      const primitive = resolvePrimitiveSource(obj);
      nodeDatasetCache.set(nodeId, primitive);
      sourceColumnsByObjectId[nodeId] = buildPrimitiveSourceCatalog(
        obj,
        primitive.rows,
        weavesById,
        currentHilo,
        globalCardLabels
      );
      continue;
    }

    // Es un receptor (nudo-table, nudo-rollup, chart, nudo-alerts)
    const combinedRows: NudoRow[] = [];
    const projectedCatalogs: NudoColumnCatalog[] = [];
    const seenRowKeys = new Set<string>();
    let deduplicatedCount = 0;

    for (const conn of incoming) {
      const srcData = nodeDatasetCache.get(conn.fromId) ?? { status: 'missing' as const, rows: [] };
      const srcCat = sourceColumnsByObjectId[conn.fromId];
      if (srcCat) {
        projectedCatalogs.push(projectCatalogWithAliases(srcCat, conn.nudo?.columnAliases));
      }
      if (srcData.status !== 'ok') {
        const pillText =
          srcData.status === 'trashed'
            ? `⚠ ${tn('nudo.pill.trashed')}`
            : srcData.status === 'cycle-error'
              ? `⚠ ${tn('nudo.pill.cycleError')}`
              : srcData.status === 'depth-error'
                ? `⚠ ${tn('nudo.pill.depthError')}`
                : srcData.status === 'unassigned'
                  ? tn('nudo.pill.unassigned')
                  : `⚠ ${tn('nudo.pill.missing')}`;
        connectorStates[conn.id] = {
          connectorId: conn.id,
          mode: 'data',
          status: srcData.status,
          rowCount: 0,
          pendingCount: 0,
          pillText,
          accentColor: srcData.status === 'unassigned' ? '#8a7768' : '#c84b31',
        };
        continue;
      }

      const transformed = applyCableTransform(srcData.rows, conn.nudo!, now);
      const count = transformed.length;
      const customLabel = conn.label?.trim();
      const countLabel =
        count === 1 ? tn('nudo.pill.rowSingle') : tn('nudo.pill.rows', { count });

      connectorStates[conn.id] = {
        connectorId: conn.id,
        mode: 'data',
        status: 'ok',
        rowCount: count,
        pendingCount: 0,
        pillText: customLabel ? `${customLabel} · ${count}` : `☍ ${countLabel}`,
        accentColor: '#2a9d8f',
      };

      for (const row of transformed) {
        if (seenRowKeys.has(row.rowKey)) {
          deduplicatedCount += 1;
          continue;
        }
        seenRowKeys.add(row.rowKey);
        combinedRows.push(row);
      }
    }

    const combinedCatalog = mergeColumnCatalogs([
      ...projectedCatalogs,
      detectRowColumnsCatalog(combinedRows, false),
    ]);

    if (obj.type === 'nudo-table') {
      const cfg: NudoTableConfig = obj.nudoTableConfig ?? {};
      const availableColumns =
        combinedCatalog.allColumns.length > 0
          ? combinedCatalog.allColumns
          : collectAvailableColumns(combinedRows);
      const columns =
        cfg.visibleColumns && cfg.visibleColumns.length > 0
          ? cfg.visibleColumns
          : availableColumns.slice(0, 6);

      let sortedRows = combinedRows;
      if (cfg.sortBy) {
        const sortField = cfg.sortBy;
        const dir = cfg.sortDir === 'desc' ? -1 : 1;
        sortedRows = [...combinedRows].sort((a, b) => {
          const av = getNudoRowFieldValue(a, sortField);
          const bv = getNudoRowFieldValue(b, sortField);
          const an = parseNudoNumber(av);
          const bn = parseNudoNumber(bv);
          if (an !== null && bn !== null) return (an - bn) * dir;
          return String(av ?? '').localeCompare(String(bv ?? ''), 'es') * dir;
        });
      }

      const limitedRows =
        cfg.maxRows && cfg.maxRows > 0 ? sortedRows.slice(0, cfg.maxRows) : sortedRows;

      const status: NudoEvalStatus = incoming.length === 0 ? 'empty' : 'ok';
      tableResults[nodeId] = {
        objectId: nodeId,
        status,
        rows: limitedRows,
        columns,
        availableColumns,
        sourceCount: incoming.length,
        deduplicatedCount,
      };
      nodeDatasetCache.set(nodeId, { status, rows: limitedRows });
      sourceColumnsByObjectId[nodeId] = combinedCatalog;
    } else if (obj.type === 'nudo-rollup') {
      rollupResults[nodeId] = evaluateRollupObject(obj, combinedRows, incoming.length, combinedCatalog, now);
      sourceColumnsByObjectId[nodeId] = mergeColumnCatalogs([
        combinedCatalog,
        {
          allColumns: extractConfiguredReceptorColumns(obj),
          numericColumns: [],
          checkboxColumns: [],
          hasCardSource: false,
        },
      ]);
    } else if (obj.type === 'chart' && incoming.length > 0) {
      chartResults[nodeId] = evaluateChartObject(obj, combinedRows, incoming.length, combinedCatalog);
      sourceColumnsByObjectId[nodeId] = mergeColumnCatalogs([
        combinedCatalog,
        {
          allColumns: extractConfiguredReceptorColumns(obj),
          numericColumns: [],
          checkboxColumns: [],
          hasCardSource: false,
        },
      ]);
    } else if (obj.type === 'nudo-alerts') {
      alertsResults[nodeId] = evaluateAlertsObject(
        obj,
        combinedRows,
        incoming.length,
        combinedCatalog,
        weavesById,
        globalCardLabels,
        now
      );
      sourceColumnsByObjectId[nodeId] = mergeColumnCatalogs([
        combinedCatalog,
        {
          allColumns: extractConfiguredReceptorColumns(obj),
          numericColumns: [],
          checkboxColumns: [],
          hasCardSource: false,
        },
      ]);
    }
  }

  // Marcar nodos y conectores en ciclo de datos (`cycle-error`)
  for (const nodeId of cycleNodeIds) {
    const obj = objectsById.get(nodeId);
    if (!obj) continue;
    nodeDatasetCache.set(nodeId, { status: 'cycle-error', rows: [] });
    for (const c of dataIncoming.get(nodeId) ?? []) {
      connectorStates[c.id] = {
        connectorId: c.id,
        mode: 'data',
        status: 'cycle-error',
        rowCount: 0,
        pendingCount: 0,
        pillText: `⚠ ${tn('nudo.pill.cycleError')}`,
        accentColor: '#c84b31',
      };
    }
    if (obj.type === 'nudo-table') {
      tableResults[nodeId] = {
        objectId: nodeId,
        status: 'cycle-error',
        rows: [],
        columns: [],
        availableColumns: [],
        sourceCount: (dataIncoming.get(nodeId) ?? []).length,
        deduplicatedCount: 0,
      };
    } else if (obj.type === 'nudo-rollup') {
      rollupResults[nodeId] = {
        objectId: nodeId,
        status: 'cycle-error',
        groupedBy: null,
        groups: [],
        sourceCount: (dataIncoming.get(nodeId) ?? []).length,
        totalRows: 0,
        availableColumns: [],
        numericColumns: [],
        checkboxColumns: [],
      };
    } else if (obj.type === 'chart') {
      chartResults[nodeId] = {
        objectId: nodeId,
        status: 'cycle-error',
        data: [{ label: tn('nudo.pill.cycleError'), value: 0 }],
        sourceCount: (dataIncoming.get(nodeId) ?? []).length,
        availableCurrencies: [],
        activeCurrency: null,
        availableColumns: [],
        numericColumns: [],
      };
    } else if (obj.type === 'nudo-alerts') {
      alertsResults[nodeId] = {
        objectId: nodeId,
        status: 'cycle-error',
        items: [],
        sourceCount: (dataIncoming.get(nodeId) ?? []).length,
        totalRows: 0,
        availableColumns: [],
        numericColumns: [],
        checkboxColumns: [],
      };
    }
  }

  // Completar `sourceColumnsByObjectId` para objetos que participan solo en reglas o aún sin cables (O-A2 + R2-O2)
  for (const obj of lienzo.objects) {
    if (sourceColumnsByObjectId[obj.id]) continue;
    if (
      obj.type === 'hilo-view' ||
      obj.type === 'hilo-ref' ||
      obj.type === 'hilo-card' ||
      obj.type === 'table' ||
      obj.type === 'spreadsheet'
    ) {
      const primitive = nodeDatasetCache.get(obj.id) ?? resolvePrimitiveSource(obj);
      sourceColumnsByObjectId[obj.id] = buildPrimitiveSourceCatalog(
        obj,
        primitive.rows,
        weavesById,
        currentHilo,
        globalCardLabels
      );
    } else if (isNudoReceptorType(obj.type)) {
      sourceColumnsByObjectId[obj.id] = mergeColumnCatalogs([
        {
          allColumns: extractConfiguredReceptorColumns(obj),
          numericColumns: [],
          checkboxColumns: [],
          hasCardSource: false,
        },
      ]);
    }
  }

  // --- Pasada 2: Reglas asistidas (`mode: 'rule'`) sobre los datos ya resueltos (R3-A1) ---
  const ruleResults = evaluateRuleConnectors({
    ruleConnectors,
    objectsById,
    weavesById,
    globalCardLabels,
    resolveSourceRows: (obj) => {
      if (obj.type === 'nudo-table') {
        const cached = nodeDatasetCache.get(obj.id);
        if (cached) {
          return {
            status: cached.status === 'empty' ? 'ok' : cached.status,
            rows: cached.rows,
          };
        }
        return { status: 'ok', rows: [] };
      }
      const res = resolvePrimitiveSource(obj);
      return {
        status: res.status === 'empty' ? 'ok' : res.status,
        rows: res.rows,
      };
    },
    now,
  });

  for (const conn of ruleConnectors) {
    const res = ruleResults[conn.id];
    if (!res) continue;
    const customLabel = conn.label?.trim();
    if (res.status === 'cycle-error') {
      connectorStates[conn.id] = {
        connectorId: conn.id,
        mode: 'rule',
        status: 'cycle-error',
        rowCount: 0,
        pendingCount: 0,
        pillText: `⚠ ${tn('nudo.pill.cycleError')}`,
        accentColor: '#c84b31',
      };
    } else if (res.status === 'unavailable') {
      connectorStates[conn.id] = {
        connectorId: conn.id,
        mode: 'rule',
        status: 'unavailable',
        rowCount: 0,
        pendingCount: 0,
        pillText: `⚠ ${tn('nudo.pill.missing')}`,
        accentColor: '#c84b31',
      };
    } else if (res.status === 'unassigned') {
      connectorStates[conn.id] = {
        connectorId: conn.id,
        mode: 'rule',
        status: 'unassigned',
        rowCount: 0,
        pendingCount: 0,
        pillText: tn('nudo.pill.unassigned'),
        accentColor: '#8a7768',
      };
    } else if (res.status === 'pending') {
      const count = res.pendingActions.length;
      const pendingLabel =
        count === 1
          ? tn('nudo.pill.pendingSingle')
          : tn('nudo.pill.pendingActions', { count });
      connectorStates[conn.id] = {
        connectorId: conn.id,
        mode: 'rule',
        status: 'pending',
        rowCount: 0,
        pendingCount: count,
        pillText: customLabel ? `⚡ ${customLabel} (${count})` : `⚡ ${pendingLabel}`,
        accentColor: '#d97706',
      };
    } else {
      connectorStates[conn.id] = {
        connectorId: conn.id,
        mode: 'rule',
        status: 'up-to-date',
        rowCount: 0,
        pendingCount: 0,
        pillText: customLabel ? `✓ ${customLabel}` : `✓ ${tn('nudo.pill.upToDate')}`,
        accentColor: '#2a9d8f',
      };
    }
  }

  return {
    connectorStates,
    tableResults,
    rollupResults,
    chartResults,
    alertsResults,
    ruleResults,
    incomingByTargetId,
    outgoingBySourceId,
    sourceColumnsByObjectId,
    hasAnyNudo,
  };
}

import type { CardProperty, NodePriority, NodeStatus } from '../data/store';

export type NudoMode = 'data' | 'rule';

export type NudoFilterOperator =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'isEmpty'
  | 'isNotEmpty'
  | 'overdue'
  | 'dueWithinDays';

export interface NudoFilterRule {
  id: string;
  /** Campo nativo ('title'|'status'|'priority'|'label'|'dueDate') o nombre exacto de CardProperty / encabezado de tabla. */
  field: string;
  op: NudoFilterOperator;
  /** Valor de comparación en texto (coercionado según §3.3 bis). */
  value?: string;
}

export type NudoRuleActionKind =
  | 'set-status'
  | 'set-priority'
  | 'shift-due-date'
  | 'set-property';

export interface NudoRuleActionSpec {
  kind: NudoRuleActionKind;
  /** Valor destino en texto (coercionado al tipo real de destino según §3.3 bis). */
  value?: string;
  /** Para `set-property`: nombre de la CardProperty a escribir/actualizar. */
  propertyName?: string;
  /** Para `shift-due-date`: días a sumar/restar siempre sobre `origin.dueDate` (nunca sobre target). */
  daysOffset?: number;
}

export interface NudoRuleConfig {
  /** 'card-to-card' (hilo-card → hilo-card) o 'match-by-key' (bloque → bloque cruzando por clave común). */
  scope: 'card-to-card' | 'match-by-key';
  /** Columna clave en origen y destino para `match-by-key` (default: 'Código'). */
  matchKey?: string;
  /** Condiciones que deben cumplir las filas origen para disparar la propuesta (AND). */
  conditions: NudoFilterRule[];
  /** Acción propuesta sobre las tarjetas destino. */
  action: NudoRuleActionSpec;
}

export interface NudoConfig {
  mode: NudoMode;
  /** Filtros aplicados en el cable antes de entregar filas al receptor (AND). */
  filters?: NudoFilterRule[];
  /** Renombre/mapeo de columnas en el cable: { [columnaOrigen]: columnaDestino }. */
  columnAliases?: Record<string, string>;
  /** Regla asistida en 1 clic cuando `mode === 'rule'`. */
  rule?: NudoRuleConfig;
}

export interface NudoTableConfig {
  /** Columnas visibles en orden (si se omite, autodetecta columnas relevantes de los orígenes). */
  visibleColumns?: string[];
  showSourceColumn?: boolean;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  maxRows?: number;
}

export type NudoAggOp = 'count' | 'sum' | 'avg' | 'min' | 'max' | 'sum_product';

export type NudoMetricFormat = 'number' | 'currency' | 'percent' | 'integer';

export interface NudoRollupMetric {
  id: string;
  /** Clave corta usable en fórmulas derivadas ([a-z0-9_], excluye 'e', 'pi' y funciones de mathEval). */
  key: string;
  label: string;
  kind: 'aggregate' | 'formula';
  op?: NudoAggOp;
  column?: string;
  /** Segunda columna para `sum_product` (ej. 'Cantidad' × 'Costo unitario'). */
  columnB?: string;
  /** Filtros adicionales solo para esta métrica, evaluados con AND (C1). */
  filters?: NudoFilterRule[];
  /** Expresión aritmética segura evaluada dentro de cada grupo de moneda (M7). */
  formula?: string;
  format?: NudoMetricFormat;
  unit?: string;
  warnWhen?: 'negative' | 'positive' | 'gt100';
}

export interface NudoRollupConfig {
  /** Columna de agrupación (default automático: 'Moneda' si existe; '' = sin agrupar). */
  groupByColumn?: string;
  /** Si true, agrupa por 'Moneda' cuando existe en el dataset; filas sin moneda van a 'Sin moneda'. */
  autoGroupCurrency?: boolean;
  metrics: NudoRollupMetric[];
}

export type NudoAlertKind = 'overdue' | 'due-soon' | 'blocked-owner' | 'gate-pending' | 'threshold';

export interface NudoAlertRule {
  id: string;
  label: string;
  kind: NudoAlertKind;
  /** Filtros previos opcionales evaluados con AND antes de aplicar la regla (R1, ej. Stock mínimo > 0). */
  filters?: NudoFilterRule[];
  daysAhead?: number;
  field?: string;
  op?: NudoFilterOperator;
  value?: string;
  compareField?: string;
  severity: 'info' | 'warning' | 'critical';
  suggestedAction?: NudoRuleActionSpec;
}

export interface NudoAlertsConfig {
  rules: NudoAlertRule[];
}

export interface ChartNudoConfig {
  /** Dimensión de agrupación: 'sourceHilo' | 'status' | 'priority' | 'label' | nombre de propiedad. */
  groupBy: string;
  valueOp: 'count' | 'sum' | 'avg';
  valueColumn?: string;
  value2Column?: string;
  currencyFilter?: string;
}

export interface ResolvedNudoAction {
  id: string;
  targetHiloId: string;
  targetHiloTitle: string;
  targetCardId: string;
  targetCardTitle: string;
  action: NudoRuleActionSpec;
  /** Valor ya validado y coercionado listo para persistir en workspaceOps. */
  coercedProperty?: CardProperty;
  coercedStatus?: NodeStatus;
  coercedPriority?: NodePriority;
  coercedDueDate?: string;
  beforeDisplay: string;
  afterDisplay: string;
  summary: string;
}

export interface NudoCardDeltaRevert {
  hiloId: string;
  cardId: string;
  field: 'status' | 'priority' | 'dueDate' | 'property';
  prevStatus?: NodeStatus;
  nextStatus?: NodeStatus;
  prevPriority?: NodePriority;
  nextPriority?: NodePriority;
  prevDueDate?: string;
  nextDueDate?: string;
  propertyName?: string;
  hadProp?: boolean;
  prevProp?: CardProperty;
  nextProp?: CardProperty;
}

export interface NudoRuleApplyReceipt {
  appliedCount: number;
  affectedHiloIds: string[];
  deltas: NudoCardDeltaRevert[];
}

export interface NudoRuleRevertResult {
  revertedCount: number;
  skippedCount: number;
}

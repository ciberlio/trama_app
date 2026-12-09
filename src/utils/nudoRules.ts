import type {
  CardLabelDef,
  CardProperty,
  NodePriority,
  NodeStatus,
  WeaveCardNode,
  WeaveSpace,
} from '../data/store';

type CardPropertyDef = NonNullable<CardLabelDef['defaultProperties']>[number];
import { getPriorityLabel, getStatusLabel } from '../i18n/es';
import type { LienzoConnector, LienzoObject } from '../types/lienzo';
import type {
  NudoFilterRule,
  NudoRuleActionSpec,
  ResolvedNudoAction,
} from '../types/nudos';
import { newId } from './ids';

// ============================================================================
// TIPOS COMPARTIDOS DE FILAS Y REFERENCIAS PRIMARIAS (M2)
// ============================================================================

export type NudoCellValue = string | number | boolean | string[] | null | undefined;

export interface NudoRowOriginRef {
  sourceKind: 'card' | 'table-row';
  sourceHiloId?: string;
  sourceHiloTitle?: string;
  cardId?: string;
  sourceObjectId: string;
  sourceObjectTitle: string;
  /** Índice real (1..N) dentro de `obj.rows` para fuentes `table`/`spreadsheet`. */
  rowIndex?: number;
  /** Mapa inverso `columnaActualLower -> nombreCampoRealEnOrigen` (preservado en cadenas DAG). */
  fieldOriginMap: Record<string, string>;
}

export interface NudoRow {
  rowKey: string;
  originRef: NudoRowOriginRef;
  sourceLabel: string;
  title: string;
  status?: NodeStatus;
  priority?: NodePriority;
  dueDate?: string;
  label?: string;
  /** Mapa de valores por nombre exacto de propiedad/columna. */
  props: Record<string, NudoCellValue>;
  /** Referencia directa a la tarjeta original si `sourceKind === 'card'`. */
  card?: WeaveCardNode;
  /** Etiquetas del Hilo origen (`sourceHilo.cardLabels ?? globalCardLabels`, R3-M3). */
  sourceCardLabels?: CardLabelDef[];
  /** Para `table-row`: mapa `nombreColumnaLower -> índiceColumna`. */
  tableColIndexMap?: Record<string, number>;
}

export interface NudoRuleConnectorResult {
  connectorId: string;
  status: 'pending' | 'up-to-date' | 'unassigned' | 'unavailable' | 'cycle-error';
  pendingActions: ResolvedNudoAction[];
  invalidActionCount: number;
  reason?: string;
}

// ============================================================================
// PARSEO NUMÉRICO DETERMINISTA (A4 + R2 + R2-M1)
// ============================================================================

/**
 * Parsea de forma determinista números puros y strings hispanos/anglosajones de `table`/`spreadsheet`.
 * - Limpia prefijos/sufijos de moneda en orden de longitud (`$ARS` antes que `$`).
 * - Soporta signo `+` o `-` inicial (`"+3.180" -> 3180`, R2-M1).
 * - Un único punto + 3 dígitos se trata como miles solo con parte entera >= 1 (`"38.200" -> 38200`),
 *   preservando `"0.245"` y `"-0.150"` como decimales (R2).
 */
export function parseNudoNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;

  let cleaned = raw.trim();
  if (!cleaned) return null;

  // Limpiar monedas y símbolos en orden de mayor a menor longitud
  cleaned = cleaned
    .replace(/\$ARS/gi, '')
    .replace(/\bARS\b/gi, '')
    .replace(/\bUSD\b/gi, '')
    .replace(/\bEUR\b/gi, '')
    .replace(/[€$%]/g, '')
    .replace(/\s+/g, '')
    .trim();

  if (!cleaned) return null;

  // Normalizar signo + inicial (R2-M1)
  let sign = '';
  if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('-')) {
    sign = '-';
    cleaned = cleaned.slice(1);
  }
  if (!cleaned) return null;

  // Validar que solo queden dígitos, puntos y comas
  if (!/^[\d.,]+$/.test(cleaned)) return null;

  const dotCount = (cleaned.match(/\./g) ?? []).length;
  const commaCount = (cleaned.match(/,/g) ?? []).length;

  let normalized: string;
  if (dotCount > 0 && commaCount > 0) {
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Ej. 12.500,50 -> 12500.50
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // Ej. 12,500.50 -> 12500.50
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (dotCount > 1) {
    // Múltiples puntos -> separadores de miles (ej. 32.300.000)
    normalized = cleaned.replace(/\./g, '');
  } else if (commaCount > 1) {
    // Múltiples comas -> separadores de miles
    normalized = cleaned.replace(/,/g, '');
  } else if (commaCount === 1) {
    // Una coma -> decimal hispano (ej. 0,23 o 1250,5)
    normalized = cleaned.replace(',', '.');
  } else if (dotCount === 1) {
    // Un solo punto: si parte entera >= 1 y exactamente 3 dígitos después -> separador de miles (A4 + R2)
    if (/^[1-9]\d{0,2}\.\d{3}$/.test(cleaned)) {
      normalized = cleaned.replace('.', '');
    } else {
      normalized = cleaned;
    }
  } else {
    normalized = cleaned;
  }

  const parsed = Number(`${sign}${normalized}`);
  return Number.isFinite(parsed) ? parsed : null;
}

// ============================================================================
// FECHAS LOCALES DETERMINISTAS (M5)
// ============================================================================

export function parseLocalIsoDate(raw?: string | null): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function formatLocalIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addLocalDays(isoDate: string | undefined, daysOffset: number): string | null {
  const base = parseLocalIsoDate(isoDate);
  if (!base || !Number.isFinite(daysOffset)) return null;
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Math.trunc(daysOffset));
  return formatLocalIsoDate(next);
}

export function getLocalTodayStart(now: number = Date.now()): Date {
  const dt = new Date(now);
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

export function diffLocalCalendarDays(targetIso: string | undefined, now: number = Date.now()): number | null {
  const target = parseLocalIsoDate(targetIso);
  if (!target) return null;
  const today = getLocalTodayStart(now);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((target.getTime() - today.getTime()) / msPerDay);
}

// ============================================================================
// SEMÁNTICA TIPADA DE LECTURA Y ESCRITURA (§3.3 bis · R3-A2 + Matiz #1)
// ============================================================================

export function parseBooleanToken(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') {
    if (raw === 1) return true;
    if (raw === 0) return false;
    return null;
  }
  if (typeof raw !== 'string') return null;
  const norm = raw.trim().toLowerCase();
  if (norm === 'true' || norm === 'sí' || norm === 'si' || norm === '1' || norm === 'yes') {
    return true;
  }
  if (norm === 'false' || norm === 'no' || norm === '0') {
    return false;
  }
  return null;
}

export function normalizeStatusToken(raw: unknown): NodeStatus | null {
  if (typeof raw !== 'string') return null;
  const norm = raw.trim().toLowerCase();
  if (norm === 'backlog' || norm === 'pendiente') return 'Backlog';
  if (norm === 'in progress' || norm === 'en progreso' || norm === 'en curso') return 'In Progress';
  if (norm === 'done' || norm === 'completado' || norm === 'hecho') return 'Done';
  return null;
}

export function normalizePriorityToken(raw: unknown): NodePriority | null {
  if (typeof raw !== 'string') return null;
  const norm = raw.trim().toLowerCase();
  if (norm === 'low' || norm === 'baja') return 'Low';
  if (norm === 'medium' || norm === 'media') return 'Medium';
  if (norm === 'high' || norm === 'alta') return 'High';
  return null;
}

/**
 * Resuelve el valor de un campo nativo o propiedad custom de una `NudoRow` (case-insensitive en nombre).
 */
export function getNudoRowFieldValue(row: NudoRow, field: string): NudoCellValue {
  const key = field.trim();
  const lower = key.toLowerCase();
  if (lower === 'title' || lower === 'título' || lower === 'titulo') return row.title;
  if (lower === 'status' || lower === 'estado') return row.status;
  if (lower === 'priority' || lower === 'prioridad') return row.priority;
  if (lower === 'duedate' || lower === 'vencimiento' || lower === 'fecha') return row.dueDate;
  if (lower === 'label' || lower === 'etiqueta') return row.label;
  if (lower === 'sourcehilo' || lower === 'origen') return row.sourceLabel;

  if (Object.prototype.hasOwnProperty.call(row.props, key)) {
    return row.props[key];
  }
  for (const [k, v] of Object.entries(row.props)) {
    if (k.trim().toLowerCase() === lower) return v;
  }
  return undefined;
}

export function isNudoCellEmpty(val: NudoCellValue): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === 'string') return val.trim().length === 0;
  if (Array.isArray(val)) return val.length === 0;
  return false;
}

/**
 * Evalúa un filtro declarativo con semántica tipada (§3.3 bis, M5).
 */
export function matchesFilterRule(
  row: NudoRow,
  rule: NudoFilterRule,
  now: number = Date.now()
): boolean {
  const fieldLower = rule.field.trim().toLowerCase();
  const val = getNudoRowFieldValue(row, rule.field);
  const targetStr = (rule.value ?? '').trim();

  if (rule.op === 'isEmpty') return isNudoCellEmpty(val);
  if (rule.op === 'isNotEmpty') return !isNudoCellEmpty(val);

  if (rule.op === 'overdue') {
    if (row.status === 'Done') return false;
    const dueStr = typeof val === 'string' ? val : row.dueDate;
    const diff = diffLocalCalendarDays(dueStr, now);
    return diff !== null && diff < 0;
  }

  if (rule.op === 'dueWithinDays') {
    if (row.status === 'Done') return false;
    const days = parseNudoNumber(targetStr) ?? 7;
    const dueStr = typeof val === 'string' ? val : row.dueDate;
    const diff = diffLocalCalendarDays(dueStr, now);
    return diff !== null && diff >= 0 && diff <= days;
  }

  if (rule.op === 'gt' || rule.op === 'gte' || rule.op === 'lt' || rule.op === 'lte') {
    const leftNum = parseNudoNumber(val);
    const rightNum = parseNudoNumber(targetStr);
    if (leftNum === null || rightNum === null) return false;
    if (rule.op === 'gt') return leftNum > rightNum;
    if (rule.op === 'gte') return leftNum >= rightNum;
    if (rule.op === 'lt') return leftNum < rightNum;
    return leftNum <= rightNum;
  }

  // Comparaciones de texto / enum / boolean / multiselect (eq, neq, contains)
  if (typeof val === 'boolean') {
    const targetBool = parseBooleanToken(targetStr);
    if (targetBool === null) return rule.op === 'neq';
    if (rule.op === 'eq') return val === targetBool;
    if (rule.op === 'neq') return val !== targetBool;
    return String(val) === String(targetBool);
  }

  if (Array.isArray(val)) {
    const targetLower = targetStr.toLowerCase();
    const normItems = val.map((item) => item.trim().toLowerCase());
    if (rule.op === 'eq') return normItems.includes(targetLower);
    if (rule.op === 'neq') return !normItems.includes(targetLower);
    return normItems.some((item) => item.includes(targetLower));
  }

  // Status / Priority aceptan tanto valor interno ('Done', 'High') como etiqueta en español ('Completado', 'Alta')
  if (fieldLower === 'status' || fieldLower === 'estado') {
    const leftStatus = normalizeStatusToken(val);
    const rightStatus = normalizeStatusToken(targetStr);
    if (leftStatus && rightStatus) {
      if (rule.op === 'eq') return leftStatus === rightStatus;
      if (rule.op === 'neq') return leftStatus !== rightStatus;
      return leftStatus.toLowerCase().includes(rightStatus.toLowerCase());
    }
  }

  if (fieldLower === 'priority' || fieldLower === 'prioridad') {
    const leftPrio = normalizePriorityToken(val);
    const rightPrio = normalizePriorityToken(targetStr);
    if (leftPrio && rightPrio) {
      if (rule.op === 'eq') return leftPrio === rightPrio;
      if (rule.op === 'neq') return leftPrio !== rightPrio;
      return leftPrio.toLowerCase().includes(rightPrio.toLowerCase());
    }
  }

  const leftStr = val === undefined || val === null ? '' : String(val).trim().toLowerCase();
  const rightLower = targetStr.toLowerCase();

  if (rule.op === 'eq') return leftStr === rightLower;
  if (rule.op === 'neq') return leftStr !== rightLower;
  if (rule.op === 'contains') return rightLower.length > 0 && leftStr.includes(rightLower);

  return false;
}

export function matchesAllFilters(
  row: NudoRow,
  filters?: NudoFilterRule[],
  now: number = Date.now()
): boolean {
  if (!filters || filters.length === 0) return true;
  return filters.every((f) => matchesFilterRule(row, f, now));
}

// ============================================================================
// RESOLUCIÓN DE ESQUEMA POR TARJETA Y COERCIÓN DE ESCRITURA (R3-A2 + M1 + R3)
// ============================================================================

export interface ResolvedCardPropSchema {
  existingProp?: CardProperty;
  defaultProp?: CardPropertyDef;
  type: CardProperty['type'];
  canonicalName: string;
  options?: string[];
  /** True si la propiedad pertenece explícitamente a la tarjeta o al esquema de su etiqueta en el Hilo origen. */
  inSchema: boolean;
}

export function resolveCardPropertySchema(
  card: WeaveCardNode,
  propertyName: string,
  sourceCardLabels?: CardLabelDef[]
): ResolvedCardPropSchema {
  const key = propertyName.trim().toLowerCase();
  const existingProp = (card.properties ?? []).find(
    (p) => p.name.trim().toLowerCase() === key
  );

  let defaultProp: CardPropertyDef | undefined;
  if (sourceCardLabels && sourceCardLabels.length > 0) {
    const cardLabelLower = (card.label ?? '').trim().toLowerCase();
    const labelDef = cardLabelLower
      ? sourceCardLabels.find(
          (l) => l.name.trim().toLowerCase() === cardLabelLower || l.id.toLowerCase() === cardLabelLower
        )
      : undefined;
    if (labelDef?.defaultProperties) {
      defaultProp = labelDef.defaultProperties.find(
        (dp) => dp.name.trim().toLowerCase() === key
      );
    }
  }

  const resolvedType = existingProp?.type ?? defaultProp?.type ?? 'text';
  const resolvedOptions =
    existingProp?.options && existingProp.options.length > 0
      ? existingProp.options
      : defaultProp?.options && defaultProp.options.length > 0
        ? defaultProp.options
        : undefined;

  return {
    existingProp,
    defaultProp,
    type: resolvedType,
    canonicalName: existingProp?.name ?? defaultProp?.name ?? propertyName.trim(),
    options: resolvedOptions,
    inSchema: Boolean(existingProp || defaultProp),
  };
}

export interface CoercedPropertyWriteResult {
  ok: boolean;
  property?: CardProperty;
  displayValue?: string;
}

/**
 * Coerciona un valor de texto al tipo real de una `CardProperty` (§3.3 bis + Matiz #1).
 */
export function coercePropertyWriteValue(
  card: WeaveCardNode,
  propertyName: string,
  rawValue: string,
  sourceCardLabels?: CardLabelDef[]
): CoercedPropertyWriteResult {
  const schema = resolveCardPropertySchema(card, propertyName, sourceCardLabels);
  const trimmed = rawValue.trim();

  let typedValue: CardProperty['value'];

  if (schema.type === 'number') {
    const num = parseNudoNumber(trimmed);
    if (num === null) return { ok: false };
    typedValue = num;
  } else if (schema.type === 'checkbox') {
    const bool = parseBooleanToken(trimmed);
    if (bool === null) return { ok: false };
    typedValue = bool;
  } else if (schema.type === 'select') {
    if (schema.options && schema.options.length > 0) {
      const match = schema.options.find(
        (opt) => opt.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (!match) return { ok: false };
      typedValue = match;
    } else {
      typedValue = trimmed;
    }
  } else if (schema.type === 'multiselect') {
    const parts = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (schema.options && schema.options.length > 0) {
      const canonical: string[] = [];
      for (const part of parts) {
        const match = schema.options.find(
          (opt) => opt.trim().toLowerCase() === part.toLowerCase()
        );
        if (!match) return { ok: false };
        if (!canonical.includes(match)) canonical.push(match);
      }
      typedValue = canonical;
    } else {
      typedValue = parts;
    }
  } else if (schema.type === 'date') {
    if (trimmed && !parseLocalIsoDate(trimmed)) return { ok: false };
    typedValue = trimmed;
  } else {
    typedValue = trimmed;
  }

  const nextProp: CardProperty = {
    id: schema.existingProp?.id ?? newId('prop'),
    name: schema.canonicalName,
    type: schema.type,
    value: typedValue,
    ...(schema.options ? { options: [...schema.options] } : {}),
  };

  const displayValue =
    typeof typedValue === 'boolean'
      ? typedValue
        ? 'Sí'
        : 'No'
      : Array.isArray(typedValue)
        ? typedValue.join(', ')
        : String(typedValue);

  return { ok: true, property: nextProp, displayValue };
}

function formatCardPropertyDisplay(prop?: CardProperty): string {
  if (!prop) return '—';
  if (typeof prop.value === 'boolean') return prop.value ? 'Sí' : 'No';
  if (Array.isArray(prop.value)) return prop.value.length > 0 ? prop.value.join(', ') : '—';
  const s = String(prop.value ?? '').trim();
  return s || '—';
}

function arePropValuesEqual(
  a: CardProperty['value'] | undefined,
  b: CardProperty['value'] | undefined
): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, idx) => v === b[idx]);
  }
  return a === b;
}

/**
 * Construye una `ResolvedNudoAction` validada, tipada e idempotente (`valorActual !== valorPropuesto`).
 * Devuelve `null` si es no-op o inválida (`invalid: true` si falló coerción).
 */
export function buildResolvedActionForCard(params: {
  idPrefix: string;
  targetHilo: WeaveSpace;
  targetCard: WeaveCardNode;
  targetCardLabels?: CardLabelDef[];
  action: NudoRuleActionSpec;
  originDueDate?: string;
}): { action: ResolvedNudoAction | null; invalid: boolean } {
  const { idPrefix, targetHilo, targetCard, targetCardLabels, action, originDueDate } = params;

  if (action.kind === 'set-status') {
    const nextStatus = normalizeStatusToken(action.value);
    if (!nextStatus) return { action: null, invalid: true };
    if (targetCard.status === nextStatus) return { action: null, invalid: false };
    const beforeDisplay = getStatusLabel(targetCard.status);
    const afterDisplay = getStatusLabel(nextStatus);
    return {
      invalid: false,
      action: {
        id: `${idPrefix}:${targetHilo.id}:${targetCard.id}:status`,
        targetHiloId: targetHilo.id,
        targetHiloTitle: targetHilo.title,
        targetCardId: targetCard.id,
        targetCardTitle: targetCard.title,
        action,
        coercedStatus: nextStatus,
        beforeDisplay,
        afterDisplay,
        summary: `${targetCard.title}: Estado ${beforeDisplay} → ${afterDisplay}`,
      },
    };
  }

  if (action.kind === 'set-priority') {
    const nextPriority = normalizePriorityToken(action.value);
    if (!nextPriority) return { action: null, invalid: true };
    if (targetCard.priority === nextPriority) return { action: null, invalid: false };
    const beforeDisplay = getPriorityLabel(targetCard.priority);
    const afterDisplay = getPriorityLabel(nextPriority);
    return {
      invalid: false,
      action: {
        id: `${idPrefix}:${targetHilo.id}:${targetCard.id}:priority`,
        targetHiloId: targetHilo.id,
        targetHiloTitle: targetHilo.title,
        targetCardId: targetCard.id,
        targetCardTitle: targetCard.title,
        action,
        coercedPriority: nextPriority,
        beforeDisplay,
        afterDisplay,
        summary: `${targetCard.title}: Prioridad ${beforeDisplay} → ${afterDisplay}`,
      },
    };
  }

  if (action.kind === 'shift-due-date') {
    // Regla A6: siempre calcular desde `origin.dueDate` (jamás desde target.dueDate)
    const proposed = addLocalDays(originDueDate, action.daysOffset ?? 0);
    if (!proposed) return { action: null, invalid: false };
    if ((targetCard.dueDate ?? '') === proposed) return { action: null, invalid: false };
    const beforeDisplay = targetCard.dueDate || 'Sin fecha';
    return {
      invalid: false,
      action: {
        id: `${idPrefix}:${targetHilo.id}:${targetCard.id}:dueDate`,
        targetHiloId: targetHilo.id,
        targetHiloTitle: targetHilo.title,
        targetCardId: targetCard.id,
        targetCardTitle: targetCard.title,
        action,
        coercedDueDate: proposed,
        beforeDisplay,
        afterDisplay: proposed,
        summary: `${targetCard.title}: Vencimiento ${beforeDisplay} → ${proposed}`,
      },
    };
  }

  if (action.kind === 'set-property') {
    const propName = (action.propertyName ?? '').trim();
    if (!propName) return { action: null, invalid: true };
    const coerced = coercePropertyWriteValue(
      targetCard,
      propName,
      action.value ?? '',
      targetCardLabels
    );
    if (!coerced.ok || !coerced.property) {
      return { action: null, invalid: true };
    }
    const existing = (targetCard.properties ?? []).find(
      (p) => p.name.trim().toLowerCase() === propName.toLowerCase()
    );
    if (existing && arePropValuesEqual(existing.value, coerced.property.value)) {
      return { action: null, invalid: false };
    }
    const beforeDisplay = formatCardPropertyDisplay(existing);
    const afterDisplay = coerced.displayValue ?? String(coerced.property.value);
    return {
      invalid: false,
      action: {
        id: `${idPrefix}:${targetHilo.id}:${targetCard.id}:prop:${propName.toLowerCase()}`,
        targetHiloId: targetHilo.id,
        targetHiloTitle: targetHilo.title,
        targetCardId: targetCard.id,
        targetCardTitle: targetCard.title,
        action,
        coercedProperty: coerced.property,
        beforeDisplay,
        afterDisplay,
        summary: `${targetCard.title}: ${coerced.property.name} ${beforeDisplay} → ${afterDisplay}`,
      },
    };
  }

  return { action: null, invalid: true };
}

// ============================================================================
// EVALUADOR DE CONECTORES `mode: 'rule'` (R3-A1 + A6 + A5)
// ============================================================================

function findRuleCycleConnectorIds(ruleConnectors: LienzoConnector[]): Set<string> {
  const inCycle = new Set<string>();
  const adj = new Map<string, LienzoConnector[]>();
  for (const c of ruleConnectors) {
    const list = adj.get(c.fromId) ?? [];
    list.push(c);
    adj.set(c.fromId, list);
  }

  // Un conector u->v está en un ciclo de reglas si existe camino v ~> u en el grafo de reglas
  for (const conn of ruleConnectors) {
    const visited = new Set<string>();
    const stack = [conn.toId];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (curr === conn.fromId) {
        inCycle.add(conn.id);
        break;
      }
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const next of adj.get(curr) ?? []) {
        stack.push(next.toId);
      }
    }
  }
  return inCycle;
}

export interface EvaluateRuleConnectorsParams {
  ruleConnectors: LienzoConnector[];
  objectsById: Map<string, LienzoObject>;
  weavesById: Map<string, WeaveSpace>;
  globalCardLabels: CardLabelDef[];
  resolveSourceRows: (obj: LienzoObject) => {
    status: 'ok' | 'trashed' | 'missing' | 'unassigned' | 'cycle-error' | 'depth-error';
    rows: NudoRow[];
  };
  now: number;
}

export function evaluateRuleConnectors(
  params: EvaluateRuleConnectorsParams
): Record<string, NudoRuleConnectorResult> {
  const { ruleConnectors, objectsById, weavesById, globalCardLabels, resolveSourceRows, now } =
    params;

  const results: Record<string, NudoRuleConnectorResult> = {};
  const cycleConnIds = findRuleCycleConnectorIds(ruleConnectors);

  for (const conn of ruleConnectors) {
    if (cycleConnIds.has(conn.id)) {
      results[conn.id] = {
        connectorId: conn.id,
        status: 'cycle-error',
        pendingActions: [],
        invalidActionCount: 0,
      };
      continue;
    }

    const fromObj = objectsById.get(conn.fromId);
    const toObj = objectsById.get(conn.toId);
    const rule = conn.nudo?.rule;
    if (!fromObj || !toObj || !rule) {
      results[conn.id] = {
        connectorId: conn.id,
        status: 'unavailable',
        pendingActions: [],
        invalidActionCount: 0,
      };
      continue;
    }

    const src = resolveSourceRows(fromObj);
    const dst = resolveSourceRows(toObj);

    if (src.status === 'unassigned' || dst.status === 'unassigned') {
      results[conn.id] = {
        connectorId: conn.id,
        status: 'unassigned',
        pendingActions: [],
        invalidActionCount: 0,
      };
      continue;
    }

    if (src.status !== 'ok' || dst.status !== 'ok') {
      results[conn.id] = {
        connectorId: conn.id,
        status: 'unavailable',
        pendingActions: [],
        invalidActionCount: 0,
      };
      continue;
    }

    const pendingActions: ResolvedNudoAction[] = [];
    let invalidActionCount = 0;

    if (rule.scope === 'card-to-card') {
      const originRow = src.rows[0];
      const targetRow = dst.rows[0];
      if (!originRow || !targetRow || !targetRow.card || !targetRow.originRef.sourceHiloId) {
        results[conn.id] = {
          connectorId: conn.id,
          status: 'unassigned',
          pendingActions: [],
          invalidActionCount: 0,
        };
        continue;
      }

      // Evitar auto-coincidencia si ambos hilo-card apuntan a la misma tarjeta
      if (
        originRow.originRef.sourceHiloId === targetRow.originRef.sourceHiloId &&
        originRow.originRef.cardId === targetRow.originRef.cardId
      ) {
        results[conn.id] = {
          connectorId: conn.id,
          status: 'up-to-date',
          pendingActions: [],
          invalidActionCount: 0,
        };
        continue;
      }

      if (matchesAllFilters(originRow, rule.conditions, now)) {
        const targetHilo = weavesById.get(targetRow.originRef.sourceHiloId);
        if (targetHilo) {
          const built = buildResolvedActionForCard({
            idPrefix: conn.id,
            targetHilo,
            targetCard: targetRow.card,
            targetCardLabels: targetHilo.cardLabels ?? globalCardLabels,
            action: rule.action,
            originDueDate: originRow.dueDate,
          });
          if (built.invalid) invalidActionCount += 1;
          if (built.action) pendingActions.push(built.action);
        }
      }
    } else {
      // scope === 'match-by-key' (A6 + R3-A1)
      const matchKey = (rule.matchKey ?? 'Código').trim() || 'Código';
      const targetRowsByKey = new Map<string, NudoRow[]>();

      for (const tRow of dst.rows) {
        if (!tRow.card || !tRow.originRef.sourceHiloId) continue;
        const rawKey = getNudoRowFieldValue(tRow, matchKey);
        const normKey = rawKey === undefined || rawKey === null ? '' : String(rawKey).trim().toLowerCase();
        if (!normKey) continue;
        const list = targetRowsByKey.get(normKey) ?? [];
        list.push(tRow);
        targetRowsByKey.set(normKey, list);
      }

      // A6: emitir a lo sumo 1 acción propuesta por tarjeta destino (`targetHiloId:targetCardId`)
      const seenTargets = new Set<string>();

      for (const oRow of src.rows) {
        if (!matchesAllFilters(oRow, rule.conditions, now)) continue;
        const rawKey = getNudoRowFieldValue(oRow, matchKey);
        const normKey = rawKey === undefined || rawKey === null ? '' : String(rawKey).trim().toLowerCase();
        if (!normKey) continue;

        const matchedTargets = targetRowsByKey.get(normKey);
        if (!matchedTargets) continue;

        for (const tRow of matchedTargets) {
          if (!tRow.card || !tRow.originRef.sourceHiloId) continue;

          // R3-A1: descartar auto-coincidencia (`origin === target`)
          if (
            oRow.originRef.sourceKind === 'card' &&
            oRow.originRef.sourceHiloId === tRow.originRef.sourceHiloId &&
            oRow.originRef.cardId === tRow.originRef.cardId
          ) {
            continue;
          }

          const targetKey = `${tRow.originRef.sourceHiloId}:${tRow.originRef.cardId}`;
          if (seenTargets.has(targetKey)) continue;

          const targetHilo = weavesById.get(tRow.originRef.sourceHiloId);
          if (!targetHilo) continue;

          const built = buildResolvedActionForCard({
            idPrefix: conn.id,
            targetHilo,
            targetCard: tRow.card,
            targetCardLabels: targetHilo.cardLabels ?? globalCardLabels,
            action: rule.action,
            originDueDate: oRow.dueDate,
          });
          if (built.invalid) invalidActionCount += 1;
          if (built.action) {
            seenTargets.add(targetKey);
            pendingActions.push(built.action);
          }
        }
      }
    }

    results[conn.id] = {
      connectorId: conn.id,
      status: pendingActions.length > 0 ? 'pending' : 'up-to-date',
      pendingActions,
      invalidActionCount,
    };
  }

  return results;
}

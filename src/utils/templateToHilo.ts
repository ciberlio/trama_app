import {
  cloneCardLabels,
  type CardLabelDef,
  type HiloViewMode,
  type NodePriority,
  type NodeStatus,
  type ViewLens,
  type WeaveCardNode,
  type WeaveEdge,
} from '../data/store';
import type { TemplateBuildResult, TemplateItem } from '../data/templates';
import type { TemplateDefinition, TemplatePopulateMode } from '../data/templates/types';
import { getLienzoTypeLabel } from '../i18n/es';
import {
  createEmptyLienzoState,
  type HiloLienzoState,
  type HiloViewKind,
  type LienzoObject,
  type LienzoObjectType,
} from '../types/lienzo';
import { newId, remapIds } from './ids';
import { remapLienzoObjectColors } from './paletteRemap';

/**
 * Tipos de objeto del Lienzo elegibles para conversión en Tarjetas vivas del Hilo (Diálogo P6).
 */
export const CONVERTIBLE_TEMPLATE_TYPES: ReadonlySet<LienzoObjectType> = new Set([
  'kanban',
  'table',
  'spreadsheet',
  'gantt',
  'hub',
  'calendar',
]);

const LABEL_PALETTE = [
  '#ee7c2b',
  '#2a9d8f',
  '#3b7a9e',
  '#c97b3c',
  '#7c63a6',
  '#c85a53',
  '#5d8a55',
  '#b5832d',
];

const OPERATIONAL_HEADER_RE =
  /estado|status|tarea|task|hito|milestone|objetivo|objective|riesgo|risk|fecha|date|vencimiento|due|responsable|owner|iniciativa|entrega|rubro|cliente|client/i;

export interface ConvertibleBlockInfo {
  objectId: string;
  type: LienzoObjectType;
  title: string;
  estimatedCards: number;
  defaultSelected: boolean;
}

export interface ConvertTemplateOptions {
  /** IDs pre-remapeados de bloques aprobados en el diálogo P6. Si se omite, usa la heurística `defaultSelected`. */
  selectedBlockIds?: ReadonlySet<string>;
  /** Etiquetas existentes en `WorkspaceState.cardLabels` (M3) para evitar duplicados. */
  existingCardLabels?: CardLabelDef[];
  /** Timestamp base para fechas deterministas (útil en tests). */
  now?: number;
}

export interface TemplateToHiloResult {
  nodes: WeaveCardNode[];
  lienzo: HiloLienzoState;
  addedCardLabels: CardLabelDef[];
  convertedCount: number;
}

function addDaysIso(baseMs: number, deltaDays: number): string {
  const d = new Date(baseMs);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeIsoDate(raw: string | undefined, fallbackMs: number): string {
  if (!raw) return addDaysIso(fallbackMs, 0);
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) return addDaysIso(parsed, 0);
  return addDaysIso(fallbackMs, 0);
}

function matchCanonicalStatus(raw: string | undefined): NodeStatus | null {
  if (!raw) return null;
  const norm = raw.trim().toLowerCase();
  if (
    norm === 'backlog' ||
    norm === 'pendiente' ||
    norm === 'por hacer' ||
    norm === 'to do' ||
    norm === 'todo' ||
    norm === 'not started' ||
    norm === 'abierto' ||
    norm === 'open' ||
    norm === 'por revisar' ||
    norm === 'pending'
  ) {
    return 'Backlog';
  }
  if (
    norm === 'in progress' ||
    norm === 'en progreso' ||
    norm === 'en curso' ||
    norm === 'doing' ||
    norm === 'haciendo' ||
    norm === 'active' ||
    norm === 'activo' ||
    norm === 'running' ||
    norm === 'on track' ||
    norm === 'conciliando' ||
    norm === 'revisión' ||
    norm === 'review' ||
    norm === 'in transit'
  ) {
    return 'In Progress';
  }
  if (
    norm === 'done' ||
    norm === 'completado' ||
    norm === 'hecho' ||
    norm === 'cerrado' ||
    norm === 'closed' ||
    norm === 'paid' ||
    norm === 'pagado' ||
    norm === 'posted' ||
    norm === 'contabilizado' ||
    norm === '100%'
  ) {
    return 'Done';
  }
  return null;
}

function parsePriority(raw: string | undefined): NodePriority {
  if (!raw) return 'Medium';
  const norm = raw.trim().toLowerCase();
  if (norm === 'high' || norm === 'alta' || norm === 'urgente' || norm === 'crítica') return 'High';
  if (norm === 'low' || norm === 'baja') return 'Low';
  return 'Medium';
}

function countEstimatedCards(obj: LienzoObject): number {
  switch (obj.type) {
    case 'kanban':
      return (obj.kanbanColumns ?? []).reduce((acc, col) => acc + col.cards.length, 0);
    case 'table':
    case 'spreadsheet': {
      const rows = obj.rows ?? [];
      if (rows.length <= 1) return 0;
      return rows.slice(1).filter((r) => r.some((cell) => cell.trim() !== '')).length;
    }
    case 'gantt':
      return (obj.ganttTasks ?? []).length;
    case 'hub':
      return (obj.hubRecords ?? []).length;
    case 'calendar':
      return (obj.calendarEvents ?? []).length;
    default:
      return 0;
  }
}

/**
 * Detecta bloques convertibles en una lista de objetos de plantilla y aplica la heurística P6.
 */
export function detectConvertibleBlocks(objects: LienzoObject[]): ConvertibleBlockInfo[] {
  const candidates = objects.filter((o) => CONVERTIBLE_TEMPLATE_TYPES.has(o.type));
  const isSingle = candidates.length === 1;

  return candidates.map((obj) => {
    const estimatedCards = countEstimatedCards(obj);
    let defaultSelected = false;

    if (estimatedCards > 0) {
      if (isSingle) {
        defaultSelected = true;
      } else if (
        obj.type === 'kanban' ||
        obj.type === 'gantt' ||
        obj.type === 'hub' ||
        obj.type === 'calendar'
      ) {
        defaultSelected = true;
      } else if (obj.type === 'table' || obj.type === 'spreadsheet') {
        const headers = (obj.rows?.[0] ?? []).join(' ');
        defaultSelected = OPERATIONAL_HEADER_RE.test(headers);
      }
    }

    return {
      objectId: obj.id,
      type: obj.type,
      title: obj.title?.trim() || getLienzoTypeLabel(obj.type),
      estimatedCards,
      defaultSelected,
    };
  });
}

function ensureLabel(
  labelName: string,
  existing: CardLabelDef[],
  added: CardLabelDef[]
): string {
  const trimmed = labelName.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  const found =
    existing.find((l) => l.name.toLowerCase() === lower) ??
    added.find((l) => l.name.toLowerCase() === lower);
  if (found) return found.name;

  const colorIdx = (existing.length + added.length) % LABEL_PALETTE.length;
  added.push({ id: newId('lbl'), name: trimmed, color: LABEL_PALETTE[colorIdx] });
  return trimmed;
}

function extractCardsFromBlock(
  obj: LienzoObject,
  originBlockId: string,
  now: number,
  existingCardLabels: CardLabelDef[],
  addedCardLabels: CardLabelDef[]
): {
  cards: WeaveCardNode[];
  hiloViewKind: HiloViewKind;
  groupBy?: 'status' | 'label';
  columnOrder?: string[];
} {
  const todayIso = addDaysIso(now, 0);
  const cards: WeaveCardNode[] = [];

  if (obj.type === 'kanban') {
    const cols = obj.kanbanColumns ?? [];
    const mappedStatuses = cols.map((c) => matchCanonicalStatus(c.title));
    const uniqueStatuses = new Set(mappedStatuses.filter((s): s is NodeStatus => s !== null));
    const useStandardStatus =
      cols.length > 0 &&
      mappedStatuses.every((s) => s !== null) &&
      uniqueStatuses.size === cols.length;

    if (useStandardStatus) {
      cols.forEach((col, colIdx) => {
        const status = mappedStatuses[colIdx]!;
        col.cards.forEach((card) => {
          cards.push({
            id: newId('n'),
            title: card.text.trim() || 'Tarjeta sin título',
            notes: '',
            x: 0,
            y: 0,
            width: 240,
            color: '#f4e8d0',
            status,
            priority: 'Medium',
            startDate: todayIso,
            dueDate: todayIso,
            tags: [],
            kind: 'card',
            originBlockId,
            createdAt: now,
            updatedAt: now,
          });
        });
      });
      return {
        cards,
        hiloViewKind: 'kanban',
        groupBy: 'status',
      };
    }

    // Columnas custom -> groupBy: 'label' + columnOrder + registro directo en cardLabels (M3)
    const columnOrder: string[] = [];
    cols.forEach((col) => {
      const canonicalLabel = ensureLabel(col.title, existingCardLabels, addedCardLabels);
      if (canonicalLabel) columnOrder.push(canonicalLabel);
      const inferredStatus = matchCanonicalStatus(col.title) ?? 'Backlog';
      col.cards.forEach((card) => {
        cards.push({
          id: newId('n'),
          title: card.text.trim() || 'Tarjeta sin título',
          notes: '',
          x: 0,
          y: 0,
          width: 240,
          color: '#f4e8d0',
          status: inferredStatus,
          priority: 'Medium',
          label: canonicalLabel || undefined,
          startDate: todayIso,
          dueDate: todayIso,
          tags: [],
          kind: 'card',
          originBlockId,
          createdAt: now,
          updatedAt: now,
        });
      });
    });

    return {
      cards,
      hiloViewKind: 'kanban',
      groupBy: 'label',
      columnOrder,
    };
  }

  if (obj.type === 'gantt') {
    (obj.ganttTasks ?? []).forEach((task) => {
      const startDays = Math.round((task.start || 0) * 7);
      const durationDays = Math.round(Math.max(1, task.duration || 1) * 7);
      const progress = task.progress ?? 0;
      const status: NodeStatus =
        progress >= 100 ? 'Done' : progress > 0 ? 'In Progress' : 'Backlog';
      cards.push({
        id: newId('n'),
        title: task.name.trim() || 'Tarea Gantt',
        notes: `Avance inicial: ${Math.round(progress)}%`,
        x: 0,
        y: 0,
        width: 240,
        color: '#f4e8d0',
        status,
        priority: 'Medium',
        startDate: addDaysIso(now, startDays),
        dueDate: addDaysIso(now, startDays + durationDays),
        tags: [],
        kind: 'card',
        originBlockId,
        createdAt: now,
        updatedAt: now,
      });
    });
    return { cards, hiloViewKind: 'gantt' };
  }

  if (obj.type === 'hub') {
    (obj.hubRecords ?? []).forEach((rec) => {
      const status = matchCanonicalStatus(rec.status) ?? 'Backlog';
      const priority = parsePriority(rec.priority);
      cards.push({
        id: newId('n'),
        title: rec.name.trim() || 'Registro sin título',
        notes: rec.owner ? `Responsable: ${rec.owner}` : '',
        x: 0,
        y: 0,
        width: 240,
        color: '#f4e8d0',
        status,
        priority,
        startDate: todayIso,
        dueDate: todayIso,
        tags: [],
        kind: 'card',
        originBlockId,
        properties: rec.owner
          ? [{ id: newId('prop'), name: 'Responsable', type: 'text', value: rec.owner }]
          : undefined,
        createdAt: now,
        updatedAt: now,
      });
    });
    return { cards, hiloViewKind: 'table' };
  }

  if (obj.type === 'calendar') {
    (obj.calendarEvents ?? []).forEach((ev) => {
      const iso = normalizeIsoDate(ev.date, now);
      cards.push({
        id: newId('n'),
        title: ev.title.trim() || 'Evento',
        notes: '',
        x: 0,
        y: 0,
        width: 240,
        color: '#f4e8d0',
        status: 'Backlog',
        priority: 'Medium',
        startDate: iso,
        dueDate: iso,
        tags: [],
        kind: 'card',
        originBlockId,
        createdAt: now,
        updatedAt: now,
      });
    });
    return { cards, hiloViewKind: 'table' };
  }

  // table | spreadsheet
  const rows = obj.rows ?? [];
  const headers = rows[0] ?? [];
  const dataRows = rows.slice(1).filter((r) => r.some((cell) => cell.trim() !== ''));
  const statusCol = headers.findIndex((h) => /estado|status/i.test(h));
  const priorityCol = headers.findIndex((h) => /prioridad|priority|impacto|impact/i.test(h));
  const dateCol = headers.findIndex((h) => /fecha|date|vencimiento|due|inicio|start/i.test(h));

  dataRows.forEach((row) => {
    const title = (row[0] ?? '').trim() || 'Fila sin título';
    const status = (statusCol >= 0 ? matchCanonicalStatus(row[statusCol]) : null) ?? 'Backlog';
    const priority = priorityCol >= 0 ? parsePriority(row[priorityCol]) : 'Medium';
    const dueDate = dateCol >= 0 ? normalizeIsoDate(row[dateCol], now) : todayIso;

    const details: string[] = [];
    const properties: NonNullable<WeaveCardNode['properties']> = [];
    headers.forEach((header, idx) => {
      if (idx === 0) return;
      const val = (row[idx] ?? '').trim();
      if (!val) return;
      if (idx === statusCol || idx === priorityCol || idx === dateCol) return;
      const label = header.trim() || `Columna ${idx + 1}`;
      details.push(`${label}: ${val}`);
      properties.push({
        id: newId('prop'),
        name: label,
        type: 'text',
        value: val,
      });
    });

    cards.push({
      id: newId('n'),
      title,
      notes: details.join(' · '),
      x: 0,
      y: 0,
      width: 240,
      color: '#f4e8d0',
      status,
      priority,
      startDate: todayIso,
      dueDate,
      tags: [],
      kind: 'card',
      originBlockId,
      properties: properties.length > 0 ? properties : undefined,
      createdAt: now,
      updatedAt: now,
    });
  });

  return { cards, hiloViewKind: 'table' };
}

/**
 * Convierte una plantilla en un Hilo completo:
 * - Remapea paleta (Desert Dune) e IDs (`remapIds`).
 * - Para cada bloque aprobado en P6: extrae `WeaveCardNode[]` con `originBlockId` invisible,
 *   registra etiquetas nuevas en `addedCardLabels` (`M3`), preserva `columnOrder` y `groupBy`,
 *   y sustituye el bloque origen por un `hilo-view` vivo (cero doble fuente de verdad).
 */
export function convertTemplateToHilo(
  template: TemplateItem,
  options: ConvertTemplateOptions = {}
): TemplateToHiloResult {
  const now = options.now ?? Date.now();
  const existingCardLabels = options.existingCardLabels ?? [];
  const addedCardLabels: CardLabelDef[] = [];

  const built = template.buildObjects();
  const paletteObjects = built.objects.map((o) => remapLienzoObjectColors(o));
  const detected = detectConvertibleBlocks(paletteObjects);
  const approvedOldIds =
    options.selectedBlockIds ??
    new Set(detected.filter((b) => b.defaultSelected).map((b) => b.objectId));

  // Remap IDs preservando la correspondencia por índice (remapIds mantiene el orden)
  const { objects: remappedObjects, connectors: remappedConnectors } = remapIds(
    paletteObjects,
    built.connectors
  );

  const allNodes: WeaveCardNode[] = [];
  let convertedCount = 0;

  const finalObjects: LienzoObject[] = remappedObjects.map((remappedObj, idx) => {
    const origObj = paletteObjects[idx];
    if (!origObj || !approvedOldIds.has(origObj.id) || !CONVERTIBLE_TEMPLATE_TYPES.has(origObj.type)) {
      return remappedObj;
    }

    const originBlockId = newId('blk');
    const extracted = extractCardsFromBlock(
      remappedObj,
      originBlockId,
      now,
      existingCardLabels,
      addedCardLabels
    );

    if (extracted.cards.length === 0) {
      return remappedObj;
    }

    allNodes.push(...extracted.cards);
    convertedCount += 1;

    // Sustituimos el bloque origen por un hilo-view vivo conservando el mismo `id` para mantener conectores
    const replacement: LienzoObject = {
      id: remappedObj.id,
      type: 'hilo-view',
      x: remappedObj.x,
      y: remappedObj.y,
      width: Math.max(360, remappedObj.width),
      height: Math.max(260, remappedObj.height),
      title: remappedObj.title || getLienzoTypeLabel(remappedObj.type),
      viewKind: extracted.hiloViewKind,
      originBlockId,
      ...(extracted.groupBy ? { groupBy: extracted.groupBy } : {}),
      ...(extracted.columnOrder ? { columnOrder: extracted.columnOrder } : {}),
    };
    return replacement;
  });

  // Distribución limpia en cuadrícula para el Mapa
  const layoutNodes: WeaveCardNode[] = allNodes.map((node, idx) => ({
    ...node,
    x: 120 + (idx % 4) * 280,
    y: 120 + Math.floor(idx / 4) * 185,
  }));

  return {
    nodes: layoutNodes,
    lienzo: {
      ...createEmptyLienzoState(),
      objects: finalObjects,
      connectors: remappedConnectors,
    },
    addedCardLabels,
    convertedCount,
  };
}

/**
 * Construye una inserción autónoma (standalone) para el Lienzo sin tocar `hilo.nodes`:
 * aplica `paletteRemap` + `remapIds` y centra la caja delimitadora en `anchorCenter`.
 */
export function buildStandaloneTemplateInsert(
  template: { buildObjects: () => TemplateBuildResult },
  anchorCenter?: { x: number; y: number }
): TemplateBuildResult {
  const built = template.buildObjects();
  const paletteObjects = built.objects.map((o) => remapLienzoObjectColors(o));
  const { objects, connectors } = remapIds(paletteObjects, built.connectors);
  const remappedSpaces = (built.spaces ?? []).map((sp) => ({ ...sp, id: newId('spc') }));

  if (!anchorCenter || objects.length === 0) {
    return {
      objects,
      connectors,
      ...(remappedSpaces.length > 0 ? { spaces: remappedSpaces } : {}),
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const o of objects) {
    if (o.x < minX) minX = o.x;
    if (o.y < minY) minY = o.y;
    if (o.x + o.width > maxX) maxX = o.x + o.width;
    if (o.y + o.height > maxY) maxY = o.y + o.height;
  }

  const bboxCenterX = (minX + maxX) / 2;
  const bboxCenterY = (minY + maxY) / 2;
  const dx = Math.round(anchorCenter.x - bboxCenterX);
  const dy = Math.round(anchorCenter.y - bboxCenterY);

  return {
    objects: objects.map((o) => ({
      ...o,
      x: o.x + dx,
      y: o.y + dy,
    })),
    connectors,
    ...(remappedSpaces.length > 0
      ? {
          spaces: remappedSpaces.map((sp) => ({
            ...sp,
            x: sp.x + dx,
            y: sp.y + dy,
          })),
        }
      : {}),
  };
}

/**
 * Calcula un punto libre a la derecha de los objetos existentes al insertar desde el Hub en un Hilo existente.
 */
export function computeInsertCenterForExistingLienzo(
  existingObjects: LienzoObject[]
): { x: number; y: number } {
  if (existingObjects.length === 0) {
    return { x: 460, y: 300 };
  }
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const o of existingObjects) {
    if (o.x + o.width > maxX) maxX = o.x + o.width;
    if (o.y < minY) minY = o.y;
    if (o.y + o.height > maxY) maxY = o.y + o.height;
  }
  return {
    x: Math.round(maxX + 420),
    y: Math.round((minY + maxY) / 2),
  };
}

// ============================================================================
// Motor de instanciación v2 para Plantillas Principales Híbridas (§2.3)
// ============================================================================

export type InstantiateScope = 'new-hilo' | 'insert-existing';

export interface InstantiatePrincipalOptions {
  scope: InstantiateScope;
  now?: number;
}

export interface InstantiatedHybridResult {
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  lienzo: HiloLienzoState;
  cardLabels: CardLabelDef[];
  defaultView: ViewLens;
  defaultMode: HiloViewMode;
}

/**
 * Instancia una Plantilla Principal Híbrida aplicando:
 * 1) Remapeo de paleta Desert Dune en objetos del Lienzo.
 * 2) Clonación profunda y remapeo de IDs en tarjetas (`card`), propiedades (`prop`), checklists (`chk`) y edges (`edge`).
 * 3) Remapeo de objetos, sub-IDs y conectores del Lienzo vía `remapIds`.
 * 4) Política de `originBlockId` según `scope` (C2):
 *    - `new-hilo`: sin `originBlockId` (`undefined`) para que nuevas tarjetas del usuario entren automáticamente.
 *    - `insert-existing`: inyecta `originBlockId` fresco (`newId('blk')`) en tarjetas, `hilo-view` y gráficos vinculados.
 * 5) Clonación profunda de `cardLabels` aisladas del Hilo con IDs frescos (`lbl`).
 */
export function instantiatePrincipalTemplate(
  tpl: TemplateDefinition,
  mode: TemplatePopulateMode,
  options: InstantiatePrincipalOptions
): InstantiatedHybridResult {
  const now = options.now ?? Date.now();

  if (!tpl.buildHilo) {
    const built = tpl.buildObjects();
    const paletteObjects = built.objects.map((o) => remapLienzoObjectColors(o));
    const { objects, connectors } = remapIds(paletteObjects, built.connectors);
    return {
      nodes: [],
      edges: [],
      lienzo: {
        ...createEmptyLienzoState(),
        objects,
        connectors,
      },
      cardLabels: [],
      defaultView: tpl.preview.defaultView,
      defaultMode: tpl.preview.defaultMode,
    };
  }

  const raw = tpl.buildHilo(mode, now);

  // 5. Política originBlockId según scope (C2)
  const insertBlockId = options.scope === 'insert-existing' ? newId('blk') : undefined;
  const blockMap = new Map<string, string>();
  const resolveBlockId = (oldId?: string): string | undefined => {
    if (options.scope === 'new-hilo') return undefined;
    if (!oldId) return insertBlockId;
    const existing = blockMap.get(oldId);
    if (existing) return existing;
    const created = newId('blk');
    blockMap.set(oldId, created);
    return created;
  };

  // 2. Clonación profunda y sub-IDs en nodes
  const nodeIdMap = new Map<string, string>();
  for (const n of raw.nodes) {
    nodeIdMap.set(n.id, newId('card'));
  }

  const nodes: WeaveCardNode[] = raw.nodes.map((n) => {
    const nextOriginBlockId = resolveBlockId(n.originBlockId);
    const cloned: WeaveCardNode = {
      ...n,
      id: nodeIdMap.get(n.id) ?? newId('card'),
      tags: [...n.tags],
      media: n.media ? { ...n.media } : undefined,
      properties: n.properties
        ? n.properties.map((p) => ({
            ...p,
            id: newId('prop'),
            value: Array.isArray(p.value) ? [...p.value] : p.value,
            options: p.options ? [...p.options] : undefined,
          }))
        : undefined,
      docTables: n.docTables
        ? n.docTables.map((tb) => ({
            ...tb,
            id: newId('tbl'),
            headers: [...tb.headers],
            rows: tb.rows.map((r) => [...r]),
          }))
        : undefined,
      checklist: n.checklist
        ? n.checklist.map((item) => ({
            ...item,
            id: newId('chk'),
          }))
        : undefined,
      createdAt: now,
      updatedAt: now,
    };
    if (nextOriginBlockId !== undefined) {
      cloned.originBlockId = nextOriginBlockId;
    } else {
      delete cloned.originBlockId;
    }
    return cloned;
  });

  // 3. Edges del Mapa (descartando huérfanos)
  const validNodeIds = new Set(nodes.map((n) => n.id));
  const edges: WeaveEdge[] = raw.edges
    .map((e) => ({
      ...e,
      id: newId('edge'),
      source: nodeIdMap.get(e.source) ?? '',
      target: nodeIdMap.get(e.target) ?? '',
    }))
    .filter((e) => validNodeIds.has(e.source) && validNodeIds.has(e.target));

  // 1 & 4. Colores Desert Dune + remapIds en Lienzo
  const paletteObjects = raw.lienzo.objects.map((o) => remapLienzoObjectColors(o));
  const remapped = remapIds(paletteObjects, raw.lienzo.connectors);

  const finalObjects: LienzoObject[] = remapped.objects.map((obj) => {
    const next: LienzoObject = { ...obj };

    if (next.type === 'hilo-card' && next.targetCardId && nodeIdMap.has(next.targetCardId)) {
      next.targetCardId = nodeIdMap.get(next.targetCardId);
    }

    if (options.scope === 'new-hilo') {
      delete next.originBlockId;
      if (next.chartBinding) {
        const cleanedBinding = { ...next.chartBinding };
        delete cleanedBinding.originBlockId;
        next.chartBinding = cleanedBinding;
      }
    } else {
      if (next.type === 'hilo-view') {
        next.originBlockId = resolveBlockId(next.originBlockId);
      } else {
        delete next.originBlockId;
      }
      if (next.chartBinding && next.chartBinding.mode !== 'manual') {
        next.chartBinding = {
          ...next.chartBinding,
          originBlockId: resolveBlockId(next.chartBinding.originBlockId),
        };
      }
    }

    return next;
  });

  // 6. Etiquetas aisladas del Hilo clonadas con IDs frescos
  const cardLabels: CardLabelDef[] = cloneCardLabels(raw.cardLabels).map((lbl) => ({
    ...lbl,
    id: newId('lbl'),
  }));

  return {
    nodes,
    edges,
    lienzo: {
      ...createEmptyLienzoState(),
      objects: finalObjects,
      connectors: remapped.connectors,
      spaces: (raw.lienzo.spaces ?? []).map((sp) => ({ ...sp, id: newId('spc') })),
    },
    cardLabels,
    defaultView: raw.defaultView,
    defaultMode: raw.defaultMode,
  };
}

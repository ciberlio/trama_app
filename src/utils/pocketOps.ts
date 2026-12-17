import type { PocketItem, WeaveCardNode } from '../data/store';
import { getLienzoTypeLabel, t } from '../i18n/es';
import type { LienzoObject, LienzoObjectType } from '../types/lienzo';
import { buildCardFromLienzoObject, computeCardCentroid } from './chartBinding';
import { newId, remapIds } from './ids';

/**
 * Matriz N16: tipos de objeto libre del Lienzo que pueden convertirse en Tarjeta al insertar en Vistas.
 */
export const VISTAS_COMPATIBLE_LIENZO_TYPES: ReadonlySet<LienzoObjectType> = new Set([
  'sticky',
  'text',
  'shape',
  'markdown',
]);

export function isPocketLienzoBlock(item: PocketItem): boolean {
  return item.itemType === 'lienzo-object' || (!item.card && Boolean(item.lienzoObject));
}

export function isPocketCard(item: PocketItem): boolean {
  return item.itemType === 'card' || Boolean(item.card);
}

/**
 * Regla N16 en Vistas:
 * - `card`, `note` o `lienzoObject` textual (`sticky`, `text`, `shape`, `markdown`) -> true
 * - Otros objetos del Lienzo (`chart`, `diagram`, `embed`, `table`, etc.) -> false ("Solo insertable en el Lienzo")
 */
export function canInsertPocketItemInVistas(item: PocketItem): boolean {
  if (!isPocketLienzoBlock(item)) return true;
  if (!item.lienzoObject) return false;
  return VISTAS_COMPATIBLE_LIENZO_TYPES.has(item.lienzoObject.type);
}

function cloneCardWithFreshIds(
  src: WeaveCardNode,
  pos: { x: number; y: number },
  now: number
): WeaveCardNode {
  return {
    ...src,
    id: newId('n'),
    x: pos.x,
    y: pos.y,
    pinned: false,
    originBlockId: undefined,
    tags: [...src.tags],
    media: src.media ? { ...src.media } : undefined,
    properties: src.properties
      ? src.properties.map((p) => ({
          ...p,
          id: newId('prop'),
          value: Array.isArray(p.value) ? [...p.value] : p.value,
          options: p.options ? [...p.options] : undefined,
        }))
      : undefined,
    docTables: src.docTables
      ? src.docTables.map((tbl) => ({
          ...tbl,
          id: newId('tbl'),
          headers: [...tbl.headers],
          rows: tbl.rows.map((r) => [...r]),
        }))
      : undefined,
    checklist: src.checklist
      ? src.checklist.map((chk) => ({ ...chk, id: newId('chk') }))
      : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Crea un PocketItem de fidelidad completa a partir de una Tarjeta operativa de Vistas.
 */
export function createPocketItemFromCard(
  node: WeaveCardNode,
  hiloId: string,
  hiloTitle: string,
  now: number = Date.now()
): Omit<PocketItem, 'id'> {
  const deepCopy: WeaveCardNode = JSON.parse(JSON.stringify(node)) as WeaveCardNode;
  return {
    title: node.title,
    note: node.notes || t('space.savedFromCanvas'),
    category: node.label || node.tags[0] || t('space.defaultCategory'),
    url: node.url,
    kind: node.media?.kind === 'pdf' ? 'pdf' : node.media?.kind === 'image' ? 'image' : 'note',
    itemType: 'card',
    card: deepCopy,
    weaveId: hiloId,
    weaveTitle: hiloTitle,
    createdAt: now,
  };
}

/**
 * Crea un PocketItem de fidelidad completa a partir de un objeto libre del Lienzo.
 */
export function createPocketItemFromLienzoObject(
  obj: LienzoObject,
  hiloId: string,
  hiloTitle: string,
  now: number = Date.now()
): Omit<PocketItem, 'id'> {
  const deepCopy: LienzoObject = JSON.parse(JSON.stringify(obj)) as LienzoObject;
  delete deepCopy.advancedMapFrameId;
  const typeLabel = getLienzoTypeLabel(obj.type);
  const rawTitle =
    obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape'
      ? (obj.text || '').split(/\r?\n/)[0]?.trim() || obj.title || typeLabel
      : obj.title || typeLabel;
  const rawNote =
    obj.text && obj.text.trim() && obj.text.trim() !== rawTitle
      ? obj.text.trim().slice(0, 180)
      : t('pocket.savedLienzoBlock', { type: typeLabel });

  return {
    title: rawTitle.slice(0, 80),
    note: rawNote,
    category: typeLabel,
    url: obj.url,
    kind: obj.type === 'pdf' ? 'pdf' : obj.type === 'image' ? 'image' : 'note',
    itemType: 'lienzo-object',
    lienzoObject: deepCopy,
    weaveId: hiloId,
    weaveTitle: hiloTitle,
    createdAt: now,
  };
}

/**
 * Matriz N16 — Inserción en Vistas: siempre genera una copia nueva (`newId`).
 * Devuelve `null` si el elemento no es insertable en Vistas.
 */
export function materializePocketItemForVistas(
  item: PocketItem,
  existingNodes: WeaveCardNode[],
  now: number = Date.now()
): WeaveCardNode | null {
  if (!canInsertPocketItemInVistas(item)) return null;
  const pos = computeCardCentroid(existingNodes);

  if (item.card) {
    return cloneCardWithFreshIds(item.card, pos, now);
  }

  if (item.lienzoObject) {
    const built = buildCardFromLienzoObject(item.lienzoObject, existingNodes, now);
    return {
      ...built,
      tags: Array.from(new Set([...built.tags, 'bolsillo'])),
    };
  }

  const todayIso = new Date(now).toISOString().slice(0, 10);
  return {
    id: newId('n'),
    title: item.title,
    notes: item.note,
    url: item.url,
    x: pos.x,
    y: pos.y,
    width: 240,
    color: '#f4e8d0',
    status: 'Backlog',
    priority: 'Medium',
    startDate: todayIso,
    dueDate: todayIso,
    tags: ['bolsillo'],
    kind: 'card',
    createdAt: now,
    updatedAt: now,
  };
}

export type LienzoPocketInsertResult =
  | { kind: 'free-object'; object: LienzoObject }
  | { kind: 'live-card'; card: WeaveCardNode; object: LienzoObject };

/**
 * Matriz N16 — Inserción en el Lienzo centrada en `viewportCenter`:
 * - `lienzoObject` -> copia remapeada con `remapIds` en capa libre (compatible con Undo inverso).
 * - `card` o nota -> crea nueva Tarjeta + bloque vivo `hilo-card` (barrera de Undo + toast Revertir).
 */
export function materializePocketItemForLienzo(
  item: PocketItem,
  viewportCenter: { x: number; y: number },
  hiloId: string,
  existingNodes: WeaveCardNode[],
  now: number = Date.now()
): LienzoPocketInsertResult {
  if (isPocketLienzoBlock(item) && item.lienzoObject) {
    const { objects } = remapIds([item.lienzoObject], []);
    const remapped = objects[0];
    const centered: LienzoObject = {
      ...remapped,
      x: Math.round(viewportCenter.x - remapped.width / 2),
      y: Math.round(viewportCenter.y - remapped.height / 2),
    };
    return { kind: 'free-object', object: centered };
  }

  const newCard = materializePocketItemForVistas(item, existingNodes, now) ?? {
    id: newId('n'),
    title: item.title,
    notes: item.note,
    x: 260,
    y: 180,
    width: 240,
    color: '#f4e8d0',
    status: 'Backlog' as const,
    priority: 'Medium' as const,
    startDate: new Date(now).toISOString().slice(0, 10),
    dueDate: new Date(now).toISOString().slice(0, 10),
    tags: ['bolsillo'],
    kind: 'card' as const,
    createdAt: now,
    updatedAt: now,
  };

  const width = 280;
  const height = 185;
  const liveCardObj: LienzoObject = {
    id: newId('obj'),
    type: 'hilo-card',
    x: Math.round(viewportCenter.x - width / 2),
    y: Math.round(viewportCenter.y - height / 2),
    width,
    height,
    title: newCard.title,
    targetCardId: newCard.id,
    sourceHiloId: hiloId,
  };

  return { kind: 'live-card', card: newCard, object: liveCardObj };
}

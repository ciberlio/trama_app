import type {
  HiloLienzoState,
  LienzoCommand,
  LienzoConnector,
  LienzoObject,
  LienzoObjectType,
} from '../types/lienzo';
import { remapIds } from './ids';

export interface ObjectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MarqueeRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type AlignAxis = 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';

export function isLienzoContainerType(type: LienzoObjectType): boolean {
  return type === 'frame' || type === 'swimlanes' || type === 'matrix';
}

/**
 * Calcula el bounding box real en coordenadas de mundo (O3-A1).
 * Para trazos `drawing`, `points` son relativos a `(obj.x, obj.y)` tal como los
 * renderiza `CanvasObjectView`, por lo que se suma `(obj.x, obj.y)`.
 */
export function getObjectBounds(obj: LienzoObject): ObjectBounds {
  if (obj.type === 'drawing' && Array.isArray(obj.points) && obj.points.length > 0) {
    let minPx = Number.POSITIVE_INFINITY;
    let minPy = Number.POSITIVE_INFINITY;
    let maxPx = Number.NEGATIVE_INFINITY;
    let maxPy = Number.NEGATIVE_INFINITY;
    for (const p of obj.points) {
      if (p.x < minPx) minPx = p.x;
      if (p.y < minPy) minPy = p.y;
      if (p.x > maxPx) maxPx = p.x;
      if (p.y > maxPy) maxPy = p.y;
    }
    return {
      x: obj.x + minPx,
      y: obj.y + minPy,
      width: Math.max(12, maxPx - minPx),
      height: Math.max(12, maxPy - minPy),
    };
  }
  return {
    x: obj.x,
    y: obj.y,
    width: obj.width,
    height: obj.height,
  };
}

export function normalizeMarqueeRect(rect: MarqueeRect): {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
} {
  const left = Math.min(rect.x1, rect.x2);
  const right = Math.max(rect.x1, rect.x2);
  const top = Math.min(rect.y1, rect.y2);
  const bottom = Math.max(rect.y1, rect.y2);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

/**
 * D3.2: Captura por ventana (marquee):
 * - Ignora objetos bloqueados (`locked === true`).
 * - Contenedores (`frame`, `swimlanes`, `matrix`): solo si quedan envueltos al 100%.
 * - Resto de objetos (incl. `drawing` por bounds mundiales): intersección AABB parcial.
 */
export function selectObjectsInMarquee(
  objects: LienzoObject[],
  rect: MarqueeRect
): string[] {
  const { left, top, right, bottom } = normalizeMarqueeRect(rect);
  const ids: string[] = [];

  for (const obj of objects) {
    if (obj.locked) continue;
    const b = getObjectBounds(obj);
    const bRight = b.x + b.width;
    const bBottom = b.y + b.height;

    if (isLienzoContainerType(obj.type)) {
      if (b.x >= left && b.y >= top && bRight <= right && bBottom <= bottom) {
        ids.push(obj.id);
      }
    } else {
      if (b.x <= right && bRight >= left && b.y <= bottom && bBottom >= top) {
        ids.push(obj.id);
      }
    }
  }

  return ids;
}

export function getSelectionBounds(objects: LienzoObject[]): ObjectBounds | null {
  if (objects.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const obj of objects) {
    const b = getObjectBounds(obj);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }

  if (!Number.isFinite(minX)) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * O3-M1.3: Retorna snapshots de hijos contenidos dentro de un contenedor,
 * usando `getObjectBounds` (compatible con `drawing`) y excluyendo bloqueados.
 */
export function getContainedUnblockedSnapshot(
  container: LienzoObject,
  allObjects: LienzoObject[]
): { id: string; origX: number; origY: number; origW: number; origH: number }[] {
  if (!isLienzoContainerType(container.type)) return [];
  return allObjects
    .filter((o) => {
      if (o.id === container.id || o.locked || isLienzoContainerType(o.type)) return false;
      const b = getObjectBounds(o);
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      return (
        cx >= container.x &&
        cx <= container.x + container.width &&
        cy >= container.y &&
        cy <= container.y + container.height
      );
    })
    .map((o) => ({
      id: o.id,
      origX: o.x,
      origY: o.y,
      origW: o.width,
      origH: o.height,
    }));
}

/**
 * Deduplica IDs movibles de una selección múltiple expandiendo contenedores
 * a sus hijos no bloqueados (impide doble desplazamiento `dx * 2`).
 */
export function collectMovableGroupIds(
  selectedIds: string[],
  allObjects: LienzoObject[]
): string[] {
  const byId = new Map(allObjects.map((o) => [o.id, o]));
  const result = new Set<string>();

  for (const id of selectedIds) {
    const obj = byId.get(id);
    if (!obj || obj.locked) continue;
    result.add(obj.id);
    if (isLienzoContainerType(obj.type)) {
      for (const child of getContainedUnblockedSnapshot(obj, allObjects)) {
        result.add(child.id);
      }
    }
  }

  return Array.from(result);
}

/**
 * Construye un único comando `batch` inversible para alinear objetos no bloqueados
 * en cualquiera de los 6 ejes (opera sobre `obj.x`/`obj.y`, compatible con `drawing`).
 */
export function buildAlignObjectsCommand(
  selectedObjects: LienzoObject[],
  axis: AlignAxis,
  label?: string
): LienzoCommand | null {
  const movable = selectedObjects.filter((o) => !o.locked);
  if (movable.length < 2) return null;

  const groupBounds = getSelectionBounds(movable);
  if (!groupBounds) return null;

  const commands: LienzoCommand[] = [];
  for (const obj of movable) {
    const b = getObjectBounds(obj);
    let deltaX = 0;
    let deltaY = 0;

    switch (axis) {
      case 'left':
        deltaX = Math.round(groupBounds.x - b.x);
        break;
      case 'center-h':
        deltaX = Math.round(groupBounds.x + groupBounds.width / 2 - (b.x + b.width / 2));
        break;
      case 'right':
        deltaX = Math.round(groupBounds.x + groupBounds.width - (b.x + b.width));
        break;
      case 'top':
        deltaY = Math.round(groupBounds.y - b.y);
        break;
      case 'center-v':
        deltaY = Math.round(groupBounds.y + groupBounds.height / 2 - (b.y + b.height / 2));
        break;
      case 'bottom':
        deltaY = Math.round(groupBounds.y + groupBounds.height - (b.y + b.height));
        break;
    }

    if (deltaX !== 0) {
      commands.push({
        type: 'patchObject',
        id: obj.id,
        before: { x: obj.x },
        after: { x: obj.x + deltaX },
      });
    } else if (deltaY !== 0) {
      commands.push({
        type: 'patchObject',
        id: obj.id,
        before: { y: obj.y },
        after: { y: obj.y + deltaY },
      });
    }
  }

  if (commands.length === 0) return null;
  return {
    type: 'batch',
    commands,
    ...(label ? { label } : {}),
  };
}

/**
 * Construye un único comando `batch` inversible para distribuir uniformemente `>= 3`
 * objetos no bloqueados horizontal o verticalmente (compatible con `drawing`).
 */
export function buildDistributeObjectsCommand(
  selectedObjects: LienzoObject[],
  axis: DistributeAxis,
  label?: string
): LienzoCommand | null {
  const movable = selectedObjects.filter((o) => !o.locked);
  if (movable.length < 3) return null;

  const entries = movable.map((obj) => ({
    obj,
    bounds: getObjectBounds(obj),
  }));

  if (axis === 'horizontal') {
    entries.sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
    const first = entries[0];
    const last = entries[entries.length - 1];
    const totalSpan = last.bounds.x + last.bounds.width - first.bounds.x;
    const sumSizes = entries.reduce((acc, e) => acc + e.bounds.width, 0);
    const gap = (totalSpan - sumSizes) / (entries.length - 1);

    let cursor = first.bounds.x + first.bounds.width + gap;
    const commands: LienzoCommand[] = [];

    for (let i = 1; i < entries.length - 1; i++) {
      const { obj, bounds } = entries[i];
      const deltaX = Math.round(cursor - bounds.x);
      if (deltaX !== 0) {
        commands.push({
          type: 'patchObject',
          id: obj.id,
          before: { x: obj.x },
          after: { x: obj.x + deltaX },
        });
      }
      cursor += bounds.width + gap;
    }

    if (commands.length === 0) return null;
    return {
      type: 'batch',
      commands,
      ...(label ? { label } : {}),
    };
  }

  entries.sort((a, b) => a.bounds.y - b.bounds.y || a.bounds.x - b.bounds.x);
  const first = entries[0];
  const last = entries[entries.length - 1];
  const totalSpan = last.bounds.y + last.bounds.height - first.bounds.y;
  const sumSizes = entries.reduce((acc, e) => acc + e.bounds.height, 0);
  const gap = (totalSpan - sumSizes) / (entries.length - 1);

  let cursor = first.bounds.y + first.bounds.height + gap;
  const commands: LienzoCommand[] = [];

  for (let i = 1; i < entries.length - 1; i++) {
    const { obj, bounds } = entries[i];
    const deltaY = Math.round(cursor - bounds.y);
    if (deltaY !== 0) {
      commands.push({
        type: 'patchObject',
        id: obj.id,
        before: { y: obj.y },
        after: { y: obj.y + deltaY },
      });
    }
    cursor += bounds.height + gap;
  }

  if (commands.length === 0) return null;
  return {
    type: 'batch',
    commands,
    ...(label ? { label } : {}),
  };
}

/**
 * Duplica un grupo de objetos + sus conectores/Nudos internos remapeados con `remapIds`
 * en un único comando `batch` inversible. Solo desplaza `x`/`y` (O3-A1: nunca toca `points`).
 */
export function buildDuplicateGroupCommand(
  selectedIds: string[],
  allObjects: LienzoObject[],
  allConnectors: LienzoConnector[],
  offset = 28,
  label?: string
): { command: LienzoCommand; newSelectedIds: string[]; internalConnectorCount: number } | null {
  const selectedSet = new Set(selectedIds);
  const sourceObjects = allObjects.filter((o) => selectedSet.has(o.id));
  if (sourceObjects.length === 0) return null;

  const internalConnectors = allConnectors.filter(
    (c) => selectedSet.has(c.fromId) && selectedSet.has(c.toId)
  );
  const { objects: remappedObjects, connectors: remappedConnectors } = remapIds(
    sourceObjects,
    internalConnectors
  );

  const shiftedObjects: LienzoObject[] = remappedObjects.map((o) => ({
    ...o,
    x: o.x + offset,
    y: o.y + offset,
    locked: false,
  }));

  const commands: LienzoCommand[] = [
    { type: 'addObjects', objects: shiftedObjects },
    ...remappedConnectors.map((connector) => ({
      type: 'addConnector' as const,
      connector,
    })),
  ];

  return {
    command:
      commands.length === 1 && !label
        ? commands[0]
        : {
            type: 'batch',
            commands,
            ...(label ? { label } : {}),
          },
    newSelectedIds: shiftedObjects.map((o) => o.id),
    internalConnectorCount: remappedConnectors.length,
  };
}

/**
 * Elimina todos los objetos no bloqueados de la selección junto con sus conectores
 * incidentes y comentarios anclados (deduplicados) en un único `batch` inversible.
 */
export function buildDeleteGroupCommand(
  selectedIds: string[],
  lienzo: HiloLienzoState,
  label?: string
): { command: LienzoCommand; removedIds: string[] } | null {
  const selectedSet = new Set(selectedIds);
  const removedObjects = lienzo.objects.filter((o) => selectedSet.has(o.id) && !o.locked);
  if (removedObjects.length === 0) return null;

  const removedIdSet = new Set(removedObjects.map((o) => o.id));
  const relatedConnectors = lienzo.connectors.filter(
    (c) => removedIdSet.has(c.fromId) || removedIdSet.has(c.toId)
  );
  const relatedComments = lienzo.comments.filter(
    (c) => c.anchor?.kind === 'object' && removedIdSet.has(c.anchor.targetId)
  );

  const commands: LienzoCommand[] = [
    ...relatedConnectors.map((connector) => ({
      type: 'removeConnector' as const,
      connector,
    })),
    ...relatedComments.map((comment) => ({
      type: 'removeComment' as const,
      comment,
    })),
    { type: 'removeObjects', objects: removedObjects },
  ];

  return {
    command:
      commands.length === 1 && !label
        ? commands[0]
        : {
            type: 'batch',
            commands,
            ...(label ? { label } : {}),
          },
    removedIds: removedObjects.map((o) => o.id),
  };
}

/**
 * Aplica un patch parcial en lote (color, bloqueo, etc.) capturando `before` exacto por objeto.
 */
export function buildBatchPatchCommand(
  selectedObjects: LienzoObject[],
  patch: Partial<LienzoObject>,
  options?: { includeLocked?: boolean; label?: string }
): LienzoCommand | null {
  const includeLocked = Boolean(options?.includeLocked);
  const targets = includeLocked ? selectedObjects : selectedObjects.filter((o) => !o.locked);
  if (targets.length === 0) return null;

  const patchKeys = Object.keys(patch) as (keyof LienzoObject)[];
  if (patchKeys.length === 0) return null;

  const commands: LienzoCommand[] = [];
  for (const obj of targets) {
    const before: Partial<LienzoObject> = {};
    let changed = false;
    for (const key of patchKeys) {
      if (obj[key] !== patch[key]) {
        changed = true;
      }
      (before as Record<string, unknown>)[key] = obj[key];
    }
    if (!changed) continue;
    commands.push({
      type: 'patchObject',
      id: obj.id,
      before,
      after: { ...patch },
    });
  }

  if (commands.length === 0) return null;
  return {
    type: 'batch',
    commands,
    ...(options?.label ? { label: options.label } : {}),
  };
}

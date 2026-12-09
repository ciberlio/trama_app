import type { WeaveFolder, WeaveProject, WeaveSpace } from '../data/store';
import type { EntramadoPosition, EntramadoState } from '../types/lienzo';
import { extractProjectIdFromUnfiledFrameKey, getUnfiledFrameKey } from './projectScope';

export const ENTRAMADO_NODE_W = 264;
export const ENTRAMADO_NODE_H = 138;
export const ENTRAMADO_FRAME_PAD_X = 28;
export const ENTRAMADO_FRAME_PAD_TOP = 50;
export const ENTRAMADO_FRAME_PAD_BOTTOM = 26;
export const ENTRAMADO_UNFILED_KEY = '__unfiled__';

/**
 * Calcula las posiciones automáticas de fallback en Entramado para Hilos activos
 * sin entrada explícita en `entramado.positions`.
 * Compartido entre `EntramadoView`, `workspaceOps` (C2.1) y `patternOps` (R3).
 */
export function computeDefaultEntramadoPositions(
  activeWeaves: WeaveSpace[],
  folders: WeaveFolder[]
): Record<string, EntramadoPosition> {
  const result: Record<string, EntramadoPosition> = {};
  const folderOrder: { key: string; items: WeaveSpace[] }[] = [];

  for (const folder of folders) {
    const items = activeWeaves.filter((w) => w.folderId === folder.id);
    if (items.length > 0) {
      folderOrder.push({ key: folder.id, items });
    }
  }
  // R2-O4-1: Agrupar Hilos sin carpeta por Proyecto efectivo (`__unfiled__` o `__unfiled__:<projectId>`)
  // para que sus marcos separados tengan 110 px de separación y no se rocen en «Todos los proyectos».
  const unfiled = activeWeaves.filter(
    (w) => !w.folderId || !folders.some((f) => f.id === w.folderId)
  );
  const unfiledByKey = new Map<string, WeaveSpace[]>();
  for (const w of unfiled) {
    const key = getUnfiledFrameKey(w.projectId ?? null);
    const list = unfiledByKey.get(key) ?? [];
    list.push(w);
    unfiledByKey.set(key, list);
  }
  for (const [key, items] of unfiledByKey.entries()) {
    if (items.length > 0) {
      folderOrder.push({ key, items });
    }
  }

  let cursorX = 80;
  const startY = 90;

  for (const group of folderOrder) {
    const cols = group.items.length > 3 ? 2 : 1;
    group.items.forEach((w, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      result[w.id] = {
        x: cursorX + col * (ENTRAMADO_NODE_W + 32),
        y: startY + row * (ENTRAMADO_NODE_H + 28),
      };
    });
    const groupWidth = cols * ENTRAMADO_NODE_W + (cols - 1) * 32;
    cursorX += groupWidth + 110;
  }

  return result;
}

/**
 * Calcula una coordenada libre a la derecha de todo contenido activo en el Entramado
 * (Hilos, Portales, marcos de carpeta + padding visual `ENTRAMADO_FRAME_PAD_X`, R2-M3).
 * Garantiza 0 solapamiento al aplicar un Patrón aditivo.
 */
export function computeEntramadoFreeOrigin(
  weaves: WeaveSpace[],
  folders: WeaveFolder[],
  entramado: EntramadoState,
  gapX: number = 160,
  projects?: WeaveProject[]
): EntramadoPosition {
  const activeWeaves = weaves.filter((w) => !w.trashed);
  const activeIds = new Set(activeWeaves.map((w) => w.id));
  const activeFolderIds = new Set(folders.map((f) => f.id));
  const activeProjectIds = projects ? new Set(projects.map((p) => p.id)) : null;

  const defaults = computeDefaultEntramadoPositions(activeWeaves, folders);
  let maxRight = Number.NEGATIVE_INFINITY;

  for (const w of activeWeaves) {
    const pos = entramado.positions[w.id] ?? defaults[w.id];
    if (pos) {
      maxRight = Math.max(maxRight, pos.x + ENTRAMADO_NODE_W + ENTRAMADO_FRAME_PAD_X);
    }
  }

  for (const portal of entramado.portals ?? []) {
    if (!activeIds.has(portal.hiloId)) continue;
    maxRight = Math.max(maxRight, portal.x + portal.width + ENTRAMADO_FRAME_PAD_X);
  }

  for (const [folderId, frame] of Object.entries(entramado.folderFrames ?? {})) {
    const unfiledProjId = extractProjectIdFromUnfiledFrameKey(folderId);
    const isKnownUnfiled =
      folderId === ENTRAMADO_UNFILED_KEY ||
      (unfiledProjId !== null && (!activeProjectIds || activeProjectIds.has(unfiledProjId)));
    if (!isKnownUnfiled && !activeFolderIds.has(folderId)) continue;
    if (
      frame &&
      typeof frame.x === 'number' &&
      typeof frame.width === 'number' &&
      Number.isFinite(frame.x) &&
      Number.isFinite(frame.width)
    ) {
      maxRight = Math.max(maxRight, frame.x + frame.width);
    }
  }

  if (!Number.isFinite(maxRight)) {
    return { x: 80, y: 90 };
  }

  return {
    x: Math.round(maxRight + gapX + ENTRAMADO_FRAME_PAD_X),
    y: 90,
  };
}

import type {
  FlowchartArrowDir,
  LienzoObject,
  LienzoViewport,
  SwimlaneOrientation,
} from '../types/lienzo';

export const DEFAULT_MATRIX_2X2_TITLES = [
  'Alto impacto / Bajo esfuerzo',
  'Alto impacto / Alto esfuerzo',
  'Bajo impacto / Bajo esfuerzo',
  'Bajo impacto / Alto esfuerzo',
];

export function cycleFlowchartArrowDir(dir: FlowchartArrowDir = 'right'): FlowchartArrowDir {
  if (dir === 'right') return 'left';
  if (dir === 'left') return 'both';
  return 'right';
}

export function toggleFlowchartArrowAt(
  current: FlowchartArrowDir[] | undefined,
  stepCount: number,
  index: number
): FlowchartArrowDir[] {
  const arrowCount = Math.max(0, stepCount - 1);
  const next: FlowchartArrowDir[] = Array.from(
    { length: arrowCount },
    (_, i) => current?.[i] ?? 'right'
  );
  if (index >= 0 && index < arrowCount) {
    next[index] = cycleFlowchartArrowDir(next[index]);
  }
  return next;
}

export function getDefaultSwimlaneHeaderSize(orientation: SwimlaneOrientation): number {
  return orientation === 'vertical' ? 48 : 132;
}

export function clampSwimlaneHeaderSize(
  size: number,
  orientation: SwimlaneOrientation
): number {
  const rounded = Math.round(size);
  if (orientation === 'vertical') {
    return Math.max(36, Math.min(180, rounded));
  }
  return Math.max(64, Math.min(320, rounded));
}

export function getMatrixSize(obj: Pick<LienzoObject, 'matrixSize' | 'rows'>): 2 | 3 {
  if (obj.matrixSize === 2 || obj.matrixSize === 3) return obj.matrixSize;
  return (obj.rows?.[0]?.length ?? 4) > 4 ? 3 : 2;
}

export function buildMatrixResizePatch(
  obj: LienzoObject,
  nextSize: 2 | 3
): Partial<LienzoObject> {
  const existingTitles = obj.rows?.[0] ?? [...DEFAULT_MATRIX_2X2_TITLES];
  const existingBodies = obj.rows?.[1] ?? ['', '', '', ''];
  const needed = nextSize === 3 ? 9 : Math.max(4, existingTitles.length);

  const nextTitles = Array.from({ length: needed }, (_, i) => {
    const cur = existingTitles[i];
    if (cur !== undefined && cur !== '') return cur;
    if (i < DEFAULT_MATRIX_2X2_TITLES.length) return DEFAULT_MATRIX_2X2_TITLES[i];
    return `Cuadrante ${i + 1}`;
  });
  const nextBodies = Array.from({ length: needed }, (_, i) => existingBodies[i] ?? '');

  const patch: Partial<LienzoObject> = {
    matrixSize: nextSize,
    rows: [nextTitles, nextBodies],
  };

  if (nextSize === 3) {
    if (!obj.title || obj.title === 'Matriz 2×2') {
      patch.title = 'Matriz 3×3';
    }
    if (obj.width < 540) patch.width = 540;
    if (obj.height < 390) patch.height = 390;
  } else if (obj.title === 'Matriz 3×3') {
    patch.title = 'Matriz 2×2';
  }

  return patch;
}

export interface MinimapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MinimapLayout {
  worldMinX: number;
  worldMinY: number;
  worldWidth: number;
  worldHeight: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  viewportRect: MinimapRect;
  objectRects: { id: string; color?: string; rect: MinimapRect }[];
}

function getObjectWorldBounds(obj: LienzoObject): MinimapRect {
  if (obj.type === 'drawing' && obj.points && obj.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of obj.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(12, maxX - minX),
      height: Math.max(12, maxY - minY),
    };
  }
  return {
    x: obj.x,
    y: obj.y,
    width: Math.max(12, obj.width),
    height: Math.max(12, obj.height),
  };
}

export function computeMinimapLayout(
  objects: LienzoObject[],
  viewport: LienzoViewport,
  canvasSize: { width: number; height: number },
  boxSize: { width: number; height: number }
): MinimapLayout {
  const safeZoom = Math.max(0.1, viewport.zoom || 1);
  const viewWorld: MinimapRect = {
    x: -viewport.x / safeZoom,
    y: -viewport.y / safeZoom,
    width: Math.max(120, canvasSize.width) / safeZoom,
    height: Math.max(120, canvasSize.height) / safeZoom,
  };

  let minX = viewWorld.x;
  let minY = viewWorld.y;
  let maxX = viewWorld.x + viewWorld.width;
  let maxY = viewWorld.y + viewWorld.height;

  const objBounds = objects.map((obj) => ({
    id: obj.id,
    color: obj.color,
    bounds: getObjectWorldBounds(obj),
  }));

  for (const item of objBounds) {
    if (item.bounds.x < minX) minX = item.bounds.x;
    if (item.bounds.y < minY) minY = item.bounds.y;
    if (item.bounds.x + item.bounds.width > maxX) maxX = item.bounds.x + item.bounds.width;
    if (item.bounds.y + item.bounds.height > maxY) maxY = item.bounds.y + item.bounds.height;
  }

  const pad = 160;
  const worldMinX = minX - pad;
  const worldMinY = minY - pad;
  const worldWidth = Math.max(400, maxX - minX + pad * 2);
  const worldHeight = Math.max(260, maxY - minY + pad * 2);

  const innerPad = 5;
  const availW = Math.max(20, boxSize.width - innerPad * 2);
  const availH = Math.max(20, boxSize.height - innerPad * 2);
  const scale = Math.min(availW / worldWidth, availH / worldHeight);
  const offsetX = innerPad + (availW - worldWidth * scale) / 2;
  const offsetY = innerPad + (availH - worldHeight * scale) / 2;

  const project = (r: MinimapRect): MinimapRect => ({
    x: offsetX + (r.x - worldMinX) * scale,
    y: offsetY + (r.y - worldMinY) * scale,
    width: Math.max(3, r.width * scale),
    height: Math.max(3, r.height * scale),
  });

  return {
    worldMinX,
    worldMinY,
    worldWidth,
    worldHeight,
    scale,
    offsetX,
    offsetY,
    viewportRect: project(viewWorld),
    objectRects: objBounds.map((item) => ({
      id: item.id,
      color: item.color,
      rect: project(item.bounds),
    })),
  };
}

export function minimapPointToViewport(
  localX: number,
  localY: number,
  layout: MinimapLayout,
  viewport: LienzoViewport,
  canvasSize: { width: number; height: number }
): LienzoViewport {
  const worldX = layout.worldMinX + (localX - layout.offsetX) / layout.scale;
  const worldY = layout.worldMinY + (localY - layout.offsetY) / layout.scale;
  const zoom = viewport.zoom;
  return {
    x: Math.round(canvasSize.width / 2 - worldX * zoom),
    y: Math.round(canvasSize.height / 2 - worldY * zoom),
    zoom,
  };
}

import type {
  AnyConnectorStyle,
  ConnectorAnchor,
  ConnectorCurve,
  ConnectorEndCap,
  ConnectorStrokeStyle,
  LienzoConnectorKind,
} from '../../types/lienzo';

export const LABEL_T_MIN = 0.15;
export const LABEL_T_MAX = 0.85;
export const LABEL_T_DEFAULT = 0.5;

export function clampLabelT(t?: number): number {
  if (typeof t !== 'number' || !Number.isFinite(t)) return LABEL_T_DEFAULT;
  return Math.max(LABEL_T_MIN, Math.min(LABEL_T_MAX, t));
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResolvedConnectorStyle {
  kind: LienzoConnectorKind;
  anchor: ConnectorAnchor;
  curve: ConnectorCurve;
  strokeStyle: ConnectorStrokeStyle;
  strokeWidth: number;
  endCap: ConnectorEndCap;
  color: string;
  label?: string;
  labelT: number;
}

export interface ComputedConnectorPath {
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx: number;
  cy: number;
  labelX: number;
  labelY: number;
  dashArray?: string;
  resolved: ResolvedConnectorStyle;
}

export function resolveConnectorStyle(
  style: AnyConnectorStyle,
  defaults?: Partial<AnyConnectorStyle>
): ResolvedConnectorStyle {
  const kind: LienzoConnectorKind = style.kind ?? defaults?.kind ?? 'arrow';
  const anchor: ConnectorAnchor = style.anchor ?? defaults?.anchor ?? 'edge';
  const curve: ConnectorCurve = style.curve ?? defaults?.curve ?? 'curved';
  const strokeStyle: ConnectorStrokeStyle =
    style.strokeStyle ?? defaults?.strokeStyle ?? 'solid';
  const strokeWidth = style.strokeWidth ?? defaults?.strokeWidth ?? 2.2;
  const endCap: ConnectorEndCap =
    style.endCap ??
    (kind === 'branch' ? 'none' : defaults?.endCap ?? 'arrow');
  const color = style.color || defaults?.color || '#756357';
  const labelT = clampLabelT(style.labelT ?? defaults?.labelT);
  return {
    kind,
    anchor,
    curve,
    strokeStyle,
    strokeWidth,
    endCap,
    color,
    label: style.label,
    labelT,
  };
}

export function getStrokeDashArray(strokeStyle: ConnectorStrokeStyle): string | undefined {
  if (strokeStyle === 'solid') return undefined;
  if (strokeStyle === 'dotted') return '2 5';
  return '6 4';
}

function intersectRectBorder(
  centerX: number,
  centerY: number,
  halfW: number,
  halfH: number,
  dx: number,
  dy: number,
  padding = 6
): { x: number; y: number } {
  if (dx === 0 && dy === 0) return { x: centerX, y: centerY };
  const hw = Math.max(1, halfW + padding);
  const hh = Math.max(1, halfH + padding);
  const tx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
  const ty = dy !== 0 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty, 1);
  return {
    x: centerX + dx * t,
    y: centerY + dy * t,
  };
}

function getElbowSegments(geom: Pick<ComputedConnectorPath, 'x1' | 'y1' | 'x2' | 'y2' | 'mx'>) {
  const segs = [
    { ax: geom.x1, ay: geom.y1, bx: geom.mx, by: geom.y1 },
    { ax: geom.mx, ay: geom.y1, bx: geom.mx, by: geom.y2 },
    { ax: geom.mx, ay: geom.y2, bx: geom.x2, by: geom.y2 },
  ];
  const lengths = segs.map((s) => Math.hypot(s.bx - s.ax, s.by - s.ay));
  const totalLen = lengths[0] + lengths[1] + lengths[2];
  return { segs, lengths, totalLen };
}

/**
 * Evalúa las coordenadas `(x, y)` exactas sobre la trayectoria del conector para `t` en `[0.15, 0.85]`.
 */
export function evaluateConnectorPointAtT(
  geom: Pick<ComputedConnectorPath, 'x1' | 'y1' | 'x2' | 'y2' | 'mx' | 'cy' | 'resolved'>,
  rawT: number
): { x: number; y: number } {
  const t = clampLabelT(rawT);
  const { x1, y1, x2, y2, mx, cy } = geom;
  const curve = geom.resolved.curve;

  if (curve === 'straight') {
    return {
      x: x1 + (x2 - x1) * t,
      y: y1 + (y2 - y1) * t,
    };
  }

  if (curve === 'elbow') {
    const { segs, lengths, totalLen } = getElbowSegments(geom);
    if (totalLen < 1e-3) {
      return { x: mx, y: (y1 + y2) / 2 };
    }
    let targetDist = t * totalLen;
    for (let i = 0; i < segs.length; i += 1) {
      const len = lengths[i];
      if (targetDist <= len || i === segs.length - 1) {
        const localT = len > 1e-6 ? Math.max(0, Math.min(1, targetDist / len)) : 0;
        const s = segs[i];
        return {
          x: s.ax + (s.bx - s.ax) * localT,
          y: s.ay + (s.by - s.ay) * localT,
        };
      }
      targetDist -= len;
    }
    return { x: mx, y: (y1 + y2) / 2 };
  }

  // Bezier cuadrática: B(t) = (1-t)^2 P0 + 2(1-t)t C + t^2 P1
  const inv = 1 - t;
  return {
    x: inv * inv * x1 + 2 * inv * t * mx + t * t * x2,
    y: inv * inv * y1 + 2 * inv * t * cy + t * t * y2,
  };
}

/**
 * Proyecta un punto de mundo `(wx, wy)` sobre la trayectoria del conector devolviendo
 * el parámetro `t` más cercano acotado en `[0.15, 0.85]` (O5-A3.3: guarda contra longitud degenerada).
 */
export function projectPointOntoConnectorT(
  geom: Pick<ComputedConnectorPath, 'x1' | 'y1' | 'x2' | 'y2' | 'mx' | 'cy' | 'resolved'>,
  wx: number,
  wy: number
): number {
  const { x1, y1, x2, y2, mx, cy } = geom;
  const curve = geom.resolved.curve;

  if (curve === 'straight') {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return LABEL_T_DEFAULT;
    const t = ((wx - x1) * dx + (wy - y1) * dy) / lenSq;
    return clampLabelT(t);
  }

  if (curve === 'elbow') {
    const { segs, lengths, totalLen } = getElbowSegments(geom);
    if (totalLen < 1e-3) return LABEL_T_DEFAULT;

    let bestDistSq = Infinity;
    let bestArc = totalLen * LABEL_T_DEFAULT;
    let accLen = 0;

    for (let i = 0; i < segs.length; i += 1) {
      const s = segs[i];
      const len = lengths[i];
      const dx = s.bx - s.ax;
      const dy = s.by - s.ay;
      const lenSq = dx * dx + dy * dy;
      const localT =
        lenSq > 1e-6
          ? Math.max(0, Math.min(1, ((wx - s.ax) * dx + (wy - s.ay) * dy) / lenSq))
          : 0;
      const px = s.ax + dx * localT;
      const py = s.ay + dy * localT;
      const dSq = (wx - px) * (wx - px) + (wy - py) * (wy - py);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestArc = accLen + len * localT;
      }
      accLen += len;
    }

    return clampLabelT(bestArc / totalLen);
  }

  // Bezier cuadrática: guarda degenerada (extremos coincidentes) + 40 muestras + refinamiento local
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-3) return LABEL_T_DEFAULT;

  const evalDistSq = (t: number) => {
    const inv = 1 - t;
    const px = inv * inv * x1 + 2 * inv * t * mx + t * t * x2;
    const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    return (wx - px) * (wx - px) + (wy - py) * (wy - py);
  };

  const STEPS = 40;
  let bestT = LABEL_T_DEFAULT;
  let bestD = Infinity;
  const span = LABEL_T_MAX - LABEL_T_MIN;

  for (let i = 0; i <= STEPS; i += 1) {
    const t = LABEL_T_MIN + (span * i) / STEPS;
    const d = evalDistSq(t);
    if (d < bestD) {
      bestD = d;
      bestT = t;
    }
  }

  let step = span / STEPS;
  for (let iter = 0; iter < 8; iter += 1) {
    step *= 0.5;
    const left = Math.max(LABEL_T_MIN, bestT - step);
    const right = Math.min(LABEL_T_MAX, bestT + step);
    const dLeft = evalDistSq(left);
    const dRight = evalDistSq(right);
    if (dLeft < bestD) {
      bestD = dLeft;
      bestT = left;
    }
    if (dRight < bestD) {
      bestD = dRight;
      bestT = right;
    }
  }

  return clampLabelT(bestT);
}

/**
 * Calcula geometría exacta de un conector entre dos rectángulos 2D,
 * con paridad total respecto a los conectores de la vista Mapa.
 */
export function computeConnectorPath(
  from: Rect2D,
  to: Rect2D,
  style: AnyConnectorStyle,
  defaults?: Partial<AnyConnectorStyle>
): ComputedConnectorPath {
  const resolved = resolveConnectorStyle(style, defaults);
  const scx = from.x + from.width / 2;
  const scy = from.y + from.height / 2;
  const dcx = to.x + to.width / 2;
  const dcy = to.y + to.height / 2;

  const dx = dcx - scx;
  const dy = dcy - scy;

  let x1 = scx;
  let y1 = scy;
  let x2 = dcx;
  let y2 = dcy;

  if (resolved.anchor === 'edge') {
    const startPt = intersectRectBorder(scx, scy, from.width / 2, from.height / 2, dx, dy, 4);
    const endPt = intersectRectBorder(dcx, dcy, to.width / 2, to.height / 2, -dx, -dy, 8);
    x1 = startPt.x;
    y1 = startPt.y;
    x2 = endPt.x;
    y2 = endPt.y;
  } else {
    // Desde el centro del origen hasta el borde del destino (+8px) para que la punta sea siempre visible
    const endPt = intersectRectBorder(dcx, dcy, to.width / 2, to.height / 2, -dx, -dy, 8);
    x2 = endPt.x;
    y2 = endPt.y;
  }

  const mx = (x1 + x2) / 2;
  const cy = Math.min(y1, y2) - 28;
  let d: string;

  if (resolved.curve === 'straight') {
    d = `M ${x1} ${y1} L ${x2} ${y2}`;
  } else if (resolved.curve === 'elbow') {
    d = `M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`;
  } else {
    d = `M ${x1} ${y1} Q ${mx} ${cy} ${x2} ${y2}`;
  }

  const labelPt = evaluateConnectorPointAtT(
    { x1, y1, x2, y2, mx, cy, resolved },
    resolved.labelT
  );

  return {
    d,
    x1,
    y1,
    x2,
    y2,
    mx,
    cy,
    labelX: labelPt.x,
    labelY: labelPt.y,
    dashArray: getStrokeDashArray(resolved.strokeStyle),
    resolved,
  };
}

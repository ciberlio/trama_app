import type {
  AnyConnectorStyle,
  ConnectorAnchor,
  ConnectorCurve,
  ConnectorEndCap,
  ConnectorStrokeStyle,
  LienzoConnectorKind,
} from '../../types/lienzo';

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
}

export interface ComputedConnectorPath {
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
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
  return {
    kind,
    anchor,
    curve,
    strokeStyle,
    strokeWidth,
    endCap,
    color,
    label: style.label,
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
  let d: string;
  let labelX: number;
  let labelY: number;

  if (resolved.curve === 'straight') {
    d = `M ${x1} ${y1} L ${x2} ${y2}`;
    labelX = mx;
    labelY = (y1 + y2) / 2;
  } else if (resolved.curve === 'elbow') {
    d = `M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`;
    labelX = mx;
    labelY = (y1 + y2) / 2;
  } else {
    const cy = Math.min(y1, y2) - 28;
    d = `M ${x1} ${y1} Q ${mx} ${cy} ${x2} ${y2}`;
    // Punto medio exacto en t=0.5 de Bezier cuadrática
    labelX = (x1 + 2 * mx + x2) / 4;
    labelY = (y1 + 2 * cy + y2) / 4;
  }

  return {
    d,
    x1,
    y1,
    x2,
    y2,
    labelX,
    labelY,
    dashArray: getStrokeDashArray(resolved.strokeStyle),
    resolved,
  };
}

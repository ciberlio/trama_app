export interface BarScaleResult {
  maxPos: number;
  minNeg: number;
  span: number;
  baselineY: number;
  hasNegative: boolean;
}

export interface BarRectMetrics {
  y: number;
  height: number;
  isNegative: boolean;
  safeValue: number;
}

export function computeBarChartScale(
  values: number[],
  plotTop = 16,
  plotBottom = 132
): BarScaleResult {
  let maxPos = 0;
  let minNeg = 0;
  for (const raw of values) {
    const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
    if (v > maxPos) maxPos = v;
    if (v < minNeg) minNeg = v;
  }
  const hasNegative = minNeg < 0;
  const span = Math.max(1, maxPos - minNeg);
  const plotH = Math.max(1, plotBottom - plotTop);
  const baselineY = hasNegative ? plotTop + (maxPos / span) * plotH : plotBottom;
  return { maxPos, minNeg, span, baselineY, hasNegative };
}

export function computeBarRectMetrics(
  rawValue: number,
  scale: BarScaleResult,
  plotTop = 16,
  plotBottom = 132
): BarRectMetrics {
  const safeValue = typeof rawValue === 'number' && Number.isFinite(rawValue) ? rawValue : 0;
  const plotH = Math.max(1, plotBottom - plotTop);
  const height = (Math.abs(safeValue) / scale.span) * plotH;
  if (safeValue < 0) {
    return { y: scale.baselineY, height, isNegative: true, safeValue };
  }
  return { y: scale.baselineY - height, height, isNegative: false, safeValue };
}

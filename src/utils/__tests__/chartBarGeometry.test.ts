import { describe, expect, it } from 'vitest';
import { computeBarChartScale, computeBarRectMetrics } from '../chartBarGeometry';

describe('chartBarGeometry (B-3)', () => {
  it('solo positivos: mantiene baselineY en 132 y coordenadas idénticas a v1.1.0', () => {
    const scale = computeBarChartScale([10, 50, 25]);
    expect(scale.hasNegative).toBe(false);
    expect(scale.baselineY).toBe(132);
    expect(scale.span).toBe(50);

    const maxBar = computeBarRectMetrics(50, scale);
    expect(maxBar.isNegative).toBe(false);
    expect(maxBar.y).toBeCloseTo(16, 6);
    expect(maxBar.height).toBeCloseTo(116, 6);

    const zeroBar = computeBarRectMetrics(0, scale);
    expect(zeroBar.isNegative).toBe(false);
    expect(zeroBar.y).toBeCloseTo(132, 6);
    expect(zeroBar.height).toBe(0);
  });

  it('mixtos (positivos y negativos): ubica eje cero proporcional y nunca invade debajo de 132', () => {
    const scale = computeBarChartScale([60, -40, 0]);
    expect(scale.hasNegative).toBe(true);
    expect(scale.span).toBe(100);
    expect(scale.baselineY).toBeCloseTo(16 + 0.6 * 116, 6);

    const posBar = computeBarRectMetrics(60, scale);
    expect(posBar.isNegative).toBe(false);
    expect(posBar.y + posBar.height).toBeCloseTo(scale.baselineY, 6);
    expect(posBar.y).toBeCloseTo(16, 6);

    const negBar = computeBarRectMetrics(-40, scale);
    expect(negBar.isNegative).toBe(true);
    expect(negBar.y).toBeCloseTo(scale.baselineY, 6);
    expect(negBar.height).toBeGreaterThan(0);
    expect(negBar.y + negBar.height).toBeLessThanOrEqual(132 + 1e-6);
  });

  it('solo negativos: ubica eje cero arriba (baselineY = 16) y proyecta hacia abajo hasta 132', () => {
    const scale = computeBarChartScale([-10, -50]);
    expect(scale.hasNegative).toBe(true);
    expect(scale.baselineY).toBe(16);
    expect(scale.span).toBe(50);

    const minBar = computeBarRectMetrics(-50, scale);
    expect(minBar.isNegative).toBe(true);
    expect(minBar.y).toBeCloseTo(16, 6);
    expect(minBar.height).toBeCloseTo(116, 6);
  });

  it('valores no finitos (NaN, Infinity): sanitizados a 0 sin propagar NaN', () => {
    const scale = computeBarChartScale([Number.NaN, Number.POSITIVE_INFINITY, -20]);
    expect(Number.isFinite(scale.baselineY)).toBe(true);
    expect(scale.hasNegative).toBe(true);
    expect(scale.span).toBe(20);

    const nanBar = computeBarRectMetrics(Number.NaN, scale);
    expect(nanBar.safeValue).toBe(0);
    expect(nanBar.height).toBe(0);
    expect(Number.isFinite(nanBar.y)).toBe(true);
  });
});

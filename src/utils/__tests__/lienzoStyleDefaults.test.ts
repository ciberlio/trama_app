import { describe, expect, it } from 'vitest';
import {
  blendHexWithSurface,
  computeWidgetTintColors,
  resolveDefaultObjectBorder,
  resolveDefaultObjectFillColor,
} from '../lienzoStyleDefaults';

describe('lienzoStyleDefaults (Ola 5 — O5-A / O5-M1 / O5-M2)', () => {
  it('resuelve bordes semánticos por capa (Hilo vivo naranja 3px, hilo-ref 2px, Nudos turquesa 3px, libre neutro)', () => {
    expect(resolveDefaultObjectBorder({ type: 'hilo-view' }, false)).toEqual({
      color: '#ee7c2b',
      width: 3,
    });
    expect(resolveDefaultObjectBorder({ type: 'hilo-card' }, false)).toEqual({
      color: '#ee7c2b',
      width: 3,
    });
    expect(resolveDefaultObjectBorder({ type: 'hilo-ref' }, false)).toEqual({
      color: '#ee7c2b',
      width: 2,
    });
    expect(resolveDefaultObjectBorder({ type: 'nudo-table' }, false)).toEqual({
      color: '#2a9d8f',
      width: 3,
    });
    expect(resolveDefaultObjectBorder({ type: 'nudo-rollup' }, false)).toEqual({
      color: '#2a9d8f',
      width: 3,
    });
    expect(resolveDefaultObjectBorder({ type: 'nudo-alerts' }, false)).toEqual({
      color: '#2a9d8f',
      width: 3,
    });
    expect(resolveDefaultObjectBorder({ type: 'frame' }, false)).toEqual({
      color: '#2a9d8f',
      width: 2,
    });
    expect(resolveDefaultObjectBorder({ type: 'table' }, false)).toEqual({});
    expect(resolveDefaultObjectBorder({ type: 'sticky' }, false)).toEqual({});
  });

  it('O5-M1: ajusta borde de gráficos según origen real sin quedar trabado en turquesa sin Nudos entrantes', () => {
    // Manual puro → neutro
    expect(resolveDefaultObjectBorder({ type: 'chart' }, false)).toEqual({});
    expect(
      resolveDefaultObjectBorder({ type: 'chart', chartBinding: { mode: 'manual' } }, false)
    ).toEqual({});

    // Vinculado a 1 Hilo → naranja 3 px
    expect(
      resolveDefaultObjectBorder({ type: 'chart', chartBinding: { mode: 'by-status' } }, false)
    ).toEqual({ color: '#ee7c2b', width: 3 });

    // Con Nudos entrantes → turquesa 3 px (prevalece sobre chartBinding)
    expect(
      resolveDefaultObjectBorder({ type: 'chart', chartBinding: { mode: 'by-status' } }, true)
    ).toEqual({ color: '#2a9d8f', width: 3 });
  });

  it('calcula tintes opacos legibles para widgets ignorando colores neutros base', () => {
    expect(computeWidgetTintColors(undefined)).toEqual({});
    expect(computeWidgetTintColors('#fffaf2')).toEqual({});
    expect(computeWidgetTintColors('#FFFFFF')).toEqual({});

    const tint = computeWidgetTintColors('#2a9d8f');
    expect(tint.headBg).toBe(blendHexWithSurface('#2a9d8f', '#fffaf2', 0.22));
    expect(tint.headBorder).toBe(blendHexWithSurface('#2a9d8f', '#fffaf2', 0.35));
    expect(tint.surfaceBg).toBe(blendHexWithSurface('#2a9d8f', '#fffaf2', 0.06));
    expect(tint.headBg).toMatch(/^#[0-9a-f]{6}$/);
    expect(tint.surfaceBg).toMatch(/^#[0-9a-f]{6}$/);
    expect(tint.headBg).not.toBe(tint.surfaceBg);
  });

  it('devuelve el color de relleno base correcto por tipo (O5-M2)', () => {
    expect(resolveDefaultObjectFillColor({ type: 'sticky' })).toBe('#f6d57a');
    expect(resolveDefaultObjectFillColor({ type: 'shape' })).toBe('#f4e8d0');
    expect(resolveDefaultObjectFillColor({ type: 'drawing' })).toBe('#ee7c2b');
    expect(resolveDefaultObjectFillColor({ type: 'hilo-view' })).toBe('#fffaf2');
  });
});

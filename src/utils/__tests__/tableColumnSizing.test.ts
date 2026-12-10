import { describe, expect, it } from 'vitest';
import { formatEsArNumber } from '../numberFormat';
import {
  computeAutoColumnWidthPx,
  computeTableColumnLayout,
} from '../tableColumnSizing';

describe('tableColumnSizing (Ola 5b — O5b-2 / O5b-A2 / O5b-M2)', () => {
  it('asigna anchos compactos a columnas cortas como Plazo (días) y Moneda', () => {
    const plazoW = computeAutoColumnWidthPx({
      header: 'Plazo (días)',
      kind: 'number',
      sampleValues: ['15', '30', '45'],
    });
    expect(plazoW).toBeGreaterThanOrEqual(62);
    expect(plazoW).toBeLessThan(100);

    const monedaW = computeAutoColumnWidthPx({
      header: 'Moneda',
      kind: 'select',
      sampleValues: ['$ARS', 'USD'],
    });
    expect(monedaW).toBeGreaterThanOrEqual(68);
    expect(monedaW).toBeLessThan(85);
  });

  it('O5b-M2.1: escala columnas numéricas considerando puntos de miles en formato es-AR', () => {
    const formattedSamples = [2400000, 14500000, 6800000].map((n) => formatEsArNumber(n));
    const presW = computeAutoColumnWidthPx({
      header: 'Presupuesto',
      kind: 'number',
      sampleValues: formattedSamples,
    });
    expect(presW).toBeGreaterThanOrEqual(92);
    expect(presW).toBeLessThanOrEqual(126);
  });

  it('O5b-A2: calcula totalWidthPx exacto igual a titleWidthPx + suma de columnas fijas', () => {
    const layout = computeTableColumnLayout([
      {
        key: '__title__',
        header: 'Tarjeta',
        kind: 'title',
        sampleValues: ['Estructura HºAº columnas, vigas y losas'],
        isTitle: true,
      },
      {
        key: 'plazo',
        header: 'Plazo (días)',
        kind: 'number',
        sampleValues: ['15', '30'],
      },
      {
        key: 'moneda',
        header: 'Moneda',
        kind: 'select',
        sampleValues: ['$ARS', 'USD'],
      },
      {
        key: '__status__',
        header: 'Estado',
        kind: 'status',
        sampleValues: ['En progreso'],
      },
    ]);

    expect(layout.titleWidthPx).toBeGreaterThanOrEqual(132);
    expect(layout.titleWidthPx).toBeLessThanOrEqual(240);
    expect(layout.totalWidthPx).toBe(
      layout.titleWidthPx +
        layout.widthsByKey.plazo +
        layout.widthsByKey.moneda +
        layout.widthsByKey.__status__
    );
  });
});

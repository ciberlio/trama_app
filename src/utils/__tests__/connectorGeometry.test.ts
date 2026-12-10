import { describe, expect, it } from 'vitest';
import {
  clampLabelT,
  computeConnectorPath,
  evaluateConnectorPointAtT,
  getStrokeDashArray,
  LABEL_T_DEFAULT,
  LABEL_T_MAX,
  LABEL_T_MIN,
  projectPointOntoConnectorT,
  resolveConnectorStyle,
} from '../../components/connectors/connectorGeometry';
import { applyLienzoCommand, invertLienzoCommand } from '../../data/workspaceOps';
import { createEmptyLienzoState, type LienzoCommand } from '../../types/lienzo';

describe('connectorGeometry & patchConnector (Etapa 5d)', () => {
  const fromRect = { x: 0, y: 0, width: 100, height: 60 };
  const toRect = { x: 300, y: 100, width: 100, height: 60 };

  it('calcula anclajes center vs edge y trazos straight, curved y elbow', () => {
    const straight = computeConnectorPath(fromRect, toRect, {
      anchor: 'center',
      curve: 'straight',
      strokeStyle: 'solid',
    });
    expect(straight.x1).toBe(50);
    expect(straight.y1).toBe(30);
    // El destino siempre se recorta al borde para que la punta sea visible
    expect(straight.x2).toBeLessThan(300);
    expect(straight.d.startsWith('M ')).toBe(true);
    expect(straight.d).toContain(' L ');
    expect(straight.dashArray).toBeUndefined();

    const edgeCurved = computeConnectorPath(fromRect, toRect, {
      anchor: 'edge',
      curve: 'curved',
      strokeStyle: 'dashed',
    });
    expect(edgeCurved.x1).toBeGreaterThan(100);
    expect(edgeCurved.d).toContain(' Q ');
    expect(edgeCurved.dashArray).toBe('6 4');

    const elbow = computeConnectorPath(fromRect, toRect, {
      anchor: 'edge',
      curve: 'elbow',
      strokeStyle: 'dotted',
    });
    expect(elbow.d.split(' L ').length).toBe(4);
    expect(elbow.dashArray).toBe('2 5');
  });

  it('resuelve defaults de Rama (sin punta) vs Flecha y dashArrays', () => {
    expect(resolveConnectorStyle({ kind: 'branch' }).endCap).toBe('none');
    expect(resolveConnectorStyle({ kind: 'arrow' }).endCap).toBe('arrow');
    expect(resolveConnectorStyle({ kind: 'branch', endCap: 'diamond' }).endCap).toBe('diamond');
    expect(getStrokeDashArray('solid')).toBeUndefined();
    expect(getStrokeDashArray('dashed')).toBe('6 4');
    expect(getStrokeDashArray('dotted')).toBe('2 5');
  });

  it('aplica e invierte exactamente patchConnector (Undo H1)', () => {
    const base = {
      ...createEmptyLienzoState(),
      connectors: [
        {
          id: 'conn-1',
          fromId: 'o1',
          toId: 'o2',
          label: 'Original',
          curve: 'curved' as const,
          strokeWidth: 2,
        },
      ],
    };

    const cmd: LienzoCommand = {
      type: 'patchConnector',
      id: 'conn-1',
      before: { label: 'Original', curve: 'curved', strokeWidth: 2, endCap: undefined },
      after: { label: 'Depende de', curve: 'elbow', strokeWidth: 4, endCap: 'diamond' },
    };

    const applied = applyLienzoCommand(base, cmd);
    expect(applied.connectors[0].label).toBe('Depende de');
    expect(applied.connectors[0].curve).toBe('elbow');
    expect(applied.connectors[0].strokeWidth).toBe(4);
    expect(applied.connectors[0].endCap).toBe('diamond');

    const undone = applyLienzoCommand(applied, invertLienzoCommand(cmd));
    expect(undone.connectors[0].label).toBe('Original');
    expect(undone.connectors[0].curve).toBe('curved');
    expect(undone.connectors[0].strokeWidth).toBe(2);
    expect(undone.connectors[0].endCap).toBeUndefined();
  });

  it('O5-C: acota labelT, evalúa y proyecta puntos sobre straight, curved y elbow (con guarda degenerada)', () => {
    expect(clampLabelT(undefined)).toBe(LABEL_T_DEFAULT);
    expect(clampLabelT(Number.NaN)).toBe(LABEL_T_DEFAULT);
    expect(clampLabelT(0.02)).toBe(LABEL_T_MIN);
    expect(clampLabelT(0.99)).toBe(LABEL_T_MAX);
    expect(clampLabelT(0.32)).toBe(0.32);

    for (const curve of ['straight', 'curved', 'elbow'] as const) {
      const geom = computeConnectorPath(fromRect, toRect, {
        anchor: 'edge',
        curve,
        labelT: 0.28,
      });
      const pt = evaluateConnectorPointAtT(geom, 0.28);
      expect(geom.labelX).toBeCloseTo(pt.x, 4);
      expect(geom.labelY).toBeCloseTo(pt.y, 4);

      const projected = projectPointOntoConnectorT(geom, pt.x, pt.y);
      expect(Math.abs(projected - 0.28)).toBeLessThan(0.02);

      const ptHigh = evaluateConnectorPointAtT(geom, 0.78);
      const projectedHigh = projectPointOntoConnectorT(geom, ptHigh.x, ptHigh.y);
      expect(Math.abs(projectedHigh - 0.78)).toBeLessThan(0.02);
    }

    // O5-A3.3: bloques superpuestos (longitud degenerada) no producen NaN
    const sameRect = { x: 100, y: 100, width: 100, height: 60 };
    for (const curve of ['straight', 'curved', 'elbow'] as const) {
      const deg = computeConnectorPath(sameRect, sameRect, { anchor: 'center', curve });
      const tProj = projectPointOntoConnectorT(deg, 150, 130);
      expect(Number.isFinite(tProj)).toBe(true);
      expect(tProj).toBe(LABEL_T_DEFAULT);
    }
  });
});

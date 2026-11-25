import { describe, expect, it } from 'vitest';
import { applyLienzoCommand, invertLienzoCommand } from '../../data/workspaceOps';
import { createEmptyLienzoState, type LienzoCommand, type LienzoObject } from '../../types/lienzo';
import {
  buildMatrixResizePatch,
  clampSwimlaneHeaderSize,
  computeMinimapLayout,
  cycleFlowchartArrowDir,
  getMatrixSize,
  minimapPointToViewport,
  toggleFlowchartArrowAt,
} from '../lienzoEnhancements';

const mkObj = (overrides: Partial<LienzoObject> = {}): LienzoObject => ({
  id: 'obj-1',
  type: 'matrix',
  x: 100,
  y: 80,
  width: 440,
  height: 300,
  title: 'Matriz 2×2',
  rows: [
    ['A', 'B', 'C', 'D'],
    ['n1', 'n2', 'n3', 'n4'],
  ],
  ...overrides,
});

describe('lienzoEnhancements (Etapa 5b)', () => {
  it('cicla flechas de diagrama de flujo entre 3 estados: right -> left -> both -> right', () => {
    expect(cycleFlowchartArrowDir('right')).toBe('left');
    expect(cycleFlowchartArrowDir('left')).toBe('both');
    expect(cycleFlowchartArrowDir('both')).toBe('right');

    const step1 = toggleFlowchartArrowAt(undefined, 4, 1);
    expect(step1).toEqual(['right', 'left', 'right']);

    const step2 = toggleFlowchartArrowAt(step1, 4, 1);
    expect(step2).toEqual(['right', 'both', 'right']);

    const step3 = toggleFlowchartArrowAt(step2, 4, 1);
    expect(step3).toEqual(['right', 'right', 'right']);
  });

  it('expande Matriz 2×2 a 3×3 y vuelve a 2×2 sin perder textos', () => {
    const m2 = mkObj();
    expect(getMatrixSize(m2)).toBe(2);

    const to3Patch = buildMatrixResizePatch(m2, 3);
    const m3: LienzoObject = { ...m2, ...to3Patch };
    expect(getMatrixSize(m3)).toBe(3);
    expect(m3.title).toBe('Matriz 3×3');
    expect(m3.rows?.[0]).toHaveLength(9);
    expect(m3.rows?.[0].slice(0, 4)).toEqual(['A', 'B', 'C', 'D']);
    expect(m3.rows?.[1].slice(0, 4)).toEqual(['n1', 'n2', 'n3', 'n4']);

    m3.rows![0][8] = 'Celda 9';
    m3.rows![1][8] = 'Dato clave 9';

    const back2Patch = buildMatrixResizePatch(m3, 2);
    const m2Again: LienzoObject = { ...m3, ...back2Patch };
    expect(getMatrixSize(m2Again)).toBe(2);
    expect(m2Again.title).toBe('Matriz 2×2');
    // No destructivo: el contenido de la celda 9 sigue preservado
    expect(m2Again.rows?.[0][8]).toBe('Celda 9');
    expect(m2Again.rows?.[1][8]).toBe('Dato clave 9');
  });

  it('respeta límites de tamaño de cabecera de carriles y Undo inverso H1', () => {
    expect(clampSwimlaneHeaderSize(20, 'horizontal')).toBe(64);
    expect(clampSwimlaneHeaderSize(450, 'horizontal')).toBe(320);
    expect(clampSwimlaneHeaderSize(10, 'vertical')).toBe(36);
    expect(clampSwimlaneHeaderSize(300, 'vertical')).toBe(180);

    const base = {
      ...createEmptyLienzoState(),
      objects: [
        mkObj({
          id: 'sw-1',
          type: 'swimlanes',
          swimlaneOrientation: 'horizontal',
          swimlaneHeaderSize: 132,
        }),
      ],
    };

    const cmd: LienzoCommand = {
      type: 'patchObject',
      id: 'sw-1',
      before: { swimlaneOrientation: 'horizontal', swimlaneHeaderSize: 132 },
      after: { swimlaneOrientation: 'vertical', swimlaneHeaderSize: 56 },
    };

    const applied = applyLienzoCommand(base, cmd);
    expect(applied.objects[0].swimlaneOrientation).toBe('vertical');
    expect(applied.objects[0].swimlaneHeaderSize).toBe(56);

    const undone = applyLienzoCommand(applied, invertLienzoCommand(cmd));
    expect(undone.objects[0].swimlaneOrientation).toBe('horizontal');
    expect(undone.objects[0].swimlaneHeaderSize).toBe(132);
  });

  it('proyecta el minimapa reflejando zoom y navega correctamente a coordenadas del mundo', () => {
    const objs = [mkObj({ id: 'o1', x: 0, y: 0, width: 400, height: 300 })];
    const canvasSize = { width: 1000, height: 600 };
    const boxSize = { width: 180, height: 78 };

    const layoutZoom1 = computeMinimapLayout(
      objs,
      { x: 0, y: 0, zoom: 1 },
      canvasSize,
      boxSize
    );
    const layoutZoom2 = computeMinimapLayout(
      objs,
      { x: 0, y: 0, zoom: 2 },
      canvasSize,
      boxSize
    );

    // Con mayor zoom el área visible del mundo es menor en proporción
    expect(layoutZoom2.viewportRect.width / layoutZoom2.objectRects[0].rect.width).toBeLessThan(
      layoutZoom1.viewportRect.width / layoutZoom1.objectRects[0].rect.width
    );

    // Clic en el centro del rectángulo de o1 centra el viewport sobre (200, 150)
    const o1Rect = layoutZoom1.objectRects[0].rect;
    const targetVp = minimapPointToViewport(
      o1Rect.x + o1Rect.width / 2,
      o1Rect.y + o1Rect.height / 2,
      layoutZoom1,
      { x: 0, y: 0, zoom: 1 },
      canvasSize
    );
    expect(targetVp.x).toBe(Math.round(canvasSize.width / 2 - 200));
    expect(targetVp.y).toBe(Math.round(canvasSize.height / 2 - 150));
    expect(targetVp.zoom).toBe(1);
  });
});

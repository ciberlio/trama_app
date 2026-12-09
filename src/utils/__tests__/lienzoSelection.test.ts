import { describe, expect, it } from 'vitest';
import { applyLienzoCommand, invertLienzoCommand } from '../../data/workspaceOps';
import { createEmptyLienzoState, type LienzoConnector, type LienzoObject } from '../../types/lienzo';
import {
  buildAlignObjectsCommand,
  buildBatchPatchCommand,
  buildDeleteGroupCommand,
  buildDistributeObjectsCommand,
  buildDuplicateGroupCommand,
  collectMovableGroupIds,
  getObjectBounds,
  selectObjectsInMarquee,
} from '../lienzoSelection';

function makeObj(partial: Partial<LienzoObject> & { id: string; type?: LienzoObject['type'] }): LienzoObject {
  return {
    type: 'sticky',
    x: 0,
    y: 0,
    width: 100,
    height: 80,
    ...partial,
  };
}

describe('lienzoSelection (Ola 3 — Marquee, Geometría y Comandos H1 en Lote)', () => {
  it('O3-A1: calcula bounds mundiales exactos para trazos drawing desplazados (obj.x + points)', () => {
    const stroke = makeObj({
      id: 'd1',
      type: 'drawing',
      x: 150,
      y: 200,
      width: 1,
      height: 1,
      points: [
        { x: 10, y: 20 },
        { x: 90, y: 65 },
      ],
    });
    expect(getObjectBounds(stroke)).toEqual({
      x: 160,
      y: 220,
      width: 80,
      height: 45,
    });
  });

  it('D3.2: marquee captura normales por intersección parcial, contenedores solo al 100%, ignora bloqueados y respeta drawing desplazados', () => {
    const normal = makeObj({ id: 's1', x: 50, y: 50, width: 100, height: 80 });
    const locked = makeObj({ id: 's2', x: 60, y: 60, width: 80, height: 60, locked: true });
    const framePartial = makeObj({ id: 'f1', type: 'frame', x: 0, y: 0, width: 500, height: 400 });
    const frameFull = makeObj({ id: 'f2', type: 'frame', x: 100, y: 100, width: 120, height: 100 });
    const drawingMoved = makeObj({
      id: 'd1',
      type: 'drawing',
      x: 180,
      y: 120,
      width: 1,
      height: 1,
      points: [
        { x: 10, y: 10 },
        { x: 40, y: 40 },
      ],
    });

    const objects = [normal, locked, framePartial, frameFull, drawingMoved];
    // Rectángulo invertido (x2 < x1, y2 < y1) que toca normal/drawingMoved, envuelve frameFull, pero NO envuelve framePartial
    const picked = selectObjectsInMarquee(objects, {
      x1: 240,
      y1: 220,
      x2: 90,
      y2: 90,
    });

    expect(picked).toEqual(['s1', 'f2', 'd1']);
  });

  it('O3-M1.3: collectMovableGroupIds deduplica marco + hijos contenidos y excluye hijos bloqueados (cero doble desplazamiento)', () => {
    const frame = makeObj({ id: 'f1', type: 'frame', x: 0, y: 0, width: 400, height: 300 });
    const childA = makeObj({ id: 'c1', x: 40, y: 50, width: 80, height: 60 });
    const childLocked = makeObj({ id: 'c2', x: 160, y: 50, width: 80, height: 60, locked: true });
    const childDrawing = makeObj({
      id: 'd1',
      type: 'drawing',
      x: 20,
      y: 20,
      width: 1,
      height: 1,
      points: [
        { x: 100, y: 100 },
        { x: 150, y: 140 },
      ],
    });
    const outside = makeObj({ id: 'o1', x: 600, y: 600, width: 80, height: 60 });

    // Aunque c1 y f1 estén ambos seleccionados, c1 aparece una sola vez
    const movableIds = collectMovableGroupIds(['f1', 'c1'], [frame, childA, childLocked, childDrawing, outside]);
    expect(movableIds.sort()).toEqual(['c1', 'd1', 'f1']);
  });

  it('alinea objetos (incluido drawing) en los 6 ejes y soporta Undo/Redo exacto H1 con label', () => {
    const a = makeObj({ id: 'a', x: 20, y: 10, width: 100, height: 40 });
    const b = makeObj({ id: 'b', x: 200, y: 120, width: 60, height: 80 });
    const d = makeObj({
      id: 'd',
      type: 'drawing',
      x: 50,
      y: 30,
      width: 1,
      height: 1,
      points: [
        { x: 10, y: 10 },
        { x: 50, y: 30 },
      ],
    });
    const state0 = { ...createEmptyLienzoState(), objects: [a, b, d] };

    const cmdRight = buildAlignObjectsCommand([a, b, d], 'right', 'Alinear 3 objetos');
    expect(cmdRight).not.toBeNull();
    expect(cmdRight?.type).toBe('batch');
    if (cmdRight?.type === 'batch') expect(cmdRight.label).toBe('Alinear 3 objetos');

    const state1 = applyLienzoCommand(state0, cmdRight!);
    // Borde derecho del grupo era b: 200 + 60 = 260
    const boundsAfter = state1.objects.map((o) => getObjectBounds(o));
    for (const bnd of boundsAfter) {
      expect(bnd.x + bnd.width).toBe(260);
    }
    // Los points del drawing no fueron mutados
    expect(state1.objects.find((o) => o.id === 'd')?.points).toEqual(d.points);

    // Inversión exacta restaura el estado original
    const inv = invertLienzoCommand(cmdRight!);
    const stateReverted = applyLienzoCommand(state1, inv);
    expect(stateReverted.objects).toEqual(state0.objects);
  });

  it('distribuye 3+ objetos horizontal y verticalmente con inversión exacta H1', () => {
    const a = makeObj({ id: 'a', x: 0, y: 0, width: 40, height: 40 });
    const b = makeObj({ id: 'b', x: 50, y: 20, width: 40, height: 40 });
    const c = makeObj({ id: 'c', x: 200, y: 200, width: 40, height: 40 });
    const state0 = { ...createEmptyLienzoState(), objects: [a, b, c] };

    const cmdH = buildDistributeObjectsCommand([a, b, c], 'horizontal', 'Distribuir H');
    expect(cmdH).not.toBeNull();
    const stateH = applyLienzoCommand(state0, cmdH!);
    // Span = 240, sumSizes = 120, gap = 60 -> a.x=0, b.x=100, c.x=200
    expect(stateH.objects.find((o) => o.id === 'b')?.x).toBe(100);
    expect(applyLienzoCommand(stateH, invertLienzoCommand(cmdH!)).objects).toEqual(state0.objects);

    const cmdV = buildDistributeObjectsCommand([a, b, c], 'vertical', 'Distribuir V');
    expect(cmdV).not.toBeNull();
    const stateV = applyLienzoCommand(state0, cmdV!);
    expect(stateV.objects.find((o) => o.id === 'b')?.y).toBe(100);
    expect(applyLienzoCommand(stateV, invertLienzoCommand(cmdV!)).objects).toEqual(state0.objects);
  });

  it('O3-A1 + D3.3: duplica grupo preservando conectores/Nudos internos remapeados y sin doble offset en drawing', () => {
    const o1 = makeObj({ id: 'o1', type: 'hilo-view', x: 100, y: 100, width: 200, height: 150 });
    const o2 = makeObj({ id: 'o2', type: 'nudo-rollup', x: 400, y: 100, width: 200, height: 150 });
    const o3 = makeObj({
      id: 'd1',
      type: 'drawing',
      x: 50,
      y: 60,
      width: 1,
      height: 1,
      points: [
        { x: 10, y: 15 },
        { x: 40, y: 45 },
      ],
    });
    const external = makeObj({ id: 'ext', x: 700, y: 100, width: 100, height: 80 });
    const internalNudo: LienzoConnector = {
      id: 'c-int',
      fromId: 'o1',
      toId: 'o2',
      kind: 'nudo',
      nudo: { mode: 'data', filters: [] },
    };
    const externalConn: LienzoConnector = {
      id: 'c-ext',
      fromId: 'o2',
      toId: 'ext',
      kind: 'arrow',
    };

    const state0 = {
      ...createEmptyLienzoState(),
      objects: [o1, o2, o3, external],
      connectors: [internalNudo, externalConn],
    };

    const dup = buildDuplicateGroupCommand(
      ['o1', 'o2', 'd1'],
      state0.objects,
      state0.connectors,
      28,
      'Duplicar 3 objetos'
    );
    expect(dup).not.toBeNull();
    expect(dup!.internalConnectorCount).toBe(1);

    const state1 = applyLienzoCommand(state0, dup!.command);
    expect(state1.objects).toHaveLength(7);
    expect(state1.connectors).toHaveLength(3);

    const newConn = state1.connectors.find((c) => c.id !== 'c-int' && c.id !== 'c-ext');
    expect(newConn).toBeDefined();
    expect(newConn?.kind).toBe('nudo');
    expect(dup!.newSelectedIds).toContain(newConn!.fromId);
    expect(dup!.newSelectedIds).toContain(newConn!.toId);

    // Drawing duplicado solo sumó +28 a x/y y preservó points exactos
    const dupDrawing = state1.objects.find((o) => o.type === 'drawing' && o.id !== 'd1');
    expect(dupDrawing?.x).toBe(78);
    expect(dupDrawing?.y).toBe(88);
    expect(dupDrawing?.points).toEqual(o3.points);

    // Undo restaura exactamente state0
    const reverted = applyLienzoCommand(state1, invertLienzoCommand(dup!.command));
    expect(reverted.objects).toEqual(state0.objects);
    expect(reverted.connectors).toEqual(state0.connectors);
  });

  it('elimina grupo no bloqueado junto con conectores incidentes y comentarios anclados en un batch inversible', () => {
    const o1 = makeObj({ id: 'o1', x: 10, y: 10 });
    const o2 = makeObj({ id: 'o2', x: 200, y: 10 });
    const oLocked = makeObj({ id: 'o3', x: 400, y: 10, locked: true });
    const c1: LienzoConnector = { id: 'c1', fromId: 'o1', toId: 'o2', kind: 'arrow' };
    const c2: LienzoConnector = { id: 'c2', fromId: 'o2', toId: 'o3', kind: 'arrow' };
    const state0 = {
      ...createEmptyLienzoState(),
      objects: [o1, o2, oLocked],
      connectors: [c1, c2],
      comments: [
        {
          id: 'cm1',
          x: 20,
          y: 20,
          text: 'Nota en o1',
          createdAt: 1,
          anchor: { kind: 'object' as const, targetId: 'o1' },
        },
        {
          id: 'cm2',
          x: 410,
          y: 20,
          text: 'Nota en o3 bloqueado',
          createdAt: 2,
          anchor: { kind: 'object' as const, targetId: 'o3' },
        },
      ],
    };

    const del = buildDeleteGroupCommand(['o1', 'o2', 'o3'], state0, 'Eliminar 2 objetos');
    expect(del).not.toBeNull();
    expect(del!.removedIds).toEqual(['o1', 'o2']);

    const state1 = applyLienzoCommand(state0, del!.command);
    expect(state1.objects.map((o) => o.id)).toEqual(['o3']);
    expect(state1.connectors).toHaveLength(0);
    expect(state1.comments.map((c) => c.id)).toEqual(['cm2']);

    // Undo restaura objetos, conectores y comentarios
    const reverted = applyLienzoCommand(state1, invertLienzoCommand(del!.command));
    expect(reverted.objects).toHaveLength(3);
    expect(reverted.connectors).toHaveLength(2);
    expect(reverted.comments).toHaveLength(2);
  });

  it('buildBatchPatchCommand soporta color (solo no bloqueados) y desbloqueo (includeLocked)', () => {
    const o1 = makeObj({ id: 'o1', color: '#fff', locked: false });
    const o2 = makeObj({ id: 'o2', color: '#fff', locked: true });
    const state0 = { ...createEmptyLienzoState(), objects: [o1, o2] };

    const colorCmd = buildBatchPatchCommand([o1, o2], { color: '#ee7c2b' });
    const stateColor = applyLienzoCommand(state0, colorCmd!);
    expect(stateColor.objects[0].color).toBe('#ee7c2b');
    expect(stateColor.objects[1].color).toBe('#fff');

    const unlockCmd = buildBatchPatchCommand([o1, o2], { locked: false }, { includeLocked: true });
    const stateUnlocked = applyLienzoCommand(state0, unlockCmd!);
    expect(stateUnlocked.objects.every((o) => !o.locked)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import type { PocketItem, WeaveCardNode } from '../../data/store';
import type { LienzoObject } from '../../types/lienzo';
import {
  canInsertPocketItemInVistas,
  createPocketItemFromCard,
  createPocketItemFromLienzoObject,
  materializePocketItemForLienzo,
  materializePocketItemForVistas,
} from '../pocketOps';

function makeSampleCard(): WeaveCardNode {
  return {
    id: 'n-orig',
    title: 'Definir arquitectura',
    notes: 'Revisar contratos de estado',
    x: 100,
    y: 120,
    width: 260,
    color: '#f4e8d0',
    status: 'In Progress',
    priority: 'High',
    startDate: '2026-11-21',
    dueDate: '2026-11-25',
    label: 'sistema',
    tags: ['core', 'v1'],
    kind: 'card',
    properties: [{ id: 'p-1', name: 'Owner', type: 'text', value: 'Ana' }],
    checklist: [{ id: 'chk-1', text: 'Validar', done: true }],
  };
}

describe('pocketOps (Matriz N16)', () => {
  it('saves and materializes full-fidelity cards with fresh IDs in Vistas', () => {
    const orig = makeSampleCard();
    const saved: PocketItem = {
      id: 'pk-1',
      ...createPocketItemFromCard(orig, 'hilo-1', 'Hilo Demo', 1000),
    };

    expect(canInsertPocketItemInVistas(saved)).toBe(true);
    const inserted = materializePocketItemForVistas(saved, [orig], 2000);
    expect(inserted).not.toBeNull();
    expect(inserted!.id).not.toBe(orig.id);
    expect(inserted!.title).toBe(orig.title);
    expect(inserted!.status).toBe('In Progress');
    expect(inserted!.priority).toBe('High');
    expect(inserted!.label).toBe('sistema');
    expect(inserted!.properties?.[0].id).not.toBe('p-1');
    expect(inserted!.checklist?.[0].id).not.toBe('chk-1');
  });

  it('enforces N16 compatibility in Vistas: allows text Lienzo blocks, blocks non-text blocks', () => {
    const sticky: LienzoObject = {
      id: 'obj-st',
      type: 'sticky',
      x: 10,
      y: 20,
      width: 200,
      height: 150,
      text: 'Idea rápida\nSegundo renglón',
    };
    const chart: LienzoObject = {
      id: 'obj-ch',
      type: 'chart',
      x: 10,
      y: 20,
      width: 380,
      height: 240,
      title: 'Ventas',
      chartKind: 'bar',
      chartData: [{ label: 'T1', value: 42 }],
    };

    const stickyPocket: PocketItem = {
      id: 'pk-st',
      ...createPocketItemFromLienzoObject(sticky, 'hilo-1', 'Hilo Demo'),
    };
    const chartPocket: PocketItem = {
      id: 'pk-ch',
      ...createPocketItemFromLienzoObject(chart, 'hilo-1', 'Hilo Demo'),
    };

    expect(canInsertPocketItemInVistas(stickyPocket)).toBe(true);
    expect(canInsertPocketItemInVistas(chartPocket)).toBe(false);

    const convertedCard = materializePocketItemForVistas(stickyPocket, []);
    expect(convertedCard).not.toBeNull();
    expect(convertedCard!.title).toBe('Idea rápida');
    expect(convertedCard!.notes).toBe('Segundo renglón');

    expect(materializePocketItemForVistas(chartPocket, [])).toBeNull();
  });

  it('materializes Lienzo drops centered on viewport: remapped free-object vs live-card', () => {
    const chart: LienzoObject = {
      id: 'obj-ch',
      type: 'chart',
      x: 10,
      y: 20,
      width: 400,
      height: 240,
      title: 'KPIs',
      chartKind: 'donut',
      chartData: [{ label: 'A', value: 10 }],
    };
    const chartPocket: PocketItem = {
      id: 'pk-ch',
      ...createPocketItemFromLienzoObject(chart, 'hilo-1', 'Hilo Demo'),
    };

    const freeDrop = materializePocketItemForLienzo(chartPocket, { x: 600, y: 400 }, 'hilo-2', []);
    expect(freeDrop.kind).toBe('free-object');
    if (freeDrop.kind === 'free-object') {
      expect(freeDrop.object.id).not.toBe('obj-ch');
      expect(freeDrop.object.x).toBe(400); // 600 - 400/2
      expect(freeDrop.object.y).toBe(280); // 400 - 240/2
      expect(freeDrop.object.chartKind).toBe('donut');
    }

    const cardPocket: PocketItem = {
      id: 'pk-card',
      ...createPocketItemFromCard(makeSampleCard(), 'hilo-1', 'Hilo Demo'),
    };
    const liveDrop = materializePocketItemForLienzo(cardPocket, { x: 500, y: 300 }, 'hilo-2', []);
    expect(liveDrop.kind).toBe('live-card');
    if (liveDrop.kind === 'live-card') {
      expect(liveDrop.card.id).not.toBe('n-orig');
      expect(liveDrop.object.type).toBe('hilo-card');
      expect(liveDrop.object.targetCardId).toBe(liveDrop.card.id);
      expect(liveDrop.object.sourceHiloId).toBe('hilo-2');
      expect(liveDrop.object.x).toBe(360); // 500 - 280/2
    }
  });
});

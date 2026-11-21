import { describe, expect, it } from 'vitest';
import type { CardLabelDef, WeaveCardNode } from '../../data/store';
import type { LienzoObject } from '../../types/lienzo';
import {
  buildCardFromLienzoObject,
  computeBoundChartData,
  computeCardCentroid,
} from '../chartBinding';

function makeCard(overrides: Partial<WeaveCardNode> & { id: string }): WeaveCardNode {
  return {
    title: 'Tarjeta',
    notes: '',
    x: 100,
    y: 100,
    width: 240,
    color: '#f4e8d0',
    status: 'Backlog',
    priority: 'Medium',
    startDate: '2026-11-21',
    dueDate: '2026-11-28',
    tags: [],
    kind: 'card',
    ...overrides,
  };
}

describe('chartBinding', () => {
  const sampleNodes: WeaveCardNode[] = [
    makeCard({ id: 'n1', status: 'Backlog', priority: 'High', label: 'sistema', originBlockId: 'blk-1' }),
    makeCard({ id: 'n2', status: 'In Progress', priority: 'High', label: 'sistema', originBlockId: 'blk-1' }),
    makeCard({ id: 'n3', status: 'Done', priority: 'Low', label: 'idea', originBlockId: 'blk-2' }),
    makeCard({ id: 'n4', status: 'Done', priority: 'Medium', label: '' }),
    makeCard({ id: 'w1', kind: 'widget', status: 'Done', priority: 'High', label: 'sistema' }),
  ];

  const labels: CardLabelDef[] = [
    { id: 'sistema', name: 'Sistema', color: '#8b5cf6' },
    { id: 'idea', name: 'Idea', color: '#eab308' },
  ];

  it('returns null in manual mode or when binding is omitted', () => {
    expect(computeBoundChartData(sampleNodes)).toBeNull();
    expect(computeBoundChartData(sampleNodes, { mode: 'manual' })).toBeNull();
  });

  it('aggregates operational cards by status ignoring floating widgets', () => {
    const data = computeBoundChartData(sampleNodes, { mode: 'by-status' });
    expect(data).toEqual([
      { label: 'Pendiente', value: 1 },
      { label: 'En progreso', value: 1 },
      { label: 'Completado', value: 2 },
    ]);
  });

  it('aggregates operational cards by priority and supports originBlockId filter', () => {
    const all = computeBoundChartData(sampleNodes, { mode: 'by-priority' });
    expect(all).toEqual([
      { label: 'Alta', value: 2 },
      { label: 'Media', value: 1 },
      { label: 'Baja', value: 1 },
    ]);

    const filtered = computeBoundChartData(sampleNodes, {
      mode: 'by-priority',
      originBlockId: 'blk-1',
    });
    expect(filtered).toEqual([
      { label: 'Alta', value: 2 },
      { label: 'Media', value: 0 },
      { label: 'Baja', value: 0 },
    ]);
  });

  it('aggregates by label resolving display names from cardLabels', () => {
    const data = computeBoundChartData(sampleNodes, { mode: 'by-label' }, labels);
    expect(data).toEqual([
      { label: 'Sistema', value: 2 },
      { label: 'Idea', value: 1 },
      { label: 'Sin etiqueta', value: 1 },
    ]);
  });

  it('computes centroid and builds promoted card cleanly from free Lienzo objects', () => {
    const centroid = computeCardCentroid([
      makeCard({ id: 'a', x: 100, y: 200 }),
      makeCard({ id: 'b', x: 300, y: 400 }),
    ]);
    expect(centroid.x).toBeGreaterThan(200);
    expect(centroid.y).toBeGreaterThan(300);

    const sticky: LienzoObject = {
      id: 'st-1',
      type: 'sticky',
      x: 50,
      y: 50,
      width: 200,
      height: 150,
      text: 'Revisar arquitectura\nDetalle de integración en línea 2',
    };
    const card = buildCardFromLienzoObject(sticky, sampleNodes, 1700000000000);
    expect(card.title).toBe('Revisar arquitectura');
    expect(card.notes).toBe('Detalle de integración en línea 2');
    expect(card.status).toBe('Backlog');
    expect(card.priority).toBe('Medium');
    expect(card.tags).toContain('lienzo');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LienzoConnector, LienzoObject } from '../../types/lienzo';
import { newId, remapIds } from '../ids';

describe('ids & remapIds', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('generates unique prefixed UUID v4 identifiers', () => {
    const seen = new Set<string>();
    const uuidPattern = /^obj-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    for (let i = 0; i < 200; i++) {
      const id = newId('obj');
      expect(id).toMatch(uuidPattern);
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  });

  it('falls back to crypto.getRandomValues when crypto.randomUUID is unavailable', () => {
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', {
      getRandomValues: (arr: Uint8Array) => originalCrypto.getRandomValues(arr),
    });

    const id = newId('wv');
    expect(id).toMatch(/^wv-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('remaps object IDs, connectors, and all nested entity IDs without mutating input', () => {
    const sourceObjects: LienzoObject[] = [
      {
        id: 'kanban-1',
        type: 'kanban',
        x: 100,
        y: 120,
        width: 480,
        height: 320,
        kanbanColumns: [
          {
            id: 'col-1',
            title: 'Pendiente',
            cards: [
              { id: 'c-1', text: 'Tarea A', tag: 'core' },
              { id: 'c-2', text: 'Tarea B' },
            ],
          },
        ],
      },
      {
        id: 'proc-1',
        type: 'process',
        x: 640,
        y: 120,
        width: 420,
        height: 260,
        processNodes: [
          { id: 'pn-1', label: 'Inicio', shape: 'start', x: 20, y: 40 },
          { id: 'pn-2', label: 'Fin', shape: 'end', x: 220, y: 40 },
        ],
        processEdges: [
          { id: 'pe-1', fromId: 'pn-1', toId: 'pn-2', label: 'ok' },
        ],
      },
      {
        id: 'plan-1',
        type: 'gantt',
        x: 100,
        y: 500,
        width: 480,
        height: 240,
        ganttTasks: [{ id: 'gt-1', name: 'Fase 1', start: 0, duration: 3 }],
        hubRecords: [{ id: 'hr-1', name: 'Reg', status: 'Done', owner: 'Ana', priority: 'High' }],
        calendarEvents: [{ id: 'ce-1', date: '2026-11-21', title: 'Entrega' }],
      },
    ];

    const sourceConnectors: LienzoConnector[] = [
      { id: 'conn-1', fromId: 'kanban-1', toId: 'proc-1', label: 'flujo' },
    ];

    const first = remapIds(sourceObjects, sourceConnectors);
    const second = remapIds(sourceObjects, sourceConnectors);

    // Original objects remain intact
    expect(sourceObjects[0].id).toBe('kanban-1');
    expect(sourceObjects[0].kanbanColumns?.[0].id).toBe('col-1');
    expect(sourceObjects[1].processNodes?.[0].id).toBe('pn-1');

    // Remapped connectors point to remapped objects
    expect(first.connectors[0].id).not.toBe('conn-1');
    expect(first.connectors[0].fromId).toBe(first.idMap['kanban-1']);
    expect(first.connectors[0].toId).toBe(first.idMap['proc-1']);
    expect(first.objects[0].id).toBe(first.idMap['kanban-1']);

    // Nested process edges point to remapped process nodes
    const remappedProc = first.objects[1];
    expect(remappedProc.processNodes?.[0].id).not.toBe('pn-1');
    expect(remappedProc.processEdges?.[0].id).not.toBe('pe-1');
    expect(remappedProc.processEdges?.[0].fromId).toBe(remappedProc.processNodes?.[0].id);
    expect(remappedProc.processEdges?.[0].toId).toBe(remappedProc.processNodes?.[1].id);

    // Nested Kanban, Gantt, Hub, Calendar IDs remapped
    expect(first.objects[0].kanbanColumns?.[0].id).not.toBe('col-1');
    expect(first.objects[0].kanbanColumns?.[0].cards[0].id).not.toBe('c-1');
    expect(first.objects[2].ganttTasks?.[0].id).not.toBe('gt-1');
    expect(first.objects[2].hubRecords?.[0].id).not.toBe('hr-1');
    expect(first.objects[2].calendarEvents?.[0].id).not.toBe('ce-1');

    // Inserting same template twice yields zero ID collisions
    const idsFirst = new Set([
      ...first.objects.map((o) => o.id),
      ...first.connectors.map((c) => c.id),
      first.objects[0].kanbanColumns![0].id,
      first.objects[0].kanbanColumns![0].cards[0].id,
    ]);
    const idsSecond = [
      ...second.objects.map((o) => o.id),
      ...second.connectors.map((c) => c.id),
      second.objects[0].kanbanColumns![0].id,
      second.objects[0].kanbanColumns![0].cards[0].id,
    ];
    for (const id of idsSecond) {
      expect(idsFirst.has(id)).toBe(false);
    }
  });
});

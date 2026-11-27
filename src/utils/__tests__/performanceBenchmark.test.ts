// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorageAdapter, WORKSPACE_STORAGE_KEY } from '../../data/storageAdapter';
import {
  createInitialWorkspaceState,
  migrateWorkspace,
  type NodePriority,
  type NodeStatus,
  type WeaveCardNode,
  type WeaveSpace,
  type WorkspaceState,
} from '../../data/store';
import { applyLienzoCommandOp, updateCardOp } from '../../data/workspaceOps';
import { createEmptyLienzoState, type LienzoObject } from '../../types/lienzo';

const QUOTA_LIMIT_BYTES = 5 * 1024 * 1024; // ~5 MB típico de localStorage
const STATUSES: NodeStatus[] = ['Backlog', 'In Progress', 'Done'];
const PRIORITIES: NodePriority[] = ['Low', 'Medium', 'High'];

export function generateStressWorkspace(
  hiloCount = 50,
  cardsPerHilo = 40,
  objectsPerHilo = 10
): WorkspaceState {
  const base = createInitialWorkspaceState();
  const now = 1764200000000;

  const folders = Array.from({ length: 5 }, (_, idx) => ({
    id: `fld-stress-${idx}`,
    name: `Carpeta de carga ${idx + 1}`,
    color: ['#ee7c2b', '#2a9d8f', '#3b7a9e', '#8a5a8b', '#5d9b6f'][idx % 5],
  }));

  const weaves: WeaveSpace[] = [];
  for (let h = 0; h < hiloCount; h += 1) {
    const hiloId = `wv-stress-${h}`;
    const nodes: WeaveCardNode[] = [];
    for (let c = 0; c < cardsPerHilo; c += 1) {
      nodes.push({
        id: `n-${h}-${c}`,
        title: `Tarjeta ${c + 1} del Hilo ${h + 1}`,
        notes: `Descripción operativa breve para prueba de volumen en el bloque ${h + 1}-${c + 1}.`,
        x: (c % 8) * 280,
        y: Math.floor(c / 8) * 180,
        width: 240,
        color: '#f4e8d0',
        status: STATUSES[c % STATUSES.length],
        priority: PRIORITIES[c % PRIORITIES.length],
        startDate: '2026-11-01',
        dueDate: '2026-12-15',
        tags: [`grupo-${c % 4}`],
        kind: 'card',
        createdAt: now - c * 1000,
        updatedAt: now,
      });
    }

    const edges = Array.from({ length: Math.min(10, cardsPerHilo - 1) }, (_, eIdx) => ({
      id: `e-${h}-${eIdx}`,
      source: `n-${h}-${eIdx}`,
      target: `n-${h}-${eIdx + 1}`,
    }));

    const objects: LienzoObject[] = [];
    for (let o = 0; o < objectsPerHilo; o += 1) {
      objects.push({
        id: `obj-${h}-${o}`,
        type: o % 3 === 0 ? 'sticky' : o % 3 === 1 ? 'text' : 'shape',
        x: (o % 5) * 260,
        y: Math.floor(o / 5) * 200,
        width: 220,
        height: 140,
        color: '#f4e8d0',
        title: `Bloque ${o + 1}`,
        text: `Contenido del objeto ${o + 1} en Hilo ${h + 1}.`,
      });
    }

    const connectors = Array.from({ length: Math.min(4, objectsPerHilo - 1) }, (_, cIdx) => ({
      id: `conn-${h}-${cIdx}`,
      fromId: `obj-${h}-${cIdx}`,
      toId: `obj-${h}-${cIdx + 1}`,
      color: '#2a9d8f',
      strokeStyle: 'solid' as const,
      endHead: 'arrow' as const,
      routing: 'curved' as const,
    }));

    weaves.push({
      id: hiloId,
      title: `Hilo de carga ${h + 1}`,
      description: `Espacio sintético #${h + 1} para benchmark de volumen v1.0.0`,
      folderId: folders[h % folders.length].id,
      starred: h % 10 === 0,
      trashed: false,
      updatedAt: now - h * 60000,
      lastView: 'mindmap',
      lastMode: 'vistas',
      nodes,
      edges,
      strokes: [],
      comments: [
        {
          id: `cmt-h-${h}`,
          text: `Nota de revisión en Hilo ${h + 1}`,
          createdAt: now,
          resolved: false,
          x: 120,
          y: 120,
          anchor: { kind: 'card', targetId: `n-${h}-0`, offsetX: 10, offsetY: 10 },
          replies: [],
        },
      ],
      lienzo: {
        ...createEmptyLienzoState(),
        objects,
        connectors,
      },
    });
  }

  return {
    ...base,
    folders,
    weaves,
    entramado: {
      ...base.entramado,
      positions: Object.fromEntries(
        weaves.map((w, idx) => [w.id, { x: (idx % 10) * 300, y: Math.floor(idx / 10) * 220 }])
      ),
      connections: weaves.slice(0, 20).map((w, idx) => ({
        id: `ec-${idx}`,
        fromHiloId: w.id,
        toHiloId: weaves[idx + 1].id,
        color: '#ee7c2b',
        strokeStyle: 'solid' as const,
        endHead: 'arrow' as const,
        routing: 'curved' as const,
      })),
      portals: [],
      comments: [],
    },
  };
}

const isBenchEnabled =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.BENCH === '1';

describe('storage quota resilience (M6)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maneja QuotaExceededError sin lanzar excepción ni corromper el respaldo previo', () => {
    const previous = JSON.stringify(createInitialWorkspaceState());
    localStorage.setItem(WORKSPACE_STORAGE_KEY, previous);

    const onQuotaExceeded = vi.fn();
    const adapter = createStorageAdapter({
      storageKey: WORKSPACE_STORAGE_KEY,
      onQuotaExceeded,
    });

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    });

    adapter.saveDebounced(() => '{"payload":"demasiado-grande"}');
    const flushed = adapter.flush();

    expect(flushed).toBe(false);
    expect(onQuotaExceeded).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe(previous);
  });
});

describe.skipIf(!isBenchEnabled)('performanceBenchmark — 50 Hilos / 2.000 tarjetas / 500 objetos (M6 / M12)', () => {
  it('mide tamaño serializado (% de 5 MB) y tiempos de operaciones sin asserts frágiles de ms', () => {
    const stressState = generateStressWorkspace(50, 40, 10);
    const totalCards = stressState.weaves.reduce((acc, w) => acc + w.nodes.length, 0);
    const totalObjects = stressState.weaves.reduce(
      (acc, w) => acc + (w.lienzo?.objects.length ?? 0),
      0
    );

    expect(stressState.weaves).toHaveLength(50);
    expect(totalCards).toBe(2000);
    expect(totalObjects).toBe(500);

    const t0 = performance.now();
    const serialized = JSON.stringify(stressState);
    const stringifyMs = performance.now() - t0;

    const bytes = new Blob([serialized]).size;
    const pctOf5Mb = (bytes / QUOTA_LIMIT_BYTES) * 100;

    const t1 = performance.now();
    const parsed: unknown = JSON.parse(serialized);
    const migrated = migrateWorkspace(parsed);
    const migrateMs = performance.now() - t1;

    const t2 = performance.now();
    const afterCardUpdate = updateCardOp(migrated, 'wv-stress-25', 'n-25-20', {
      title: 'Título editado en benchmark',
    });
    const updateCardMs = performance.now() - t2;

    const t3 = performance.now();
    const afterLienzoCmd = applyLienzoCommandOp(afterCardUpdate, 'wv-stress-25', {
      type: 'patchObject',
      id: 'obj-25-5',
      before: { x: 0, y: 200 },
      after: { x: 40, y: 240 },
    });
    const lienzoCmdMs = performance.now() - t3;

    // Reporte legible al correr con `$env:BENCH='1'; npm.cmd run test`
    console.info(
      `[TRAMA BENCH] 50 Hilos · 2.000 tarjetas · 500 objetos | Tamaño: ${(bytes / 1024).toFixed(1)} KB (${pctOf5Mb.toFixed(1)}% de 5 MB) | stringify: ${stringifyMs.toFixed(1)} ms | parse+migrate: ${migrateMs.toFixed(1)} ms | updateCardOp: ${updateCardMs.toFixed(2)} ms | applyLienzoCommandOp: ${lienzoCmdMs.toFixed(2)} ms`
    );

    // Techo holgado de tamaño (sin asserts rígidos de milisegundos)
    expect(pctOf5Mb).toBeLessThan(85);
    expect(afterLienzoCmd.weaves[25].nodes[20].title).toBe('Título editado en benchmark');
    expect(afterLienzoCmd.weaves[25].lienzo?.objects[5].x).toBe(40);
  });
});

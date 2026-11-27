import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStorageAdapter } from '../../data/storageAdapter';
import {
  collectReferencedMediaUris,
  createInitialWorkspaceState,
  CURRENT_SCHEMA_VERSION,
  migrateWorkspace,
  type WeaveCardNode,
  type WorkspaceState,
} from '../../data/store';
import {
  addCardsOp,
  applyLienzoCommandOp,
  deleteFolderOp,
  deleteHiloPermanentlyOp,
  duplicateHiloOp,
  invertLienzoCommand,
  removeCardsOp,
  setCardLabelsOp,
  setDeckPanelsOp,
  setHiddenViewsOp,
  setHiloUiPrefsOp,
  updateCardOp,
  updateEntramadoOp,
  updateHiloCommentsOp,
} from '../../data/workspaceOps';
import type { LienzoCommand, LienzoObject } from '../../types/lienzo';

function makeSticky(id: string, x: number, y: number, text = 'Nota'): LienzoObject {
  return { id, type: 'sticky', x, y, width: 200, height: 150, text, color: '#f4e8d0' };
}

function makeCard(id: string, title = 'Tarjeta'): WeaveCardNode {
  return {
    id,
    title,
    notes: '',
    x: 100,
    y: 100,
    color: '#f4e8d0',
    status: 'Backlog',
    priority: 'Medium',
    startDate: '2026-11-21',
    dueDate: '2026-11-25',
    tags: [],
    kind: 'card',
  };
}

describe('workspaceOps — tarjetas y concurrencia granular', () => {
  it('updates, adds, and removes cards cleanly including dangling edges', () => {
    const base = createInitialWorkspaceState(1000);
    const hiloId = base.weaves[0].id;
    const cardA = makeCard('card-a', 'Inicial');
    const cardB = makeCard('card-b', 'Segunda');

    let state = addCardsOp(base, hiloId, [cardA, cardB], 2000);
    // Dedup check
    state = addCardsOp(state, hiloId, [cardA], 2500);
    expect(state.weaves[0].nodes.filter((n) => n.id === 'card-a')).toHaveLength(1);

    // Sequential updates to different cards do not overwrite each other
    state = updateCardOp(state, hiloId, 'card-a', { title: 'Editada A', status: 'In Progress' }, 3000);
    state = updateCardOp(
      state,
      hiloId,
      'card-b',
      (prev) => ({ ...prev, status: 'Done', priority: 'High' }),
      3100
    );

    const hilo = state.weaves[0];
    expect(hilo.nodes.find((n) => n.id === 'card-a')?.title).toBe('Editada A');
    expect(hilo.nodes.find((n) => n.id === 'card-b')?.status).toBe('Done');
    expect(hilo.updatedAt).toBe(3100);

    // Remove root card also cleans up edges referencing it
    const rootEdgesBefore = hilo.edges.filter((e) => e.source === 'n-root' || e.target === 'n-root').length;
    expect(rootEdgesBefore).toBeGreaterThan(0);

    state = removeCardsOp(state, hiloId, ['n-root'], 4000);
    expect(state.weaves[0].nodes.some((n) => n.id === 'n-root')).toBe(false);
    expect(state.weaves[0].edges.some((e) => e.source === 'n-root' || e.target === 'n-root')).toBe(false);
  });
});

describe('workspaceOps — Undo por operaciones inversas (H1) con escrituras externas intercaladas', () => {
  it('undoes addObjects without wiping an externally inserted object (e.g. Bolsillo)', () => {
    const base = createInitialWorkspaceState(1000);
    const hiloId = base.weaves[0].id;
    const objA = makeSticky('obj-a', 50, 60, 'Creado en Lienzo');
    const externalB = makeSticky('obj-ext', 300, 300, 'Desde Bolsillo');

    const cmdAddA: LienzoCommand = { type: 'addObjects', objects: [objA] };
    let state = applyLienzoCommandOp(base, hiloId, cmdAddA, 2000);

    // Interleaved external write from Bolsillo
    state = applyLienzoCommandOp(state, hiloId, { type: 'addObjects', objects: [externalB] }, 2100);
    expect(state.weaves[0].lienzo?.objects.map((o) => o.id)).toEqual(['obj-a', 'obj-ext']);

    // Undo cmdAddA via inverse command
    state = applyLienzoCommandOp(state, hiloId, invertLienzoCommand(cmdAddA), 2200);
    expect(state.weaves[0].lienzo?.objects.map((o) => o.id)).toEqual(['obj-ext']);
  });

  it('undoes moveObjects and patchObject accurately while preserving interleaved external writes', () => {
    const base = createInitialWorkspaceState(1000);
    const hiloId = base.weaves[0].id;
    const objA = makeSticky('obj-a', 100, 200, 'Original');
    let state = applyLienzoCommandOp(base, hiloId, { type: 'addObjects', objects: [objA] }, 1500);

    const moveCmd: LienzoCommand = { type: 'moveObjects', ids: ['obj-a'], dx: 45, dy: -25 };
    state = applyLienzoCommandOp(state, hiloId, moveCmd, 2000);

    const patchCmd: LienzoCommand = {
      type: 'patchObject',
      id: 'obj-a',
      before: { text: 'Original' },
      after: { text: 'Editado' },
    };
    state = applyLienzoCommandOp(state, hiloId, patchCmd, 2100);

    // External write adds objB while user has pending undo stack
    const externalB = makeSticky('obj-b', 500, 500, 'Externo');
    state = applyLienzoCommandOp(state, hiloId, { type: 'addObjects', objects: [externalB] }, 2200);

    // Undo patch, then undo move
    state = applyLienzoCommandOp(state, hiloId, invertLienzoCommand(patchCmd), 2300);
    state = applyLienzoCommandOp(state, hiloId, invertLienzoCommand(moveCmd), 2400);

    const finalObjA = state.weaves[0].lienzo?.objects.find((o) => o.id === 'obj-a');
    const finalObjB = state.weaves[0].lienzo?.objects.find((o) => o.id === 'obj-b');
    expect(finalObjA).toMatchObject({ x: 100, y: 200, text: 'Original' });
    expect(finalObjB).toMatchObject({ x: 500, y: 500, text: 'Externo' });
  });

  it('undoes batch removal of object + connector cleanly despite external writes', () => {
    const base = createInitialWorkspaceState(1000);
    const hiloId = base.weaves[0].id;
    const obj1 = makeSticky('o1', 10, 10);
    const obj2 = makeSticky('o2', 250, 10);
    const conn = { id: 'c1', fromId: 'o1', toId: 'o2', label: 'link' };

    let state = applyLienzoCommandOp(
      base,
      hiloId,
      {
        type: 'batch',
        commands: [
          { type: 'addObjects', objects: [obj1, obj2] },
          { type: 'addConnector', connector: conn },
        ],
      },
      1500
    );

    const deleteBatch: LienzoCommand = {
      type: 'batch',
      commands: [
        { type: 'removeConnector', connector: conn },
        { type: 'removeObjects', objects: [obj2] },
      ],
    };
    state = applyLienzoCommandOp(state, hiloId, deleteBatch, 2000);
    expect(state.weaves[0].lienzo?.objects.map((o) => o.id)).toEqual(['o1']);
    expect(state.weaves[0].lienzo?.connectors).toHaveLength(0);

    // Interleaved external object
    state = applyLienzoCommandOp(
      state,
      hiloId,
      { type: 'addObjects', objects: [makeSticky('o3', 400, 400)] },
      2100
    );

    // Undo deleteBatch restores o2 and conn while preserving o3
    state = applyLienzoCommandOp(state, hiloId, invertLienzoCommand(deleteBatch), 2200);
    expect(state.weaves[0].lienzo?.objects.map((o) => o.id).sort()).toEqual(['o1', 'o2', 'o3']);
    expect(state.weaves[0].lienzo?.connectors).toEqual([conn]);
  });

  it('reorders objects and undoes cleanly via reorderObject inverse', () => {
    const base = createInitialWorkspaceState(1000);
    const hiloId = base.weaves[0].id;
    let state = applyLienzoCommandOp(
      base,
      hiloId,
      { type: 'addObjects', objects: [makeSticky('a', 0, 0), makeSticky('b', 10, 0), makeSticky('c', 20, 0)] },
      1100
    );
    const cmd: LienzoCommand = { type: 'reorderObject', id: 'a', fromIndex: 0, toIndex: 2 };
    state = applyLienzoCommandOp(state, hiloId, cmd, 1200);
    expect(state.weaves[0].lienzo?.objects.map((o) => o.id)).toEqual(['b', 'c', 'a']);

    state = applyLienzoCommandOp(state, hiloId, invertLienzoCommand(cmd), 1300);
    expect(state.weaves[0].lienzo?.objects.map((o) => o.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('workspaceOps — preferencias UI sin updatedAt e integridad referencial', () => {
  it('updates UI prefs (lastView, lastMode, lienzoViewport) without touching updatedAt', () => {
    const base = createInitialWorkspaceState(1000);
    const hiloId = base.weaves[0].id;
    const originalUpdatedAt = base.weaves[0].updatedAt;

    const next = setHiloUiPrefsOp(base, hiloId, {
      lastView: 'kanban',
      lastMode: 'lienzo',
      lienzoViewport: { x: -120, y: 80, zoom: 1.25 },
    });

    expect(next.weaves[0].lastView).toBe('kanban');
    expect(next.weaves[0].lastMode).toBe('lienzo');
    expect(next.weaves[0].lienzo?.viewport).toEqual({ x: -120, y: 80, zoom: 1.25 });
    expect(next.weaves[0].updatedAt).toBe(originalUpdatedAt);
  });

  it('duplicates a Hilo remapping nodes, edges, lienzo objects, connectors, and live references', () => {
    const base = createInitialWorkspaceState(1000);
    const srcId = base.weaves[0].id;
    const firstCardId = base.weaves[0].nodes[0].id;

    const enriched = applyLienzoCommandOp(
      base,
      srcId,
      {
        type: 'batch',
        commands: [
          {
            type: 'addObjects',
            objects: [
              {
                id: 'live-card-1',
                type: 'hilo-card',
                x: 40,
                y: 40,
                width: 240,
                height: 140,
                targetCardId: firstCardId,
                sourceHiloId: srcId,
              },
              {
                id: 'live-view-1',
                type: 'hilo-view',
                viewKind: 'kanban',
                x: 340,
                y: 40,
                width: 420,
                height: 300,
                sourceHiloId: srcId,
              },
            ],
          },
          {
            type: 'addConnector',
            connector: { id: 'lc-1', fromId: 'live-card-1', toId: 'live-view-1' },
          },
        ],
      },
      2000
    );

    const { state: afterDup, duplicated } = duplicateHiloOp(enriched, srcId, 3000);
    expect(duplicated).not.toBeNull();
    expect(afterDup.weaves).toHaveLength(enriched.weaves.length + 1);
    expect(duplicated!.id).not.toBe(srcId);
    expect(duplicated!.title).toContain('(Copia)');

    // Zero shared node IDs
    const srcNodeIds = new Set(enriched.weaves[0].nodes.map((n) => n.id));
    for (const node of duplicated!.nodes) {
      expect(srcNodeIds.has(node.id)).toBe(false);
    }

    // Live references updated to new card & new Hilo
    const dupCardObj = duplicated!.lienzo!.objects.find((o) => o.type === 'hilo-card')!;
    const dupViewObj = duplicated!.lienzo!.objects.find((o) => o.type === 'hilo-view')!;
    expect(dupCardObj.id).not.toBe('live-card-1');
    expect(dupCardObj.targetCardId).toBe(duplicated!.nodes[0].id);
    expect(dupCardObj.sourceHiloId).toBe(duplicated!.id);
    expect(dupViewObj.sourceHiloId).toBe(duplicated!.id);

    // Connector remapped
    const dupConn = duplicated!.lienzo!.connectors[0];
    expect(dupConn.id).not.toBe('lc-1');
    expect(dupConn.fromId).toBe(dupCardObj.id);
    expect(dupConn.toId).toBe(dupViewObj.id);
  });

  it('maintains referential integrity on deleteHiloPermanentlyOp and deleteFolderOp', () => {
    const base = createInitialWorkspaceState(1000);
    const hiloA = base.weaves[0].id;
    const hiloB = base.weaves[1].id;
    const hiloC = base.weaves[2].id;

    let state = updateEntramadoOp(base, (prev) => ({
      ...prev,
      positions: {
        [hiloA]: { x: 100, y: 100 },
        [hiloB]: { x: 400, y: 100 },
      },
      connections: [
        { id: 'ec-1', fromHiloId: hiloA, toHiloId: hiloB, label: 'depende' },
        { id: 'ec-2', fromHiloId: hiloB, toHiloId: hiloC, label: 'ref' },
      ],
    }));

    state = deleteHiloPermanentlyOp(state, hiloA);
    expect(state.weaves.some((w) => w.id === hiloA)).toBe(false);
    expect(state.entramado.positions[hiloA]).toBeUndefined();
    expect(state.entramado.positions[hiloB]).toEqual({ x: 400, y: 100 });
    expect(state.entramado.connections).toHaveLength(1);
    expect(state.entramado.connections[0].id).toBe('ec-2');

    // deleteFolderOp clears folderId only on Hilos in that folder
    state = deleteFolderOp(state, 'fld-work');
    expect(state.folders.some((f) => f.id === 'fld-work')).toBe(false);
    expect(state.weaves.find((w) => w.id === hiloB)?.folderId).toBeNull();
    expect(state.weaves.find((w) => w.id === hiloC)?.folderId).toBe('fld-study');
  });

  it('updates unified M3 UI prefs inside WorkspaceState', () => {
    let state = createInitialWorkspaceState(1000);
    state = setCardLabelsOp(state, (prev) => [
      ...prev,
      { id: 'urgente', name: 'Urgente', color: '#ef4444' },
    ]);
    state = setHiddenViewsOp(state, ['gallery']);
    state = setDeckPanelsOp(state, [{ id: 'p1', view: 'table', width: 420, height: 500 }]);

    expect(state.cardLabels.some((l) => l.id === 'urgente')).toBe(true);
    expect(state.hiddenViews).toEqual(['gallery']);
    expect(state.deckPanels).toHaveLength(1);
  });

  it('updates Hilo comments and remaps card-anchored comments on duplicateHiloOp (Etapa 6d)', () => {
    let state = createInitialWorkspaceState(1000);
    const hilo = state.weaves[0];
    const origCardId = hilo.nodes[0].id;

    state = updateHiloCommentsOp(
      state,
      hilo.id,
      () => [
        {
          id: 'hcmt-1',
          x: 100,
          y: 80,
          text: 'Revisar tarjeta principal',
          createdAt: 1000,
          anchor: { kind: 'card', targetId: origCardId, offsetX: 20, offsetY: 12 },
          replies: [{ id: 'hr-1', text: 'Hecho', createdAt: 1050 }],
        },
      ],
      1100
    );

    expect(state.weaves[0].comments).toHaveLength(1);
    const { duplicated } = duplicateHiloOp(state, hilo.id, 1200);
    expect(duplicated?.comments).toHaveLength(1);
    expect(duplicated?.comments?.[0].id).not.toBe('hcmt-1');
    expect(duplicated?.comments?.[0].anchor?.targetId).toBe(duplicated?.nodes[0].id);
    expect(duplicated?.comments?.[0].replies?.[0].id).not.toBe('hr-1');
  });
});

describe('migrateWorkspace (A7), collectReferencedMediaUris y storageAdapter', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('seeds Spanish defaults only when storage is null/invalid, and never resurrects emptied arrays', () => {
    const fresh = migrateWorkspace(null);
    expect(fresh.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(fresh.weaves.length).toBeGreaterThan(0);
    expect(fresh.weaves[0].title).toContain('TRAMA');

    const emptiedRaw: Partial<WorkspaceState> = {
      schemaVersion: 1,
      folders: [],
      weaves: [],
      tasks: [],
      habits: [],
      quickDraft: '',
      pocket: [],
    };
    const migrated = migrateWorkspace(emptiedRaw);
    expect(migrated.weaves).toEqual([]);
    expect(migrated.folders).toEqual([]);
    expect(migrated.pocket).toEqual([]);
    expect(migrated.tasks).toEqual([]);
    expect(migrated.cardLabels.length).toBeGreaterThan(0);
    expect(migrated.entramado).toEqual({
      positions: {},
      connections: [],
      portals: [],
      folderFrames: {},
      comments: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    });

    // Idempotent
    expect(migrateWorkspace(migrated)).toEqual(migrated);
  });

  it('collects only media:// URIs from Lienzo objects and Pocket items', () => {
    let state = createInitialWorkspaceState(1000);
    const hiloId = state.weaves[0].id;
    state = applyLienzoCommandOp(state, hiloId, {
      type: 'addObjects',
      objects: [
        { id: 'img-1', type: 'image', x: 0, y: 0, width: 200, height: 200, url: 'media://med-1' },
        { id: 'img-2', type: 'image', x: 0, y: 0, width: 200, height: 200, url: 'https://example.com/a.png' },
        { id: 'pdf-1', type: 'pdf', x: 0, y: 0, width: 300, height: 400, url: 'media://med-2' },
      ],
    });
    state = {
      ...state,
      pocket: [
        {
          id: 'pk-media',
          title: 'Video',
          category: 'Media',
          note: '',
          itemType: 'lienzo-object',
          lienzoObject: {
            id: 'vid-1',
            type: 'video',
            x: 0,
            y: 0,
            width: 320,
            height: 200,
            url: 'media://med-3',
          },
        },
      ],
    };

    const uris = collectReferencedMediaUris(state);
    expect(Array.from(uris).sort()).toEqual(['media://med-1', 'media://med-2', 'media://med-3']);
  });

  it('debounces writes, catches QuotaExceededError, and halts writes when paused (P3)', () => {
    vi.useFakeTimers();
    const store = new Map<string, string>();
    let throwQuota = false;

    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (throwQuota) {
          const err = new Error('Quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        store.set(k, v);
      },
      removeItem: (k: string) => store.delete(k),
    });

    const onQuotaExceeded = vi.fn();
    const adapter = createStorageAdapter({
      storageKey: 'test_trama_v1',
      debounceMs: 300,
      onQuotaExceeded,
    });

    adapter.saveDebounced(() => '{"v":1}');
    adapter.saveDebounced(() => '{"v":2}');
    expect(store.get('test_trama_v1')).toBeUndefined();

    vi.advanceTimersByTime(300);
    expect(store.get('test_trama_v1')).toBe('{"v":2}');

    // Quota error handling
    throwQuota = true;
    adapter.saveDebounced(() => '{"v":3}');
    expect(adapter.flush()).toBe(false);
    expect(onQuotaExceeded).toHaveBeenCalledTimes(1);

    // P3: pauseWrites blocks future writes
    throwQuota = false;
    adapter.pauseWrites();
    expect(adapter.isPaused()).toBe(true);
    adapter.saveDebounced(() => '{"v":4}');
    vi.advanceTimersByTime(500);
    expect(store.get('test_trama_v1')).toBe('{"v":2}');

    adapter.dispose();
  });
});

import { describe, expect, it } from 'vitest';
import {
  createInitialWorkspaceState,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveSpace,
} from '../../data/store';
import { applyLienzoCommand, invertLienzoCommand } from '../../data/workspaceOps';
import {
  createEmptyLienzoState,
  type HiloLienzoState,
  type LienzoObject,
} from '../../types/lienzo';
import {
  ADVANCED_MAP_MIN_GAP,
  buildConvertToAdvancedMapCommand,
  buildSyncAdvancedMapCommand,
  collectAdvancedMapSourceData,
  computeAdvancedMapLayout,
} from '../advancedMapBuilder';
import { remapIds } from '../ids';
import { getContainedUnblockedSnapshot } from '../lienzoSelection';
import { captureCustomPatternFromWorkspace } from '../patternOps';
import { createPocketItemFromLienzoObject } from '../pocketOps';
import { projectWebpageObjectBounds } from '../webEmbedResolver';

function makeCard(
  id: string,
  overrides: Partial<WeaveCardNode> = {}
): WeaveCardNode {
  return {
    id,
    title: `Tarjeta ${id}`,
    notes: '',
    x: 0,
    y: 0,
    width: 260,
    color: '#f4e8d0',
    status: 'Backlog',
    priority: 'Medium',
    startDate: '2026-12-01',
    dueDate: '2026-12-15',
    tags: [],
    kind: 'card',
    ...overrides,
  };
}

function makeHilo(
  id: string,
  nodes: WeaveCardNode[],
  edges: WeaveEdge[] = [],
  overrides: Partial<WeaveSpace> = {}
): WeaveSpace {
  return {
    id,
    title: `Hilo ${id}`,
    description: '',
    folderId: 'fld-1',
    starred: false,
    trashed: false,
    updatedAt: 1000,
    lastView: 'mindmap',
    lastMode: 'vistas',
    nodes,
    edges,
    strokes: [],
    comments: [],
    lienzo: createEmptyLienzoState(),
    ...overrides,
  };
}

function assertZeroOverlaps(
  rects: { x: number; y: number; width: number; height: number }[],
  minGap = ADVANCED_MAP_MIN_GAP
): void {
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const sepX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
      const sepY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
      expect(Math.max(sepX, sepY)).toBeGreaterThanOrEqual(minGap);
    }
  }
}

describe('advancedMapBuilder — collectAdvancedMapSourceData & layout A-1', () => {
  it('excluye widgets y filtra por originBlockId, etiquetas y estados', () => {
    const hilo = makeHilo(
      'h-src',
      [
        makeCard('c1', { label: 'Obra', status: 'In Progress', originBlockId: 'blk-1' }),
        makeCard('c2', { label: 'Obra', status: 'Done', originBlockId: 'blk-1' }),
        makeCard('c3', { label: 'Legal', status: 'In Progress', originBlockId: 'blk-1' }),
        makeCard('w1', { kind: 'widget', label: 'Obra', status: 'In Progress', originBlockId: 'blk-1' }),
      ],
      [
        { id: 'e1', source: 'c1', target: 'c2' },
        { id: 'e2', source: 'c1', target: 'c3' },
        { id: 'e3', source: 'c1', target: 'c1' },
      ]
    );

    const data = collectAdvancedMapSourceData(hilo, {
      originBlockId: 'blk-1',
      filterLabels: ['Obra'],
      filterStatuses: ['In Progress', 'Done'],
    });
    expect(data.cards.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(data.edges.map((e) => e.id)).toEqual(['e1']);
  });

  it('detecta clusters creados desde Tabla (offset 55x65 px) y aplica grilla/BFS con 0 solapamientos', () => {
    const tableCards = Array.from({ length: 10 }, (_, i) =>
      makeCard(`t${i}`, { x: 100 + i * 55, y: 100 + i * 65 })
    );
    const noEdgeLayout = computeAdvancedMapLayout(tableCards, [], { x: 200, y: 150 });
    expect(noEdgeLayout.usedStructuredFallback).toBe(true);
    expect(noEdgeLayout.rects).toHaveLength(10);
    assertZeroOverlaps(noEdgeLayout.rects);

    // Con ciclo puro + nodos aislados
    const cycleEdges: WeaveEdge[] = [
      { id: 'e1', source: 't0', target: 't1' },
      { id: 'e2', source: 't1', target: 't2' },
      { id: 'e3', source: 't2', target: 't0' },
      { id: 'e4', source: 't2', target: 't3' },
    ];
    const bfsLayout = computeAdvancedMapLayout(tableCards, cycleEdges, { x: 200, y: 150 });
    expect(bfsLayout.usedStructuredFallback).toBe(true);
    expect(bfsLayout.rects).toHaveLength(10);
    assertZeroOverlaps(bfsLayout.rects);
  });

  it('preserva mapas reales bien espaciados y garantiza 0 solapamientos incluso en mapas apretados', () => {
    const spreadCards = [
      makeCard('a', { x: 0, y: 0 }),
      makeCard('b', { x: 400, y: 0 }),
      makeCard('c', { x: 400, y: 340 }),
    ];
    const spread = computeAdvancedMapLayout(spreadCards, [], { x: 80, y: 90 });
    expect(spread.usedStructuredFallback).toBe(false);
    assertZeroOverlaps(spread.rects);

    // Mapa con algunas tarjetas apretadas (no cluster degenerado) -> relajación + barrido vertical
    const tightCards = [
      makeCard('a', { x: 0, y: 0 }),
      makeCard('b', { x: 150, y: 30 }),
      makeCard('c', { x: 900, y: 0 }),
      makeCard('d', { x: 900, y: 500 }),
      makeCard('e', { x: 160, y: 50 }),
    ];
    const tight = computeAdvancedMapLayout(tightCards, [], { x: 100, y: 100 });
    assertZeroOverlaps(tight.rects);
  });
});

describe('advancedMapBuilder — conversión atómica, Undo H1 y portabilidad M-4', () => {
  it('convierte Mapa vivo en 1 batch reversible con Ctrl+Z, hereda colores y garantiza contención 100%', () => {
    const cards = [
      makeCard('c1', { x: 0, y: 0, color: '#48a788', properties: [{ id: 'p1', name: 'Monto', type: 'number', value: 100 }] }),
      makeCard('c2', { x: 380, y: 40, label: 'Hito' }),
    ];
    const edges: WeaveEdge[] = [
      { id: 'e1', source: 'c1', target: 'c2', kind: 'arrow', strokeStyle: 'solid', label: 'Avanza' },
    ];
    const hilo = makeHilo('h-self', cards, edges, {
      cardLabels: [{ id: 'lbl-1', name: 'Hito', color: '#e87a4e' }],
    });

    const mapObj: LienzoObject = {
      id: 'obj-map',
      type: 'hilo-view',
      viewKind: 'mindmap',
      x: 120,
      y: 160,
      width: 520,
      height: 360,
      title: 'Mapa vivo',
    };
    const rollupObj: LienzoObject = {
      id: 'obj-rollup',
      type: 'nudo-rollup',
      x: 740,
      y: 160,
      width: 300,
      height: 220,
    };
    const stickyObj: LienzoObject = {
      id: 'obj-sticky',
      type: 'sticky',
      x: 10,
      y: 10,
      width: 180,
      height: 120,
    };

    const initialLienzo: HiloLienzoState = {
      ...createEmptyLienzoState(),
      objects: [mapObj, rollupObj, stickyObj],
      connectors: [
        {
          id: 'conn-nudo',
          fromId: 'obj-map',
          toId: 'obj-rollup',
          kind: 'nudo',
          nudo: { mode: 'data' },
        },
        {
          id: 'conn-vis',
          fromId: 'obj-sticky',
          toId: 'obj-map',
          kind: 'arrow',
        },
      ],
      comments: [
        {
          id: 'cmt-1',
          x: 150,
          y: 180,
          text: 'Revisar flujo',
          createdAt: 1000,
          anchor: { kind: 'object', targetId: 'obj-map', offsetX: 20, offsetY: 20 },
        },
      ],
    };

    const res = buildConvertToAdvancedMapCommand({
      mapObj,
      currentHiloId: hilo.id,
      sourceHilo: hilo,
      lienzo: initialLienzo,
    });

    expect(res).not.toBeNull();
    expect(res!.cardsCount).toBe(2);
    expect(res!.edgesCount).toBe(1);
    expect(res!.removedNudosCount).toBe(1);

    const nextLienzo = applyLienzoCommand(initialLienzo, res!.command);
    expect(nextLienzo.objects.some((o) => o.id === 'obj-map')).toBe(false);

    const frame = nextLienzo.objects.find((o) => o.id === res!.frameId)!;
    expect(frame.type).toBe('frame');
    expect(frame.advancedMapFrame).toBe(true);
    // Regla M-4: auto-referencial -> sourceHiloId undefined
    expect(frame.sourceHiloId).toBeUndefined();

    const createdCards = nextLienzo.objects.filter((o) => o.advancedMapFrameId === frame.id);
    expect(createdCards).toHaveLength(2);
    expect(createdCards.every((c) => c.sourceHiloId === undefined)).toBe(true);
    expect(createdCards.find((c) => c.targetCardId === 'c1')?.color).toBe('#48a788');
    expect(createdCards.find((c) => c.targetCardId === 'c2')?.color).toBe('#e87a4e');

    // Contención 100% dentro del Marco
    const contained = getContainedUnblockedSnapshot(frame, nextLienzo.objects);
    expect(contained.map((c) => c.id).sort()).toEqual(createdCards.map((c) => c.id).sort());

    // Nudo previo eliminado, conector visual y comentario re-anclados al Marco
    expect(nextLienzo.connectors.some((c) => c.id === 'conn-nudo')).toBe(false);
    expect(nextLienzo.connectors.find((c) => c.id === 'conn-vis')?.toId).toBe(frame.id);
    expect(nextLienzo.comments.find((c) => c.id === 'cmt-1')?.anchor?.targetId).toBe(frame.id);

    // Conector de arista preserva estilo 1:1
    const edgeConn = nextLienzo.connectors.find((c) => c.label === 'Avanza')!;
    expect(edgeConn.strokeStyle).toBe('solid');
    expect(edgeConn.kind).toBe('arrow');

    // Undo completo con 1 solo Ctrl+Z
    const undone = applyLienzoCommand(nextLienzo, invertLienzoCommand(res!.command));
    expect(undone.objects.map((o) => o.id).sort()).toEqual(
      initialLienzo.objects.map((o) => o.id).sort()
    );
    const sortById = <T extends { id: string }>(arr: T[]) =>
      arr.slice().sort((a, b) => a.id.localeCompare(b.id));
    expect(sortById(undone.connectors)).toEqual(sortById(initialLienzo.connectors));
    expect(undone.comments).toEqual(initialLienzo.comments);
  });
});

describe('advancedMapBuilder — sincronización aditiva A-3 y portabilidad', () => {
  it('no hace fallback silencioso si el Hilo externo está eliminado o en Papelera', () => {
    const currentHilo = makeHilo('h-cur', [makeCard('local-1')]);
    const trashedHilo = makeHilo('h-trash', [makeCard('t-1')], [], { trashed: true });
    const frameMissing: LienzoObject = {
      id: 'frm-1',
      type: 'frame',
      x: 0,
      y: 0,
      width: 600,
      height: 400,
      advancedMapFrame: true,
      sourceHiloId: 'h-deleted',
    };
    const frameTrashed: LienzoObject = { ...frameMissing, sourceHiloId: 'h-trash' };

    expect(
      buildSyncAdvancedMapCommand({
        frameObj: frameMissing,
        currentHilo,
        allWeaves: [currentHilo, trashedHilo],
        lienzo: createEmptyLienzoState(),
      })
    ).toEqual({ status: 'unavailable', sourceHiloId: 'h-deleted' });

    expect(
      buildSyncAdvancedMapCommand({
        frameObj: frameTrashed,
        currentHilo,
        allWeaves: [currentHilo, trashedHilo],
        lienzo: createEmptyLienzoState(),
      })
    ).toEqual({
      status: 'trashed',
      sourceHiloId: 'h-trash',
      sourceHiloTitle: trashedHilo.title,
    });
  });

  it('ubica tarjetas nuevas debajo de objetos extra (rollup + webpage colapsada) y deduplica aristas paralelas', () => {
    const sourceHilo = makeHilo(
      'h-ext',
      [makeCard('c1'), makeCard('c2'), makeCard('c3')],
      [
        { id: 'e1', source: 'c1', target: 'c2' }, // ya existe como Nudo
        { id: 'e2', source: 'c2', target: 'c3' },
        { id: 'e2-dup', source: 'c2', target: 'c3' }, // duplicada en la misma corrida
      ]
    );
    const currentHilo = makeHilo('h-cur', []);
    const frameObj: LienzoObject = {
      id: 'frm-1',
      type: 'frame',
      x: 100,
      y: 100,
      width: 720,
      height: 520,
      advancedMapFrame: true,
      sourceHiloId: 'h-ext',
    };
    const card1Obj: LienzoObject = {
      id: 'obj-c1',
      type: 'hilo-card',
      x: 144,
      y: 164,
      width: 284,
      height: 196,
      targetCardId: 'c1',
      sourceHiloId: 'h-ext',
      advancedMapFrameId: 'frm-1',
    };
    const card2Obj: LienzoObject = {
      id: 'obj-c2',
      type: 'hilo-card',
      x: 500,
      y: 164,
      width: 284,
      height: 196,
      targetCardId: 'c2',
      sourceHiloId: 'h-ext',
      advancedMapFrameId: 'frm-1',
    };
    const rollupInside: LienzoObject = {
      id: 'obj-rollup',
      type: 'nudo-rollup',
      x: 160,
      y: 420,
      width: 280,
      height: 180, // bottom = 600
    };
    const webpageInside: LienzoObject = {
      id: 'obj-web',
      type: 'webpage',
      x: 460,
      y: 420,
      width: 560,
      height: 420, // expandida bottom = 840; colapsada bottom = 420 + 132 = 552
      url: 'https://docs.google.com/document/d/abc/preview',
    };

    const lienzo: HiloLienzoState = {
      ...createEmptyLienzoState(),
      objects: [frameObj, card1Obj, card2Obj, rollupInside, webpageInside],
      connectors: [
        {
          id: 'nudo-1',
          fromId: 'obj-c1',
          toId: 'obj-c2',
          kind: 'nudo',
          nudo: { mode: 'rule' },
        },
      ],
    };

    const projectedObjects = lienzo.objects.map((o) => projectWebpageObjectBounds(o, false));
    const syncRes = buildSyncAdvancedMapCommand({
      frameObj,
      currentHilo,
      allWeaves: [currentHilo, sourceHilo],
      lienzo,
      projectedObjects,
    });

    expect(syncRes.status).toBe('synced');
    if (syncRes.status !== 'synced') return;

    expect(syncRes.addedCardsCount).toBe(1);
    expect(syncRes.addedEdgesCount).toBe(1); // ni c1->c2 (ya es Nudo) ni e2-dup

    const syncedLienzo = applyLienzoCommand(lienzo, syncRes.command);
    const addedCard = syncedLienzo.objects.find((o) => o.targetCardId === 'c3')!;
    // Debajo de rollupInside (bottom 600) sin pisarlo, usando webpage colapsada (552)
    expect(addedCard.y).toBeGreaterThanOrEqual(600 + 56);
    expect(addedCard.sourceHiloId).toBe('h-ext');
    expect(addedCard.advancedMapFrameId).toBe('frm-1');

    // Segunda sincronización inmediata -> al día
    const secondSync = buildSyncAdvancedMapCommand({
      frameObj: syncedLienzo.objects.find((o) => o.id === 'frm-1')!,
      currentHilo,
      allWeaves: [currentHilo, sourceHilo],
      lienzo: syncedLienzo,
    });
    expect(secondSync).toEqual({ status: 'up-to-date', frameId: 'frm-1' });

    // Undo completo de sync
    const undone = applyLienzoCommand(syncedLienzo, invertLienzoCommand(syncRes.command));
    expect(undone.objects).toEqual(lienzo.objects);
    expect(undone.connectors).toEqual(lienzo.connectors);
  });

  it('mantiene portabilidad en remapIds, pocketOps y patternOps structure-only (M-4)', () => {
    const frame: LienzoObject = {
      id: 'frm-orig',
      type: 'frame',
      x: 0,
      y: 0,
      width: 600,
      height: 400,
      advancedMapFrame: true,
      advancedMapFilterStatuses: ['Backlog', 'In Progress'],
    };
    const cardA: LienzoObject = {
      id: 'card-a',
      type: 'hilo-card',
      x: 40,
      y: 80,
      width: 280,
      height: 196,
      targetCardId: 'n1',
      advancedMapFrameId: 'frm-orig',
    };
    const cardB: LienzoObject = {
      id: 'card-b',
      type: 'hilo-card',
      x: 340,
      y: 80,
      width: 280,
      height: 196,
      targetCardId: 'n2',
      advancedMapFrameId: 'frm-orig',
    };

    // 1. remapIds actualiza advancedMapFrameId y clona advancedMapFilterStatuses
    const remapped = remapIds([frame, cardA, cardB], []);
    const remappedFrame = remapped.objects[0];
    const remappedCardA = remapped.objects[1];
    expect(remappedCardA.advancedMapFrameId).toBe(remappedFrame.id);
    expect(remappedFrame.advancedMapFilterStatuses).toEqual(['Backlog', 'In Progress']);
    expect(remappedFrame.advancedMapFilterStatuses).not.toBe(frame.advancedMapFilterStatuses);

    // 2. pocketOps limpia advancedMapFrameId al guardar una tarjeta en Bolsillo
    const pocketItem = createPocketItemFromLienzoObject(cardA, 'h1', 'Hilo 1');
    expect(pocketItem.lienzoObject?.advancedMapFrameId).toBeUndefined();

    // 3. patternOps structure-only poda hilo-card con advancedMapFrameId huérfanas y sus conectores
    const baseState = createInitialWorkspaceState();
    const testHilo = makeHilo(
      'h-pat',
      [
        makeCard('n1', { label: 'Fase' }),
        makeCard('n2', { label: 'Fase' }), // no sobrevive en structure-only (misma etiqueta)
      ],
      [],
      {
        folderId: 'fld-pat',
        lienzo: {
          ...createEmptyLienzoState(),
          objects: [frame, cardA, cardB],
          connectors: [
            { id: 'c-ab', fromId: 'card-a', toId: 'card-b', kind: 'arrow' },
          ],
        },
      }
    );
    const ws = {
      ...baseState,
      folders: [{ id: 'fld-pat', name: 'Carpeta', color: '#2a9d8f' }],
      weaves: [testHilo],
    };

    const captured = captureCustomPatternFromWorkspace(ws, {
      title: 'Patrón estructura',
      captureMode: 'structure-only',
      sourceKind: 'folder',
      folderId: 'fld-pat',
    });
    const capLienzo = captured.hilos[0].lienzo;
    expect(capLienzo.objects.some((o) => o.id === 'card-a')).toBe(true);
    expect(capLienzo.objects.some((o) => o.id === 'card-b')).toBe(false);
    expect(capLienzo.connectors).toHaveLength(0);
    const capFrame = capLienzo.objects.find((o) => o.id === 'frm-orig')!;
    expect(capFrame.advancedMapFilterStatuses).toEqual(['Backlog', 'In Progress']);
    expect(capFrame.advancedMapFilterStatuses).not.toBe(frame.advancedMapFilterStatuses);
  });
});

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  collectReferencedMediaUris,
  createInitialWorkspaceState,
  migrateWorkspaceWithReport,
  type WeaveCardNode,
  type WeaveSpace,
  type WorkspaceState,
} from '../../data/store';
import {
  applyPatternToWorkspaceOp,
  deleteCustomPatternOp,
  deleteFolderOp,
  deleteHiloPermanentlyOp,
  revertPatternApplyOp,
  saveCustomPatternOp,
} from '../../data/workspaceOps';
import { createEmptyLienzoState, type LienzoObject } from '../../types/lienzo';
import { computeBoundChartData, resolveChartBindingSource } from '../chartBinding';
import {
  computeDefaultEntramadoPositions,
  computeEntramadoFreeOrigin,
  ENTRAMADO_FRAME_PAD_X,
  ENTRAMADO_NODE_W,
} from '../entramadoLayout';
import {
  buildTramaBackupPayload,
  detectJsonImportKind,
  rehydrateTramaBackup,
} from '../exporters';
import { parseHiloImportFile } from '../hiloImporters';
import { BUILTIN_PATTERNS } from '../../data/patterns/catalog';
import {
  buildTramaPatternExportPayload,
  captureCustomPatternFromWorkspace,
  estimatePatternSizeKb,
  instantiateBuiltinPattern,
  instantiateCustomPattern,
  parseTramaPatternFile,
} from '../patternOps';

function makeTestCard(overrides: Partial<WeaveCardNode> & { id: string }): WeaveCardNode {
  return {
    title: 'Tarjeta de prueba',
    notes: 'Notas',
    x: 100,
    y: 100,
    color: '#f4e8d0',
    status: 'In Progress',
    priority: 'Medium',
    startDate: '2026-05-01',
    dueDate: '2026-05-10',
    tags: [],
    kind: 'card',
    ...overrides,
  };
}

function makeTestWeave(overrides: Partial<WeaveSpace> & { id: string }): WeaveSpace {
  return {
    title: 'Hilo de prueba',
    description: '',
    folderId: null,
    starred: false,
    trashed: false,
    updatedAt: 1_700_000_000_000,
    lastView: 'mindmap',
    lastMode: 'vistas',
    nodes: [],
    edges: [],
    strokes: [],
    comments: [],
    lienzo: createEmptyLienzoState(),
    ...overrides,
  };
}

describe('P1 — Gráficos vivos cruzados (C1)', () => {
  it('resuelve fuente local, externa activa, en papelera y faltante', () => {
    const localCard = makeTestCard({ id: 'n-local', status: 'Backlog' });
    const extActive = makeTestWeave({
      id: 'h-ext',
      title: 'Presupuesto Obra',
      cardLabels: [{ id: 'l1', name: 'C1 Materiales', color: '#ee7c2b' }],
      nodes: [
        makeTestCard({ id: 'n-ext-1', status: 'Done', label: 'C1 Materiales' }),
        makeTestCard({ id: 'n-ext-2', status: 'In Progress', label: 'C1 Materiales' }),
      ],
    });
    const extTrashed = makeTestWeave({
      id: 'h-trash',
      title: 'Archivado',
      trashed: true,
      nodes: [makeTestCard({ id: 'n-tr-1', status: 'Done' })],
    });
    const allWeaves = [extActive, extTrashed];

    // Local (sin sourceHiloId)
    const localRes = resolveChartBindingSource(
      { chartBinding: { mode: 'by-status' } },
      [localCard],
      undefined,
      allWeaves,
      'h-exec'
    );
    expect(localRes.status).toBe('ok');
    expect(localRes.isExternal).toBe(false);
    expect(localRes.nodes).toHaveLength(1);

    // Externo activo con cardLabels aisladas
    const extObj: Pick<LienzoObject, 'chartBinding'> = {
      chartBinding: { mode: 'by-label', sourceHiloId: 'h-ext' },
    };
    const extRes = resolveChartBindingSource(extObj, [], undefined, allWeaves, 'h-exec');
    expect(extRes.status).toBe('ok');
    expect(extRes.isExternal).toBe(true);
    expect(extRes.sourceHiloTitle).toBe('Presupuesto Obra');
    expect(extRes.cardLabels?.[0]?.name).toBe('C1 Materiales');
    const bound = computeBoundChartData(extRes.nodes, extObj.chartBinding, extRes.cardLabels);
    expect(bound).toEqual([{ label: 'C1 Materiales', value: 2 }]);

    // En papelera
    const trashRes = resolveChartBindingSource(
      { chartBinding: { mode: 'by-status', sourceHiloId: 'h-trash' } },
      [],
      undefined,
      allWeaves,
      'h-exec'
    );
    expect(trashRes.status).toBe('trashed');
    expect(trashRes.sourceHiloTitle).toBe('Archivado');

    // Faltante
    const missingRes = resolveChartBindingSource(
      { chartBinding: { mode: 'by-status', sourceHiloId: 'h-nope' } },
      [],
      undefined,
      allWeaves,
      'h-exec'
    );
    expect(missingRes.status).toBe('missing');
  });
});

describe('P1 — Entramado: zona libre, congelamiento (C2.1), reversión (M2) y limpieza de huérfanos (A5)', () => {
  it('congela posiciones previas sin desplazamiento fantasma y revierte atómicamente', () => {
    const base = createInitialWorkspaceState();
    // Base trae Hilos sin posiciones explícitas en entramado.positions
    const prevActive = base.weaves.filter((w) => !w.trashed);
    const expectedPrevDefaults = computeDefaultEntramadoPositions(prevActive, base.folders);

    const freeOrigin = computeEntramadoFreeOrigin(base.weaves, base.folders, base.entramado);
    const maxPrevRight = Math.max(
      ...prevActive.map((w) => expectedPrevDefaults[w.id].x + ENTRAMADO_NODE_W + ENTRAMADO_FRAME_PAD_X)
    );
    expect(freeOrigin.x).toBeGreaterThanOrEqual(maxPrevRight + 160);

    // Capturar e instanciar un patrón simple para aplicar
    const captured = captureCustomPatternFromWorkspace(base, {
      title: 'Sistema Test',
      captureMode: 'with-data',
      sourceKind: 'selection',
      hiloIds: [prevActive[0].id],
    });
    const inst = instantiateCustomPattern(captured, {
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });

    const { state: applied, receipt } = applyPatternToWorkspaceOp(base, inst);

    // C2.1: cada Hilo previo quedó congelado en su posición original exacta
    for (const w of prevActive) {
      expect(applied.entramado.positions[w.id]).toEqual(expectedPrevDefaults[w.id]);
    }
    expect(applied.folders.some((f) => f.id === receipt.createdFolderId)).toBe(true);
    expect(applied.weaves.some((w) => w.id === receipt.createdHiloIds[0])).toBe(true);

    // Agregar comentario anclado a la carpeta creada y verificar que revert lo limpie (M2)
    const withComment: WorkspaceState = {
      ...applied,
      entramado: {
        ...applied.entramado,
        comments: [
          {
            id: 'cmt-pat',
            x: 10,
            y: 10,
            text: 'Nota de prueba',
            createdAt: 1,
            anchor: { kind: 'folder', targetId: receipt.createdFolderId },
          },
          {
            id: 'cmt-keep',
            x: 20,
            y: 20,
            text: 'Conservar',
            createdAt: 2,
          },
        ],
      },
    };

    const reverted = revertPatternApplyOp(withComment, receipt);
    expect(reverted.folders.some((f) => f.id === receipt.createdFolderId)).toBe(false);
    expect(reverted.weaves.some((w) => w.id === receipt.createdHiloIds[0])).toBe(false);
    expect(reverted.entramado.positions[receipt.createdHiloIds[0]]).toBeUndefined();
    expect(reverted.entramado.comments?.map((c) => c.id)).toEqual(['cmt-keep']);
    // Los Hilos preexistentes siguen intactos
    expect(reverted.weaves.length).toBe(base.weaves.length);
  });

  it('A5: deleteHiloPermanentlyOp y deleteFolderOp limpian portales, conexiones, folderFrames y comentarios', () => {
    const base = createInitialWorkspaceState();
    const h1 = makeTestWeave({ id: 'h-1', folderId: 'fld-x' });
    const h2 = makeTestWeave({ id: 'h-2', folderId: 'fld-x' });
    const st: WorkspaceState = {
      ...base,
      folders: [{ id: 'fld-x', name: 'Carpeta X', color: '#ee7c2b' }],
      weaves: [h1, h2],
      entramado: {
        positions: { 'h-1': { x: 80, y: 90 }, 'h-2': { x: 400, y: 90 } },
        portals: [
          { id: 'prt-1', hiloId: 'h-1', mode: 'lienzo', x: 80, y: 260, width: 520, height: 340 },
          { id: 'prt-2', hiloId: 'h-2', mode: 'table', x: 640, y: 260, width: 520, height: 340 },
        ],
        connections: [
          { id: 'c1', fromHiloId: 'h-1', toHiloId: 'prt-1' },
          { id: 'c2', fromHiloId: 'prt-1', toHiloId: 'h-2' },
          { id: 'c3', fromHiloId: 'h-2', toHiloId: 'prt-2' },
        ],
        folderFrames: { 'fld-x': { x: 50, y: 40, width: 1200, height: 600 } },
        comments: [
          { id: 'cm-h1', x: 0, y: 0, text: 'a', createdAt: 1, anchor: { kind: 'hilo', targetId: 'h-1' } },
          { id: 'cm-p1', x: 0, y: 0, text: 'b', createdAt: 1, anchor: { kind: 'portal', targetId: 'prt-1' } },
          { id: 'cm-f', x: 0, y: 0, text: 'c', createdAt: 1, anchor: { kind: 'folder', targetId: 'fld-x' } },
        ],
        viewport: { x: 0, y: 0, zoom: 1 },
      },
    };

    const afterH1 = deleteHiloPermanentlyOp(st, 'h-1');
    expect(afterH1.entramado.portals?.map((p) => p.id)).toEqual(['prt-2']);
    expect(afterH1.entramado.connections.map((c) => c.id)).toEqual(['c3']);
    expect(afterH1.entramado.comments?.map((c) => c.id)).toEqual(['cm-f']);

    const afterFolder = deleteFolderOp(afterH1, 'fld-x');
    expect(afterFolder.entramado.folderFrames?.['fld-x']).toBeUndefined();
    expect(afterFolder.entramado.comments).toEqual([]);
  });
});

describe('P1 — Captura, instanciación, structure-only (A4 / R3 / R2-M3) y trama-patron (M4 / C2.2)', () => {
  it('captura carpeta con portal a la izquierda, remapea targetCardId y limpia comentarios en ambos modos', () => {
    const base = createInitialWorkspaceState();
    const hOps = makeTestWeave({
      id: 'h-ops',
      title: 'Obra',
      folderId: 'fld-obra',
      cardLabels: [
        { id: 'lbl-a', name: 'Etapa E1', color: '#ee7c2b' },
        { id: 'lbl-unused', name: 'Sin Uso', color: '#2a9d8f' },
      ],
      nodes: [
        makeTestCard({
          id: 'n-ops-1',
          title: 'Replanteo',
          label: 'Etapa E1',
          pinned: true,
          originBlockId: 'blk-live',
          properties: [
            { id: 'p1', name: 'Monto', type: 'number', value: 150000 },
            { id: 'p2', name: 'Moneda', type: 'select', value: 'USD', options: ['$ARS', 'USD'] },
            { id: 'p3', name: 'Aprobado', type: 'checkbox', value: true },
          ],
        }),
        makeTestCard({
          id: 'n-ops-2',
          title: 'Segunda tarjeta misma etiqueta',
          label: 'Etapa E1',
        }),
      ],
      strokes: [{ id: 's1', points: [{ x: 0, y: 0 }], color: '#000' }],
      comments: [{ id: 'c-priv', x: 10, y: 10, text: 'privado', createdAt: 1 }],
      lienzo: {
        ...createEmptyLienzoState(),
        comments: [{ id: 'lc-priv', x: 10, y: 10, text: 'privado lienzo', createdAt: 1 }],
        objects: [
          {
            id: 'obj-view',
            type: 'hilo-view',
            viewKind: 'table',
            originBlockId: 'blk-live',
            x: 0,
            y: 0,
            width: 400,
            height: 300,
          },
        ],
      },
    });
    const hExec = makeTestWeave({
      id: 'h-exec',
      title: 'Panel Ejecutivo',
      folderId: 'fld-obra',
      lastMode: 'lienzo',
      lienzo: {
        ...createEmptyLienzoState(),
        objects: [
          {
            id: 'obj-cross-view',
            type: 'hilo-view',
            viewKind: 'table',
            sourceHiloId: 'h-ops',
            x: 0,
            y: 0,
            width: 420,
            height: 280,
          },
          {
            id: 'obj-cross-card',
            type: 'hilo-card',
            sourceHiloId: 'h-ops',
            targetCardId: 'n-ops-1',
            x: 460,
            y: 0,
            width: 260,
            height: 180,
          },
          {
            id: 'obj-cross-chart',
            type: 'chart',
            chartKind: 'donut',
            chartBinding: { mode: 'by-status', sourceHiloId: 'h-ops' },
            x: 0,
            y: 320,
            width: 340,
            height: 220,
          },
          {
            id: 'obj-external-dangling',
            type: 'hilo-ref',
            targetHiloId: 'h-outside',
            x: 380,
            y: 320,
            width: 240,
            height: 140,
          },
        ],
      },
    });
    const hTrashed = makeTestWeave({ id: 'h-tr', folderId: 'fld-obra', trashed: true });
    const hOutside = makeTestWeave({ id: 'h-outside', folderId: null });

    const state: WorkspaceState = {
      ...base,
      folders: [{ id: 'fld-obra', name: 'Casa Sur', color: '#ee7c2b' }],
      weaves: [hOps, hExec, hTrashed, hOutside],
      entramado: {
        positions: { 'h-ops': { x: 400, y: 120 }, 'h-exec': { x: 760, y: 120 } },
        portals: [
          // Portal más a la izquierda que ambos Hilos (R2-M3)
          { id: 'prt-left', hiloId: 'h-exec', mode: 'lienzo', x: 100, y: 80, width: 500, height: 320 },
          { id: 'prt-out', hiloId: 'h-outside', mode: 'table', x: 900, y: 500, width: 400, height: 260 },
        ],
        connections: [
          { id: 'ec-in', fromHiloId: 'h-ops', toHiloId: 'h-exec', label: 'Reporta' },
          { id: 'ec-prt', fromHiloId: 'h-exec', toHiloId: 'prt-left', label: 'Vista' },
          { id: 'ec-out', fromHiloId: 'h-ops', toHiloId: 'h-outside', label: 'Externa' },
        ],
        folderFrames: {
          'fld-obra': { x: 70, y: 30, width: 1000, height: 500 },
        },
        comments: [],
        viewport: { x: 0, y: 0, zoom: 1 },
      },
    };

    // 1) Modo with-data
    const patWithData = captureCustomPatternFromWorkspace(state, {
      title: 'Mi Obra Base',
      captureMode: 'with-data',
      sourceKind: 'folder',
      folderId: 'fld-obra',
    });
    expect(patWithData.hilos).toHaveLength(2); // excluye h-tr
    expect(patWithData.portals).toHaveLength(1);
    expect(patWithData.portals[0].x).toBe(0); // normalizado respecto a minX=100 (portal)
    expect(patWithData.portals[0].y).toBe(0); // normalizado respecto a minY=80 (portal)
    expect(patWithData.connections).toHaveLength(2); // excluye ec-out
    expect(patWithData.folderFrame).toEqual({ offsetX: -30, offsetY: -50, width: 1000, height: 500 });
    expect(patWithData.hilos.every((h) => h.lienzo.comments.length === 0)).toBe(true); // R3
    expect(estimatePatternSizeKb(patWithData)).toBeGreaterThan(0);

    // Instanciar y verificar remapeo de targetCardId, sourceHiloId, chartBinding.sourceHiloId y folderFrame
    const inst = instantiateCustomPattern(patWithData, {
      existingWeaves: state.weaves,
      existingFolders: state.folders,
      entramado: state.entramado,
    });
    const newOps = inst.weaves.find((w) => w.title === 'Obra')!;
    const newExec = inst.weaves.find((w) => w.title === 'Panel Ejecutivo')!;
    expect(newOps.id).not.toBe('h-ops');
    expect(newExec.id).not.toBe('h-exec');
    const crossCard = newExec.lienzo!.objects.find((o) => o.type === 'hilo-card')!;
    expect(crossCard.sourceHiloId).toBe(newOps.id);
    expect(crossCard.targetCardId).toBe(newOps.nodes[0].id);
    expect(crossCard.targetCardId).not.toBe('n-ops-1');
    const crossChart = newExec.lienzo!.objects.find((o) => o.type === 'chart')!;
    expect(crossChart.chartBinding?.sourceHiloId).toBe(newOps.id);
    const danglingRef = newExec.lienzo!.objects.find((o) => o.type === 'hilo-ref')!;
    expect(danglingRef.targetHiloId).toBeUndefined();
    expect(inst.entramadoFolderFrame).toBeDefined();
    expect(inst.entramadoFolderFrame?.width).toBe(1000);

    // 2) Modo structure-only (A4.2)
    const patStruct = captureCustomPatternFromWorkspace(state, {
      title: 'Mi Obra Estructura',
      captureMode: 'structure-only',
      sourceKind: 'folder',
      folderId: 'fld-obra',
    });
    const opsSnap = patStruct.hilos.find((h) => h.title === 'Obra')!;
    expect(opsSnap.nodes).toHaveLength(1); // solo 1 guía para 'Etapa E1' (NO para 'Sin Uso')
    expect(opsSnap.nodes[0].label).toBe('Etapa E1');
    expect(opsSnap.nodes[0].pinned).toBe(false);
    expect(opsSnap.nodes[0].originBlockId).toBe('blk-live');
    expect(opsSnap.strokes).toEqual([]);
    const props = opsSnap.nodes[0].properties!;
    expect(props.find((p) => p.name === 'Monto')?.value).toBe(0);
    expect(props.find((p) => p.name === 'Aprobado')?.value).toBe(false);
    expect(props.find((p) => p.name === 'Moneda')?.options).toEqual(['$ARS', 'USD']);
  });

  it('m3: bloquea captura si hay 0 Hilos activos', () => {
    const base = createInitialWorkspaceState();
    expect(() =>
      captureCustomPatternFromWorkspace(base, {
        title: 'Vacío',
        captureMode: 'with-data',
        sourceKind: 'selection',
        hiloIds: [],
      })
    ).toThrow();
  });

  it('M4 + A2: parseTramaPatternFile sanitiza solo richtext y respeta markdown/code-snippet/html', () => {
    const base = createInitialWorkspaceState();
    const h = makeTestWeave({
      id: 'h-sec',
      nodes: [makeTestCard({ id: 'n-1' })],
      lienzo: {
        ...createEmptyLienzoState(),
        objects: [
          {
            id: 'o-rt',
            type: 'richtext',
            text: '<p>Hola</p><script>alert(1)</script><img src=x onerror=alert(2) />',
            x: 0,
            y: 0,
            width: 300,
            height: 200,
          },
          {
            id: 'o-md',
            type: 'markdown',
            text: '# Titulo\n<script>keep-md</script>',
            x: 0,
            y: 220,
            width: 300,
            height: 200,
          },
          {
            id: 'o-code',
            type: 'code-snippet',
            text: 'const x = "<script>ok</script>";',
            x: 320,
            y: 0,
            width: 300,
            height: 200,
          },
          {
            id: 'o-html',
            type: 'html',
            text: '<div><script>window.x=1</script></div>',
            x: 320,
            y: 220,
            width: 300,
            height: 200,
          },
        ],
      },
    });
    const captured = captureCustomPatternFromWorkspace(
      { ...base, weaves: [h] },
      { title: 'Seguridad', captureMode: 'with-data', sourceKind: 'selection', hiloIds: ['h-sec'] }
    );
    const payload = buildTramaPatternExportPayload(captured);
    expect(detectJsonImportKind(payload)).toBe('trama-patron');

    const parsed = parseTramaPatternFile(JSON.stringify(payload));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const objs = parsed.pattern.hilos[0].lienzo.objects;
    const rt = objs.find((o) => o.type === 'richtext')!;
    expect(rt.text).not.toContain('<script');
    expect(rt.text).not.toContain('onerror');
    expect(rt.text).toContain('Hola');

    expect(objs.find((o) => o.type === 'markdown')!.text).toContain('<script>keep-md</script>');
    expect(objs.find((o) => o.type === 'code-snippet')!.text).toContain('<script>ok</script>');
    expect(objs.find((o) => o.type === 'html')!.text).toContain('<script>window.x=1</script>');

    // Rechazo atómico de archivo inválido
    expect(parseTramaPatternFile('{bad json').ok).toBe(false);
    expect(parseTramaPatternFile(JSON.stringify({ format: 'otro', version: 1 })).ok).toBe(false);
  });

  it('C2.2 + m2 + R2-A1: collectReferencedMediaUris y rehydrateTramaBackup incluyen customPatterns', async () => {
    const base = createInitialWorkspaceState();
    const h = makeTestWeave({
      id: 'h-med',
      nodes: [
        makeTestCard({
          id: 'n-m',
          media: { kind: 'image', url: 'media://node-img-1', name: 'foto.png' },
        }),
      ],
      lienzo: {
        ...createEmptyLienzoState(),
        objects: [
          {
            id: 'o-img',
            type: 'image',
            url: 'media://lienzo-img-2',
            x: 0,
            y: 0,
            width: 240,
            height: 160,
          },
        ],
      },
    });
    const pat = captureCustomPatternFromWorkspace(
      { ...base, weaves: [h] },
      { title: 'Con Media', captureMode: 'with-data', sourceKind: 'selection', hiloIds: ['h-med'] }
    );
    let st = saveCustomPatternOp(base, pat);

    const refs = collectReferencedMediaUris(st);
    expect(refs.has('media://node-img-1')).toBe(true);
    expect(refs.has('media://lienzo-img-2')).toBe(true);

    // Simular respaldo con media embebida y rehidratación con nuevos URIs
    const backup = await buildTramaBackupPayload(st, { includeMedia: false });
    backup.media = {
      'media://node-img-1': { mimeType: 'image/png', dataUrl: 'data:image/png;base64,AAAA' },
      'media://lienzo-img-2': { mimeType: 'image/png', dataUrl: 'data:image/png;base64,BBBB' },
    };
    let counter = 0;
    const restored = await rehydrateTramaBackup(backup, async (blob) => {
      counter += 1;
      const id = `rehydrated-${counter}`;
      return {
        id,
        uri: `media://${id}`,
        size: blob.size,
        mimeType: blob.type || 'image/png',
      };
    });

    const restoredPat = restored.customPatterns?.[0];
    expect(restoredPat).toBeDefined();
    expect(restoredPat?.hilos[0].nodes[0].media?.url).toMatch(/^media:\/\/rehydrated-/);
    expect(restoredPat?.hilos[0].lienzo.objects[0].url).toMatch(/^media:\/\/rehydrated-/);

    // Validación pura en migrateWorkspaceWithReport descarta entradas inválidas sin romper el resto
    const report = migrateWorkspaceWithReport({
      ...st,
      customPatterns: [{ broken: true }, pat],
    });
    expect(report.state.customPatterns).toHaveLength(1);
    expect(report.state.customPatterns?.[0].id).toBe(pat.id);

    st = deleteCustomPatternOp(st, pat.id);
    expect(st.customPatterns).toBeUndefined();
  });

  it('P4 — A2 redirección en hiloImporters + round-trip completo Patrón curado -> captura -> trama-patron -> respaldo -> 2da aplicación -> reversión', async () => {
    const base = createInitialWorkspaceState();
    const pat1 = BUILTIN_PATTERNS.find((p) => p.id === 'pat-obra-residencial')!;

    // 1) Aplicar Patrón curado #1
    const inst1 = instantiateBuiltinPattern(pat1, 'sample', {
      folderName: 'Casa Patagonia',
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });
    const { state: after1 } = applyPatternToWorkspaceOp(base, inst1);

    // 2) Capturar la carpeta recién creada como Patrón propio y exportarlo a trama-patron (.json)
    const captured = captureCustomPatternFromWorkspace(after1, {
      title: 'Plantilla Estudio Casa',
      captureMode: 'structure-only',
      sourceKind: 'folder',
      folderId: inst1.folder.id,
    });
    const exportedJson = JSON.stringify(buildTramaPatternExportPayload(captured));

    // A2: intentar importar trama-patron desde el importador local de un Hilo devuelve redirección clara
    const redirected = parseHiloImportFile('mi-patron.json', exportedJson);
    expect(redirected.kind).toBe('full-backup-redirect');
    if (redirected.kind === 'full-backup-redirect') {
      expect(redirected.message).toContain('Patrón de Sistema');
      expect(redirected.message).toContain('Patrones de Sistema');
    }

    // 3) Importar vía parseTramaPatternFile -> guardar en WorkspaceState -> respaldo completo -> rehidratar
    const parsed = parseTramaPatternFile(exportedJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const withCustom = saveCustomPatternOp(after1, parsed.pattern);
    const backup = await buildTramaBackupPayload(withCustom, { includeMedia: false });
    const restored = await rehydrateTramaBackup(backup);
    expect(restored.customPatterns).toHaveLength(1);
    expect(restored.customPatterns?.[0].title).toBe('Plantilla Estudio Casa');

    // 4) Aplicar una segunda instancia del Patrón propio en zona libre (sin solapar con la primera carpeta)
    const inst2 = instantiateCustomPattern(restored.customPatterns![0], {
      folderName: 'Casa Patagonia 2',
      existingWeaves: restored.weaves,
      existingFolders: restored.folders,
      entramado: restored.entramado,
    });
    const maxFirstRight = Math.max(
      ...inst1.weaves.map((w) => inst1.entramadoPositions[w.id].x + ENTRAMADO_NODE_W),
      ...inst1.entramadoPortals.map((p) => p.x + p.width)
    );
    const minSecondLeft = Math.min(
      ...inst2.weaves.map((w) => inst2.entramadoPositions[w.id].x),
      ...inst2.entramadoPortals.map((p) => p.x)
    );
    expect(minSecondLeft).toBeGreaterThan(maxFirstRight);

    const { state: after2, receipt: receipt2 } = applyPatternToWorkspaceOp(restored, inst2);
    expect(after2.weaves.length).toBe(restored.weaves.length + inst2.weaves.length);

    // 5) Revertir atómicamente la segunda aplicación dejando intacta la primera carpeta y el Patrón guardado
    const reverted = revertPatternApplyOp(after2, receipt2);
    expect(reverted.weaves.length).toBe(restored.weaves.length);
    expect(reverted.folders.length).toBe(restored.folders.length);
    expect(reverted.customPatterns).toHaveLength(1);
  });
});

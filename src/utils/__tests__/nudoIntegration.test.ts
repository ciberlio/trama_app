// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createInitialWorkspaceState, type WeaveSpace } from '../../data/store';
import { createEmptyLienzoState } from '../../types/lienzo';
import { exportHiloCompleteJson, parseHiloImportFile } from '../hiloImporters';
import { evaluateLienzoNudos } from '../nudoEngine';
import {
  buildTramaPatternExportPayload,
  captureCustomPatternFromWorkspace,
  instantiateCustomPattern,
  parseTramaPatternFile,
} from '../patternOps';
import {
  canInsertPocketItemInVistas,
  createPocketItemFromLienzoObject,
  materializePocketItemForLienzo,
} from '../pocketOps';

const FIXED_NOW = new Date(2026, 11, 8, 12, 0, 0).getTime();

describe('Nudos — Integración Export/Import (R2-M2, A5, B4, Bolsillo)', () => {
  it('exportHiloCompleteJson limpia sourceHiloId local (R2-M2) y preserva/remapea Nudos al reimportar', () => {
    const hilo: WeaveSpace = {
      id: 'hilo-orig-99',
      title: 'Presupuesto Obra',
      description: '',
      folderId: null,
      starred: false,
      trashed: false,
      updatedAt: FIXED_NOW,
      lastView: 'table',
      lastMode: 'lienzo',
      edges: [],
      strokes: [],
      nodes: [
        {
          id: 'c1',
          title: 'Partida 1',
          notes: '',
          x: 0,
          y: 0,
          color: '#f4e8d0',
          status: 'In Progress',
          priority: 'High',
          startDate: '2026-12-01',
          dueDate: '2026-12-20',
          tags: [],
          kind: 'card',
          properties: [
            { id: 'p1', name: 'Presupuesto', type: 'number', value: 250000 },
            { id: 'p2', name: 'Moneda', type: 'select', value: '$ARS' },
          ],
        },
      ],
      lienzo: {
        ...createEmptyLienzoState(),
        objects: [
          {
            id: 'obj-view',
            type: 'hilo-view',
            viewKind: 'table',
            sourceHiloId: 'hilo-orig-99', // Auto-referencial
            x: 0,
            y: 0,
            width: 400,
            height: 260,
          },
          {
            id: 'obj-roll',
            type: 'nudo-rollup',
            x: 480,
            y: 0,
            width: 380,
            height: 240,
            nudoRollupConfig: {
              autoGroupCurrency: true,
              metrics: [
                {
                  id: 'm1',
                  key: 'presup',
                  label: 'Presupuesto',
                  kind: 'aggregate',
                  op: 'sum',
                  column: 'Presupuesto',
                  format: 'currency',
                },
              ],
            },
          },
        ],
        connectors: [
          {
            id: 'conn-1',
            fromId: 'obj-view',
            toId: 'obj-roll',
            kind: 'nudo',
            nudo: { mode: 'data', filters: [] },
          },
        ],
      },
    };

    const json = exportHiloCompleteJson(hilo);
    const parsedRaw = JSON.parse(json) as { hilo: { lienzo: { objects: Array<{ sourceHiloId?: string }> } } };
    expect(parsedRaw.hilo.lienzo.objects[0].sourceHiloId).toBeUndefined();

    const imported = parseHiloImportFile('presupuesto.json', json);
    expect(imported.kind).toBe('cards-graph');
    if (imported.kind !== 'cards-graph') return;

    const newHilo: WeaveSpace = {
      ...hilo,
      id: 'hilo-destino-nuevo',
      nodes: imported.nodes,
      lienzo: imported.lienzo ?? createEmptyLienzoState(),
    };
    const evalRes = evaluateLienzoNudos(newHilo.lienzo!, newHilo, [newHilo], [], FIXED_NOW);
    const rollupObj = newHilo.lienzo!.objects.find((o) => o.type === 'nudo-rollup')!;
    expect(evalRes.rollupResults[rollupObj.id].status).toBe('ok');
    expect(evalRes.rollupResults[rollupObj.id].groups[0].groupKey).toBe('$ARS');
    expect(evalRes.rollupResults[rollupObj.id].groups[0].values[0].value).toBe(250000);
  });

  it('trama-patron preserva Nudos con clonado profundo (A5), degrada conectores rotos (B4) y tolera structure-only', () => {
    const ws = createInitialWorkspaceState(FIXED_NOW);
    const opHilo: WeaveSpace = {
      id: 'h-op',
      title: 'Operativo',
      description: '',
      folderId: 'fld-test',
      starred: false,
      trashed: false,
      updatedAt: FIXED_NOW,
      lastView: 'table',
      lastMode: 'vistas',
      edges: [],
      strokes: [],
      nodes: [
        {
          id: 'n-1',
          title: 'Item A',
          notes: '',
          x: 0,
          y: 0,
          color: '#f4e8d0',
          status: 'Done',
          priority: 'High',
          startDate: '2026-12-01',
          dueDate: '2026-12-10',
          tags: [],
          kind: 'card',
          properties: [{ id: 'pp1', name: 'Monto', type: 'number', value: 1200 }],
        },
        {
          id: 'n-2',
          title: 'Item B (descartado en structure-only)',
          notes: '',
          x: 200,
          y: 0,
          color: '#f4e8d0',
          status: 'Backlog',
          priority: 'Low',
          startDate: '2026-12-01',
          dueDate: '2026-12-12',
          tags: [],
          kind: 'card',
          properties: [{ id: 'pp2', name: 'Monto', type: 'number', value: 300 }],
        },
      ],
      lienzo: createEmptyLienzoState(),
    };
    const execHilo: WeaveSpace = {
      id: 'h-exec',
      title: 'Panel Ejecutivo',
      description: '',
      folderId: 'fld-test',
      starred: false,
      trashed: false,
      updatedAt: FIXED_NOW,
      lastView: 'mindmap',
      lastMode: 'lienzo',
      edges: [],
      strokes: [],
      nodes: [],
      lienzo: {
        ...createEmptyLienzoState(),
        objects: [
          { id: 'ref-1', type: 'hilo-ref', targetHiloId: 'h-op', x: 0, y: 0, width: 220, height: 100 },
          {
            id: 'roll-1',
            type: 'nudo-rollup',
            x: 320,
            y: 0,
            width: 340,
            height: 220,
            nudoRollupConfig: {
              autoGroupCurrency: false,
              groupByColumn: '',
              metrics: [{ id: 'm1', key: 'total', label: 'Monto', kind: 'aggregate', op: 'sum', column: 'Monto' }],
            },
          },
          { id: 'hc-a', type: 'hilo-card', sourceHiloId: 'h-op', targetCardId: 'n-1', x: 0, y: 200, width: 200, height: 100 },
          { id: 'hc-b', type: 'hilo-card', sourceHiloId: 'h-op', targetCardId: 'n-2', x: 320, y: 200, width: 200, height: 100 },
        ],
        connectors: [
          { id: 'cn-data', fromId: 'ref-1', toId: 'roll-1', kind: 'nudo', nudo: { mode: 'data', filters: [] } },
          {
            id: 'cn-rule',
            fromId: 'hc-a',
            toId: 'hc-b',
            kind: 'nudo',
            nudo: {
              mode: 'rule',
              rule: {
                scope: 'card-to-card',
                conditions: [{ id: 'fc1', field: 'status', op: 'eq', value: 'Done' }],
                action: { kind: 'set-status', value: 'Done' },
              },
            },
          },
        ],
      },
    };
    ws.folders = [{ id: 'fld-test', name: 'Carpeta Test', color: '#2a9d8f' }];
    ws.weaves = [opHilo, execHilo];

    const captured = captureCustomPatternFromWorkspace(ws, {
      title: 'Mi Patrón Nudos',
      description: 'Test',
      sourceKind: 'folder',
      folderId: 'fld-test',
      captureMode: 'with-data',
    });
    expect(captured).not.toBeNull();

    // Mutar el conector original en memoria no debe alterar el capturado (clonado profundo A5)
    execHilo.lienzo!.connectors[0].nudo!.filters!.push({ id: 'mut', field: 'title', op: 'eq', value: 'X' });
    const capturedExec = captured!.hilos.find((h) => h.title === 'Panel Ejecutivo')!;
    expect(capturedExec.lienzo.connectors[0].nudo?.filters).toHaveLength(0);

    // Export + inyectar un conector roto para validar degradación B4 en parseTramaPatternFile
    const payload = buildTramaPatternExportPayload(captured!);
    payload.pattern.hilos[1].lienzo.connectors.push({
      id: 'bad-nudo',
      fromId: 'ref-1',
      toId: 'roll-1',
      kind: 'nudo',
    });
    const parsed = parseTramaPatternFile(JSON.stringify(payload));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const badConn = parsed.pattern.hilos[1].lienzo.connectors.find((c) => c.id === 'bad-nudo');
    expect(badConn?.kind).toBe('arrow');

    // Instanciar Patrón y verificar que el Rollup sigue sumando 1200 sobre el nuevo Hilo remapeado
    const inst = instantiateCustomPattern(parsed.pattern, {
      existingWeaves: ws.weaves,
      existingFolders: ws.folders,
      entramado: ws.entramado,
      folderName: 'Clon',
      now: FIXED_NOW,
    });
    const instExec = inst.weaves.find((w) => w.title === 'Panel Ejecutivo')!;
    const evalRes = evaluateLienzoNudos(instExec.lienzo!, instExec, inst.weaves, ws.cardLabels, FIXED_NOW);
    const rollObj = instExec.lienzo!.objects.find((o) => o.type === 'nudo-rollup')!;
    expect(evalRes.rollupResults[rollObj.id].groups[0].values[0].value).toBe(1500);

    // También validar structure-only (hilo-card queda sin targetCardId -> unassigned sin errores, A5)
    const structCaptured = captureCustomPatternFromWorkspace(ws, {
      title: 'Solo Estructura',
      description: '',
      sourceKind: 'folder',
      folderId: 'fld-test',
      captureMode: 'structure-only',
    });
    const structInst = instantiateCustomPattern(structCaptured, {
      existingWeaves: ws.weaves,
      existingFolders: ws.folders,
      entramado: ws.entramado,
      folderName: 'Struct',
      now: FIXED_NOW,
    });
    const structExec = structInst.weaves.find((w) => w.title === 'Panel Ejecutivo')!;
    const structEval = evaluateLienzoNudos(structExec.lienzo!, structExec, structInst.weaves, ws.cardLabels, FIXED_NOW);
    const ruleConn = structExec.lienzo!.connectors.find((c) => c.nudo?.mode === 'rule')!;
    expect(structEval.ruleResults[ruleConn.id].status).toBe('unassigned');
  });

  it('Bolsillo bloquea receptores Nudo en Vistas y clona profundamente sus configs al materializar en Lienzo', () => {
    const rollupObj = {
      id: 'orig-r',
      type: 'nudo-rollup' as const,
      x: 10,
      y: 20,
      width: 380,
      height: 260,
      title: 'Resumen',
      nudoRollupConfig: {
        autoGroupCurrency: true,
        metrics: [{ id: 'm1', key: 'sum_p', label: 'Presup.', kind: 'aggregate' as const, op: 'sum' as const, column: 'Presupuesto' }],
      },
    };
    const pocketDraft = createPocketItemFromLienzoObject(rollupObj, 'h1', 'Hilo 1', FIXED_NOW);
    const pocketItem = { ...pocketDraft, id: 'pk-1' };
    expect(canInsertPocketItemInVistas(pocketItem)).toBe(false);

    const materialized = materializePocketItemForLienzo(pocketItem, { x: 200, y: 200 }, 'h1', []);
    expect(materialized.kind).toBe('free-object');
    expect(materialized.object.type).toBe('nudo-rollup');
    expect(materialized.object.id).not.toBe('orig-r');
    expect(materialized.object.nudoRollupConfig?.metrics[0].id).not.toBe('m1');
    expect(materialized.object.nudoRollupConfig?.metrics[0].column).toBe('Presupuesto');
  });
});

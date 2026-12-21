// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { BUILTIN_PATTERNS } from '../../data/patterns/catalog';
import {
  createInitialWorkspaceState,
  migrateWorkspaceWithReport,
} from '../../data/store';
import {
  addCardsOp,
  applyLienzoCommandOp,
  applyPatternToWorkspaceOp,
  invertLienzoCommand,
  revertPatternApplyOp,
} from '../../data/workspaceOps';
import type { LienzoConnector, LienzoObject } from '../../types/lienzo';
import {
  ADVANCED_MAP_MIN_GAP,
  buildConvertToAdvancedMapCommand,
  buildSyncAdvancedMapCommand,
} from '../advancedMapBuilder';
import { newId } from '../ids';
import { evaluateLienzoNudos } from '../nudoEngine';
import { instantiateBuiltinPattern } from '../patternOps';
import {
  WEB_COLLAPSED_HEIGHT,
  projectWebpageObjectBounds,
  resolveWebEmbed,
} from '../webEmbedResolver';

const FIXED_NOW = new Date(2026, 11, 21, 15, 30, 0).getTime();

describe('Workflow State E2E — Flujo Integrado Multi-Escala (P6.2)', () => {
  it('ejecuta Patrón -> Mapa Avanzado -> Tarjeta Web + Nudo -> Sync -> Undo/Redo H1 -> JSON Roundtrip -> Revertir Patrón', () => {
    // 1. Estado limpio inicial + despliegue aditivo del Patrón #1 (Obra Residencial Integral)
    const initialState = createInitialWorkspaceState(FIXED_NOW);
    const initialWeaveCount = initialState.weaves.length;

    const obraPattern = BUILTIN_PATTERNS.find((p) => p.id === 'pat-obra-residencial')!;
    const instantiated = instantiateBuiltinPattern(obraPattern, 'sample', {
      existingWeaves: initialState.weaves,
      existingFolders: initialState.folders,
      entramado: initialState.entramado,
      now: FIXED_NOW,
    });
    const { state: afterPattern, receipt } = applyPatternToWorkspaceOp(
      initialState,
      instantiated,
      FIXED_NOW
    );

    expect(afterPattern.weaves.length).toBe(initialWeaveCount + obraPattern.hilos.length);
    const execHilo = afterPattern.weaves.find((w) => w.id === receipt.executiveHiloId)!;
    expect(execHilo).toBeDefined();

    // Evaluar Nudos del Panel Ejecutivo recién desplegado: 0 ciclos y todos los receptores sanos
    const execEval = evaluateLienzoNudos(
      execHilo.lienzo!,
      execHilo,
      afterPattern.weaves,
      afterPattern.cardLabels,
      FIXED_NOW
    );
    expect(
      Object.values(execEval.connectorStates).every(
        (s) => s.status !== 'cycle-error' && s.status !== 'depth-error'
      )
    ).toBe(true);
    for (const roll of Object.values(execEval.rollupResults)) {
      expect(roll.status).toBe('ok');
    }

    // 2. Abrir Hilo operativo de Presupuesto, agregar bloque Mapa vivo + Tarjeta Web Drive + Rollup Nudo
    const budgetHilo = afterPattern.weaves.find((w) =>
      w.title.includes('Presupuesto y Certificación')
    )!;
    expect(budgetHilo.nodes.length).toBeGreaterThan(3);

    const liveMapBlock: LienzoObject = {
      id: newId('obj'),
      type: 'hilo-view',
      viewKind: 'mindmap',
      x: 120,
      y: 140,
      width: 540,
      height: 360,
      title: 'Mapa de Partidas',
    };
    const driveWebCard: LienzoObject = {
      id: newId('obj'),
      type: 'webpage',
      x: 120,
      y: 40,
      width: 560,
      height: 420,
      title: 'Pliego Drive',
      url: 'https://drive.google.com/file/d/1PliegoObraXYZ/view?usp=sharing',
    };
    const rollupReceptor: LienzoObject = {
      id: newId('obj'),
      type: 'nudo-rollup',
      x: 1600,
      y: 140,
      width: 360,
      height: 240,
      title: 'Rollup Mapa Avanzado',
      nudoRollupConfig: {
        autoGroupCurrency: true,
        metrics: [
          {
            id: newId('nm'),
            key: 'presup',
            label: 'Presupuesto',
            kind: 'aggregate',
            op: 'sum',
            column: 'Presupuesto',
            format: 'currency',
          },
        ],
      },
    };

    const resolvedDrive = resolveWebEmbed(driveWebCard.url);
    expect(resolvedDrive?.provider).toBe('google-drive-file');
    expect(resolvedDrive?.embedUrl).toBe('https://drive.google.com/file/d/1PliegoObraXYZ/preview');

    let ws = applyLienzoCommandOp(afterPattern, budgetHilo.id, {
      type: 'addObjects',
      objects: [liveMapBlock, driveWebCard, rollupReceptor],
    });

    // 3. Convertir Mapa vivo en Mapa Avanzado en 1 batch atómico
    const currentBudget = ws.weaves.find((w) => w.id === budgetHilo.id)!;
    const convertRes = buildConvertToAdvancedMapCommand({
      mapObj: liveMapBlock,
      currentHiloId: currentBudget.id,
      sourceHilo: currentBudget,
      lienzo: currentBudget.lienzo!,
    });
    expect(convertRes).not.toBeNull();

    const preConvertSnapshot = currentBudget.lienzo!;
    ws = applyLienzoCommandOp(ws, currentBudget.id, convertRes!.command);

    const postConvertHilo = ws.weaves.find((w) => w.id === currentBudget.id)!;
    const advFrame = postConvertHilo.lienzo!.objects.find((o) => o.id === convertRes!.frameId)!;
    expect(advFrame.advancedMapFrame).toBe(true);

    const advCards = postConvertHilo.lienzo!.objects.filter(
      (o) => o.advancedMapFrameId === advFrame.id
    );
    expect(advCards.length).toBe(convertRes!.cardsCount);

    // Verificar 0 solapamientos entre las tarjetas del Mapa Avanzado
    for (let i = 0; i < advCards.length; i++) {
      for (let j = i + 1; j < advCards.length; j++) {
        const a = advCards[i];
        const b = advCards[j];
        const sepX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
        const sepY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
        expect(Math.max(sepX, sepY)).toBeGreaterThanOrEqual(ADVANCED_MAP_MIN_GAP);
      }
    }

    // 4. Undo H1 y Redo H1 sobre la conversión atómica
    const undoConvert = invertLienzoCommand(convertRes!.command);
    ws = applyLienzoCommandOp(ws, currentBudget.id, undoConvert);
    expect(
      ws.weaves
        .find((w) => w.id === currentBudget.id)!
        .lienzo!.objects.map((o) => o.id)
        .sort()
    ).toEqual(preConvertSnapshot.objects.map((o) => o.id).sort());

    ws = applyLienzoCommandOp(ws, currentBudget.id, convertRes!.command);

    // 5. Conectar 2 tarjetas vivas del Mapa Avanzado al receptor Rollup mediante Nudos de datos
    const nudoConn1: LienzoConnector = {
      id: newId('conn'),
      fromId: advCards[0].id,
      toId: rollupReceptor.id,
      kind: 'nudo',
      nudo: { mode: 'data' },
    };
    const nudoConn2: LienzoConnector = {
      id: newId('conn'),
      fromId: advCards[1].id,
      toId: rollupReceptor.id,
      kind: 'nudo',
      nudo: { mode: 'data' },
    };
    ws = applyLienzoCommandOp(ws, currentBudget.id, {
      type: 'batch',
      commands: [
        { type: 'addConnector', connector: nudoConn1 },
        { type: 'addConnector', connector: nudoConn2 },
      ],
    });

    // 6. Agregar nueva tarjeta operativa y sincronizar el Marco de Mapa Avanzado (usando bounds proyectados colapsados)
    const newOpCardId = newId('n');
    ws = addCardsOp(ws, currentBudget.id, [
      {
        id: newOpCardId,
        title: 'Partida Adicional Sincronizada',
        notes: '',
        x: 420,
        y: 520,
        color: '#48a788',
        status: 'In Progress',
        priority: 'High',
        startDate: '2026-12-21',
        dueDate: '2026-12-30',
        tags: [],
        kind: 'card',
        properties: [
          { id: newId('prop'), name: 'Presupuesto', type: 'number', value: 500000 },
          { id: newId('prop'), name: 'Moneda', type: 'select', value: '$ARS' },
        ],
      },
    ]);

    const beforeSyncHilo = ws.weaves.find((w) => w.id === currentBudget.id)!;
    const projectedBounds = beforeSyncHilo.lienzo!.objects.map((o) =>
      projectWebpageObjectBounds(o, false)
    );
    const projectedWeb = projectedBounds.find((o) => o.id === driveWebCard.id)!;
    expect(projectedWeb.height).toBe(WEB_COLLAPSED_HEIGHT);

    const syncRes = buildSyncAdvancedMapCommand({
      frameObj: beforeSyncHilo.lienzo!.objects.find((o) => o.id === advFrame.id)!,
      currentHilo: beforeSyncHilo,
      allWeaves: ws.weaves,
      lienzo: beforeSyncHilo.lienzo!,
      projectedObjects: projectedBounds,
    });
    expect(syncRes.status).toBe('synced');
    if (syncRes.status !== 'synced') return;
    expect(syncRes.addedCardsCount).toBe(1);

    ws = applyLienzoCommandOp(ws, currentBudget.id, syncRes.command);

    // 7. Serializar workspace completo -> migrateWorkspaceWithReport -> re-evaluar Nudos e integridad referencial
    const rawJson = JSON.stringify(ws);
    const { state: rehydrated, droppedWeavesCount } = migrateWorkspaceWithReport(
      JSON.parse(rawJson)
    );
    expect(droppedWeavesCount).toBe(0);

    const rehydratedBudget = rehydrated.weaves.find((w) => w.id === currentBudget.id)!;
    const rehydratedWeb = rehydratedBudget.lienzo!.objects.find((o) => o.id === driveWebCard.id)!;
    // El tamaño expandido persistido jamás fue sobrescrito por la proyección colapsada (C-1)
    expect(rehydratedWeb.width).toBe(560);
    expect(rehydratedWeb.height).toBe(420);

    const budgetNudoEval = evaluateLienzoNudos(
      rehydratedBudget.lienzo!,
      rehydratedBudget,
      rehydrated.weaves,
      rehydrated.cardLabels,
      FIXED_NOW
    );
    expect(
      Object.values(budgetNudoEval.connectorStates).every(
        (s) => s.status !== 'cycle-error' && s.status !== 'depth-error'
      )
    ).toBe(true);
    expect(budgetNudoEval.rollupResults[rollupReceptor.id].status).toBe('ok');
    expect(budgetNudoEval.rollupResults[rollupReceptor.id].totalRows).toBe(2);

    // Verificar 0 conectores huérfanos en todos los Lienzos del workspace rehidratado
    for (const w of rehydrated.weaves) {
      if (!w.lienzo) continue;
      const objIds = new Set(w.lienzo.objects.map((o) => o.id));
      for (const c of w.lienzo.connectors) {
        expect(objIds.has(c.fromId)).toBe(true);
        expect(objIds.has(c.toId)).toBe(true);
      }
    }

    // 8. Revertir atómicamente el Patrón restaura exactamente el conteo inicial de Hilos
    const reverted = revertPatternApplyOp(rehydrated, receipt);
    expect(reverted.weaves.length).toBe(initialWeaveCount);
  });
});

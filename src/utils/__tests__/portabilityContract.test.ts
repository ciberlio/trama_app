// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  createInitialWorkspaceState,
  migrateWorkspaceWithReport,
  type WeaveSpace,
} from '../../data/store';
import {
  createEmptyLienzoState,
  type LienzoObject,
} from '../../types/lienzo';
import { exportHiloCompleteJson, parseHiloImportFile } from '../hiloImporters';
import { remapIds } from '../ids';
import {
  captureCustomPatternFromWorkspace,
  instantiateCustomPattern,
} from '../patternOps';
import {
  createPocketItemFromLienzoObject,
  materializePocketItemForLienzo,
} from '../pocketOps';

const FIXED_NOW = new Date(2026, 11, 21, 12, 0, 0).getTime();

/**
 * Matriz exhaustiva en tiempo de compilación (`Required<LienzoObject>`):
 * Si cualquier desarrollador o agente agrega un nuevo campo opcional a `LienzoObject`
 * en `src/types/lienzo.ts`, `npx.cmd tsc -b` fallará inmediatamente aquí hasta que
 * el campo sea registrado y validado en todas las rutas de portabilidad.
 */
function buildExhaustiveLienzoObject(frameId: string, hiloId: string, cardId: string): Required<LienzoObject> {
  return {
    id: 'obj-exhaustive-1',
    type: 'hilo-card',
    x: 120,
    y: 160,
    width: 320,
    height: 240,
    title: 'Objeto Canónico de Portabilidad',
    text: 'Texto base',
    color: '#f4e8d0',
    textColor: '#463f39',
    borderColor: '#ee7c2b',
    borderWidth: 3,
    borderStyle: 'solid',
    fontSize: 14,
    textAlign: 'left',
    fontWeight: 'bold',
    opacity: 0.95,
    rotation: 0,
    locked: false,
    shapeKind: 'rounded',
    rows: [
      ['Col A', 'Col B'],
      ['10', '20'],
    ],
    swimlaneOrientation: 'horizontal',
    swimlaneHeaderSize: 132,
    matrixSize: 2,
    flowchartArrowDirs: ['right', 'both'],
    kanbanColumns: [
      {
        id: 'kcol-1',
        title: 'Por hacer',
        cards: [{ id: 'kcard-1', text: 'Tarea K', tag: 'obra' }],
      },
    ],
    ganttTasks: [
      { id: 'gt-1', name: 'Etapa 1', start: 0, duration: 5, color: '#ee7c2b', progress: 50 },
    ],
    hubRecords: [
      { id: 'hr-1', name: 'Registro 1', status: 'Activo', owner: 'Ana', priority: 'Alta' },
    ],
    url: 'https://docs.google.com/document/d/DocPortability123/preview',
    language: 'typescript',
    diagramKind: 'flow',
    chartKind: 'bar',
    chartData: [{ label: 'E1', value: 100, value2: 80 }],
    chartSeriesLabels: ['Presupuesto', 'Ejecutado'],
    chartBinding: {
      mode: 'by-status',
      sourceHiloId: hiloId,
      originBlockId: 'blk-origin-1',
      filterLabels: ['Estructura'],
    },
    processNodes: [{ id: 'pn-1', label: 'Inicio', shape: 'start', x: 10, y: 10 }],
    processEdges: [{ id: 'pe-1', fromId: 'pn-1', toId: 'pn-1', label: 'Loop' }],
    calendarEvents: [{ id: 'ce-1', date: '2026-12-21', title: 'Entrega', color: '#2a9d8f' }],
    hubView: 'table',
    equationMode: 'calc',
    points: [
      { x: 0, y: 0 },
      { x: 25, y: 40 },
    ],
    viewKind: 'mindmap',
    deckSubViews: ['table', 'kanban'],
    sourceHiloId: hiloId,
    originBlockId: 'blk-origin-1',
    filterLabels: ['Estructura', 'Instalaciones'],
    visibleColumns: ['Código', 'Presupuesto'],
    groupBy: 'status',
    columnOrder: ['Código', 'Presupuesto', 'Moneda'],
    targetCardId: cardId,
    targetHiloId: hiloId,
    nudoTableConfig: {
      visibleColumns: ['Código', 'Presupuesto'],
      showSourceColumn: true,
      sortBy: 'Código',
      sortDir: 'asc',
      maxRows: 50,
    },
    nudoRollupConfig: {
      groupByColumn: 'Moneda',
      autoGroupCurrency: true,
      metrics: [
        {
          id: 'nm-1',
          key: 'total_p',
          label: 'Total Presupuesto',
          kind: 'aggregate',
          op: 'sum',
          column: 'Presupuesto',
          filters: [{ id: 'nf-1', field: 'status', op: 'neq', value: 'Backlog' }],
          format: 'currency',
        },
      ],
    },
    nudoAlertsConfig: {
      rules: [
        {
          id: 'na-1',
          label: 'Vencidos',
          kind: 'overdue',
          filters: [{ id: 'nf-2', field: 'priority', op: 'eq', value: 'High' }],
          severity: 'critical',
          suggestedAction: { kind: 'set-priority', value: 'High' },
        },
      ],
    },
    chartNudoConfig: {
      groupBy: 'Etapa',
      valueOp: 'sum',
      valueColumn: 'Presupuesto',
      value2Column: 'Ejecutado',
      currencyFilter: '$ARS',
    },
    webBookmarkOnly: true,
    webDriveFolderView: 'list',
    advancedMapFrame: true,
    advancedMapFrameId: frameId,
    advancedMapFilterStatuses: ['Backlog', 'In Progress'],
    updatedAt: FIXED_NOW,
  };
}

function assertNoSharedMutableRefs(original: Required<LienzoObject>, copy: LienzoObject): void {
  expect(copy).not.toBe(original);
  if (copy.rows) {
    expect(copy.rows).not.toBe(original.rows);
    expect(copy.rows[0]).not.toBe(original.rows[0]);
  }
  if (copy.flowchartArrowDirs) expect(copy.flowchartArrowDirs).not.toBe(original.flowchartArrowDirs);
  if (copy.kanbanColumns) {
    expect(copy.kanbanColumns).not.toBe(original.kanbanColumns);
    expect(copy.kanbanColumns[0]).not.toBe(original.kanbanColumns[0]);
    expect(copy.kanbanColumns[0].cards).not.toBe(original.kanbanColumns[0].cards);
    expect(copy.kanbanColumns[0].cards[0]).not.toBe(original.kanbanColumns[0].cards[0]);
  }
  if (copy.ganttTasks) {
    expect(copy.ganttTasks).not.toBe(original.ganttTasks);
    expect(copy.ganttTasks[0]).not.toBe(original.ganttTasks[0]);
  }
  if (copy.hubRecords) {
    expect(copy.hubRecords).not.toBe(original.hubRecords);
    expect(copy.hubRecords[0]).not.toBe(original.hubRecords[0]);
  }
  if (copy.chartData) {
    expect(copy.chartData).not.toBe(original.chartData);
    expect(copy.chartData[0]).not.toBe(original.chartData[0]);
  }
  if (copy.chartSeriesLabels) expect(copy.chartSeriesLabels).not.toBe(original.chartSeriesLabels);
  if (copy.chartBinding) {
    expect(copy.chartBinding).not.toBe(original.chartBinding);
    if (copy.chartBinding.filterLabels) {
      expect(copy.chartBinding.filterLabels).not.toBe(original.chartBinding.filterLabels);
    }
  }
  if (copy.processNodes) {
    expect(copy.processNodes).not.toBe(original.processNodes);
    expect(copy.processNodes[0]).not.toBe(original.processNodes[0]);
  }
  if (copy.processEdges) {
    expect(copy.processEdges).not.toBe(original.processEdges);
    expect(copy.processEdges[0]).not.toBe(original.processEdges[0]);
  }
  if (copy.calendarEvents) {
    expect(copy.calendarEvents).not.toBe(original.calendarEvents);
    expect(copy.calendarEvents[0]).not.toBe(original.calendarEvents[0]);
  }
  if (copy.points) {
    expect(copy.points).not.toBe(original.points);
    expect(copy.points[0]).not.toBe(original.points[0]);
  }
  if (copy.deckSubViews) expect(copy.deckSubViews).not.toBe(original.deckSubViews);
  if (copy.filterLabels) expect(copy.filterLabels).not.toBe(original.filterLabels);
  if (copy.visibleColumns) expect(copy.visibleColumns).not.toBe(original.visibleColumns);
  if (copy.columnOrder) expect(copy.columnOrder).not.toBe(original.columnOrder);
  if (copy.advancedMapFilterStatuses) {
    expect(copy.advancedMapFilterStatuses).not.toBe(original.advancedMapFilterStatuses);
  }
  if (copy.nudoTableConfig) {
    expect(copy.nudoTableConfig).not.toBe(original.nudoTableConfig);
    if (copy.nudoTableConfig.visibleColumns) {
      expect(copy.nudoTableConfig.visibleColumns).not.toBe(original.nudoTableConfig.visibleColumns);
    }
  }
  if (copy.nudoRollupConfig) {
    expect(copy.nudoRollupConfig).not.toBe(original.nudoRollupConfig);
    expect(copy.nudoRollupConfig.metrics).not.toBe(original.nudoRollupConfig.metrics);
    expect(copy.nudoRollupConfig.metrics[0]).not.toBe(original.nudoRollupConfig.metrics[0]);
  }
  if (copy.nudoAlertsConfig) {
    expect(copy.nudoAlertsConfig).not.toBe(original.nudoAlertsConfig);
    expect(copy.nudoAlertsConfig.rules).not.toBe(original.nudoAlertsConfig.rules);
    expect(copy.nudoAlertsConfig.rules[0]).not.toBe(original.nudoAlertsConfig.rules[0]);
  }
  if (copy.chartNudoConfig) expect(copy.chartNudoConfig).not.toBe(original.chartNudoConfig);
}

describe('Contrato Exhaustivo de Portabilidad de LienzoObject (P6.1)', () => {
  it('1. remapIds clona profundamente todas las colecciones y remapea referencias internas', () => {
    const frameObj: LienzoObject = {
      id: 'frm-parent',
      type: 'frame',
      x: 0,
      y: 0,
      width: 900,
      height: 600,
      advancedMapFrame: true,
    };
    const full = buildExhaustiveLienzoObject('frm-parent', 'hilo-1', 'card-1');

    const { objects, idMap } = remapIds([frameObj, full], []);
    const remappedFrame = objects[0];
    const remappedFull = objects[1];

    expect(remappedFull.id).toBe(idMap[full.id]);
    expect(remappedFull.id).not.toBe(full.id);
    expect(remappedFull.advancedMapFrameId).toBe(remappedFrame.id);
    expect(remappedFull.webBookmarkOnly).toBe(true);
    expect(remappedFull.webDriveFolderView).toBe('list');
    expect(remappedFull.advancedMapFilterStatuses).toEqual(['Backlog', 'In Progress']);
    assertNoSharedMutableRefs(full, remappedFull);
  });

  it('2. store.ts (migrateWorkspaceWithReport) preserva todos los campos válidos y sanea valores corruptos', () => {
    const ws = createInitialWorkspaceState(FIXED_NOW);
    const full = buildExhaustiveLienzoObject('frm-1', 'hilo-1', 'card-1');
    const corruptObj: Record<string, unknown> = {
      id: 'obj-corrupt',
      type: 'webpage',
      x: 10,
      y: 10,
      width: 300,
      height: 200,
      nudoTableConfig: 'not-an-object',
      nudoRollupConfig: 123,
      nudoAlertsConfig: [],
      chartNudoConfig: false,
      webBookmarkOnly: 'true',
      webDriveFolderView: 'carousel',
      advancedMapFrame: false,
      advancedMapFrameId: '   ',
      advancedMapFilterStatuses: ['Done', 'INVALID', 'Done'],
    };

    ws.weaves = [
      {
        id: 'hilo-1',
        title: 'Hilo Portabilidad',
        description: '',
        folderId: null,
        starred: false,
        trashed: false,
        updatedAt: FIXED_NOW,
        lastView: 'mindmap',
        lastMode: 'lienzo',
        nodes: [],
        edges: [],
        strokes: [],
        lienzo: {
          ...createEmptyLienzoState(),
          objects: [full, corruptObj as unknown as LienzoObject],
        },
      },
    ];

    const serialized = JSON.stringify(ws);
    const { state: migrated, droppedWeavesCount } = migrateWorkspaceWithReport(
      JSON.parse(serialized)
    );
    expect(droppedWeavesCount).toBe(0);

    const objs = migrated.weaves[0].lienzo!.objects;
    const restoredFull = objs.find((o) => o.id === full.id)!;
    expect(restoredFull).toEqual(full);

    const sanitized = objs.find((o) => o.id === 'obj-corrupt')!;
    expect(sanitized.nudoTableConfig).toBeUndefined();
    expect(sanitized.nudoRollupConfig).toBeUndefined();
    expect(sanitized.nudoAlertsConfig).toBeUndefined();
    expect(sanitized.chartNudoConfig).toBeUndefined();
    expect(sanitized.webBookmarkOnly).toBeUndefined();
    expect(sanitized.webDriveFolderView).toBeUndefined();
    expect(sanitized.advancedMapFrame).toBeUndefined();
    expect(sanitized.advancedMapFrameId).toBeUndefined();
    expect(sanitized.advancedMapFilterStatuses).toEqual(['Done']);
  });

  it('3. pocketOps limpia vínculos locales de Marco (advancedMapFrameId) y clona profundamente al materializar', () => {
    const full = buildExhaustiveLienzoObject('frm-local', 'hilo-1', 'card-1');
    const draft = createPocketItemFromLienzoObject(full, 'hilo-1', 'Hilo 1', FIXED_NOW);
    expect(draft.lienzoObject?.advancedMapFrameId).toBeUndefined();
    expect(draft.lienzoObject?.webBookmarkOnly).toBe(true);
    expect(draft.lienzoObject?.webDriveFolderView).toBe('list');

    const materialized = materializePocketItemForLienzo(
      { ...draft, id: 'pk-port-1' },
      { x: 400, y: 300 },
      'hilo-2',
      [],
      FIXED_NOW
    );
    expect(materialized.kind).toBe('free-object');
    if (materialized.kind !== 'free-object') return;
    expect(materialized.object.id).not.toBe(full.id);
    expect(materialized.object.advancedMapFrameId).toBeUndefined();
    assertNoSharedMutableRefs(full, materialized.object);
  });

  it('4. patternOps clona profundamente sin referencias mutables compartidas y poda huérfanos en structure-only', () => {
    const ws = createInitialWorkspaceState(FIXED_NOW);
    const frameObj: LienzoObject = {
      id: 'frm-pat',
      type: 'frame',
      x: 0,
      y: 0,
      width: 900,
      height: 600,
      advancedMapFrame: true,
      advancedMapFilterStatuses: ['Backlog', 'Done'],
    };
    const full = buildExhaustiveLienzoObject('frm-pat', 'hilo-pat', 'card-survives');
    const orphanCardObj: LienzoObject = {
      id: 'obj-orphan-hc',
      type: 'hilo-card',
      x: 450,
      y: 160,
      width: 280,
      height: 196,
      targetCardId: 'card-dropped',
      advancedMapFrameId: 'frm-pat',
    };

    const hilo: WeaveSpace = {
      id: 'hilo-pat',
      title: 'Hilo Patrón',
      description: '',
      folderId: 'fld-p',
      starred: false,
      trashed: false,
      updatedAt: FIXED_NOW,
      lastView: 'mindmap',
      lastMode: 'lienzo',
      edges: [],
      strokes: [],
      nodes: [
        {
          id: 'card-survives',
          title: 'Tarjeta 1',
          notes: '',
          x: 0,
          y: 0,
          color: '#f4e8d0',
          status: 'In Progress',
          priority: 'High',
          startDate: '2026-12-01',
          dueDate: '2026-12-10',
          label: 'Estructura',
          tags: [],
          kind: 'card',
          originBlockId: 'blk-origin-1',
        },
        {
          id: 'card-dropped',
          title: 'Tarjeta 2 misma etiqueta',
          notes: '',
          x: 360,
          y: 0,
          color: '#f4e8d0',
          status: 'Backlog',
          priority: 'Low',
          startDate: '2026-12-01',
          dueDate: '2026-12-15',
          label: 'Estructura',
          tags: [],
          kind: 'card',
        },
      ],
      lienzo: {
        ...createEmptyLienzoState(),
        objects: [frameObj, full, orphanCardObj],
        connectors: [
          { id: 'c-1', fromId: full.id, toId: orphanCardObj.id, kind: 'arrow' },
        ],
      },
    };

    ws.folders = [{ id: 'fld-p', name: 'Carpeta P', color: '#ee7c2b' }];
    ws.weaves = [hilo];

    // Modo with-data: 0 referencias mutables compartidas
    const capWithData = captureCustomPatternFromWorkspace(ws, {
      title: 'Patrón Completo',
      captureMode: 'with-data',
      sourceKind: 'folder',
      folderId: 'fld-p',
      now: FIXED_NOW,
    });
    const capFull = capWithData.hilos[0].lienzo.objects.find((o) => o.id === full.id)!;
    assertNoSharedMutableRefs(full, capFull);

    // Instanciar Patrón: advancedMapFrameId y targetCardId remapeados conjuntamente
    const inst = instantiateCustomPattern(capWithData, {
      existingWeaves: ws.weaves,
      existingFolders: ws.folders,
      entramado: ws.entramado,
      now: FIXED_NOW,
    });
    const instLienzo = inst.weaves[0].lienzo!;
    const instFrame = instLienzo.objects.find((o) => o.advancedMapFrame === true)!;
    const instCardObjs = instLienzo.objects.filter((o) => o.type === 'hilo-card');
    expect(instCardObjs).toHaveLength(2);
    expect(instCardObjs.every((o) => o.advancedMapFrameId === instFrame.id)).toBe(true);

    // Modo structure-only: poda tarjeta huérfana y su conector incidente
    const capStruct = captureCustomPatternFromWorkspace(ws, {
      title: 'Patrón Estructura',
      captureMode: 'structure-only',
      sourceKind: 'folder',
      folderId: 'fld-p',
      now: FIXED_NOW,
    });
    const structLienzo = capStruct.hilos[0].lienzo;
    expect(structLienzo.objects.some((o) => o.id === orphanCardObj.id)).toBe(false);
    expect(structLienzo.connectors).toHaveLength(0);
  });

  it('5. hiloImporters (trama-hilo JSON) limpia sourceHiloId auto-referencial y preserva campos nuevos', () => {
    const frameObj: LienzoObject = {
      id: 'frm-imp',
      type: 'frame',
      x: 0,
      y: 0,
      width: 800,
      height: 500,
      advancedMapFrame: true,
    };
    const full = buildExhaustiveLienzoObject('frm-imp', 'hilo-export-1', 'c-exp-1');
    const hilo: WeaveSpace = {
      id: 'hilo-export-1',
      title: 'Exportable',
      description: '',
      folderId: null,
      starred: false,
      trashed: false,
      updatedAt: FIXED_NOW,
      lastView: 'mindmap',
      lastMode: 'lienzo',
      edges: [],
      strokes: [],
      nodes: [
        {
          id: 'c-exp-1',
          title: 'Tarjeta Export',
          notes: '',
          x: 0,
          y: 0,
          color: '#f4e8d0',
          status: 'Done',
          priority: 'Medium',
          startDate: '2026-12-01',
          dueDate: '2026-12-05',
          tags: [],
          kind: 'card',
        },
      ],
      lienzo: {
        ...createEmptyLienzoState(),
        objects: [frameObj, full],
      },
    };

    const json = exportHiloCompleteJson(hilo);
    const parsed = parseHiloImportFile('exportable.json', json);
    expect(parsed.kind).toBe('cards-graph');
    if (parsed.kind !== 'cards-graph') return;

    const impObjs = parsed.lienzo!.objects;
    const impFrame = impObjs.find((o) => o.advancedMapFrame === true)!;
    const impCard = impObjs.find((o) => o.type === 'hilo-card')!;
    expect(impCard.sourceHiloId).toBeUndefined();
    expect(impCard.advancedMapFrameId).toBe(impFrame.id);
    expect(impCard.webBookmarkOnly).toBe(true);
    expect(impCard.webDriveFolderView).toBe('list');
    expect(impCard.advancedMapFilterStatuses).toEqual(['Backlog', 'In Progress']);
  });
});

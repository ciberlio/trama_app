import { describe, expect, it } from 'vitest';
import {
  createInitialWorkspaceState,
  migrateWorkspace,
  type CardLabelDef,
  type WeaveCardNode,
} from '../../data/store';
import {
  duplicateHiloOp,
  insertHybridTemplateIntoHiloOp,
  mergeHiloCardLabels,
  revertHybridTemplateInsertOp,
  setHiloCardLabelsOp,
} from '../../data/workspaceOps';
import {
  makeBoundChart,
  makeCard,
  makeEdge,
  makeFrameWithStickies,
  makeLabel,
  makeLiveBlock,
  makeProp,
} from '../../data/templates/builders';
import type { TemplateDefinition } from '../../data/templates/types';
import { collectTablePropertyColumns, createDefaultProperty } from '../cardProperties';
import { computeBoundChartData } from '../chartBinding';
import { exportHiloCompleteJson, parseHiloImportFile } from '../hiloImporters';
import { remapIds } from '../ids';
import { instantiatePrincipalTemplate } from '../templateToHilo';
import { toSafeExternalHref } from '../urlSafety';

function makeSampleHybridTemplate(): TemplateDefinition {
  const now = 1_760_000_000_000;
  return {
    id: 'test-hybrid-tpl',
    title: 'Plantilla Híbrida de Prueba',
    description: 'Prueba de infraestructura Sub-etapa A',
    tier: 'principal',
    profile: 'hybrid',
    category: 'project-management',
    includes: ['table', 'frame', 'sticky'],
    preview: {
      defaultView: 'table',
      defaultMode: 'vistas',
      sampleCardCount: 2,
      skeletonCardCount: 1,
      keyProperties: ['Moneda', 'Presupuesto'],
      lienzoHighlights: ['Tabla viva', 'Gráfico', 'Marco con notas'],
    },
    buildObjects: () => ({
      objects: makeFrameWithStickies(
        { x: 60, y: 60, width: 420, height: 260 },
        2,
        'Marco prueba',
        ['Nota 1', 'Nota 2'],
        'fallback'
      ),
      connectors: [],
    }),
    buildHilo: (mode, ts = now) => {
      const labels: CardLabelDef[] = [
        makeLabel('lbl-a', 'Borrador', '#7a6855', [
          { name: 'Moneda', type: 'select', options: ['$ARS', 'USD'] },
          { name: 'Presupuesto', type: 'number' },
        ]),
        makeLabel('lbl-b', 'Activa', '#2a9d8f', [
          { name: 'Moneda', type: 'select', options: ['$ARS', 'USD'] },
        ]),
      ];

      const cards: WeaveCardNode[] =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'c1',
                title: 'Tarjeta guía',
                label: 'Borrador',
                x: 100,
                y: 100,
                now: ts,
                properties: [
                  makeProp('p1', 'Moneda', 'select', 'USD', ['$ARS', 'USD']),
                  makeProp('p2', 'Presupuesto', 'number', 0),
                ],
              }),
            ]
          : [
              makeCard({
                id: 'c1',
                title: 'Partida 1',
                label: 'Borrador',
                x: 100,
                y: 100,
                now: ts,
                properties: [
                  makeProp('p1', 'Moneda', 'select', 'USD', ['$ARS', 'USD']),
                  makeProp('p2', 'Presupuesto', 'number', 1500),
                ],
                checklist: [{ text: 'Verificar ítem', done: false }],
              }),
              makeCard({
                id: 'c2',
                title: 'Partida 2',
                label: 'Activa',
                x: 400,
                y: 100,
                now: ts,
                properties: [
                  makeProp('p3', 'Moneda', 'select', '$ARS', ['$ARS', 'USD']),
                  makeProp('p4', 'Presupuesto', 'number', 2500),
                ],
              }),
            ];

      const edges = mode === 'sample' ? [makeEdge('e1', 'c1', 'c2')] : [];

      return {
        nodes: cards,
        edges,
        cardLabels: labels,
        defaultView: 'table',
        defaultMode: 'vistas',
        lienzo: {
          objects: [
            makeLiveBlock({
              id: 'lv-table',
              viewKind: 'table',
              x: 60,
              y: 60,
              width: 600,
              height: 300,
              title: 'Tabla viva',
              visibleColumns: ['Moneda', 'Presupuesto'],
              filterLabels: ['Activa'],
            }),
            makeBoundChart({
              id: 'ch-1',
              chartKind: 'donut',
              mode: 'by-label',
              filterLabels: ['Activa'],
              x: 700,
              y: 60,
              width: 320,
              height: 240,
              title: 'Por etiqueta',
            }),
            ...makeFrameWithStickies(
              { x: 60, y: 400, width: 520, height: 260 },
              2,
              'Notas clave',
              ['Regla 1', 'Regla 2', 'Regla 3'],
              'notes'
            ),
          ],
          connectors: [],
        },
      };
    },
  };
}

describe('Infraestructura Plantillas v2 — Sub-etapa A', () => {
  it('A5: toSafeExternalHref permite solo http/https y bloquea vectores peligrosos', () => {
    expect(toSafeExternalHref('https://trama.example/doc.pdf')).toBe('https://trama.example/doc.pdf');
    expect(toSafeExternalHref('http://example.com/archivo')).toBe('http://example.com/archivo');
    expect(toSafeExternalHref('javascript:alert(1)')).toBeNull();
    expect(toSafeExternalHref('data:text/html,<h1>x</h1>')).toBeNull();
    expect(toSafeExternalHref('media://abc-123')).toBeNull();
    expect(toSafeExternalHref('archivo-local.pdf')).toBeNull();
    expect(toSafeExternalHref('')).toBeNull();
    expect(toSafeExternalHref(undefined)).toBeNull();
  });

  it('M2: createDefaultProperty y collectTablePropertyColumns heredan options de defaultProperties', () => {
    const prop = createDefaultProperty('Moneda', 'select', '2026-01-01', ['$ARS', 'USD']);
    expect(prop.options).toEqual(['$ARS', 'USD']);
    expect(prop.value).toBe('');

    const numProp = createDefaultProperty('Monto', 'number');
    expect(numProp.value).toBe(0);

    const labels: CardLabelDef[] = [
      makeLabel('l1', 'Rubro', '#ee7c2b', [
        { name: 'Moneda', type: 'select', options: ['$ARS', 'USD'] },
      ]),
    ];
    const cols = collectTablePropertyColumns([], labels);
    expect(cols).toHaveLength(1);
    expect(cols[0].options).toEqual(['$ARS', 'USD']);
  });

  it('M-5: makeFrameWithStickies coloca frame primero y contiene cada sticky dentro del margen interno', () => {
    const rect = { x: 60, y: 450, width: 640, height: 260 };
    const objs = makeFrameWithStickies(rect, 2, 'Objetivos', ['A', 'B', 'C', 'D'], 'spr');
    expect(objs[0].type).toBe('frame');
    const stickies = objs.slice(1);
    expect(stickies).toHaveLength(4);
    for (const s of stickies) {
      expect(s.type).toBe('sticky');
      expect(s.x).toBeGreaterThanOrEqual(rect.x + 14);
      expect(s.y).toBeGreaterThanOrEqual(rect.y + 42);
      expect(s.x + s.width).toBeLessThanOrEqual(rect.x + rect.width - 14);
      expect(s.y + s.height).toBeLessThanOrEqual(rect.y + rect.height - 12);
    }
  });

  it('C2: computeBoundChartData filtra por filterLabels compuesto con originBlockId', () => {
    const now = 1_760_000_000_000;
    const nodes: WeaveCardNode[] = [
      makeCard({ id: 'n1', title: 'C1', label: 'Cuadrilla · Activa', now }),
      makeCard({ id: 'n2', title: 'Q1', label: 'Quincena · Pendiente Pago', now }),
      { ...makeCard({ id: 'n3', title: 'C2', label: 'Cuadrilla · Activa', now }), originBlockId: 'blk-1' },
    ];
    const onlyCrews = computeBoundChartData(nodes, {
      mode: 'by-label',
      filterLabels: ['cuadrilla · activa'],
    });
    expect(onlyCrews).toEqual([{ label: 'Cuadrilla · Activa', value: 2 }]);

    const scoped = computeBoundChartData(nodes, {
      mode: 'by-label',
      originBlockId: 'blk-1',
      filterLabels: ['Cuadrilla · Activa'],
    });
    expect(scoped).toEqual([{ label: 'Cuadrilla · Activa', value: 1 }]);
  });

  it('instantiatePrincipalTemplate: scope new-hilo omite originBlockId y scope insert-existing inyecta blk fresco', () => {
    const tpl = makeSampleHybridTemplate();

    const asNew = instantiatePrincipalTemplate(tpl, 'sample', { scope: 'new-hilo', now: 1000 });
    expect(asNew.nodes).toHaveLength(2);
    expect(asNew.edges).toHaveLength(1);
    expect(asNew.edges[0].source).toBe(asNew.nodes[0].id);
    expect(asNew.edges[0].target).toBe(asNew.nodes[1].id);
    expect(asNew.nodes.every((n) => n.originBlockId === undefined)).toBe(true);
    expect(asNew.lienzo.objects.every((o) => o.originBlockId === undefined)).toBe(true);
    const chartNew = asNew.lienzo.objects.find((o) => o.type === 'chart');
    expect(chartNew?.chartBinding?.originBlockId).toBeUndefined();
    expect(chartNew?.chartBinding?.filterLabels).toEqual(['Activa']);

    const ins1 = instantiatePrincipalTemplate(tpl, 'sample', { scope: 'insert-existing', now: 1000 });
    const ins2 = instantiatePrincipalTemplate(tpl, 'sample', { scope: 'insert-existing', now: 1000 });
    const blk1 = ins1.nodes[0].originBlockId;
    const blk2 = ins2.nodes[0].originBlockId;
    expect(blk1).toBeTruthy();
    expect(blk2).toBeTruthy();
    expect(blk1).not.toBe(blk2);
    expect(ins1.lienzo.objects.find((o) => o.type === 'hilo-view')?.originBlockId).toBe(blk1);
    expect(ins1.lienzo.objects.find((o) => o.type === 'chart')?.chartBinding?.originBlockId).toBe(blk1);
    expect(ins1.lienzo.objects.find((o) => o.type === 'hilo-view')?.visibleColumns).toEqual([
      'Moneda',
      'Presupuesto',
    ]);
  });

  it('C1 / R2-m2 / R2-M1 / A3 / R2-m1: aislamiento cardLabels, fusión homónimas y revert restaurando undefined', () => {
    const state = createInitialWorkspaceState(1000);
    const targetId = state.weaves[0].id;
    expect(state.weaves[0].cardLabels).toBeUndefined();
    const globalBefore = state.cardLabels;

    const tpl = makeSampleHybridTemplate();
    const inst = instantiatePrincipalTemplate(tpl, 'sample', { scope: 'insert-existing', now: 2000 });

    const { state: afterInsert, receipt } = insertHybridTemplateIntoHiloOp(state, targetId, inst, {
      now: 2000,
    });
    expect(receipt).not.toBeNull();
    expect(receipt?.prevCardLabels).toBeUndefined();
    // Global intacto
    expect(afterInsert.cardLabels).toBe(globalBefore);
    const updatedHilo = afterInsert.weaves.find((w) => w.id === targetId)!;
    expect(updatedHilo.cardLabels?.some((l) => l.name === 'Borrador')).toBe(true);
    expect(updatedHilo.nodes.length).toBe(state.weaves[0].nodes.length + 2);

    // Fusión de etiquetas homónimas (R2-M1)
    const merged = mergeHiloCardLabels(
      [
        makeLabel('l-orig', 'Borrador', '#111111', [
          { name: 'Moneda', type: 'select', options: ['$ARS', 'USD'] },
        ]),
      ],
      [
        makeLabel('l-new', 'borrador', '#999999', [
          { name: 'Moneda', type: 'select', options: ['USD', 'EUR'] },
          { name: 'Riesgo', type: 'select', options: ['Bajo', 'Alto'] },
        ]),
      ]
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('l-orig');
    expect(merged[0].color).toBe('#111111');
    expect(merged[0].defaultProperties).toHaveLength(2);
    expect(merged[0].defaultProperties?.[0].options).toEqual(['$ARS', 'USD', 'EUR']);

    // Revert atómico restaura exactamente `undefined` (R2-m1)
    const afterRevert = revertHybridTemplateInsertOp(afterInsert, receipt!, 3000);
    const revertedHilo = afterRevert.weaves.find((w) => w.id === targetId)!;
    expect(revertedHilo.cardLabels).toBeUndefined();
    expect(revertedHilo.nodes.length).toBe(state.weaves[0].nodes.length);
    expect(revertedHilo.lienzo?.objects.length).toBe(state.weaves[0].lienzo?.objects.length);

    // normalizeWeave descarta cardLabels vacío (R2-m2)
    const withEmpty = setHiloCardLabelsOp(state, targetId, []);
    const migrated = migrateWorkspace(withEmpty);
    expect(migrated.weaves.find((w) => w.id === targetId)?.cardLabels).toBeUndefined();
  });

  it('R2-A2 + duplicateHiloOp: conserva cardLabels y remapea originBlockId conjuntamente en trama-hilo y duplicación', () => {
    const state = createInitialWorkspaceState(1000);
    const tpl = makeSampleHybridTemplate();
    const inst = instantiatePrincipalTemplate(tpl, 'sample', { scope: 'insert-existing', now: 1000 });
    const targetId = state.weaves[0].id;
    const { state: s2 } = insertHybridTemplateIntoHiloOp(state, targetId, inst, { now: 1000 });
    const srcHilo = s2.weaves.find((w) => w.id === targetId)!;
    const origBlk = inst.nodes[0].originBlockId!;

    // Duplicate
    const { duplicated } = duplicateHiloOp(s2, targetId, 2000);
    expect(duplicated).not.toBeNull();
    expect(duplicated?.cardLabels?.length).toBe(srcHilo.cardLabels?.length);
    const dupNodeBlk = duplicated?.nodes.find((n) => n.originBlockId)?.originBlockId;
    const dupObjBlk = duplicated?.lienzo?.objects.find((o) => o.originBlockId)?.originBlockId;
    const dupChartBlk = duplicated?.lienzo?.objects.find((o) => o.chartBinding?.originBlockId)
      ?.chartBinding?.originBlockId;
    expect(dupNodeBlk).toBeTruthy();
    expect(dupNodeBlk).not.toBe(origBlk);
    expect(dupObjBlk).toBe(dupNodeBlk);
    expect(dupChartBlk).toBe(dupNodeBlk);

    // Export & import trama-hilo round-trip
    const json = exportHiloCompleteJson(srcHilo);
    const imported = parseHiloImportFile('prueba-hilo.json', json, 3000);
    expect(imported.kind).toBe('cards-graph');
    if (imported.kind === 'cards-graph') {
      expect(imported.cardLabels?.length).toBe(srcHilo.cardLabels?.length);
      const impNodeBlk = imported.nodes.find((n) => n.originBlockId)?.originBlockId;
      const impObjBlk = imported.lienzo?.objects.find((o) => o.originBlockId)?.originBlockId;
      const impChartBlk = imported.lienzo?.objects.find((o) => o.chartBinding?.originBlockId)
        ?.chartBinding?.originBlockId;
      expect(impNodeBlk).toBeTruthy();
      expect(impNodeBlk).not.toBe(origBlk);
      expect(impObjBlk).toBe(impNodeBlk);
      expect(impChartBlk).toBe(impNodeBlk);
    }

    // cloneAndRemapObject clona los arrays nuevos
    const remapped = remapIds(
      [
        {
          id: 'o1',
          type: 'chart',
          x: 0,
          y: 0,
          width: 300,
          height: 200,
          chartKind: 'line',
          chartSeriesLabels: ['Presupuestado %', 'Real %'],
          visibleColumns: ['A', 'B'],
          filterLabels: ['X'],
          deckSubViews: ['mindmap', 'doc'],
          flowchartArrowDirs: ['right', 'both'],
          chartBinding: { mode: 'by-label', filterLabels: ['X'] },
        },
      ],
      []
    );
    expect(remapped.objects[0].chartSeriesLabels).toEqual(['Presupuestado %', 'Real %']);
    expect(remapped.objects[0].visibleColumns).toEqual(['A', 'B']);
    expect(remapped.objects[0].filterLabels).toEqual(['X']);
    expect(remapped.objects[0].deckSubViews).toEqual(['mindmap', 'doc']);
    expect(remapped.objects[0].flowchartArrowDirs).toEqual(['right', 'both']);
    expect(remapped.objects[0].chartBinding?.filterLabels).toEqual(['X']);
  });
});

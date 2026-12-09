import { describe, expect, it } from 'vitest';
import {
  createInitialWorkspaceState,
  migrateWorkspace,
  type CardLabelDef,
  type WeaveCardNode,
  type WeaveSpace,
} from '../../data/store';
import { applyNudoRuleActionsOp, revertNudoRuleActionsOp } from '../../data/workspaceOps';
import { createEmptyLienzoState, type LienzoConnector, type LienzoObject } from '../../types/lienzo';
import { cloneNudoConnectorFields, remapIds } from '../ids';
import {
  addLocalDays,
  classifyNudoConnection,
  coercePropertyWriteValue,
  evaluateLienzoNudos,
  MAX_DAG_DEPTH,
  parseNudoNumber,
  sanitizeMetricKey,
  wouldCreateNudoCycle,
} from '../nudoEngine';

const FIXED_NOW = new Date(2026, 11, 8, 12, 0, 0).getTime(); // 2026-12-08 local

function makeTestCard(overrides: Partial<WeaveCardNode> & { id: string; title: string }): WeaveCardNode {
  return {
    notes: '',
    x: 0,
    y: 0,
    color: '#f4e8d0',
    status: 'In Progress',
    priority: 'Medium',
    startDate: '2026-12-01',
    dueDate: '2026-12-15',
    tags: [],
    kind: 'card',
    ...overrides,
  };
}

function makeTestHilo(overrides: Partial<WeaveSpace> & { id: string; title: string }): WeaveSpace {
  return {
    description: '',
    folderId: null,
    starred: false,
    trashed: false,
    updatedAt: FIXED_NOW,
    lastView: 'table',
    lastMode: 'vistas',
    nodes: [],
    edges: [],
    strokes: [],
    lienzo: createEmptyLienzoState(),
    ...overrides,
  };
}

describe('parseNudoNumber (A4 + R2 + R2-M1)', () => {
  it('parsea números puros, separadores de miles hispanos, + inicial y decimales 0.xxx', () => {
    expect(parseNudoNumber(4200)).toBe(4200);
    expect(parseNudoNumber('32.300.000')).toBe(32300000);
    expect(parseNudoNumber('38.200')).toBe(38200);
    expect(parseNudoNumber('-950.000')).toBe(-950000);
    expect(parseNudoNumber('+3.180')).toBe(3180); // R2-M1
    expect(parseNudoNumber('12.500,50')).toBe(12500.5);
    expect(parseNudoNumber('12,500.50')).toBe(12500.5);
    expect(parseNudoNumber('0,23')).toBe(0.23);
    expect(parseNudoNumber('0.245')).toBe(0.245); // R2
    expect(parseNudoNumber('-0.150')).toBe(-0.15); // R2
    expect(parseNudoNumber('$ARS 15.000')).toBe(15000);
    expect(parseNudoNumber('USD 1.250,50')).toBe(1250.5);
    expect(parseNudoNumber('85%')).toBe(85);
    expect(parseNudoNumber('texto')).toBeNull();
    expect(parseNudoNumber('')).toBeNull();
  });
});

describe('Coerción tipada §3.3 bis (R3-A2 + Matiz #1) y claves mathEval (A3)', () => {
  it('normaliza claves reservadas de mathEval', () => {
    expect(sanitizeMetricKey('e')).toBe('m_e');
    expect(sanitizeMetricKey('pi')).toBe('m_pi');
    expect(sanitizeMetricKey('sin')).toBe('m_sin');
    expect(sanitizeMetricKey('Presupuesto Total')).toBe('presupuesto_total');
  });

  it('coerciona number, checkbox y select usando options de tarjeta o CardLabelDef', () => {
    const labels: CardLabelDef[] = [
      {
        id: 'lbl-cert',
        name: 'Partida',
        color: '#ee7c2b',
        defaultProperties: [
          { name: 'Estado Certificación', type: 'select', options: ['Comprometido', 'Aprobado Técnico', 'Pagado'] },
          { name: 'Adjudicado', type: 'checkbox' },
          { name: 'Monto', type: 'number' },
        ],
      },
    ];
    const card = makeTestCard({ id: 'c1', title: 'Estructura', label: 'Partida' });

    const okSel = coercePropertyWriteValue(card, 'Estado Certificación', 'aprobado técnico', labels);
    expect(okSel.ok).toBe(true);
    expect(okSel.property?.value).toBe('Aprobado Técnico'); // Valor canónico (Matiz #1)

    const badSel = coercePropertyWriteValue(card, 'Estado Certificación', 'Valor Inexistente', labels);
    expect(badSel.ok).toBe(false);

    const okBool = coercePropertyWriteValue(card, 'Adjudicado', 'sí', labels);
    expect(okBool.ok).toBe(true);
    expect(okBool.property?.value).toBe(true);

    const okNum = coercePropertyWriteValue(card, 'Monto', '+12.500,50', labels);
    expect(okNum.ok).toBe(true);
    expect(okNum.property?.value).toBe(12500.5);

    const badNum = coercePropertyWriteValue(card, 'Monto', 'abc', labels);
    expect(badNum.ok).toBe(false);
  });
});

describe('DAG separado Datos vs Reglas (R3-A1), profundidad (R3-B5) y originRef inmutable (M2)', () => {
  it('permite hilo-view A -> nudo-table T (data) y T -> hilo-view A (rule) sin falso ciclo y sin auto-coincidencia', () => {
    const hiloA = makeTestHilo({
      id: 'h-a',
      title: 'Presupuesto',
      nodes: [
        makeTestCard({
          id: 'c-a1',
          title: 'Losa H°A°',
          status: 'In Progress',
          properties: [{ id: 'p1', name: 'Código', type: 'text', value: 'SUB01-E03-01' }],
        }),
      ],
    });
    const hiloB = makeTestHilo({
      id: 'h-b',
      title: 'QA/QC',
      nodes: [
        makeTestCard({
          id: 'c-b1',
          title: 'Inspección Losa',
          status: 'Done',
          properties: [{ id: 'p2', name: 'Código', type: 'text', value: 'SUB01-E03-01' }],
        }),
      ],
    });

    const lienzo = createEmptyLienzoState();
    lienzo.objects = [
      { id: 'v-a', type: 'hilo-view', viewKind: 'table', sourceHiloId: 'h-a', x: 0, y: 0, width: 300, height: 200 },
      { id: 'v-b', type: 'hilo-view', viewKind: 'table', sourceHiloId: 'h-b', x: 0, y: 240, width: 300, height: 200 },
      { id: 'nt-1', type: 'nudo-table', x: 400, y: 0, width: 400, height: 300 },
    ];
    lienzo.connectors = [
      { id: 'c1', fromId: 'v-a', toId: 'nt-1', kind: 'nudo', nudo: { mode: 'data' } },
      { id: 'c2', fromId: 'v-b', toId: 'nt-1', kind: 'nudo', nudo: { mode: 'data' } },
      {
        id: 'c3',
        fromId: 'nt-1',
        toId: 'v-a',
        kind: 'nudo',
        nudo: {
          mode: 'rule',
          rule: {
            scope: 'match-by-key',
            matchKey: 'Código',
            conditions: [{ id: 'f1', field: 'status', op: 'eq', value: 'Completado' }],
            action: { kind: 'set-status', value: 'Done' },
          },
        },
      },
    ];

    // No debe bloquearse como ciclo
    expect(wouldCreateNudoCycle(lienzo.connectors, 'nt-1', 'v-a', 'rule', 'c3')).toBe(false);

    const evalRes = evaluateLienzoNudos(lienzo, hiloA, [hiloA, hiloB], [], FIXED_NOW);
    expect(evalRes.tableResults['nt-1'].status).toBe('ok');
    expect(evalRes.tableResults['nt-1'].rows).toHaveLength(2);

    // La regla propone pasar c-a1 a Done gracias a c-b1 (no por auto-coincidencia con c-a1)
    expect(evalRes.ruleResults['c3'].status).toBe('pending');
    expect(evalRes.ruleResults['c3'].pendingActions).toHaveLength(1);
    expect(evalRes.ruleResults['c3'].pendingActions[0].targetCardId).toBe('c-a1');
  });

  it('detecta ciclos entre reglas por separado y ciclos entre datos', () => {
    const conns: LienzoConnector[] = [
      { id: 'r1', fromId: 'card-a', toId: 'card-b', kind: 'nudo', nudo: { mode: 'rule' } },
    ];
    expect(wouldCreateNudoCycle(conns, 'card-b', 'card-a', 'rule')).toBe(true);
    expect(wouldCreateNudoCycle(conns, 'card-b', 'card-a', 'data')).toBe(false);

    const cls = classifyNudoConnection(
      { id: 'card-b', type: 'hilo-card' },
      { id: 'card-a', type: 'hilo-card' },
      conns
    );
    expect(cls.cycleBlockedModes).toContain('rule');
    expect(cls.allowedModes).not.toContain('rule');
  });

  it('marca depth-error cuando una cadena DAG supera MAX_DAG_DEPTH (R3-B5)', () => {
    const hilo = makeTestHilo({
      id: 'h1',
      title: 'Base',
      nodes: [makeTestCard({ id: 'n1', title: 'T1' })],
    });
    const lienzo = createEmptyLienzoState();
    const objs: LienzoObject[] = [
      { id: 'src', type: 'hilo-view', viewKind: 'table', x: 0, y: 0, width: 200, height: 150 },
    ];
    const conns: LienzoConnector[] = [];
    let prev = 'src';
    for (let i = 1; i <= MAX_DAG_DEPTH + 1; i++) {
      const id = `t-${i}`;
      objs.push({ id, type: 'nudo-table', x: i * 50, y: 0, width: 200, height: 150 });
      conns.push({ id: `c-${i}`, fromId: prev, toId: id, kind: 'nudo', nudo: { mode: 'data' } });
      prev = id;
    }
    lienzo.objects = objs;
    lienzo.connectors = conns;

    const res = evaluateLienzoNudos(lienzo, hilo, [hilo], [], FIXED_NOW);
    expect(res.tableResults[`t-${MAX_DAG_DEPTH}`].status).toBe('ok');
    expect(res.tableResults[`t-${MAX_DAG_DEPTH + 1}`].status).toBe('depth-error');
  });

  it('preserva originRef primario y fieldOriginMap en cadenas multi-salto con columnAliases (M2)', () => {
    const hilo = makeTestHilo({
      id: 'h-odc',
      title: 'ODC',
      nodes: [
        makeTestCard({
          id: 'odc-1',
          title: 'Cambio ventana',
          properties: [{ id: 'p1', name: 'Impacto Costo', type: 'number', value: 5000 }],
        }),
      ],
    });
    const lienzo = createEmptyLienzoState();
    lienzo.objects = [
      { id: 'ref-odc', type: 'hilo-ref', targetHiloId: 'h-odc', x: 0, y: 0, width: 200, height: 100 },
      { id: 'nt-a', type: 'nudo-table', x: 300, y: 0, width: 300, height: 200 },
      { id: 'nt-b', type: 'nudo-table', x: 650, y: 0, width: 300, height: 200 },
    ];
    lienzo.connectors = [
      {
        id: 'c1',
        fromId: 'ref-odc',
        toId: 'nt-a',
        kind: 'nudo',
        nudo: { mode: 'data', columnAliases: { 'Impacto Costo': 'Presupuesto' } },
      },
      {
        id: 'c2',
        fromId: 'nt-a',
        toId: 'nt-b',
        kind: 'nudo',
        nudo: { mode: 'data', columnAliases: { Presupuesto: 'Monto Final' } },
      },
    ];

    const res = evaluateLienzoNudos(lienzo, hilo, [hilo], [], FIXED_NOW);
    const row = res.tableResults['nt-b'].rows[0];
    expect(row.originRef.sourceHiloId).toBe('h-odc');
    expect(row.originRef.cardId).toBe('odc-1');
    expect(row.originRef.fieldOriginMap['monto final']).toBe('Impacto Costo');
    expect(row.props['Monto Final']).toBe(5000);
  });
});

describe('Rollup multi-moneda, P&L con signo (C1), SUM_PRODUCT y Alertas (R1 + A1.1)', () => {
  it('calcula ingresos - egresos por moneda, agrupa filas sin moneda y maneja div/0 sin NaN', () => {
    const hiloPnl = makeTestHilo({
      id: 'h-pnl',
      title: 'P&L',
      nodes: [
        makeTestCard({
          id: 'p1',
          title: 'Honorarios ARS',
          properties: [
            { id: 'a1', name: 'Tipo Movimiento', type: 'select', value: 'Ingreso' },
            { id: 'a2', name: 'Real', type: 'number', value: 1000000 },
            { id: 'a3', name: 'Moneda', type: 'select', value: '$ARS' },
          ],
        }),
        makeTestCard({
          id: 'p2',
          title: 'Alquiler ARS',
          properties: [
            { id: 'b1', name: 'Tipo Movimiento', type: 'select', value: 'Egreso' },
            { id: 'b2', name: 'Real', type: 'number', value: 400000 },
            { id: 'b3', name: 'Moneda', type: 'select', value: '$ARS' },
          ],
        }),
        makeTestCard({
          id: 'p3',
          title: 'Licencia USD',
          properties: [
            { id: 'c1', name: 'Tipo Movimiento', type: 'select', value: 'Egreso' },
            { id: 'c2', name: 'Real', type: 'number', value: 250 },
            { id: 'c3', name: 'Moneda', type: 'select', value: 'USD' },
          ],
        }),
        makeTestCard({
          id: 'p4',
          title: 'Sin moneda',
          properties: [
            { id: 'd1', name: 'Tipo Movimiento', type: 'select', value: 'Ingreso' },
            { id: 'd2', name: 'Real', type: 'number', value: 100 },
          ],
        }),
      ],
    });

    const lienzo = createEmptyLienzoState();
    lienzo.objects = [
      { id: 'src', type: 'hilo-view', viewKind: 'table', x: 0, y: 0, width: 300, height: 200 },
      {
        id: 'roll',
        type: 'nudo-rollup',
        x: 400,
        y: 0,
        width: 380,
        height: 260,
        nudoRollupConfig: {
          autoGroupCurrency: true,
          metrics: [
            {
              id: 'm1',
              key: 'ingresos',
              label: 'Ingresos',
              kind: 'aggregate',
              op: 'sum',
              column: 'Real',
              filters: [{ id: 'fi', field: 'Tipo Movimiento', op: 'eq', value: 'Ingreso' }],
              format: 'currency',
            },
            {
              id: 'm2',
              key: 'egresos',
              label: 'Egresos',
              kind: 'aggregate',
              op: 'sum',
              column: 'Real',
              filters: [{ id: 'fe', field: 'Tipo Movimiento', op: 'eq', value: 'Egreso' }],
              format: 'currency',
            },
            {
              id: 'm3',
              key: 'resultado_neto',
              label: 'Resultado Neto',
              kind: 'formula',
              formula: 'ingresos - egresos',
              format: 'currency',
              warnWhen: 'negative',
            },
            {
              id: 'm4',
              key: 'ratio',
              label: 'Ratio',
              kind: 'formula',
              formula: 'resultado_neto / ingresos * 100',
              format: 'percent',
            },
          ],
        },
      },
    ];
    lienzo.connectors = [{ id: 'cn1', fromId: 'src', toId: 'roll', kind: 'nudo', nudo: { mode: 'data' } }];

    const res = evaluateLienzoNudos(lienzo, hiloPnl, [hiloPnl], [], FIXED_NOW);
    const rollup = res.rollupResults['roll'];
    expect(rollup.groupedBy).toBe('Moneda');
    expect(rollup.groups.map((g) => g.groupKey)).toEqual(['$ARS', 'USD', 'Sin moneda']);

    const ars = rollup.groups[0];
    expect(ars.values.find((v) => v.normalizedKey === 'resultado_neto')?.value).toBe(600000);
    expect(ars.values.find((v) => v.normalizedKey === 'ratio')?.value).toBe(60);

    const usd = rollup.groups[1];
    expect(usd.values.find((v) => v.normalizedKey === 'resultado_neto')?.value).toBe(-250);
    expect(usd.values.find((v) => v.normalizedKey === 'resultado_neto')?.isWarning).toBe(true);
    // División por 0 en USD (ingresos = 0) -> null ('—'), jamás NaN
    expect(usd.values.find((v) => v.normalizedKey === 'ratio')?.value).toBeNull();
    expect(usd.values.find((v) => v.normalizedKey === 'ratio')?.formatted).toBe('—');
  });

  it('evita falsos positivos en Stock mínimo = 0 (R1) y en gate-pending cuando el checkbox no existe en esquema (A1.1)', () => {
    const globalLabels: CardLabelDef[] = [
      {
        id: 'l-crew',
        name: 'Cuadrilla',
        color: '#2a9d8f',
        defaultProperties: [{ name: 'ART / Seguros OK', type: 'checkbox' }],
      },
      {
        id: 'l-pay',
        name: 'Quincena',
        color: '#3b7a9e',
        defaultProperties: [{ name: 'Neto a Pagar', type: 'number' }],
      },
    ];
    const hilo = makeTestHilo({
      id: 'h-mix',
      title: 'Stock y Cuadrillas',
      nodes: [
        makeTestCard({
          id: 'inv-ok',
          title: 'Chapa acopio bajo pedido',
          properties: [
            { id: 's1', name: 'Stock actual', type: 'number', value: 0 },
            { id: 's2', name: 'Stock mínimo', type: 'number', value: 0 },
          ],
        }),
        makeTestCard({
          id: 'inv-low',
          title: 'Cemento Portland',
          properties: [
            { id: 's3', name: 'Stock actual', type: 'number', value: 12 },
            { id: 's4', name: 'Stock mínimo', type: 'number', value: 25 },
          ],
        }),
        makeTestCard({
          id: 'crew-1',
          title: 'Cuadrilla Sur',
          label: 'Cuadrilla',
          properties: [{ id: 'a1', name: 'ART / Seguros OK', type: 'checkbox', value: false }],
        }),
        makeTestCard({
          id: 'pay-1',
          title: 'Quincena Obrero Juan',
          label: 'Quincena',
          properties: [{ id: 'q1', name: 'Neto a Pagar', type: 'number', value: 350000 }],
        }),
      ],
    });

    const lienzo = createEmptyLienzoState();
    lienzo.objects = [
      { id: 'src', type: 'hilo-view', viewKind: 'table', x: 0, y: 0, width: 300, height: 200 },
      {
        id: 'al',
        type: 'nudo-alerts',
        x: 400,
        y: 0,
        width: 360,
        height: 240,
        nudoAlertsConfig: {
          rules: [
            {
              id: 'r-stock',
              label: 'Reponer stock',
              kind: 'threshold',
              filters: [{ id: 'f1', field: 'Stock mínimo', op: 'gt', value: '0' }],
              field: 'Stock actual',
              op: 'lte',
              compareField: 'Stock mínimo',
              severity: 'critical',
            },
            {
              id: 'r-art',
              label: 'ART pendiente',
              kind: 'gate-pending',
              field: 'ART / Seguros OK',
              severity: 'warning',
            },
          ],
        },
      },
    ];
    lienzo.connectors = [{ id: 'c1', fromId: 'src', toId: 'al', kind: 'nudo', nudo: { mode: 'data' } }];

    // Pasar globalLabels (hilo.cardLabels es undefined -> R3-M3)
    const res = evaluateLienzoNudos(lienzo, hilo, [hilo], globalLabels, FIXED_NOW);
    const items = res.alertsResults['al'].items;
    expect(items.map((i) => i.row.originRef.cardId)).toEqual(['inv-low', 'crew-1']);
  });
});

describe('Reglas asistidas + apply/revert atómico con guard optimista (C3 + A6 + R3-M1)', () => {
  it('calcula shift-due-date desde origin.dueDate y omite deltas editados manualmente al revertir', () => {
    const ws = createInitialWorkspaceState(FIXED_NOW);
    const hilo = makeTestHilo({
      id: 'h-seq',
      title: 'Secuencia',
      nodes: [
        makeTestCard({ id: 'card-1', title: 'Hito A', status: 'Done', dueDate: '2026-12-10' }),
        makeTestCard({ id: 'card-2', title: 'Hito B', status: 'Backlog', dueDate: '2026-12-12' }),
      ],
    });
    const seqLienzo = createEmptyLienzoState();
    seqLienzo.objects = [
      { id: 'hc-1', type: 'hilo-card', targetCardId: 'card-1', x: 0, y: 0, width: 220, height: 120 },
      { id: 'hc-2', type: 'hilo-card', targetCardId: 'card-2', x: 300, y: 0, width: 220, height: 120 },
    ];
    seqLienzo.connectors = [
      {
        id: 'rule-date',
        fromId: 'hc-1',
        toId: 'hc-2',
        kind: 'nudo',
        nudo: {
          mode: 'rule',
          rule: {
            scope: 'card-to-card',
            conditions: [{ id: 'cond1', field: 'status', op: 'eq', value: 'Done' }],
            action: { kind: 'shift-due-date', daysOffset: 5 },
          },
        },
      },
    ];
    hilo.lienzo = seqLienzo;
    ws.weaves = [hilo];

    const eval1 = evaluateLienzoNudos(seqLienzo, hilo, ws.weaves, ws.cardLabels, FIXED_NOW);
    const actions = eval1.ruleResults['rule-date'].pendingActions;
    expect(actions).toHaveLength(1);
    expect(actions[0].coercedDueDate).toBe(addLocalDays('2026-12-10', 5)); // 2026-12-15

    const applied = applyNudoRuleActionsOp(ws, actions, FIXED_NOW + 1000);
    expect(applied.receipt.appliedCount).toBe(1);
    expect(applied.state.weaves[0].nodes[1].dueDate).toBe('2026-12-15');

    // Al reevaluar, ahora debe estar Al día (convergencia A6)
    const eval2 = evaluateLienzoNudos(
      applied.state.weaves[0].lienzo ?? createEmptyLienzoState(),
      applied.state.weaves[0],
      applied.state.weaves,
      ws.cardLabels,
      FIXED_NOW + 2000
    );
    expect(eval2.ruleResults['rule-date'].status).toBe('up-to-date');

    // Simular edición concurrente sobre el MISMO campo antes de Revertir (R3-M1)
    const manuallyEdited = {
      ...applied.state,
      weaves: applied.state.weaves.map((w) => ({
        ...w,
        nodes: w.nodes.map((n) => (n.id === 'card-2' ? { ...n, dueDate: '2026-12-20' } : n)),
      })),
    };
    const revertedSkipped = revertNudoRuleActionsOp(manuallyEdited, applied.receipt, FIXED_NOW + 3000);
    expect(revertedSkipped.result).toEqual({ revertedCount: 0, skippedCount: 1 });
    expect(revertedSkipped.state.weaves[0].nodes[1].dueDate).toBe('2026-12-20');

    // Sin edición concurrente, revierte limpiamente preservando ediciones en otros campos
    const otherFieldEdited = {
      ...applied.state,
      weaves: applied.state.weaves.map((w) => ({
        ...w,
        nodes: w.nodes.map((n) => (n.id === 'card-2' ? { ...n, title: 'Hito B editado' } : n)),
      })),
    };
    const revertedClean = revertNudoRuleActionsOp(otherFieldEdited, applied.receipt, FIXED_NOW + 3000);
    expect(revertedClean.result).toEqual({ revertedCount: 1, skippedCount: 0 });
    expect(revertedClean.state.weaves[0].nodes[1].dueDate).toBe('2026-12-12');
    expect(revertedClean.state.weaves[0].nodes[1].title).toBe('Hito B editado');
  });
});

describe('Clonado profundo (A5) y degradación defensiva B4 en ids.ts y store.ts', () => {
  it('degrada conectores kind:nudo inválidos a arrow y clona profundamente configs en remapIds', () => {
    const brokenConn: LienzoConnector = {
      id: 'c-broken',
      fromId: 'o1',
      toId: 'o2',
      kind: 'nudo',
      // falta `nudo`
    };
    const sanitized = cloneNudoConnectorFields(brokenConn);
    expect(sanitized.kind).toBe('arrow');
    expect(sanitized.nudo).toBeUndefined();

    const remapped = remapIds(
      [
        {
          id: 'o1',
          type: 'nudo-rollup',
          x: 0,
          y: 0,
          width: 300,
          height: 200,
          nudoRollupConfig: {
            autoGroupCurrency: true,
            metrics: [{ id: 'm1', key: 'total', label: 'Total', kind: 'aggregate', op: 'count' }],
          },
        },
        { id: 'o2', type: 'nudo-table', x: 350, y: 0, width: 300, height: 200 },
      ],
      [
        brokenConn,
        {
          id: 'c-ok',
          fromId: 'o2',
          toId: 'o1',
          kind: 'nudo',
          nudo: { mode: 'data', filters: [{ id: 'f1', field: 'status', op: 'neq', value: 'Done' }] },
        },
      ]
    );
    expect(remapped.connectors[0].kind).toBe('arrow');
    expect(remapped.connectors[1].kind).toBe('nudo');
    expect(remapped.connectors[1].fromId).toBe(remapped.idMap['o2']);
    expect(remapped.connectors[1].toId).toBe(remapped.idMap['o1']);
    expect(remapped.objects[0].nudoRollupConfig?.metrics[0].id).not.toBe('m1');

    // Validar store.ts migrateWorkspace con conector roto y config corrupta
    const migrated = migrateWorkspace({
      schemaVersion: 1,
      weaves: [
        {
          id: 'w1',
          title: 'Test',
          nodes: [],
          edges: [],
          strokes: [],
          lienzo: {
            objects: [{ id: 'o1', type: 'nudo-table', x: 0, y: 0, width: 200, height: 150, nudoTableConfig: 'corrupto' }],
            connectors: [brokenConn],
          },
        },
      ],
    });
    expect(migrated.weaves[0].lienzo?.connectors[0].kind).toBe('arrow');
    expect(migrated.weaves[0].lienzo?.objects[0].nudoTableConfig).toBeUndefined();
  });

  it('O2 (O-A2 / R2-O2): preserva tipos tras columnAliases, descubre columnas con 0 filas y detecta tablas libres', () => {
    const emptyHiloWithSchema = makeTestHilo({
      id: 'h-empty-schema',
      title: 'Estructura vacía',
      nodes: [],
      cardLabels: [
        {
          id: 'lbl-a',
          name: 'Partida',
          color: '#2a9d8f',
          defaultProperties: [
            { name: 'Importe', type: 'number' },
            { name: 'Verificado', type: 'checkbox' },
            { name: 'Etapa', type: 'select', options: ['E1', 'E2'] },
          ],
        },
        {
          id: 'lbl-b',
          name: 'Excluida',
          color: '#ee7c2b',
          defaultProperties: [{ name: 'SoloExcluida', type: 'number' }],
        },
      ],
    });

    const lienzo = createEmptyLienzoState();
    lienzo.objects = [
      {
        id: 'src-empty',
        type: 'hilo-view',
        viewKind: 'table',
        sourceHiloId: 'h-empty-schema',
        filterLabels: ['Partida'],
        x: 0,
        y: 0,
        width: 300,
        height: 200,
      },
      {
        id: 'src-table',
        type: 'table',
        title: 'Anexo Libre',
        rows: [
          ['Espacio', 'm² Objetivo', 'm² Proyectado'],
          ['Galería', '18', '20,5'],
        ],
        x: 0,
        y: 250,
        width: 300,
        height: 150,
      },
      {
        id: 'chart-aliased',
        type: 'chart',
        chartKind: 'bar',
        chartNudoConfig: { groupBy: 'Etapa', valueOp: 'sum', valueColumn: 'Monto' },
        x: 400,
        y: 0,
        width: 320,
        height: 220,
      },
      {
        id: 'rollup-free',
        type: 'nudo-rollup',
        nudoRollupConfig: {
          autoGroupCurrency: false,
          groupByColumn: '',
          metrics: [
            { id: 'rm1', key: 'obj', label: 'Objetivo', kind: 'aggregate', op: 'sum', column: 'm² Objetivo' },
          ],
        },
        x: 400,
        y: 250,
        width: 320,
        height: 200,
      },
    ];
    lienzo.connectors = [
      {
        id: 'c-alias',
        fromId: 'src-empty',
        toId: 'chart-aliased',
        kind: 'nudo',
        nudo: { mode: 'data', columnAliases: { importe: 'Monto' } }, // case-insensitive R2-O2
      },
      {
        id: 'c-free',
        fromId: 'src-table',
        toId: 'rollup-free',
        kind: 'nudo',
        nudo: { mode: 'data' },
      },
    ];

    const res = evaluateLienzoNudos(lienzo, emptyHiloWithSchema, [emptyHiloWithSchema], [], FIXED_NOW);

    // Fuente con 0 filas respeta filterLabels y expone columnas tipadas desde cardLabels
    const emptyCat = res.sourceColumnsByObjectId['src-empty'];
    expect(emptyCat.hasCardSource).toBe(true);
    expect(emptyCat.numericColumns).toContain('Importe');
    expect(emptyCat.numericColumns).not.toContain('SoloExcluida');
    expect(emptyCat.checkboxColumns).toContain('Verificado');

    // Receptor recibe alias proyectado case-insensitive ('importe' -> 'Monto') aun con 0 filas
    const chartRes = res.chartResults['chart-aliased'];
    expect(chartRes.numericColumns).toContain('Monto');
    expect(chartRes.numericColumns).not.toContain('Importe');
    expect(res.sourceColumnsByObjectId['chart-aliased'].allColumns).toContain('Monto');

    // Tabla libre: hasCardSource === false y detecta columnas numéricas
    const tableCat = res.sourceColumnsByObjectId['src-table'];
    expect(tableCat.hasCardSource).toBe(false);
    expect(tableCat.numericColumns).toEqual(['m² Objetivo', 'm² Proyectado']);
    expect(res.rollupResults['rollup-free'].numericColumns).toEqual(['m² Objetivo', 'm² Proyectado']);
  });
});

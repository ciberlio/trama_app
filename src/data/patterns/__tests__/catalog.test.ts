import { describe, expect, it } from 'vitest';
import { createInitialWorkspaceState } from '../../store';
import { CREW17_CREW_LABELS } from '../../templates/principals/crewsInventory';
import { NUDOS_ES } from '../../../i18n/nudosEs';
import { computeBoundChartData, resolveChartBindingSource } from '../../../utils/chartBinding';
import { ENTRAMADO_NODE_H, ENTRAMADO_NODE_W } from '../../../utils/entramadoLayout';
import { evaluateLienzoNudos } from '../../../utils/nudoEngine';
import {
  captureCustomPatternFromWorkspace,
  instantiateBuiltinPattern,
  instantiateCustomPattern,
} from '../../../utils/patternOps';
import { applyPatternToWorkspaceOp } from '../../workspaceOps';
import { BUILTIN_PATTERNS } from '../catalog';

interface Rect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe('P2 — Catálogo de 6 Patrones Curados (M1 / R2-M2 / R4)', () => {
  it('contiene exactamente 6 Patrones con IDs estables y únicos', () => {
    expect(BUILTIN_PATTERNS).toHaveLength(6);
    const ids = BUILTIN_PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(6);
    expect(ids).toEqual([
      'pat-obra-residencial',
      'pat-estudio-operaciones',
      'pat-direccion-obra-campo',
      'pat-licitacion-contratos-compras',
      'pat-lanzamiento-producto-agil',
      'pat-ejecutivo-catalogo-permisos',
    ]);
  });

  it('instancia los 6 Patrones en modos sample y skeleton con 0 IDs huérfanos y 0 colisiones geométricas', () => {
    const base = createInitialWorkspaceState();

    for (const pattern of BUILTIN_PATTERNS) {
      for (const mode of ['sample', 'skeleton'] as const) {
        const inst = instantiateBuiltinPattern(pattern, mode, {
          existingWeaves: base.weaves,
          existingFolders: base.folders,
          entramado: base.entramado,
        });

        expect(inst.weaves.length).toBe(pattern.hilos.length);
        expect(inst.executiveHiloId).toBeTruthy();

        const hiloIdSet = new Set(inst.weaves.map((w) => w.id));
        const portalIdSet = new Set(inst.entramadoPortals.map((p) => p.id));
        const validEndpoints = new Set([...hiloIdSet, ...portalIdSet]);

        // Integridad referencial en Entramado
        for (const portal of inst.entramadoPortals) {
          expect(hiloIdSet.has(portal.hiloId)).toBe(true);
        }
        for (const conn of inst.entramadoConnections) {
          expect(validEndpoints.has(conn.fromHiloId)).toBe(true);
          expect(validEndpoints.has(conn.toHiloId)).toBe(true);
          expect(conn.fromHiloId).not.toBe(conn.toHiloId);
        }

        // 0 colisiones geométricas en Entramado (nodos 264×138 + Portales 540×340)
        const entramadoRects: Rect[] = [
          ...inst.weaves.map((w) => {
            const pos = inst.entramadoPositions[w.id];
            expect(pos).toBeDefined();
            return { id: w.id, x: pos.x, y: pos.y, width: ENTRAMADO_NODE_W, height: ENTRAMADO_NODE_H };
          }),
          ...inst.entramadoPortals.map((p) => ({
            id: p.id,
            x: p.x,
            y: p.y,
            width: p.width,
            height: p.height,
          })),
        ];

        for (let i = 0; i < entramadoRects.length; i += 1) {
          for (let j = i + 1; j < entramadoRects.length; j += 1) {
            expect(
              rectsOverlap(entramadoRects[i], entramadoRects[j]),
              `Colisión en Entramado de ${pattern.id} (${mode}): ${entramadoRects[i].id} vs ${entramadoRects[j].id}`
            ).toBe(false);
          }
        }

        // Integridad interna del Panel Ejecutivo (bloques cruzados, gráficos y 0 colisiones en Lienzo)
        const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
        expect(execHilo.lastMode).toBe('lienzo');
        const execObjects = execHilo.lienzo?.objects ?? [];
        const execConnectors = execHilo.lienzo?.connectors ?? [];
        expect(execObjects.length).toBeGreaterThanOrEqual(9); // +2 bloques Col 3 Nudos
        expect(execConnectors.length).toBeGreaterThanOrEqual(2);

        const execObjIdSet = new Set(execObjects.map((o) => o.id));
        for (const conn of execConnectors) {
          expect(execObjIdSet.has(conn.fromId)).toBe(true);
          expect(execObjIdSet.has(conn.toId)).toBe(true);
        }

        // Evaluación completa del grafo de Nudos en cada Panel Ejecutivo (0 ciclos, 0 NaN)
        const nudoEval = evaluateLienzoNudos(execHilo.lienzo!, execHilo, inst.weaves, base.cardLabels);
        expect(nudoEval.hasAnyNudo).toBe(true);
        for (const st of Object.values(nudoEval.connectorStates)) {
          expect(st.status).not.toBe('cycle-error');
          expect(st.status).not.toBe('depth-error');
          expect(st.status).not.toBe('missing');
        }
        for (const r of Object.values(nudoEval.rollupResults)) {
          expect(r.status).toBe('ok');
          for (const g of r.groups) {
            for (const mv of g.values) {
              if (mv.value !== null) expect(Number.isFinite(mv.value)).toBe(true);
              expect(mv.formatted).not.toContain('NaN');
            }
          }
        }
        for (const tRes of Object.values(nudoEval.tableResults)) {
          expect(tRes.status).toBe('ok');
        }
        for (const aRes of Object.values(nudoEval.alertsResults)) {
          expect(aRes.status).toBe('ok');
        }
        for (const cRes of Object.values(nudoEval.chartResults)) {
          expect(cRes.status).not.toBe('cycle-error');
          expect(cRes.status).not.toBe('depth-error');
        }

        const cardIdByHilo = new Map(
          inst.weaves.map((w) => [w.id, new Set(w.nodes.map((n) => n.id))])
        );

        for (let i = 0; i < execObjects.length; i += 1) {
          const a = execObjects[i];
          if (a.type === 'hilo-ref') {
            expect(a.targetHiloId && hiloIdSet.has(a.targetHiloId)).toBe(true);
          }
          if (a.type === 'hilo-card') {
            expect(a.sourceHiloId && hiloIdSet.has(a.sourceHiloId)).toBe(true);
            expect(a.targetCardId).toBeTruthy();
            expect(cardIdByHilo.get(a.sourceHiloId!)?.has(a.targetCardId!)).toBe(true);
          }
          if (a.type === 'hilo-view') {
            expect(a.sourceHiloId && hiloIdSet.has(a.sourceHiloId)).toBe(true);
            // R2-M2: kanban por etiqueta debe tener columnOrder poblado
            if (a.viewKind === 'kanban' && a.groupBy === 'label') {
              expect(a.columnOrder && a.columnOrder.length > 0).toBe(true);
            }
          }
          if (a.type === 'chart' && a.chartBinding && a.chartBinding.mode !== 'manual') {
            expect(a.chartBinding.sourceHiloId && hiloIdSet.has(a.chartBinding.sourceHiloId)).toBe(true);
            const resolved = resolveChartBindingSource(a, execHilo.nodes, execHilo.cardLabels, inst.weaves, execHilo.id);
            expect(resolved.status).toBe('ok');
            expect(resolved.isExternal).toBe(true);
            const data = computeBoundChartData(resolved.nodes, a.chartBinding, resolved.cardLabels);
            expect(data && data.length > 0).toBe(true);
          }

          for (let j = i + 1; j < execObjects.length; j += 1) {
            const b = execObjects[j];
            expect(
              rectsOverlap(a, b),
              `Colisión en Lienzo ejecutivo de ${pattern.id} (${mode}): ${a.id} vs ${b.id}`
            ).toBe(false);
          }
        }
      }
    }
  });

  it('R4: Patrón #4 filtra el gráfico de cuadrillas con CREW17_CREW_LABELS sin mezclar quincenas', () => {
    const base = createInitialWorkspaceState();
    const pat4 = BUILTIN_PATTERNS.find((p) => p.id === 'pat-licitacion-contratos-compras')!;
    const inst = instantiateBuiltinPattern(pat4, 'sample', {
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });
    const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
    const crewChart = execHilo.lienzo!.objects.find(
      (o) => o.type === 'chart' && o.title?.includes('Cuadrillas')
    )!;
    expect(crewChart.chartBinding?.filterLabels).toEqual(CREW17_CREW_LABELS);

    const resolved = resolveChartBindingSource(
      crewChart,
      execHilo.nodes,
      execHilo.cardLabels,
      inst.weaves,
      execHilo.id
    );
    const data = computeBoundChartData(resolved.nodes, crewChart.chartBinding, resolved.cardLabels)!;
    for (const datum of data) {
      expect(datum.label).not.toContain('Quincena');
    }

    // N4 (R2-M3 + R1 + A1.1): verificar Rollup de compulsa con filtros y Alertas sin falsos positivos ART/c18-7
    const nudoEval = evaluateLienzoNudos(execHilo.lienzo!, execHilo, inst.weaves, base.cardLabels);
    const compulsaRollup = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-rollup')!;
    const compulsaRes = nudoEval.rollupResults[compulsaRollup.id];
    expect(compulsaRes.groupedBy).toBe('Moneda');
    expect(compulsaRes.groups.length).toBeGreaterThan(0);
    for (const g of compulsaRes.groups) {
      expect(g.values.map((v) => v.normalizedKey)).toEqual([
        'adjudicado',
        'menor_oferta',
        'valor_stock',
        'valor_pedidos',
        'exposicion_total',
      ]);
      const adj = g.values.find((v) => v.normalizedKey === 'adjudicado')?.value ?? 0;
      const ped = g.values.find((v) => v.normalizedKey === 'valor_pedidos')?.value ?? 0;
      const exp = g.values.find((v) => v.normalizedKey === 'exposicion_total')?.value ?? 0;
      expect(exp).toBeCloseTo(adj + ped, 4);
    }

    const clmChart = execHilo.lienzo!.objects.find(
      (o) => o.type === 'chart' && o.title?.includes('Contratos')
    )!;
    const clmChartEval = nudoEval.chartResults[clmChart.id];
    expect(clmChartEval.status).toBe('ok');
    expect(clmChartEval.availableCurrencies).toEqual(expect.arrayContaining(['USD', '$ARS']));

    const alertsObj = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-alerts')!;
    const alertItems = nudoEval.alertsResults[alertsObj.id].items;
    expect(alertItems.some((it) => Boolean(it.suggestedAction))).toBe(true);
    // Ninguna tarjeta de Quincena debe disparar alerta ART y c18-7 (stock 0/0) no debe disparar alerta Stock mínimo
    for (const it of alertItems) {
      expect(it.row.title).not.toContain('Quincena');
      expect(it.row.title).not.toContain('Chapa acanalada');
    }
  });

  it('N4 (C1): Patrón #2 calcula Resultado Neto P&L con signo, 2 gráficos Nudo y alerta de sobrecarga', () => {
    const base = createInitialWorkspaceState();
    const pat2 = BUILTIN_PATTERNS.find((p) => p.id === 'pat-estudio-operaciones')!;
    const inst = instantiateBuiltinPattern(pat2, 'sample', {
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });
    const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
    const nudoEval = evaluateLienzoNudos(execHilo.lienzo!, execHilo, inst.weaves, base.cardLabels);
    const pnlRollup = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-rollup')!;
    const res = nudoEval.rollupResults[pnlRollup.id];
    expect(res.groupedBy).toBe('Moneda');
    for (const g of res.groups) {
      const ing = g.values.find((v) => v.normalizedKey === 'ingresos')?.value ?? 0;
      const egr = g.values.find((v) => v.normalizedKey === 'egresos')?.value ?? 0;
      const neto = g.values.find((v) => v.normalizedKey === 'resultado_neto')?.value ?? 0;
      expect(neto).toBeCloseTo(ing - egr, 4);
    }

    expect(Object.keys(nudoEval.chartResults)).toHaveLength(2);
    const alertsObj = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-alerts')!;
    const items = nudoEval.alertsResults[alertsObj.id].items;
    expect(items.some((it) => it.ruleLabel.includes('Sobrecarga'))).toBe(true);
    expect(items.some((it) => Boolean(it.suggestedAction))).toBe(true);
  });

  it('Nudos avanzados: Patrón #1 dispara cascada card-to-card, gráfico 2 series por moneda y soporta Mis Patrones', () => {
    const base = createInitialWorkspaceState();
    const pat1 = BUILTIN_PATTERNS.find((p) => p.id === 'pat-obra-residencial')!;
    const inst = instantiateBuiltinPattern(pat1, 'sample', {
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });
    const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
    const nudoEval = evaluateLienzoNudos(execHilo.lienzo!, execHilo, inst.weaves, base.cardLabels);

    // Gráfico Nudo 2 series con $ARS y USD
    const chartResults = Object.values(nudoEval.chartResults);
    expect(chartResults).toHaveLength(1);
    expect(chartResults[0].seriesLabels).toEqual(['Presupuesto', 'Ejecutado']);
    expect(chartResults[0].availableCurrencies).toEqual(expect.arrayContaining(['$ARS', 'USD']));

    // Cable ámbar card-to-card dispara 1 cambio (shift-due-date) de inmediato
    const ruleResults = Object.values(nudoEval.ruleResults);
    expect(ruleResults).toHaveLength(1);
    expect(ruleResults[0].status).toBe('pending');
    expect(ruleResults[0].pendingActions).toHaveLength(1);
    expect(ruleResults[0].pendingActions[0].action.kind).toBe('shift-due-date');

    // Alerta accionable en 1 clic
    const alertsObj = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-alerts')!;
    expect(nudoEval.alertsResults[alertsObj.id].items.some((i) => Boolean(i.suggestedAction))).toBe(true);

    // Round-trip captura y re-instanciación como Patrón propio preserva los bloques hilo-card cruzados
    const applied = applyPatternToWorkspaceOp(base, inst);
    const captured = captureCustomPatternFromWorkspace(applied.state, {
      title: 'Mi Obra con Cascada',
      captureMode: 'with-data',
      sourceKind: 'folder',
      folderId: inst.folder.id,
    });
    const reInst = instantiateCustomPattern(captured, {
      existingWeaves: applied.state.weaves,
      existingFolders: applied.state.folders,
      entramado: applied.state.entramado,
    });
    const reExec = reInst.weaves.find((w) => w.id === reInst.executiveHiloId)!;
    const reEval = evaluateLienzoNudos(reExec.lienzo!, reExec, reInst.weaves, base.cardLabels);
    expect(Object.values(reEval.ruleResults)[0].status).toBe('pending');
  });

  it('Nudos avanzados: Patrón #3 dispara regla match-by-key por Etapa y encadena Tabla Maestra → Gráfico + Alertas', () => {
    const base = createInitialWorkspaceState();
    const pat3 = BUILTIN_PATTERNS.find((p) => p.id === 'pat-direccion-obra-campo')!;
    const inst = instantiateBuiltinPattern(pat3, 'sample', {
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });
    const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
    const nudoEval = evaluateLienzoNudos(execHilo.lienzo!, execHilo, inst.weaves, base.cardLabels);

    const ruleResults = Object.values(nudoEval.ruleResults);
    expect(ruleResults).toHaveLength(1);
    expect(ruleResults[0].status).toBe('pending');
    expect(ruleResults[0].pendingActions.length).toBeGreaterThanOrEqual(2);

    const chartEval = Object.values(nudoEval.chartResults)[0];
    expect(chartEval.status).toBe('ok');
    expect(chartEval.data.length).toBe(2);

    const alertsObj = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-alerts')!;
    expect(nudoEval.alertsResults[alertsObj.id].items.some((i) => Boolean(i.suggestedAction))).toBe(true);
  });

  it('Nudos avanzados: Patrón #5 encadena 3 Hilos → Tabla Maestra (alias) → Gráfico multi-Hilo + Alertas', () => {
    const base = createInitialWorkspaceState();
    const pat5 = BUILTIN_PATTERNS.find((p) => p.id === 'pat-lanzamiento-producto-agil')!;
    const inst = instantiateBuiltinPattern(pat5, 'sample', {
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });
    const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
    const nudoEval = evaluateLienzoNudos(execHilo.lienzo!, execHilo, inst.weaves, base.cardLabels);

    const tableEval = Object.values(nudoEval.tableResults)[0];
    expect(tableEval.sourceCount).toBe(3);
    expect(tableEval.rows.length).toBeGreaterThanOrEqual(15);

    const chartEval = Object.values(nudoEval.chartResults)[0];
    expect(chartEval.status).toBe('ok');
    expect(chartEval.data.length).toBe(3);

    const alertsObj = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-alerts')!;
    expect(nudoEval.alertsResults[alertsObj.id].items.some((i) => Boolean(i.suggestedAction))).toBe(true);
  });

  it('Nudos avanzados: Patrón #6 suma Tabla Libre del Lienzo al Rollup de m² y recalcula al editarla', () => {
    const base = createInitialWorkspaceState();
    const pat6 = BUILTIN_PATTERNS.find((p) => p.id === 'pat-ejecutivo-catalogo-permisos')!;
    const inst = instantiateBuiltinPattern(pat6, 'sample', {
      existingWeaves: base.weaves,
      existingFolders: base.folders,
      entramado: base.entramado,
    });
    const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
    const evalBefore = evaluateLienzoNudos(execHilo.lienzo!, execHilo, inst.weaves, base.cardLabels);
    const rollupObj = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-rollup')!;
    const projBefore = evalBefore.rollupResults[rollupObj.id].groups[0].values.find(
      (v) => v.normalizedKey === 'proyectado'
    )!.value!;

    // Editar una celda numérica de la tabla libre (+10 m² proyectados) y verificar recálculo instantáneo
    const updatedLienzo = {
      ...execHilo.lienzo!,
      objects: execHilo.lienzo!.objects.map((o) =>
        o.type === 'table' && o.rows
          ? {
              ...o,
              rows: o.rows.map((r, ri) => (ri === 1 ? [r[0], r[1], r[2], '30'] : r)),
            }
          : o
      ),
    };
    const evalAfter = evaluateLienzoNudos(updatedLienzo, execHilo, inst.weaves, base.cardLabels);
    const projAfter = evalAfter.rollupResults[rollupObj.id].groups[0].values.find(
      (v) => v.normalizedKey === 'proyectado'
    )!.value!;
    expect(projAfter).toBeCloseTo(projBefore + 10, 4);

    // Gráfico 2 series m² Objetivo vs m² Proyectado + alerta accionable P07
    const chartEval = Object.values(evalBefore.chartResults)[0];
    expect(chartEval.seriesLabels).toEqual(['m² Objetivo', 'm² Proyectado']);
    const alertsObj = execHilo.lienzo!.objects.find((o) => o.type === 'nudo-alerts')!;
    expect(evalBefore.alertsResults[alertsObj.id].items.some((i) => Boolean(i.suggestedAction))).toBe(true);
  });

  it('Nomenclatura en español llano: NUDOS_ES y los 6 Patrones no exponen siglas técnicas prohibidas en UI', () => {
    const forbidden = /\b(DAG|QA\/QC|QA-QC|Sprints?|ODC|CLM|OC|RAID)\b|(?:^|[^A-Za-z0-9])P&L(?=$|[^A-Za-z0-9])/i;

    for (const [key, val] of Object.entries(NUDOS_ES)) {
      expect(forbidden.test(val), `Sigla prohibida en NUDOS_ES[${key}]: ${val}`).toBe(false);
    }

    const base = createInitialWorkspaceState();
    for (const pattern of BUILTIN_PATTERNS) {
      const texts: string[] = [
        pattern.title,
        pattern.description,
        ...pattern.highlights,
        ...pattern.hilos.flatMap((h) => [h.title, h.description]),
      ];
      const inst = instantiateBuiltinPattern(pattern, 'sample', {
        existingWeaves: base.weaves,
        existingFolders: base.folders,
        entramado: base.entramado,
      });
      const execHilo = inst.weaves.find((w) => w.id === inst.executiveHiloId)!;
      for (const obj of execHilo.lienzo?.objects ?? []) {
        if (obj.title) texts.push(obj.title);
        if (obj.text) texts.push(obj.text);
      }
      for (const conn of execHilo.lienzo?.connectors ?? []) {
        if (conn.label) texts.push(conn.label);
      }
      for (const txt of texts) {
        expect(forbidden.test(txt), `Sigla prohibida en ${pattern.id}: «${txt}»`).toBe(false);
      }
    }
  });
});

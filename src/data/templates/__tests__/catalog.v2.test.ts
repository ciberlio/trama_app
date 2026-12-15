import { describe, expect, it } from 'vitest';
import {
  createInitialWorkspaceState,
  migrateWorkspace,
  type WeaveSpace,
} from '../../store';
import { insertHybridTemplateIntoHiloOp } from '../../workspaceOps';
import {
  PRINCIPAL_TEMPLATES,
  SECONDARY_TEMPLATES,
  TEMPLATES_V2,
} from '../catalog';
import { makeCard } from '../builders';
import { computeBoundChartData } from '../../../utils/chartBinding';
import { buildTramaBackupPayload } from '../../../utils/exporters';
import { exportHiloCompleteJson, parseHiloImportFile } from '../../../utils/hiloImporters';
import { evaluateLienzoNudos } from '../../../utils/nudoEngine';
import { instantiatePrincipalTemplate } from '../../../utils/templateToHilo';

const RETIRED_IDS = new Set([
  // 26 Absorbidos
  'project-command-center',
  'agile-sprint-workspace',
  'kanban-board',
  'project-timeline',
  'risk-register',
  'raci-matrix',
  'project-charter',
  'budget-vs-actual',
  'cash-flow-forecast',
  'expense-report',
  'invoice-tracker',
  'month-end-close',
  'project-bid',
  'sop',
  'build-phases',
  'punch-list',
  'site-safety-plan',
  'subcontractor-tracker',
  'bill-of-materials',
  'warehouse-layout',
  'fleet-schedule',
  'contract-review',
  'matter-tracker',
  'compliance-checklist',
  'due-diligence',
  'case-timeline',
  // 43 Podados
  'team-kanban',
  'sales-pipeline-hq',
  'okr-metrics-dashboard',
  'campaign-command',
  'product-launch-workspace',
  'data-hub',
  'now-next-later',
  'pros-cons',
  'daily-standup',
  'start-stop-continue',
  '4-ls-retro',
  'sailboat-retro',
  'mad-sad-glad',
  'daily-plan',
  'meal-planner',
  'grocery-list',
  'yearly-goals',
  'travel-planner',
  'moving-checklist',
  'gratitude-journal',
  'lesson-plan',
  'kwl-chart',
  'frayer-model',
  'cornell-notes',
  'exit-ticket',
  'storyboard',
  'stakeholder-grid',
  'pestle-analysis',
  'porters-five-forces',
  'kpi-tracker',
  'rice-prioritization',
  'moscow-prioritization',
  'marketing-funnel',
  'literature-review',
  'research-poster',
  'property-listing',
  'buyer-needs',
  'production-plan',
  'process-flow',
  '5s-audit',
  'quality-control-plan',
  'supply-chain-map',
  'route-plan',
]);

const LABEL_SELECT_ALIGNMENT: Record<string, string> = {
  'pm-project-lifecycle': 'Macro-fase',
  'pm-raid-decisions': 'Tipo de Registro',
  'ops-construction-budget': 'Rubro Costo',
  'arch-building-catalog': 'Subsistema',
  'crew-capacity-planner': 'Disponibilidad',
};

describe('Catálogo Modular Plantillas v2 (completo B0–B3)', () => {
  it('contiene exactamente 54 plantillas (21 Principales + 33 Secundarias) sin IDs retirados ni duplicados', () => {
    expect(PRINCIPAL_TEMPLATES).toHaveLength(21);
    expect(SECONDARY_TEMPLATES).toHaveLength(33);
    expect(TEMPLATES_V2).toHaveLength(54);
    const ids = new Set<string>();
    for (const tpl of TEMPLATES_V2) {
      expect(ids.has(tpl.id)).toBe(false);
      expect(RETIRED_IDS.has(tpl.id)).toBe(false);
      ids.add(tpl.id);
    }
    for (const sec of SECONDARY_TEMPLATES) {
      expect(sec.tier).toBe('secundaria');
      expect(sec.profile).toBe('canvas');
      const built = sec.buildObjects();
      expect(built.objects.length).toBeGreaterThan(0);
    }
  });

  it('cumple prohibiciones globales (0 OPEX, 0 Retención %, 0 prop Vencimiento/Fecha Pago, 0 =SUM)', () => {
    const fixedNow = 1_760_000_000_000;
    for (const tpl of TEMPLATES_V2) {
      const serializedParts: string[] = [tpl.title, tpl.description, JSON.stringify(tpl.buildObjects())];
      if (tpl.buildHilo) {
        const sample = tpl.buildHilo('sample', fixedNow);
        const skeleton = tpl.buildHilo('skeleton', fixedNow);
        serializedParts.push(JSON.stringify(sample), JSON.stringify(skeleton));

        for (const payload of [sample, skeleton]) {
          for (const lbl of payload.cardLabels) {
            for (const dp of lbl.defaultProperties ?? []) {
              const lower = dp.name.trim().toLowerCase();
              expect(lower).not.toBe('vencimiento');
              expect(lower).not.toBe('fecha pago');
              expect(lower).not.toContain('retención');
            }
          }
          for (const node of payload.nodes) {
            for (const p of node.properties ?? []) {
              const lower = p.name.trim().toLowerCase();
              expect(lower).not.toBe('vencimiento');
              expect(lower).not.toBe('fecha pago');
              expect(lower).not.toContain('retención');
            }
          }
        }
      }
      const haystack = serializedParts.join('\n');
      expect(haystack).not.toMatch(/\bOPEX\b/i);
      expect(haystack).not.toMatch(/Retenci[oó]n\s*%/i);
      expect(haystack).not.toMatch(/=SUM\s*\(/i);
    }
  });

  it('valida instanciación (sample + skeleton, new-hilo + insert-existing), contención frame/sticky y alineación label↔select en todas las Principales presentes', () => {
    const fixedNow = 1_760_000_000_000;
    for (const tpl of PRINCIPAL_TEMPLATES) {
      expect(tpl.tier).toBe('principal');
      expect(tpl.profile).toBe('hybrid');
      expect(typeof tpl.buildHilo).toBe('function');

      // Fallback Solo Lienzo siempre tiene objetos
      expect(tpl.buildObjects().objects.length).toBeGreaterThan(0);

      for (const mode of ['sample', 'skeleton'] as const) {
        const asNew = instantiatePrincipalTemplate(tpl, mode, { scope: 'new-hilo', now: fixedNow });
        const expectedCount =
          mode === 'sample' ? tpl.preview.sampleCardCount : tpl.preview.skeletonCardCount;
        expect(asNew.nodes).toHaveLength(expectedCount);
        expect(asNew.cardLabels.length).toBeGreaterThan(0);
        expect(asNew.nodes.every((n) => n.originBlockId === undefined)).toBe(true);
        expect(asNew.lienzo.objects.every((o) => o.originBlockId === undefined)).toBe(true);

        // Ninguna tarjeta de #17 nace sin label
        if (tpl.id === 'crew-subcontractors') {
          expect(asNew.nodes.every((n) => Boolean(n.label && n.label.trim()))).toBe(true);
          expect(asNew.cardLabels[0].name.startsWith('Cuadrilla')).toBe(true);
        }

        // Alineación label ↔ propiedad select
        const alignedProp = LABEL_SELECT_ALIGNMENT[tpl.id];
        if (alignedProp) {
          for (const card of asNew.nodes) {
            const prop = (card.properties ?? []).find((p) => p.name === alignedProp);
            expect(prop).toBeDefined();
            const val = String(prop?.value ?? '');
            const lbl = String(card.label ?? '');
            expect(val.length).toBeGreaterThan(0);
            expect(lbl.length).toBeGreaterThan(0);
            // El prefijo o contenido clave coincide entre label y select
            const normLbl = lbl.toLowerCase().slice(0, 5);
            const normVal = val.toLowerCase().slice(0, 5);
            expect(normVal).toBe(normLbl);
          }
        }

        // Validación geométrica de contención sticky dentro de frame (M-5)
        const frames = asNew.lienzo.objects.filter((o) => o.type === 'frame');
        const stickies = asNew.lienzo.objects.filter((o) => o.type === 'sticky');
        for (const frame of frames) {
          const frameIdx = asNew.lienzo.objects.indexOf(frame);
          const inside = stickies.filter(
            (s) =>
              s.x >= frame.x &&
              s.y >= frame.y &&
              s.x < frame.x + frame.width &&
              s.y < frame.y + frame.height
          );
          for (const s of inside) {
            const stickyIdx = asNew.lienzo.objects.indexOf(s);
            expect(frameIdx).toBeLessThan(stickyIdx);
            expect(s.x).toBeGreaterThanOrEqual(frame.x + 14);
            expect(s.y).toBeGreaterThanOrEqual(frame.y + 42);
            expect(s.x + s.width).toBeLessThanOrEqual(frame.x + frame.width - 14);
            expect(s.y + s.height).toBeLessThanOrEqual(frame.y + frame.height - 12);
          }
        }
      }

      // 2 inserciones seguidas en Hilo existente producen originBlockId distintos y consistentes
      const ins1 = instantiatePrincipalTemplate(tpl, 'sample', {
        scope: 'insert-existing',
        now: fixedNow,
      });
      const ins2 = instantiatePrincipalTemplate(tpl, 'sample', {
        scope: 'insert-existing',
        now: fixedNow,
      });
      const blk1 = ins1.nodes[0]?.originBlockId;
      const blk2 = ins2.nodes[0]?.originBlockId;
      expect(blk1).toBeTruthy();
      expect(blk2).toBeTruthy();
      expect(blk1).not.toBe(blk2);
      for (const n of ins1.nodes) {
        expect(n.originBlockId).toBe(blk1);
      }
      for (const obj of ins1.lienzo.objects) {
        if (obj.type === 'hilo-view') {
          expect(obj.originBlockId).toBe(blk1);
        }
        if (obj.type === 'chart' && obj.chartBinding && obj.chartBinding.mode !== 'manual') {
          expect(obj.chartBinding.originBlockId).toBe(blk1);
        }
      }
    }
  });

  it('C1: aísla etiquetas homónimas "Borrador" entre #7, #16 y #21 sin contaminar state.cardLabels', () => {
    const fixedNow = 1_760_000_000_000;
    const baseState = createInitialWorkspaceState(fixedNow);
    const globalBefore = JSON.stringify(baseState.cardLabels);

    const ids = ['ops-invoices-expenses', 'site-rfi-submittals', 'legal-contracts-clm'] as const;
    const createdHilos: WeaveSpace[] = ids.map((tplId, idx) => {
      const tpl = PRINCIPAL_TEMPLATES.find((t) => t.id === tplId)!;
      const inst = instantiatePrincipalTemplate(tpl, 'sample', { scope: 'new-hilo', now: fixedNow });
      return {
        id: `wv-iso-${idx}`,
        title: tpl.title,
        description: tpl.description,
        folderId: null,
        starred: false,
        trashed: false,
        nodes: inst.nodes,
        edges: inst.edges,
        strokes: [],
        lienzo: inst.lienzo,
        cardLabels: inst.cardLabels,
        lastView: inst.defaultView,
        lastMode: inst.defaultMode,
        updatedAt: fixedNow,
      };
    });

    const nextState = {
      ...baseState,
      weaves: [...baseState.weaves, ...createdHilos],
    };

    // state.cardLabels global permanece intacto
    expect(JSON.stringify(nextState.cardLabels)).toBe(globalBefore);

    // Cada Hilo conserva sus propias defaultProperties para la etiqueta homónima "Borrador"
    const borradorPropSets = createdHilos.map((h) => {
      const lbl = h.cardLabels?.find((l) => l.name.toLowerCase() === 'borrador');
      expect(lbl).toBeDefined();
      return (lbl?.defaultProperties ?? []).map((p) => p.name).sort();
    });
    expect(borradorPropSets[0]).not.toEqual(borradorPropSets[1]);
    expect(borradorPropSets[1]).not.toEqual(borradorPropSets[2]);
    expect(borradorPropSets[0]).not.toEqual(borradorPropSets[2]);
  });

  it('C2: #17 crew-subcontractors incluye tarjetas nuevas vía filterLabels sin originBlockId y prioriza Cuadrillas', () => {
    const fixedNow = 1_760_000_000_000;
    const tpl17 = PRINCIPAL_TEMPLATES.find((t) => t.id === 'crew-subcontractors')!;
    const inst = instantiatePrincipalTemplate(tpl17, 'sample', { scope: 'new-hilo', now: fixedNow });

    // Orden de etiquetas: Cuadrilla antes que Quincena
    const firstPayrollIdx = inst.cardLabels.findIndex((l) => l.name.startsWith('Quincena'));
    const lastCrewIdx = inst.cardLabels
      .map((l, i) => (l.name.startsWith('Cuadrilla') ? i : -1))
      .filter((i) => i >= 0)
      .pop()!;
    expect(firstPayrollIdx).toBeGreaterThan(lastCrewIdx);

    const crewChart = inst.lienzo.objects.find(
      (o) =>
        o.type === 'chart' &&
        o.chartBinding?.filterLabels?.some((l) => l.startsWith('Cuadrilla'))
    )!;
    const payrollBlock = inst.lienzo.objects.find(
      (o) =>
        o.type === 'hilo-view' &&
        o.filterLabels?.some((l) => l.startsWith('Quincena'))
    )!;
    expect(crewChart).toBeDefined();
    expect(payrollBlock).toBeDefined();

    const beforeCrewData = computeBoundChartData(inst.nodes, crewChart.chartBinding!);
    expect(beforeCrewData).not.toBeNull();
    const beforeCrewTotal = beforeCrewData!.reduce((acc, d) => acc + d.value, 0);

    // El usuario crea una tarjeta nueva en Vistas (sin originBlockId) con etiqueta de Cuadrilla
    const newCrewCard = makeCard({
      id: 'user-new-crew',
      title: 'Cuadrilla Durlock Norte',
      label: inst.cardLabels[0].name,
      now: fixedNow,
    });
    expect(newCrewCard.originBlockId).toBeUndefined();

    const afterCrewData = computeBoundChartData(
      [...inst.nodes, newCrewCard],
      crewChart.chartBinding!
    );
    expect(afterCrewData).not.toBeNull();
    const afterCrewTotal = afterCrewData!.reduce((acc, d) => acc + d.value, 0);
    expect(afterCrewTotal).toBe(beforeCrewTotal + 1);

    // Y esa tarjeta de Cuadrilla NO entra al filtro de Quincenas
    const payrollLabels = new Set((payrollBlock.filterLabels ?? []).map((l) => l.toLowerCase()));
    expect(payrollLabels.has((newCrewCard.label ?? '').toLowerCase())).toBe(false);
  });

  it('R2-A2: round-trip completo (buildTramaBackupPayload + trama-hilo) para #5 y #17 conserva cardLabels, visibleColumns, filterLabels y remapea originBlockId', async () => {
    const fixedNow = 1_760_000_000_000;
    const baseState = createInitialWorkspaceState(fixedNow);

    for (const tplId of ['ops-construction-budget', 'crew-subcontractors'] as const) {
      const tpl = PRINCIPAL_TEMPLATES.find((t) => t.id === tplId)!;
      const instNew = instantiatePrincipalTemplate(tpl, 'sample', {
        scope: 'new-hilo',
        now: fixedNow,
      });

      const hiloNew: WeaveSpace = {
        id: `wv-rt-${tplId}`,
        title: tpl.title,
        description: tpl.description,
        folderId: null,
        starred: false,
        trashed: false,
        nodes: instNew.nodes,
        edges: instNew.edges,
        strokes: [],
        lienzo: instNew.lienzo,
        cardLabels: instNew.cardLabels,
        lastView: instNew.defaultView,
        lastMode: instNew.defaultMode,
        updatedAt: fixedNow,
      };

      // Además insertamos una copia híbrida con originBlockId fresco para validar remapeo conjunto en trama-hilo
      const instExtra = instantiatePrincipalTemplate(tpl, 'skeleton', {
        scope: 'insert-existing',
        now: fixedNow,
      });
      const stateWithHilo = {
        ...baseState,
        weaves: [hiloNew],
      };
      const { state: afterHybrid } = insertHybridTemplateIntoHiloOp(
        stateWithHilo,
        hiloNew.id,
        instExtra,
        { now: fixedNow }
      );
      const enrichedHilo = afterHybrid.weaves[0];

      // 1) Round-trip Respaldo Completo TRAMA (.json)
      const backup = await buildTramaBackupPayload(afterHybrid, { includeMedia: false });
      const migrated = migrateWorkspace(JSON.parse(JSON.stringify(backup.workspace)));
      const restored = migrated.weaves.find((w) => w.id === enrichedHilo.id)!;
      expect(restored.cardLabels?.length).toBe(enrichedHilo.cardLabels?.length);
      expect(restored.nodes.length).toBe(enrichedHilo.nodes.length);

      const restoredTables = restored.lienzo?.objects.filter(
        (o) => o.type === 'hilo-view' && o.viewKind === 'table' && o.visibleColumns?.length
      );
      expect(restoredTables && restoredTables.length).toBeGreaterThan(0);

      if (tplId === 'ops-construction-budget') {
        const dualChart = restored.lienzo?.objects.find(
          (o) => o.type === 'chart' && Array.isArray(o.chartSeriesLabels)
        );
        expect(dualChart?.chartSeriesLabels).toEqual(['Presupuestado %', 'Real %']);
      }
      if (tplId === 'crew-subcontractors') {
        const filteredBlock = restored.lienzo?.objects.find(
          (o) => o.type === 'hilo-view' && (o.filterLabels?.length ?? 0) > 0
        );
        expect(filteredBlock?.filterLabels?.length).toBeGreaterThan(0);
      }

      // 2) Round-trip Hilo Completo (.json / format: 'trama-hilo')
      const exportedJson = exportHiloCompleteJson(enrichedHilo);
      const parsed = parseHiloImportFile(`${tplId}.json`, exportedJson);
      expect(parsed.kind).toBe('cards-graph');
      if (parsed.kind === 'cards-graph') {
        expect(parsed.cardLabels?.length).toBe(enrichedHilo.cardLabels?.length);
        expect(parsed.nodes.length).toBe(enrichedHilo.nodes.length);

        // Los originBlockId de las tarjetas insertadas fueron remapeados conjuntamente con sus bloques del Lienzo
        const origBlks = new Set(
          enrichedHilo.nodes.map((n) => n.originBlockId).filter((v): v is string => Boolean(v))
        );
        const importedNodeBlks = new Set(
          parsed.nodes.map((n) => n.originBlockId).filter((v): v is string => Boolean(v))
        );
        const importedViewBlks = new Set(
          (parsed.lienzo?.objects ?? [])
            .map((o) => o.originBlockId)
            .filter((v): v is string => Boolean(v))
        );
        expect(importedNodeBlks.size).toBe(origBlks.size);
        for (const blk of importedNodeBlks) {
          expect(origBlks.has(blk)).toBe(false);
          expect(importedViewBlks.has(blk)).toBe(true);
        }
      }
    }
  });

  it('N4 (A1.2 + R1): las 5 Plantillas precableadas con Nudos (#5, #10, #12, #18, #19) tienen 0 colisiones, 0 ciclos y 0 falsos positivos', () => {
    const fixedNow = new Date(2026, 11, 8, 12, 0, 0).getTime();
    const targetIds = [
      'ops-construction-budget',
      'arch-spatial-program',
      'arch-ffe-deliverables',
      'crew-inventory-procurement',
      'crew-capacity-planner',
    ];
    const baseState = createInitialWorkspaceState(fixedNow);

    const rectsOverlap = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number }
    ) =>
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y;

    for (const tplId of targetIds) {
      const tpl = PRINCIPAL_TEMPLATES.find((t) => t.id === tplId)!;
      for (const mode of ['sample', 'skeleton'] as const) {
        const inst = instantiatePrincipalTemplate(tpl, mode, {
          scope: 'new-hilo',
          now: fixedNow,
        });
        const hilo = {
          id: `h-${tplId}-${mode}`,
          title: tpl.title,
          description: tpl.description,
          folderId: null,
          starred: false,
          trashed: false,
          updatedAt: fixedNow,
          lastView: inst.defaultView,
          lastMode: inst.defaultMode,
          nodes: inst.nodes,
          edges: inst.edges,
          strokes: [],
          comments: [],
          cardLabels: inst.cardLabels,
          lienzo: inst.lienzo,
        };

        // 0 conectores huérfanos y al menos 1 Nudo activo
        const objIds = new Set(inst.lienzo.objects.map((o) => o.id));
        expect(inst.lienzo.connectors.length).toBeGreaterThanOrEqual(1);
        for (const c of inst.lienzo.connectors) {
          expect(objIds.has(c.fromId)).toBe(true);
          expect(objIds.has(c.toId)).toBe(true);
          expect(c.kind).toBe('nudo');
        }

        // 0 colisiones entre bloques de nivel superior (excluyendo stickies dentro de frames)
        const frames = inst.lienzo.objects.filter((o) => o.type === 'frame');
        const topLevel = inst.lienzo.objects.filter(
          (o) =>
            o.type !== 'sticky' ||
            !frames.some(
              (f) =>
                o.x >= f.x &&
                o.y >= f.y &&
                o.x + o.width <= f.x + f.width &&
                o.y + o.height <= f.y + f.height
            )
        );
        for (let i = 0; i < topLevel.length; i++) {
          for (let j = i + 1; j < topLevel.length; j++) {
            expect(
              rectsOverlap(topLevel[i], topLevel[j]),
              `Colisión en ${tplId} (${mode}): ${topLevel[i].id} vs ${topLevel[j].id}`
            ).toBe(false);
          }
        }

        const evalRes = evaluateLienzoNudos(inst.lienzo, hilo, [hilo], baseState.cardLabels, fixedNow);
        expect(evalRes.hasAnyNudo).toBe(true);
        for (const st of Object.values(evalRes.connectorStates)) {
          expect(st.status).toBe('ok');
        }
        for (const r of Object.values(evalRes.rollupResults)) {
          expect(r.status).toBe('ok');
          for (const g of r.groups) {
            for (const mv of g.values) {
              if (mv.value !== null) expect(Number.isFinite(mv.value)).toBe(true);
              expect(mv.formatted).not.toContain('NaN');
            }
          }
        }

        // R1: en #18 ni c18-7 (acopio 0/0) ni skeleton (0/0) disparan falsos positivos de stock mínimo
        if (tplId === 'crew-inventory-procurement') {
          const alertsObj = inst.lienzo.objects.find((o) => o.type === 'nudo-alerts')!;
          const alertItems = evalRes.alertsResults[alertsObj.id].items;
          if (mode === 'skeleton') {
            expect(alertItems).toHaveLength(0);
          } else {
            for (const item of alertItems) {
              expect(item.row.title).not.toContain('Chapa acanalada');
            }
          }
        }
      }
    }
  });

  it('O1 (O-B1 / O-B2): #5, #2, #14 y #20 conectan tarjetas en Mapa con edges válidos y 0 siglas P&L en las 54 plantillas', () => {
    const sequencedIds = [
      'ops-construction-budget',
      'pm-general-agile',
      'site-qaqc-punchlist',
      'legal-permits-municipal',
    ] as const;

    for (const id of sequencedIds) {
      const tpl = PRINCIPAL_TEMPLATES.find((t) => t.id === id)!;
      for (const mode of ['sample', 'skeleton'] as const) {
        const inst = instantiatePrincipalTemplate(tpl, mode, { scope: 'new-hilo' });
        const nodeIdSet = new Set(inst.nodes.map((n) => n.id));
        expect(inst.edges.length, `${id} (${mode}) debe tener conexiones en Mapa`).toBeGreaterThan(0);
        for (const edge of inst.edges) {
          expect(edge.kind ?? 'arrow').toBe('arrow');
          expect(nodeIdSet.has(edge.source)).toBe(true);
          expect(nodeIdSet.has(edge.target)).toBe(true);
          expect(edge.source).not.toBe(edge.target);
        }

        if (id === 'ops-construction-budget' && mode === 'sample') {
          expect(inst.edges.filter((e) => e.strokeStyle === 'dashed')).toHaveLength(2);
        }
        if (id === 'legal-permits-municipal' && mode === 'sample') {
          const p10 = inst.nodes.find((n) => n.title.includes('Permiso de Obra Definitivo (P10)'))!;
          const incomingToP10 = inst.edges.filter((e) => e.target === p10.id);
          expect(incomingToP10.length).toBeGreaterThanOrEqual(3);
        }
      }
    }

    const forbiddenPlainEs =
      /(?:^|[^A-Za-z0-9])P&L(?=$|[^A-Za-z0-9])|\bRFIs?\b|Punch\s*List|Look-?Ahead|Submittals?|\bSUBM-/i;
    for (const tpl of TEMPLATES_V2) {
      const texts: string[] = [
        tpl.title,
        tpl.description,
        ...(tpl.preview.keyProperties ?? []),
        ...(tpl.preview.lienzoHighlights ?? []),
      ];

      // O5b-B2: barrer también buildObjects() (incl. kanbanCols estáticos como s16-fb-kanban)
      const standalone = tpl.buildObjects();
      for (const o of standalone.objects) {
        if (o.title) texts.push(o.title);
        if (o.text) texts.push(o.text);
        if (o.kanbanColumns) {
          for (const col of o.kanbanColumns) {
            texts.push(col.title);
            for (const card of col.cards) {
              texts.push(card.text);
              if (card.tag) texts.push(card.tag);
            }
          }
        }
      }
      for (const c of standalone.connectors) {
        if (c.label) texts.push(c.label);
      }

      if (tpl.buildHilo) {
        for (const mode of ['sample', 'skeleton'] as const) {
          const built = tpl.buildHilo(mode);
          for (const lbl of built.cardLabels) {
            texts.push(lbl.name);
            for (const dp of lbl.defaultProperties ?? []) {
              texts.push(dp.name, ...(dp.options ?? []));
            }
          }
          for (const n of built.nodes) {
            texts.push(n.title);
            if (n.notes) texts.push(n.notes);
            for (const p of n.properties ?? []) {
              texts.push(p.name, ...(p.options ?? []));
              if (typeof p.value === 'string') texts.push(p.value);
              else if (Array.isArray(p.value)) texts.push(...p.value);
            }
          }
          for (const o of built.lienzo.objects) {
            if (o.title) texts.push(o.title);
            if (o.text) texts.push(o.text);
          }
          for (const sp of built.lienzo.spaces ?? []) {
            texts.push(sp.name);
          }
          for (const c of built.lienzo.connectors) {
            if (c.label) texts.push(c.label);
          }
          for (const e of built.edges) {
            if (e.label) texts.push(e.label);
          }
        }
      }
      for (const txt of texts) {
        expect(
          forbiddenPlainEs.test(txt),
          `Término/sigla prohibida encontrada en ${tpl.id}: «${txt}»`
        ).toBe(false);
      }
    }
  });

  it('O5c Bloque B + C-1: las 21 Plantillas Principales conectan tarjetas en vista Mapa sin huérfanos, auto-bucles ni solapamiento', () => {
    const fixedNow = 1_760_000_000_000;
    for (const tpl of PRINCIPAL_TEMPLATES) {
      for (const mode of ['sample', 'skeleton'] as const) {
        const inst = instantiatePrincipalTemplate(tpl, mode, {
          scope: 'new-hilo',
          now: fixedNow,
        });
        const nodeIdSet = new Set(inst.nodes.map((n) => n.id));
        if (mode === 'sample' || inst.nodes.length >= 2) {
          expect(
            inst.edges.length,
            `${tpl.id} (${mode}) debe conectar sus tarjetas en vista Mapa`
          ).toBeGreaterThan(0);
        }
        for (const edge of inst.edges) {
          expect(
            nodeIdSet.has(edge.source),
            `${tpl.id} (${mode}) edge.source huérfano: ${edge.source}`
          ).toBe(true);
          expect(
            nodeIdSet.has(edge.target),
            `${tpl.id} (${mode}) edge.target huérfano: ${edge.target}`
          ).toBe(true);
          expect(edge.source).not.toBe(edge.target);
        }

        // C-1: ninguna pareja de tarjetas debe solaparse visualmente en Mapa (tarjeta real ~250×280 px)
        for (let i = 0; i < inst.nodes.length; i += 1) {
          for (let j = i + 1; j < inst.nodes.length; j += 1) {
            const a = inst.nodes[i];
            const b = inst.nodes[j];
            const dx = Math.abs(a.x - b.x);
            const dy = Math.abs(a.y - b.y);
            expect(
              dx < 260 && dy < 295,
              `Solapamiento en Mapa de ${tpl.id} (${mode}): «${a.title}» (${a.x},${a.y}) vs «${b.title}» (${b.x},${b.y}) [dx=${dx}, dy=${dy}]`
            ).toBe(false);
          }
        }
      }
    }
  });
});

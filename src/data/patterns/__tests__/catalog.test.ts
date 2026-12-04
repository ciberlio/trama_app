import { describe, expect, it } from 'vitest';
import { createInitialWorkspaceState } from '../../store';
import { CREW17_CREW_LABELS } from '../../templates/principals/crewsInventory';
import { computeBoundChartData, resolveChartBindingSource } from '../../../utils/chartBinding';
import { ENTRAMADO_NODE_H, ENTRAMADO_NODE_W } from '../../../utils/entramadoLayout';
import { instantiateBuiltinPattern } from '../../../utils/patternOps';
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
        expect(execObjects.length).toBeGreaterThanOrEqual(7);

        for (let i = 0; i < execObjects.length; i += 1) {
          const a = execObjects[i];
          if (a.type === 'hilo-ref') {
            expect(a.targetHiloId && hiloIdSet.has(a.targetHiloId)).toBe(true);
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
  });
});

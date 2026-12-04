import { describe, expect, it } from 'vitest';
import {
  PRINCIPAL_PILLARS,
  PRINCIPAL_TEMPLATES,
  SECONDARY_CATEGORIES,
  SECONDARY_TEMPLATES,
  TEMPLATES,
  type TemplateItem,
} from '../../data/templates';
import {
  buildStandaloneTemplateInsert,
  convertTemplateToHilo,
  detectConvertibleBlocks,
  instantiatePrincipalTemplate,
} from '../templateToHilo';

describe('templates catalog v2 & templateToHilo', () => {
  it('contains exactly 54 unique templates (21 Principals + 33 Secondaries) across 12 categories', () => {
    expect(TEMPLATES).toHaveLength(54);
    expect(PRINCIPAL_TEMPLATES).toHaveLength(21);
    expect(SECONDARY_TEMPLATES).toHaveLength(33);

    const uniqueIds = new Set(TEMPLATES.map((t) => t.id));
    expect(uniqueIds.size).toBe(54);

    const declaredCategories = [...PRINCIPAL_PILLARS, ...SECONDARY_CATEGORIES];
    expect(declaredCategories).toHaveLength(12);

    const usedCategories = new Set(TEMPLATES.map((t) => t.category));
    expect(usedCategories.size).toBe(12);

    // Every template builds at least one fallback/visual object cleanly
    for (const tpl of TEMPLATES) {
      const built = tpl.buildObjects();
      expect(built.objects.length).toBeGreaterThan(0);
    }
  });

  it('detects convertible blocks for P6 fallback on Secondary templates and returns empty for sticky-only templates', () => {
    const salesPipeline = TEMPLATES.find((t) => t.id === 'sales-pipeline')!;
    const blocks = detectConvertibleBlocks(salesPipeline.buildObjects().objects);
    expect(blocks.map((b) => b.type)).toContain('kanban');
    expect(blocks.every((b) => b.estimatedCards > 0)).toBe(true);

    const swot = TEMPLATES.find((t) => t.id === 'swot-analysis')!;
    expect(detectConvertibleBlocks(swot.buildObjects().objects)).toEqual([]);
  });

  it('converts approved blocks (hub, gantt, kanban, spreadsheet) into cards with originBlockId, M3 labels, columnOrder and live hilo-view', () => {
    const syntheticOperational: TemplateItem = {
      id: 'synthetic-op-test',
      title: 'Centro operativo sintético',
      description: 'Prueba de conversión P6',
      tier: 'secundaria',
      profile: 'canvas',
      category: 'strategy-business',
      includes: ['hub', 'gantt', 'kanban', 'table'],
      preview: {
        defaultView: 'mindmap',
        defaultMode: 'lienzo',
        sampleCardCount: 0,
        skeletonCardCount: 0,
        keyProperties: [],
        lienzoHighlights: [],
      },
      buildObjects: () => ({
        objects: [
          {
            id: 'hub-main',
            type: 'hub',
            x: 40,
            y: 40,
            width: 360,
            height: 220,
            title: 'Iniciativas',
            hubRecords: [
              { id: 'r1', name: 'Base 1', status: 'In Progress', owner: 'Ana', priority: 'High' },
              { id: 'r2', name: 'Base 2', status: 'Done', owner: 'Luis', priority: 'Medium' },
            ],
          },
          {
            id: 'gantt-main',
            type: 'gantt',
            x: 440,
            y: 40,
            width: 360,
            height: 220,
            title: 'Cronograma',
            ganttTasks: [
              { id: 'g1', name: 'Diseño', start: 2, duration: 3, progress: 50 },
              { id: 'g2', name: 'Entrega', start: 5, duration: 1, progress: 100 },
            ],
          },
          {
            id: 'kanban-space',
            type: 'kanban',
            x: 40,
            y: 300,
            width: 420,
            height: 220,
            title: 'Tablero personalizado',
            kanbanColumns: [
              { id: 'c1', title: 'Preparación', cards: [{ id: 'k1', text: 'Replanteo' }] },
              { id: 'c2', title: 'Cimientos', cards: [{ id: 'k2', text: 'Platea' }] },
              { id: 'c3', title: 'Estructura', cards: [{ id: 'k3', text: 'Paneles' }] },
              { id: 'c4', title: 'Revisión', cards: [] },
            ],
          },
          {
            id: 'table-metrics',
            type: 'spreadsheet',
            x: 500,
            y: 300,
            width: 360,
            height: 220,
            title: 'Tareas operativas',
            rows: [
              ['Tarea', 'Estado'],
              ['Compra materiales', 'En progreso'],
              ['Cierre', 'Completado'],
            ],
          },
        ],
        connectors: [{ id: 'conn-1', fromId: 'hub-main', toId: 'gantt-main' }],
      }),
    };

    const fixedNow = new Date(2026, 4, 1, 12, 0, 0).getTime(); // 2026-05-01

    const result = convertTemplateToHilo(syntheticOperational, {
      selectedBlockIds: new Set(['hub-main', 'gantt-main', 'kanban-space', 'table-metrics']),
      existingCardLabels: [{ id: 'lbl-rev', name: 'Revisión', color: '#7c63a6' }],
      now: fixedNow,
    });

    // 2 hub + 2 gantt + 3 kanban + 2 spreadsheet = 9 cards
    expect(result.convertedCount).toBe(4);
    expect(result.nodes).toHaveLength(9);

    for (const card of result.nodes) {
      expect(card.originBlockId).toBeTruthy();
      expect(card.tags).toEqual([]);
    }

    expect(result.lienzo.objects.some((o) => o.type === 'hub')).toBe(false);
    expect(result.lienzo.objects.some((o) => o.type === 'gantt')).toBe(false);
    expect(result.lienzo.objects.some((o) => o.type === 'kanban')).toBe(false);
    expect(result.lienzo.objects.some((o) => o.type === 'spreadsheet')).toBe(false);

    const liveViews = result.lienzo.objects.filter((o) => o.type === 'hilo-view');
    expect(liveViews).toHaveLength(4);

    const kanbanView = liveViews.find((o) => o.viewKind === 'kanban')!;
    expect(kanbanView.groupBy).toBe('label');
    expect(kanbanView.columnOrder).toEqual(['Preparación', 'Cimientos', 'Estructura', 'Revisión']);
    expect(result.addedCardLabels.map((l) => l.name)).toEqual([
      'Preparación',
      'Cimientos',
      'Estructura',
    ]);

    const designCard = result.nodes.find((n) => n.title === 'Diseño')!;
    expect(designCard.startDate).toBe('2026-05-15');
    expect(designCard.dueDate).toBe('2026-06-05');
    expect(designCard.status).toBe('In Progress');

    const objIds = new Set(result.lienzo.objects.map((o) => o.id));
    for (const conn of result.lienzo.connectors) {
      expect(objIds.has(conn.fromId)).toBe(true);
      expect(objIds.has(conn.toId)).toBe(true);
    }
  });

  it('maps calendarEvents to dueDate and supports standard status Kanban without creating extra labels', () => {
    const fixedNow = new Date(2026, 4, 1, 12, 0, 0).getTime();
    const emptyPreview = {
      defaultView: 'mindmap' as const,
      defaultMode: 'lienzo' as const,
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: [],
    };
    const calTemplate: TemplateItem = {
      id: 'custom-cal',
      title: 'Calendario editorial',
      description: 'Eventos',
      tier: 'secundaria',
      profile: 'canvas',
      category: 'commercial-marketing',
      includes: ['table'],
      preview: emptyPreview,
      buildObjects: () => ({
        objects: [
          {
            id: 'cal-1',
            type: 'calendar',
            x: 100,
            y: 100,
            width: 420,
            height: 300,
            title: 'Entregas',
            calendarEvents: [
              { id: 'e1', date: '2026-06-10', title: 'Cierre de edición' },
            ],
          },
        ],
        connectors: [],
      }),
    };

    const calRes = convertTemplateToHilo(calTemplate, { now: fixedNow });
    expect(calRes.nodes).toHaveLength(1);
    expect(calRes.nodes[0].dueDate).toBe('2026-06-10');
    expect(calRes.nodes[0].startDate).toBe('2026-06-10');

    const stdKanbanTemplate: TemplateItem = {
      id: 'std-kanban-test',
      title: 'Kanban estándar',
      description: 'Columnas estándar',
      tier: 'secundaria',
      profile: 'canvas',
      category: 'ideation-meetings',
      includes: ['kanban'],
      preview: emptyPreview,
      buildObjects: () => ({
        objects: [
          {
            id: 'kb-1',
            type: 'kanban',
            x: 40,
            y: 40,
            width: 600,
            height: 300,
            title: 'Flujo',
            kanbanColumns: [
              { id: 'c1', title: 'Pendiente', cards: [{ id: 'k1', text: 'A' }] },
              { id: 'c2', title: 'En progreso', cards: [{ id: 'k2', text: 'B' }] },
              { id: 'c3', title: 'Completado', cards: [{ id: 'k3', text: 'C' }] },
            ],
          },
        ],
        connectors: [],
      }),
    };
    const kbRes = convertTemplateToHilo(stdKanbanTemplate, { now: fixedNow });
    expect(kbRes.addedCardLabels).toEqual([]);
    const kbView = kbRes.lienzo.objects.find((o) => o.type === 'hilo-view')!;
    expect(kbView.groupBy).toBe('status');
    expect(kbRes.nodes.some((n) => n.status === 'Backlog')).toBe(true);
    expect(kbRes.nodes.some((n) => n.status === 'In Progress')).toBe(true);
    expect(kbRes.nodes.some((n) => n.status === 'Done')).toBe(true);
  });

  it('instantiates Principal Hybrid templates cleanly and avoids ID collisions on repeated standalone inserts', () => {
    const budgetTpl = TEMPLATES.find((t) => t.id === 'ops-construction-budget')!;
    const newHiloInst = instantiatePrincipalTemplate(budgetTpl, 'sample', { scope: 'new-hilo' });
    expect(newHiloInst.nodes.length).toBeGreaterThanOrEqual(6);
    expect(newHiloInst.cardLabels.length).toBeGreaterThan(0);
    expect(newHiloInst.nodes.every((n) => n.originBlockId === undefined)).toBe(true);

    const existingInst = instantiatePrincipalTemplate(budgetTpl, 'skeleton', {
      scope: 'insert-existing',
    });
    expect(existingInst.nodes.length).toBeGreaterThanOrEqual(2);
    expect(existingInst.nodes.every((n) => typeof n.originBlockId === 'string')).toBe(true);

    const first = buildStandaloneTemplateInsert(budgetTpl, { x: 1000, y: 600 });
    const second = buildStandaloneTemplateInsert(budgetTpl, { x: 1000, y: 600 });

    const firstIds = new Set([
      ...first.objects.map((o) => o.id),
      ...first.connectors.map((c) => c.id),
    ]);
    for (const o of second.objects) {
      expect(firstIds.has(o.id)).toBe(false);
    }
    for (const c of second.connectors) {
      expect(firstIds.has(c.id)).toBe(false);
    }

    const minX = Math.min(...first.objects.map((o) => o.x));
    const maxX = Math.max(...first.objects.map((o) => o.x + o.width));
    const centerX = (minX + maxX) / 2;
    expect(Math.abs(centerX - 1000)).toBeLessThanOrEqual(2);
  });
});

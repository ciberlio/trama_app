import { describe, expect, it } from 'vitest';
import { TEMPLATE_GROUPS, TEMPLATES, type TemplateItem } from '../../data/templates';
import {
  buildStandaloneTemplateInsert,
  convertTemplateToHilo,
  detectConvertibleBlocks,
} from '../templateToHilo';

describe('templates catalog & templateToHilo (Etapa 3c)', () => {
  it('contains exactly 102 unique templates across 17 categories in standard M size', () => {
    expect(TEMPLATES).toHaveLength(102);

    const uniqueIds = new Set(TEMPLATES.map((t) => t.id));
    expect(uniqueIds.size).toBe(102);

    const declaredCategories = TEMPLATE_GROUPS.flatMap((g) => g.categories);
    expect(declaredCategories).toHaveLength(17);

    const usedCategories = new Set(TEMPLATES.map((t) => t.category));
    expect(usedCategories.size).toBe(17);

    // Every template builds at least one object cleanly
    for (const tpl of TEMPLATES) {
      const built = tpl.buildObjects();
      expect(built.objects.length).toBeGreaterThan(0);
    }
  });

  it('detects convertible blocks for P6 dialog and returns empty for sticky-only templates', () => {
    const cmdCenter = TEMPLATES.find((t) => t.id === 'project-command-center')!;
    const blocks = detectConvertibleBlocks(cmdCenter.buildObjects().objects);
    expect(blocks.map((b) => b.type)).toEqual(['hub', 'gantt', 'kanban', 'spreadsheet']);
    expect(blocks.every((b) => b.estimatedCards > 0)).toBe(true);

    const swot = TEMPLATES.find((t) => t.id === 'swot-analysis')!;
    expect(detectConvertibleBlocks(swot.buildObjects().objects)).toEqual([]);
  });

  it('converts approved blocks into cards with originBlockId, M3 labels, columnOrder, Gantt dates, and replaces origins with live hilo-view', () => {
    const cmdCenter = TEMPLATES.find((t) => t.id === 'project-command-center')!;
    const fixedNow = new Date(2026, 4, 1, 12, 0, 0).getTime(); // 2026-05-01

    const result = convertTemplateToHilo(cmdCenter, {
      selectedBlockIds: new Set(['hub-main', 'gantt-main', 'kanban-space', 'table-metrics']),
      existingCardLabels: [{ id: 'lbl-rev', name: 'Revisión', color: '#7c63a6' }],
      now: fixedNow,
    });

    // 4 hub + 4 gantt + 3 kanban + 2 spreadsheet = 13 cards
    expect(result.convertedCount).toBe(4);
    expect(result.nodes).toHaveLength(13);

    // No originBlockId leaks into tags
    for (const card of result.nodes) {
      expect(card.originBlockId).toBeTruthy();
      expect(card.tags).toEqual([]);
    }

    // All 4 origin objects were replaced in-place by live hilo-view blocks (no double source of truth)
    expect(result.lienzo.objects.some((o) => o.type === 'hub')).toBe(false);
    expect(result.lienzo.objects.some((o) => o.type === 'gantt')).toBe(false);
    expect(result.lienzo.objects.some((o) => o.type === 'kanban')).toBe(false);
    expect(result.lienzo.objects.some((o) => o.type === 'spreadsheet')).toBe(false);

    const liveViews = result.lienzo.objects.filter((o) => o.type === 'hilo-view');
    expect(liveViews).toHaveLength(4);

    // Custom Kanban columns preserve exact order and groupBy: 'label', registering missing labels (M3)
    const kanbanView = liveViews.find((o) => o.viewKind === 'kanban')!;
    expect(kanbanView.groupBy).toBe('label');
    expect(kanbanView.columnOrder).toEqual(['Preparación', 'Cimientos', 'Estructura', 'Revisión']);
    // 'Revisión' already existed, so only 3 new labels are registered
    expect(result.addedCardLabels.map((l) => l.name)).toEqual([
      'Preparación',
      'Cimientos',
      'Estructura',
    ]);

    // Gantt week N -> today + 7 * N (task 'Diseño' has start: 2, duration: 3 -> +14d to +35d)
    const designCard = result.nodes.find((n) => n.title === 'Diseño')!;
    expect(designCard.startDate).toBe('2026-05-15');
    expect(designCard.dueDate).toBe('2026-06-05');
    expect(designCard.status).toBe('In Progress');

    // Connectors still point to valid remapped object IDs (including replaced hilo-views)
    const objIds = new Set(result.lienzo.objects.map((o) => o.id));
    for (const conn of result.lienzo.connectors) {
      expect(objIds.has(conn.fromId)).toBe(true);
      expect(objIds.has(conn.toId)).toBe(true);
    }
  });

  it('maps calendarEvents to dueDate and supports standard status Kanban without creating extra labels', () => {
    const fixedNow = new Date(2026, 4, 1, 12, 0, 0).getTime();
    const calTemplate: TemplateItem = {
      id: 'custom-cal',
      title: 'Calendario editorial',
      description: 'Eventos',
      category: 'workspaces',
      group: 'standard',
      includes: ['table'],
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

    const stdKanban = TEMPLATES.find((t) => t.id === 'kanban-board')!;
    const kbRes = convertTemplateToHilo(stdKanban, { now: fixedNow });
    expect(kbRes.addedCardLabels).toEqual([]);
    const kbView = kbRes.lienzo.objects.find((o) => o.type === 'hilo-view')!;
    expect(kbView.groupBy).toBe('status');
    expect(kbRes.nodes.some((n) => n.status === 'Backlog')).toBe(true);
    expect(kbRes.nodes.some((n) => n.status === 'In Progress')).toBe(true);
    expect(kbRes.nodes.some((n) => n.status === 'Done')).toBe(true);
  });

  it('keeps Lienzo-only objects untouched when P6 selection is empty and avoids ID collisions on repeated standalone inserts', () => {
    const cmdCenter = TEMPLATES.find((t) => t.id === 'project-command-center')!;
    const onlyLienzo = convertTemplateToHilo(cmdCenter, {
      selectedBlockIds: new Set(),
    });
    expect(onlyLienzo.nodes).toHaveLength(0);
    expect(onlyLienzo.convertedCount).toBe(0);
    expect(onlyLienzo.lienzo.objects.some((o) => o.type === 'hilo-view')).toBe(false);

    const first = buildStandaloneTemplateInsert(cmdCenter, { x: 1000, y: 600 });
    const second = buildStandaloneTemplateInsert(cmdCenter, { x: 1000, y: 600 });

    const firstIds = new Set([...first.objects.map((o) => o.id), ...first.connectors.map((c) => c.id)]);
    for (const o of second.objects) {
      expect(firstIds.has(o.id)).toBe(false);
    }
    for (const c of second.connectors) {
      expect(firstIds.has(c.id)).toBe(false);
    }

    // Bounding box is centered around anchorCenter
    const minX = Math.min(...first.objects.map((o) => o.x));
    const maxX = Math.max(...first.objects.map((o) => o.x + o.width));
    const centerX = (minX + maxX) / 2;
    expect(Math.abs(centerX - 1000)).toBeLessThanOrEqual(2);
  });
});

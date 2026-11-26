import { describe, expect, it } from 'vitest';
import type { DeckPanelItem, WeaveCardNode, WeaveEdge } from '../../data/store';
import {
  buildCalendarMonthGrid,
  clampMiniMapZoom,
  computeMiniMapProjection,
  DEFAULT_MINIMAP_VIEWPORT,
  MINIMAP_MAX_ZOOM,
  MINIMAP_MIN_ZOOM,
  panMiniMap,
  resolveDeckSubViews,
  zoomMiniMapAroundPoint,
} from '../liveMiniViews';

const mkCard = (overrides: Partial<WeaveCardNode> = {}): WeaveCardNode => ({
  id: 'c1',
  title: 'Tarjeta 1',
  notes: 'Notas',
  x: 100,
  y: 80,
  width: 240,
  color: '#f4e8d0',
  status: 'Backlog',
  priority: 'Medium',
  startDate: '2026-11-10',
  dueDate: '2026-11-12',
  tags: [],
  kind: 'card',
  ...overrides,
});

describe('liveMiniViews (Etapa 5c)', () => {
  it('resuelve paneles de Mini-Deck respetando preferencias, filtrando slide y limitando a 3', () => {
    expect(resolveDeckSubViews()).toEqual(['mindmap', 'doc', 'kanban']);

    const hiloPanels: DeckPanelItem[] = [
      { id: 'p1', view: 'slide', width: 380, height: 480 },
      { id: 'p2', view: 'table', width: 380, height: 480 },
      { id: 'p3', view: 'calendar', width: 380, height: 480 },
      { id: 'p4', view: 'gallery', width: 380, height: 480 },
      { id: 'p5', view: 'gantt', width: 380, height: 480 },
    ];
    expect(resolveDeckSubViews(undefined, hiloPanels)).toEqual(['table', 'calendar', 'gallery']);
    expect(resolveDeckSubViews(['doc', 'gallery'], hiloPanels)).toEqual(['doc', 'gallery']);
  });

  it('proyecta tarjetas operativas y aristas en Mini-Mapa excluyendo widgets', () => {
    const nodes: WeaveCardNode[] = [
      mkCard({ id: 'n1', title: 'Origen', x: 0, y: 0 }),
      mkCard({ id: 'n2', title: 'Destino', x: 400, y: 200 }),
      mkCard({ id: 'w1', title: 'Pomodoro', kind: 'widget', x: 900, y: 900 }),
    ];
    const edges: WeaveEdge[] = [
      { id: 'e1', source: 'n1', target: 'n2', strokeStyle: 'dashed' },
      { id: 'e2', source: 'n1', target: 'w1' },
    ];

    const proj = computeMiniMapProjection(nodes, edges, 520, 300);
    expect(proj.nodes).toHaveLength(2);
    expect(proj.edges).toHaveLength(1);
    expect(proj.edges[0].dashed).toBe(true);
    expect(proj.nodes[0].x).toBeLessThan(proj.nodes[1].x);
    expect(proj.nodes[0].y).toBeLessThan(proj.nodes[1].y);
  });

  it('construye la grilla mensual del Mini-Calendario y cuenta tarjetas sin fecha', () => {
    const cards: WeaveCardNode[] = [
      mkCard({ id: 'c1', title: 'Entrega', dueDate: '2026-11-15', startDate: '2026-11-10' }),
      mkCard({ id: 'c2', title: 'Solo inicio', dueDate: '', startDate: '2026-11-15' }),
      mkCard({ id: 'c3', title: 'Sin fecha', dueDate: '', startDate: '' }),
    ];

    const grid = buildCalendarMonthGrid(2026, 10, cards); // Noviembre = 10
    expect(grid.cells.length % 7).toBe(0);
    expect(grid.unscheduledCount).toBe(1);
    const nov15 = grid.cells.find((c) => c.iso === '2026-11-15');
    expect(nov15?.inCurrentMonth).toBe(true);
    expect(nov15?.cards.map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  it('acota zoom y mantiene invariante el punto focal al navegar el Mini-Mapa (Etapa 6a)', () => {
    expect(clampMiniMapZoom(0.1)).toBe(MINIMAP_MIN_ZOOM);
    expect(clampMiniMapZoom(8)).toBe(MINIMAP_MAX_ZOOM);
    expect(clampMiniMapZoom(Number.NaN)).toBe(1);

    const focalX = 200;
    const focalY = 120;
    const zoomed = zoomMiniMapAroundPoint(DEFAULT_MINIMAP_VIEWPORT, 2, focalX, focalY);
    expect(zoomed.zoom).toBe(2);
    // El punto del mundo (focalX, focalY) proyecta de nuevo a (focalX, focalY)
    expect(focalX * zoomed.zoom + zoomed.panX).toBeCloseTo(focalX, 2);
    expect(focalY * zoomed.zoom + zoomed.panY).toBeCloseTo(focalY, 2);

    const panned = panMiniMap(zoomed, 35.5, -12.25);
    expect(panned.zoom).toBe(2);
    expect(panned.panX).toBeCloseTo(zoomed.panX + 35.5, 2);
    expect(panned.panY).toBeCloseTo(zoomed.panY - 12.25, 2);
  });
});

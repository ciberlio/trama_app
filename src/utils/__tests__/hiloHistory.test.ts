import { describe, expect, it } from 'vitest';
import type { WeaveCardNode, WeaveEdge, WeaveStroke } from '../../data/store';
import {
  classifySnapshotChange,
  createEmptyHiloHistory,
  MAX_HILO_HISTORY,
  recordHiloHistory,
  redoHiloHistory,
  undoHiloHistory,
  type HiloVistasSnapshot,
} from '../../hooks/useHiloHistory';

const mkCard = (overrides: Partial<WeaveCardNode> = {}): WeaveCardNode => ({
  id: 'c1',
  title: 'Tarjeta 1',
  notes: 'Notas',
  x: 100,
  y: 100,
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

const mkSnap = (
  nodes: WeaveCardNode[],
  edges: WeaveEdge[] = [],
  strokes: WeaveStroke[] = []
): HiloVistasSnapshot => ({ nodes, edges, strokes });

describe('useHiloHistory (Etapa 6b)', () => {
  it('deshace y rehace cambios estructurales limpiando redoStack tras nueva edición', () => {
    const s0 = mkSnap([mkCard({ id: 'c1', title: 'Base' })]);
    const s1 = mkSnap([mkCard({ id: 'c1', title: 'Base' }), mkCard({ id: 'c2', title: 'Nueva' })]);
    const s2 = mkSnap(
      s1.nodes,
      [{ id: 'e1', source: 'c1', target: 'c2' }],
      s1.strokes
    );

    let h = createEmptyHiloHistory();
    h = recordHiloHistory(h, s0, s1, 1000);
    h = recordHiloHistory(h, s1, s2, 1100);
    expect(h.undoStack).toHaveLength(2);

    const u1 = undoHiloHistory(h, s2);
    expect(u1.snapshot).toEqual(s1);
    expect(u1.history.undoStack).toHaveLength(1);
    expect(u1.history.redoStack).toHaveLength(1);

    const r1 = redoHiloHistory(u1.history, s1);
    expect(r1.snapshot).toEqual(s2);
    expect(r1.history.redoStack).toHaveLength(0);

    // Tras deshacer y hacer una edición nueva, redoStack se limpia
    const u2 = undoHiloHistory(r1.history, s2);
    const s3 = mkSnap([mkCard({ id: 'c1', title: 'Base', status: 'Done' }), s1.nodes[1]]);
    const branched = recordHiloHistory(u2.history, s1, s3, 2000);
    expect(branched.redoStack).toHaveLength(0);
    expect(branched.undoStack).toHaveLength(2);
  });

  it('agrupa arrastres continuos en Mapa en 1 solo paso de Undo', () => {
    const c0 = mkCard({ id: 'c1', x: 100, y: 100 });
    const c1 = { ...c0, x: 112, y: 105 };
    const c2 = { ...c0, x: 145, y: 130 };
    const c3 = { ...c0, x: 220, y: 180 };

    const s0 = mkSnap([c0]);
    const s1 = mkSnap([c1]);
    const s2 = mkSnap([c2]);
    const s3 = mkSnap([c3]);

    expect(classifySnapshotChange(s0, s1)).toEqual({ kind: 'coalescible', key: 'move:c1' });

    let h = createEmptyHiloHistory();
    h = recordHiloHistory(h, s0, s1, 1000);
    h = recordHiloHistory(h, s1, s2, 1050);
    h = recordHiloHistory(h, s2, s3, 1120);

    expect(h.undoStack).toHaveLength(1);
    const undone = undoHiloHistory(h, s3);
    expect(undone.snapshot?.nodes[0].x).toBe(100);
    expect(undone.snapshot?.nodes[0].y).toBe(100);
  });

  it('agrupa escritura rápida en el mismo campo y separa tras superar la ventana temporal', () => {
    const base = mkCard({ id: 'c1', title: 'H' });
    const s0 = mkSnap([base]);
    const s1 = mkSnap([{ ...base, title: 'Ho' }]);
    const s2 = mkSnap([{ ...base, title: 'Hola' }]);
    const s3 = mkSnap([{ ...base, title: 'Hola mundo' }]);

    let h = createEmptyHiloHistory();
    h = recordHiloHistory(h, s0, s1, 1000, 700);
    h = recordHiloHistory(h, s1, s2, 1200, 700);
    expect(h.undoStack).toHaveLength(1);

    // Pausa > 700 ms abre un nuevo paso
    h = recordHiloHistory(h, s2, s3, 2500, 700);
    expect(h.undoStack).toHaveLength(2);

    const u1 = undoHiloHistory(h, s3);
    expect(u1.snapshot?.nodes[0].title).toBe('Hola');
    const u2 = undoHiloHistory(u1.history, u1.snapshot!);
    expect(u2.snapshot?.nodes[0].title).toBe('H');
  });

  it('ignora snapshots sin cambios reales y respeta el tope de MAX_HILO_HISTORY entradas', () => {
    const base = mkSnap([mkCard({ id: 'c1', status: 'Backlog' })]);
    let h = createEmptyHiloHistory();
    h = recordHiloHistory(h, base, base, 1000);
    expect(h.undoStack).toHaveLength(0);

    let current = base;
    for (let i = 0; i < MAX_HILO_HISTORY + 15; i++) {
      const next = mkSnap([
        mkCard({
          id: 'c1',
          status: i % 2 === 0 ? 'In Progress' : 'Done',
        }),
      ]);
      h = recordHiloHistory(h, current, next, 2000 + i * 1000);
      current = next;
    }
    expect(h.undoStack).toHaveLength(MAX_HILO_HISTORY);
  });
});

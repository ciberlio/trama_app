import { useCallback, useEffect, useRef, useState } from 'react';
import type { WeaveCardNode, WeaveEdge, WeaveStroke } from '../data/store';

export interface HiloVistasSnapshot {
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  strokes: WeaveStroke[];
}

export interface HiloHistoryState {
  undoStack: HiloVistasSnapshot[];
  redoStack: HiloVistasSnapshot[];
  lastCoalesceKey: string | null;
  lastTimestamp: number;
}

export const MAX_HILO_HISTORY = 50;
export const DEFAULT_COALESCE_WINDOW_MS = 700;

export function createEmptyHiloHistory(): HiloHistoryState {
  return {
    undoStack: [],
    redoStack: [],
    lastCoalesceKey: null,
    lastTimestamp: 0,
  };
}

type DiffClassification =
  | { kind: 'noop' }
  | { kind: 'structural' }
  | { kind: 'coalescible'; key: string };

function getChangedNodeKeys(a: WeaveCardNode, b: WeaveCardNode): string[] {
  if (a === b) return [];
  const keys = new Set<string>([...Object.keys(a), ...Object.keys(b)]);
  const changed: string[] = [];
  for (const k of keys) {
    if (k === 'updatedAt') continue;
    const va = (a as unknown as Record<string, unknown>)[k];
    const vb = (b as unknown as Record<string, unknown>)[k];
    if (va !== vb) {
      changed.push(k);
    }
  }
  return changed;
}

function arraysShallowEqual<T>(a: T[], b: T[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Clasifica la transición entre dos snapshots de Vistas del Hilo:
 * - `noop`: sin cambios reales (no registra entrada).
 * - `coalescible`: arrastre continuo (`x`/`y`/`width`), arrastre Gantt (`startDate`/`dueDate`)
 *   o escritura continua (`title`/`notes`) sobre las mismas tarjetas dentro de la ventana temporal.
 * - `structural`: cualquier cambio discreto (crear/borrar, estado, prioridad, enlaces, trazos, etc.).
 */
export function classifySnapshotChange(
  prev: HiloVistasSnapshot,
  next: HiloVistasSnapshot
): DiffClassification {
  if (prev.nodes === next.nodes && prev.edges === next.edges && prev.strokes === next.strokes) {
    return { kind: 'noop' };
  }

  if (!arraysShallowEqual(prev.edges, next.edges) || !arraysShallowEqual(prev.strokes, next.strokes)) {
    return { kind: 'structural' };
  }

  if (prev.nodes.length !== next.nodes.length) {
    return { kind: 'structural' };
  }

  const changedIds: string[] = [];
  let onlyPositionKeys = true;
  let onlyGanttKeys = true;
  let singleTextKey: string | null = null;

  for (let i = 0; i < prev.nodes.length; i++) {
    const a = prev.nodes[i];
    const b = next.nodes[i];
    if (a.id !== b.id) {
      return { kind: 'structural' };
    }
    const diffKeys = getChangedNodeKeys(a, b);
    if (diffKeys.length === 0) continue;

    changedIds.push(a.id);

    for (const key of diffKeys) {
      if (key !== 'x' && key !== 'y' && key !== 'width') {
        onlyPositionKeys = false;
      }
      if (key !== 'startDate' && key !== 'dueDate') {
        onlyGanttKeys = false;
      }
    }

    if (
      diffKeys.length === 1 &&
      (diffKeys[0] === 'title' || diffKeys[0] === 'notes')
    ) {
      singleTextKey = `text:${a.id}:${diffKeys[0]}`;
    } else {
      singleTextKey = null;
    }
  }

  if (changedIds.length === 0) {
    return { kind: 'noop' };
  }

  if (onlyPositionKeys) {
    return { kind: 'coalescible', key: `move:${changedIds.join(',')}` };
  }

  if (onlyGanttKeys) {
    return { kind: 'coalescible', key: `gantt:${changedIds.join(',')}` };
  }

  if (changedIds.length === 1 && singleTextKey) {
    return { kind: 'coalescible', key: singleTextKey };
  }

  return { kind: 'structural' };
}

/**
 * Registra una mutación `(prev -> next)` en el historial puro de Vistas.
 * Si la mutación es coalescible con la última entrada dentro de `coalesceWindowMs`,
 * conserva el snapshot inicial del gesto sin inflar la pila.
 */
export function recordHiloHistory(
  history: HiloHistoryState,
  prev: HiloVistasSnapshot,
  next: HiloVistasSnapshot,
  now: number = Date.now(),
  coalesceWindowMs: number = DEFAULT_COALESCE_WINDOW_MS
): HiloHistoryState {
  const classification = classifySnapshotChange(prev, next);
  if (classification.kind === 'noop') return history;

  if (
    classification.kind === 'coalescible' &&
    history.undoStack.length > 0 &&
    history.lastCoalesceKey === classification.key &&
    now - history.lastTimestamp <= coalesceWindowMs
  ) {
    return {
      ...history,
      redoStack: [],
      lastTimestamp: now,
    };
  }

  const nextUndo = [...history.undoStack, prev].slice(-MAX_HILO_HISTORY);
  return {
    undoStack: nextUndo,
    redoStack: [],
    lastCoalesceKey: classification.kind === 'coalescible' ? classification.key : null,
    lastTimestamp: now,
  };
}

export function undoHiloHistory(
  history: HiloHistoryState,
  current: HiloVistasSnapshot
): { history: HiloHistoryState; snapshot: HiloVistasSnapshot | null } {
  if (history.undoStack.length === 0) {
    return { history, snapshot: null };
  }
  const previous = history.undoStack[history.undoStack.length - 1];
  return {
    snapshot: previous,
    history: {
      undoStack: history.undoStack.slice(0, -1),
      redoStack: [current, ...history.redoStack].slice(0, MAX_HILO_HISTORY),
      lastCoalesceKey: null,
      lastTimestamp: 0,
    },
  };
}

export function redoHiloHistory(
  history: HiloHistoryState,
  current: HiloVistasSnapshot
): { history: HiloHistoryState; snapshot: HiloVistasSnapshot | null } {
  if (history.redoStack.length === 0) {
    return { history, snapshot: null };
  }
  const nextSnapshot = history.redoStack[0];
  return {
    snapshot: nextSnapshot,
    history: {
      undoStack: [...history.undoStack, current].slice(-MAX_HILO_HISTORY),
      redoStack: history.redoStack.slice(1),
      lastCoalesceKey: null,
      lastTimestamp: 0,
    },
  };
}

export interface UseHiloHistoryResult {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  recordChange: (prev: HiloVistasSnapshot, next: HiloVistasSnapshot) => void;
  undo: (current: HiloVistasSnapshot) => HiloVistasSnapshot | null;
  redo: (current: HiloVistasSnapshot) => HiloVistasSnapshot | null;
  clear: () => void;
}

/**
 * Hook de historial Undo/Redo por Hilo para la capa de Vistas,
 * completamente independiente del historial del Lienzo (H1).
 */
export function useHiloHistory(hiloId: string): UseHiloHistoryResult {
  const [history, setHistory] = useState<HiloHistoryState>(() => createEmptyHiloHistory());
  const historyRef = useRef<HiloHistoryState>(history);
  historyRef.current = history;

  useEffect(() => {
    const empty = createEmptyHiloHistory();
    historyRef.current = empty;
    setHistory(empty);
  }, [hiloId]);

  const recordChange = useCallback((prev: HiloVistasSnapshot, next: HiloVistasSnapshot) => {
    const updated = recordHiloHistory(historyRef.current, prev, next);
    if (updated === historyRef.current) return;
    historyRef.current = updated;
    setHistory(updated);
  }, []);

  const undo = useCallback((current: HiloVistasSnapshot): HiloVistasSnapshot | null => {
    const result = undoHiloHistory(historyRef.current, current);
    if (!result.snapshot) return null;
    historyRef.current = result.history;
    setHistory(result.history);
    return result.snapshot;
  }, []);

  const redo = useCallback((current: HiloVistasSnapshot): HiloVistasSnapshot | null => {
    const result = redoHiloHistory(historyRef.current, current);
    if (!result.snapshot) return null;
    historyRef.current = result.history;
    setHistory(result.history);
    return result.snapshot;
  }, []);

  const clear = useCallback(() => {
    const empty = createEmptyHiloHistory();
    historyRef.current = empty;
    setHistory(empty);
  }, []);

  return {
    canUndo: history.undoStack.length > 0,
    canRedo: history.redoStack.length > 0,
    undoCount: history.undoStack.length,
    redoCount: history.redoStack.length,
    recordChange,
    undo,
    redo,
    clear,
  };
}

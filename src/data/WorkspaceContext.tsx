import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  INITIAL_STATE,
  loadWorkspace,
  saveWorkspace,
  type HubHabit,
  type HubTask,
  type PocketItem,
  type ViewLens,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveFolder,
  type WeaveSpace,
  type WeaveStroke,
  type WorkspaceState,
} from './store';

interface WorkspaceContextValue {
  state: WorkspaceState;
  createWeave: (title: string, folderId?: string | null, initialNodes?: WeaveCardNode[]) => WeaveSpace;
  updateWeave: (id: string, patch: Partial<WeaveSpace>) => void;
  duplicateWeave: (id: string) => WeaveSpace | null;
  trashWeave: (id: string, trashed: boolean) => void;
  deleteWeavePermanently: (id: string) => void;
  updateWeaveNodesAndEdges: (
    id: string,
    nodes: WeaveCardNode[],
    edges: WeaveEdge[],
    strokes?: WeaveStroke[],
    lastView?: ViewLens
  ) => void;
  createFolder: (name: string, color?: string) => WeaveFolder;
  deleteFolder: (id: string) => void;
  addTask: (text: string, due?: string) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  addHabit: (name: string) => void;
  toggleHabitDay: (id: string, dayIdx: number) => void;
  deleteHabit: (id: string) => void;
  setQuickDraft: (text: string) => void;
  addPocketItem: (item: Omit<PocketItem, 'id'>) => void;
  deletePocketItem: (id: string) => void;
  resetAllData: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WorkspaceState>(() => loadWorkspace());

  useEffect(() => {
    saveWorkspace(state);
  }, [state]);

  const createWeave = (title: string, folderId: string | null = null, initialNodes?: WeaveCardNode[]) => {
    const id = 'wv-' + Math.random().toString(36).slice(2, 9);
    const todayIso = new Date().toISOString().slice(0, 10);
    const nodes: WeaveCardNode[] = initialNodes ?? [
      {
        id: 'n-' + Date.now(),
        title: title || 'Central Idea',
        notes: 'Double-click or edit this card to add notes, status, priority, and dates.',
        x: 360,
        y: 200,
        width: 260,
        color: '#f4e8d0',
        status: 'In Progress',
        priority: 'Medium',
        startDate: todayIso,
        dueDate: todayIso,
        tags: ['start'],
        kind: 'card',
      },
    ];
    const weave: WeaveSpace = {
      id,
      title: title.trim() || 'Untitled Weave',
      description: 'Visual workspace created in Mind Weaver Hub',
      folderId,
      starred: false,
      trashed: false,
      updatedAt: Date.now(),
      lastView: 'mindmap',
      nodes,
      edges: [],
      strokes: [],
    };
    setState((prev) => ({ ...prev, weaves: [weave, ...prev.weaves] }));
    return weave;
  };

  const updateWeave = (id: string, patch: Partial<WeaveSpace>) => {
    setState((prev) => ({
      ...prev,
      weaves: prev.weaves.map((w) => (w.id === id ? { ...w, ...patch, updatedAt: Date.now() } : w)),
    }));
  };

  const duplicateWeave = (id: string) => {
    const src = state.weaves.find((w) => w.id === id);
    if (!src) return null;
    const copy: WeaveSpace = {
      ...src,
      id: 'wv-' + Math.random().toString(36).slice(2, 9),
      title: `${src.title} (Copy)`,
      updatedAt: Date.now(),
      nodes: src.nodes.map((n) => ({ ...n })),
      edges: src.edges.map((e) => ({ ...e })),
      strokes: src.strokes.map((s) => ({ ...s })),
    };
    setState((prev) => ({ ...prev, weaves: [copy, ...prev.weaves] }));
    return copy;
  };

  const trashWeave = (id: string, trashed: boolean) => {
    updateWeave(id, { trashed });
  };

  const deleteWeavePermanently = (id: string) => {
    setState((prev) => ({ ...prev, weaves: prev.weaves.filter((w) => w.id !== id) }));
  };

  const updateWeaveNodesAndEdges = (
    id: string,
    nodes: WeaveCardNode[],
    edges: WeaveEdge[],
    strokes?: WeaveStroke[],
    lastView?: ViewLens
  ) => {
    setState((prev) => ({
      ...prev,
      weaves: prev.weaves.map((w) =>
        w.id === id
          ? {
              ...w,
              nodes,
              edges,
              strokes: strokes ?? w.strokes,
              lastView: lastView ?? w.lastView,
              updatedAt: Date.now(),
            }
          : w
      ),
    }));
  };

  const createFolder = (name: string, color = '#ee7c2b') => {
    const folder: WeaveFolder = {
      id: 'fld-' + Math.random().toString(36).slice(2, 8),
      name: name.trim() || 'New Folder',
      color,
    };
    setState((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
    return folder;
  };

  const deleteFolder = (id: string) => {
    setState((prev) => ({
      ...prev,
      folders: prev.folders.filter((f) => f.id !== id),
      weaves: prev.weaves.map((w) => (w.folderId === id ? { ...w, folderId: null } : w)),
    }));
  };

  const addTask = (text: string, due?: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const t: HubTask = { id: 't-' + Date.now(), text: trimmed, done: false, due };
    setState((prev) => ({ ...prev, tasks: [t, ...prev.tasks] }));
  };

  const toggleTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  };

  const deleteTask = (id: string) => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
  };

  const addHabit = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const h: HubHabit = { id: 'h-' + Date.now(), name: trimmed, days: [false, false, false, false, false, false, false] };
    setState((prev) => ({ ...prev, habits: [...prev.habits, h] }));
  };

  const toggleHabitDay = (id: string, dayIdx: number) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === id
          ? { ...h, days: h.days.map((d, i) => (i === dayIdx ? !d : d)) }
          : h
      ),
    }));
  };

  const deleteHabit = (id: string) => {
    setState((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== id) }));
  };

  const setQuickDraft = (text: string) => {
    setState((prev) => ({ ...prev, quickDraft: text }));
  };

  const addPocketItem = (item: Omit<PocketItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      pocket: [{ ...item, id: 'pk-' + Date.now() }, ...prev.pocket],
    }));
  };

  const deletePocketItem = (id: string) => {
    setState((prev) => ({ ...prev, pocket: prev.pocket.filter((p) => p.id !== id) }));
  };

  const resetAllData = () => {
    setState(INITIAL_STATE);
  };

  return (
    <WorkspaceContext.Provider
      value={{
        state,
        createWeave,
        updateWeave,
        duplicateWeave,
        trashWeave,
        deleteWeavePermanently,
        updateWeaveNodesAndEdges,
        createFolder,
        deleteFolder,
        addTask,
        toggleTask,
        deleteTask,
        addHabit,
        toggleHabitDay,
        deleteHabit,
        setQuickDraft,
        addPocketItem,
        deletePocketItem,
        resetAllData,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}

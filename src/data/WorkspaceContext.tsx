import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  createEmptyLienzoState,
  type EntramadoState,
  type HiloLienzoState,
  type LienzoCommand,
  type WorkspaceComment,
} from '../types/lienzo';
import type {
  CustomPatternDefinition,
  InstantiatedPatternPayload,
  PatternApplyReceipt,
} from '../types/patterns';
import type {
  NudoRuleApplyReceipt,
  NudoRuleRevertResult,
  ResolvedNudoAction,
} from '../types/nudos';
import { newId } from '../utils/ids';
import {
  assertPlainWorkspaceObject,
  clearCorruptSnapshot,
  downloadRawEmergencyBackup,
  exitQuarantine,
  hasCorruptSnapshot,
  readCorruptSnapshot,
  shouldRunMediaGc,
} from '../utils/emergencyBackup';
import { clearAllMedia, gcUnusedMedia } from './mediaStore';
import { createStorageAdapter, WORKSPACE_STORAGE_KEY } from './storageAdapter';
import {
  cloneCardLabels,
  collectReferencedMediaUris,
  createInitialWorkspaceState,
  loadWorkspaceSafe,
  migrateWorkspace,
  type CardLabelDef,
  type DeckPanelItem,
  type HiloViewMode,
  type HubHabit,
  type HubTask,
  type LoadWorkspaceSafeResult,
  type PocketItem,
  type ViewLens,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveFolder,
  type WeaveProject,
  type WeaveSpace,
  type WeaveStroke,
  type WorkspaceState,
} from './store';
import {
  addCardsOp,
  applyLienzoCommandOp,
  applyNudoRuleActionsOp,
  applyPatternToWorkspaceOp,
  createProjectOp,
  deleteCustomPatternOp,
  deleteFolderOp,
  deleteHiloPermanentlyOp,
  deleteProjectOp,
  duplicateHiloOp,
  insertHybridTemplateIntoHiloOp,
  moveFolderToProjectOp,
  moveHiloToProjectOp,
  removeCardsOp,
  revertHybridTemplateInsertOp,
  revertNudoRuleActionsOp,
  revertPatternApplyOp,
  saveCustomPatternOp,
  setCardLabelsOp,
  setDeckPanelsOp,
  setHiddenViewsOp,
  setHiloCardLabelsOp,
  setHiloUiPrefsOp,
  updateCardOp,
  updateEntramadoOp,
  updateHiloCommentsOp,
  updateLienzoOp,
  updateProjectOp,
  updateWeaveNodesAndEdgesOp,
  type CardPatchOrUpdater,
  type DeleteProjectMode,
  type HiloUiPrefsPatch,
  type HybridTemplateInsertPayload,
  type HybridTemplateInsertReceipt,
  type InsertHybridTemplateOptions,
} from './workspaceOps';

export interface CorruptedSnapshotInfo {
  raw: string;
  quarantinedKey: string | null;
}

export interface WorkspaceContextValue {
  state: WorkspaceState;
  quotaError: boolean;
  clearQuotaError: () => void;
  externalChangeDetected: boolean;
  corruptedSnapshot: CorruptedSnapshotInfo | null;
  hasCorruptCopy: boolean;
  sanitizedNoticeCount: number;
  downloadCorruptedBackup: () => void;
  discardCorruptCopy: () => void;
  startFreshAfterCorruption: () => void;
  registerBeforeFlush: (hook: () => void) => () => void;
  // Hilo lifecycle
  createWeave: (
    title: string,
    folderId?: string | null,
    initialNodes?: WeaveCardNode[],
    initialLienzo?: HiloLienzoState,
    options?: {
      description?: string;
      lastMode?: HiloViewMode;
      lastView?: ViewLens;
      initialEdges?: WeaveEdge[];
      initialCardLabels?: CardLabelDef[];
      projectId?: string | null;
    }
  ) => WeaveSpace;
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
  // Granular card & Lienzo ops
  updateCard: (hiloId: string, cardId: string, patchOrUpdater: CardPatchOrUpdater) => void;
  addCards: (hiloId: string, cards: WeaveCardNode[]) => void;
  removeCards: (hiloId: string, cardIds: string[]) => void;
  updateHiloComments: (
    hiloId: string,
    updater: (prev: WorkspaceComment[]) => WorkspaceComment[]
  ) => void;
  applyLienzoCommand: (hiloId: string, command: LienzoCommand) => void;
  updateLienzo: (hiloId: string, updater: (prev: HiloLienzoState) => HiloLienzoState) => void;
  setHiloUiPrefs: (hiloId: string, prefs: HiloUiPrefsPatch) => void;
  setHiloCardLabels: (
    hiloId: string,
    updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[])
  ) => void;
  insertHybridTemplateIntoHilo: (
    hiloId: string,
    payload: HybridTemplateInsertPayload,
    options?: InsertHybridTemplateOptions
  ) => HybridTemplateInsertReceipt | null;
  revertHybridTemplateInsert: (receipt: HybridTemplateInsertReceipt) => void;
  // Unified UI prefs (M3)
  setCardLabels: (updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[])) => void;
  setHiddenViews: (updater: ViewLens[] | ((prev: ViewLens[]) => ViewLens[])) => void;
  setDeckPanels: (updater: DeckPanelItem[] | ((prev: DeckPanelItem[]) => DeckPanelItem[])) => void;
  // Entramado
  updateEntramado: (updater: (prev: EntramadoState) => EntramadoState) => void;
  // Patrones (Punto 2)
  applyPattern: (payload: InstantiatedPatternPayload) => PatternApplyReceipt;
  revertPatternApply: (receipt: PatternApplyReceipt) => void;
  saveCustomPattern: (pattern: CustomPatternDefinition) => void;
  deleteCustomPattern: (patternId: string) => void;
  // Nudos (Punto 3 — reglas asistidas atómicas con guard optimista)
  applyNudoRuleActions: (actions: ResolvedNudoAction[]) => NudoRuleApplyReceipt;
  revertNudoRuleActions: (receipt: NudoRuleApplyReceipt) => NudoRuleRevertResult;
  // Projects (Ola 4)
  createProject: (name: string, options?: { description?: string; color?: string }) => WeaveProject;
  updateProject: (
    projectId: string,
    patch: Partial<Pick<WeaveProject, 'name' | 'description' | 'color'>>
  ) => void;
  deleteProject: (projectId: string, mode?: DeleteProjectMode) => void;
  moveFolderToProject: (folderId: string, projectId: string | null) => void;
  moveHiloToProject: (hiloId: string, projectId: string | null) => void;
  // Folders, tasks, habits, draft, pocket
  createFolder: (name: string, color?: string, projectId?: string | null) => WeaveFolder;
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
  // Full replacement & reset
  replaceWorkspaceState: (raw: unknown) => void;
  resetAllData: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [bootResult] = useState<LoadWorkspaceSafeResult>(() => loadWorkspaceSafe());
  const [state, setState] = useState<WorkspaceState>(() => bootResult.state);
  const [quotaError, setQuotaError] = useState(false);
  const [externalChangeDetected, setExternalChangeDetected] = useState(false);
  const [corruptedSnapshot, setCorruptedSnapshot] = useState<CorruptedSnapshotInfo | null>(() =>
    bootResult.corruptedRaw !== null
      ? { raw: bootResult.corruptedRaw, quarantinedKey: bootResult.quarantinedKey }
      : null
  );
  const [sanitizedNoticeCount, setSanitizedNoticeCount] = useState<number>(
    () => bootResult.droppedWeavesCount
  );
  const [hasCorruptCopy, setHasCorruptCopy] = useState<boolean>(() => hasCorruptSnapshot());

  const stateRef = useRef(state);
  stateRef.current = state;

  const corruptedSnapshotRef = useRef(corruptedSnapshot);
  corruptedSnapshotRef.current = corruptedSnapshot;

  const isFirstRenderRef = useRef(true);

  const adapterRef = useRef<ReturnType<typeof createStorageAdapter> | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = createStorageAdapter({
      storageKey: WORKSPACE_STORAGE_KEY,
      onQuotaExceeded: () => {
        setHasCorruptCopy(hasCorruptSnapshot());
        setQuotaError(true);
      },
      onExternalChange: () => setExternalChangeDetected(true),
    });
    if (bootResult.corruptedRaw !== null) {
      adapterRef.current.pauseWrites();
    }
  }

  useEffect(() => {
    const adapter = adapterRef.current!;
    const detach = adapter.attachWindowListeners();

    // GC seguro de IndexedDB al iniciar (C2 / N1: omitido si hay corrupción o escrituras pausadas)
    if (
      shouldRunMediaGc({
        corrupted: corruptedSnapshotRef.current !== null,
        paused: adapter.isPaused(),
      })
    ) {
      void gcUnusedMedia(collectReferencedMediaUris(stateRef.current)).catch(() => {
        // Ignorar si IndexedDB no está disponible
      });
    }

    return () => {
      adapter.flush();
      detach();
      adapter.dispose();
    };
  }, []);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    const snapshot = state;
    adapterRef.current?.saveDebounced(() => JSON.stringify(snapshot));
  }, [state]);

  const clearQuotaError = useCallback(() => setQuotaError(false), []);

  const registerBeforeFlush = useCallback((hook: () => void) => {
    return adapterRef.current
      ? adapterRef.current.registerBeforeFlush(() => {
          const prevRef = stateRef.current;
          try {
            flushSync(() => {
              hook();
            });
          } catch {
            hook();
          }
          if (stateRef.current !== prevRef) {
            adapterRef.current?.saveDebounced(() => JSON.stringify(stateRef.current));
          }
        })
      : () => {};
  }, []);

  const createWeave = useCallback(
    (
      title: string,
      folderId: string | null = null,
      initialNodes?: WeaveCardNode[],
      initialLienzo?: HiloLienzoState,
      options?: {
        description?: string;
        lastMode?: HiloViewMode;
        lastView?: ViewLens;
        initialEdges?: WeaveEdge[];
        initialCardLabels?: CardLabelDef[];
        projectId?: string | null;
      }
    ) => {
      const id = newId('wv');
      const now = Date.now();
      const todayIso = new Date(now).toISOString().slice(0, 10);
      const nodes: WeaveCardNode[] = initialNodes ?? [
        {
          id: newId('n'),
          title: title.trim() || 'Idea central',
          notes: 'Haz doble clic o edita esta tarjeta para agregar notas, estado, prioridad y fechas.',
          x: 360,
          y: 200,
          width: 260,
          color: '#f4e8d0',
          status: 'In Progress',
          priority: 'Medium',
          startDate: todayIso,
          dueDate: todayIso,
          tags: ['inicio'],
          kind: 'card',
          createdAt: now,
          updatedAt: now,
        },
      ];
      const directProjectId = !folderId && options?.projectId ? options.projectId : undefined;
      const weave: WeaveSpace = {
        id,
        title: title.trim() || 'Hilo sin título',
        description: options?.description?.trim() || 'Espacio visual creado en el Hub de TRAMA',
        folderId,
        ...(directProjectId ? { projectId: directProjectId } : {}),
        starred: false,
        trashed: false,
        updatedAt: now,
        lastView: options?.lastView ?? 'mindmap',
        lastMode: options?.lastMode ?? 'vistas',
        nodes,
        edges: options?.initialEdges ? [...options.initialEdges] : [],
        strokes: [],
        ...(options?.initialCardLabels && options.initialCardLabels.length > 0
          ? { cardLabels: cloneCardLabels(options.initialCardLabels) }
          : {}),
        lienzo: initialLienzo ?? createEmptyLienzoState(),
      };
      setState((prev) => ({ ...prev, weaves: [weave, ...prev.weaves] }));
      return weave;
    },
    []
  );

  const updateWeave = useCallback((id: string, patch: Partial<WeaveSpace>) => {
    setState((prev) => {
      const hasFolderChange = Object.prototype.hasOwnProperty.call(patch, 'folderId');
      const hasExplicitProject = Object.prototype.hasOwnProperty.call(patch, 'projectId');
      return {
        ...prev,
        weaves: prev.weaves.map((w) => {
          if (w.id !== id) return w;
          const next: WeaveSpace = { ...w, ...patch, updatedAt: Date.now() };
          if (hasFolderChange && !hasExplicitProject) {
            if (patch.folderId) {
              // Al mover a una Carpeta, hereda el Proyecto de esa Carpeta
              delete next.projectId;
            } else if (w.folderId) {
              // Al sacar de una Carpeta sin cambiar Proyecto, preservar el Proyecto de la Carpeta previa
              const prevFolder = prev.folders.find((f) => f.id === w.folderId);
              if (prevFolder?.projectId) {
                next.projectId = prevFolder.projectId;
              }
            }
          }
          return next;
        }),
      };
    });
  }, []);

  const duplicateWeave = useCallback((id: string) => {
    const result = duplicateHiloOp(stateRef.current, id);
    if (!result.duplicated) return null;
    const copy = result.duplicated;
    setState((prev) => {
      if (!prev.weaves.some((w) => w.id === id)) return prev;
      return { ...prev, weaves: [copy, ...prev.weaves] };
    });
    return copy;
  }, []);

  const trashWeave = useCallback((id: string, trashed: boolean) => {
    setState((prev) => ({
      ...prev,
      weaves: prev.weaves.map((w) =>
        w.id === id ? { ...w, trashed, updatedAt: Date.now() } : w
      ),
    }));
  }, []);

  const deleteWeavePermanently = useCallback((id: string) => {
    setState((prev) => deleteHiloPermanentlyOp(prev, id));
  }, []);

  const updateWeaveNodesAndEdges = useCallback(
    (
      id: string,
      nodes: WeaveCardNode[],
      edges: WeaveEdge[],
      strokes?: WeaveStroke[],
      lastView?: ViewLens
    ) => {
      setState((prev) =>
        updateWeaveNodesAndEdgesOp(prev, id, nodes, edges, strokes, lastView)
      );
    },
    []
  );

  const updateCard = useCallback(
    (hiloId: string, cardId: string, patchOrUpdater: CardPatchOrUpdater) => {
      setState((prev) => updateCardOp(prev, hiloId, cardId, patchOrUpdater));
    },
    []
  );

  const addCards = useCallback((hiloId: string, cards: WeaveCardNode[]) => {
    setState((prev) => addCardsOp(prev, hiloId, cards));
  }, []);

  const removeCards = useCallback((hiloId: string, cardIds: string[]) => {
    setState((prev) => removeCardsOp(prev, hiloId, cardIds));
  }, []);

  const updateHiloComments = useCallback(
    (hiloId: string, updater: (prev: WorkspaceComment[]) => WorkspaceComment[]) => {
      setState((prev) => updateHiloCommentsOp(prev, hiloId, updater));
    },
    []
  );

  const applyLienzoCommand = useCallback((hiloId: string, command: LienzoCommand) => {
    setState((prev) => applyLienzoCommandOp(prev, hiloId, command));
  }, []);

  const updateLienzo = useCallback(
    (hiloId: string, updater: (prev: HiloLienzoState) => HiloLienzoState) => {
      setState((prev) => updateLienzoOp(prev, hiloId, updater));
    },
    []
  );

  const setHiloUiPrefs = useCallback((hiloId: string, prefs: HiloUiPrefsPatch) => {
    setState((prev) => setHiloUiPrefsOp(prev, hiloId, prefs));
  }, []);

  const setHiloCardLabels = useCallback(
    (
      hiloId: string,
      updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[])
    ) => {
      setState((prev) => setHiloCardLabelsOp(prev, hiloId, updater));
    },
    []
  );

  const insertHybridTemplateIntoHilo = useCallback(
    (
      hiloId: string,
      payload: HybridTemplateInsertPayload,
      options?: InsertHybridTemplateOptions
    ): HybridTemplateInsertReceipt | null => {
      let capturedReceipt: HybridTemplateInsertReceipt | null = null;
      setState((prev) => {
        const res = insertHybridTemplateIntoHiloOp(prev, hiloId, payload, options);
        capturedReceipt = res.receipt;
        return res.state;
      });
      if (!capturedReceipt) {
        const preview = insertHybridTemplateIntoHiloOp(
          stateRef.current,
          hiloId,
          payload,
          options
        );
        capturedReceipt = preview.receipt;
      }
      return capturedReceipt;
    },
    []
  );

  const revertHybridTemplateInsert = useCallback(
    (receipt: HybridTemplateInsertReceipt) => {
      setState((prev) => revertHybridTemplateInsertOp(prev, receipt));
    },
    []
  );

  const setCardLabels = useCallback(
    (updater: CardLabelDef[] | ((prev: CardLabelDef[]) => CardLabelDef[])) => {
      setState((prev) => setCardLabelsOp(prev, updater));
    },
    []
  );

  const setHiddenViews = useCallback(
    (updater: ViewLens[] | ((prev: ViewLens[]) => ViewLens[])) => {
      setState((prev) => setHiddenViewsOp(prev, updater));
    },
    []
  );

  const setDeckPanels = useCallback(
    (updater: DeckPanelItem[] | ((prev: DeckPanelItem[]) => DeckPanelItem[])) => {
      setState((prev) => setDeckPanelsOp(prev, updater));
    },
    []
  );

  const updateEntramado = useCallback(
    (updater: (prev: EntramadoState) => EntramadoState) => {
      setState((prev) => updateEntramadoOp(prev, updater));
    },
    []
  );

  const createProject = useCallback(
    (name: string, options?: { description?: string; color?: string }): WeaveProject => {
      const now = Date.now();
      const project: WeaveProject = {
        id: newId('prj'),
        name: name.trim() || 'Nuevo proyecto',
        ...(options?.description?.trim() ? { description: options.description.trim() } : {}),
        color: options?.color || '#ee7c2b',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => createProjectOp(prev, project));
      return project;
    },
    []
  );

  const updateProject = useCallback(
    (projectId: string, patch: Partial<Pick<WeaveProject, 'name' | 'description' | 'color'>>) => {
      setState((prev) => updateProjectOp(prev, projectId, patch));
    },
    []
  );

  const deleteProject = useCallback((projectId: string, mode: DeleteProjectMode = 'unassign') => {
    setState((prev) => deleteProjectOp(prev, projectId, mode));
  }, []);

  const moveFolderToProject = useCallback((folderId: string, projectId: string | null) => {
    setState((prev) => moveFolderToProjectOp(prev, folderId, projectId));
  }, []);

  const moveHiloToProject = useCallback((hiloId: string, projectId: string | null) => {
    setState((prev) => moveHiloToProjectOp(prev, hiloId, projectId));
  }, []);

  const createFolder = useCallback(
    (name: string, color = '#ee7c2b', projectId: string | null = null) => {
      const folder: WeaveFolder = {
        id: newId('fld'),
        name: name.trim() || 'Nueva carpeta',
        color,
        ...(projectId ? { projectId } : {}),
      };
      setState((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
      return folder;
    },
    []
  );

  const deleteFolder = useCallback((id: string) => {
    setState((prev) => deleteFolderOp(prev, id));
  }, []);

  const addTask = useCallback((text: string, due?: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const t: HubTask = { id: newId('t'), text: trimmed, done: false, due };
    setState((prev) => ({ ...prev, tasks: [t, ...prev.tasks] }));
  }, []);

  const toggleTask = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
  }, []);

  const addHabit = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const h: HubHabit = {
      id: newId('h'),
      name: trimmed,
      days: [false, false, false, false, false, false, false],
    };
    setState((prev) => ({ ...prev, habits: [...prev.habits, h] }));
  }, []);

  const toggleHabitDay = useCallback((id: string, dayIdx: number) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === id
          ? { ...h, days: h.days.map((d, i) => (i === dayIdx ? !d : d)) }
          : h
      ),
    }));
  }, []);

  const deleteHabit = useCallback((id: string) => {
    setState((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== id) }));
  }, []);

  const setQuickDraft = useCallback((text: string) => {
    setState((prev) => ({ ...prev, quickDraft: text }));
  }, []);

  const addPocketItem = useCallback((item: Omit<PocketItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      pocket: [{ ...item, id: newId('pk'), createdAt: item.createdAt ?? Date.now() }, ...prev.pocket],
    }));
  }, []);

  const deletePocketItem = useCallback((id: string) => {
    setState((prev) => ({ ...prev, pocket: prev.pocket.filter((p) => p.id !== id) }));
  }, []);

  const downloadCorruptedBackup = useCallback(() => {
    const raw = corruptedSnapshotRef.current?.raw ?? readCorruptSnapshot();
    if (raw !== null) {
      downloadRawEmergencyBackup(raw);
    }
  }, []);

  const discardCorruptCopy = useCallback(() => {
    clearCorruptSnapshot();
    setSanitizedNoticeCount(0);
    setHasCorruptCopy(false);
  }, []);

  const startFreshAfterCorruption = useCallback(() => {
    const fresh = createInitialWorkspaceState();
    if (adapterRef.current) {
      exitQuarantine({
        adapter: adapterRef.current,
        serialize: () => JSON.stringify(fresh),
        clearCorrupt: clearCorruptSnapshot,
      });
    } else {
      clearCorruptSnapshot();
    }
    corruptedSnapshotRef.current = null;
    setCorruptedSnapshot(null);
    setSanitizedNoticeCount(0);
    setHasCorruptCopy(false);
    setQuotaError(false);
    setState(fresh);
    void gcUnusedMedia(collectReferencedMediaUris(fresh)).catch(() => {
      // Ignorar si IndexedDB no está disponible
    });
  }, []);

  const replaceWorkspaceState = useCallback((raw: unknown) => {
    // Orden estricto N3 / M3 / A6:
    // 1. Validar objeto plano
    const validated = assertPlainWorkspaceObject(raw);
    // 2. Migrar a WorkspaceState
    const migrated = migrateWorkspace(validated);
    // 3. Si venimos de cuarentena, salir serializando `migrated` directamente (nunca stateRef.current)
    const wasCorrupted = corruptedSnapshotRef.current !== null;
    if (wasCorrupted && adapterRef.current) {
      exitQuarantine({
        adapter: adapterRef.current,
        serialize: () => JSON.stringify(migrated),
        clearCorrupt: clearCorruptSnapshot,
      });
    }
    // 4. Limpiar estado de cuarentena y actualizar React state
    corruptedSnapshotRef.current = null;
    setCorruptedSnapshot(null);
    setSanitizedNoticeCount(0);
    setHasCorruptCopy(hasCorruptSnapshot());
    setQuotaError(false);
    setState(migrated);
    // 5. Recién después, ejecutar GC seguro de IndexedDB si salimos de cuarentena
    if (wasCorrupted) {
      void gcUnusedMedia(collectReferencedMediaUris(migrated)).catch(() => {
        // Ignorar si IndexedDB no está disponible
      });
    }
  }, []);

  const resetAllData = useCallback(() => {
    setQuotaError(false);
    setState(createInitialWorkspaceState());
    void clearAllMedia().catch(() => {
      // Ignorar si IndexedDB no está disponible
    });
  }, []);

  const applyPattern = useCallback(
    (payload: InstantiatedPatternPayload): PatternApplyReceipt => {
      let receipt: PatternApplyReceipt = {
        patternTitle: payload.patternTitle,
        createdFolderId: payload.folder.id,
        createdHiloIds: payload.weaves.map((w) => w.id),
        createdPortalIds: payload.entramadoPortals.map((p) => p.id),
        createdConnectionIds: payload.entramadoConnections.map((c) => c.id),
        executiveHiloId: payload.executiveHiloId,
      };
      flushSync(() => {
        setState((prev) => {
          const applied = applyPatternToWorkspaceOp(prev, payload, Date.now());
          receipt = applied.receipt;
          return applied.state;
        });
      });
      return receipt;
    },
    []
  );

  const revertPatternApply = useCallback((receipt: PatternApplyReceipt) => {
    setState((prev) => revertPatternApplyOp(prev, receipt));
  }, []);

  const saveCustomPattern = useCallback((pattern: CustomPatternDefinition) => {
    setState((prev) => saveCustomPatternOp(prev, pattern));
  }, []);

  const deleteCustomPattern = useCallback((patternId: string) => {
    setState((prev) => deleteCustomPatternOp(prev, patternId));
  }, []);

  const applyNudoRuleActions = useCallback(
    (actions: ResolvedNudoAction[]): NudoRuleApplyReceipt => {
      let receipt: NudoRuleApplyReceipt = {
        appliedCount: 0,
        affectedHiloIds: [],
        deltas: [],
      };
      flushSync(() => {
        setState((prev) => {
          const applied = applyNudoRuleActionsOp(prev, actions, Date.now());
          receipt = applied.receipt;
          return applied.state;
        });
      });
      return receipt;
    },
    []
  );

  const revertNudoRuleActions = useCallback(
    (receipt: NudoRuleApplyReceipt): NudoRuleRevertResult => {
      let result: NudoRuleRevertResult = { revertedCount: 0, skippedCount: 0 };
      flushSync(() => {
        setState((prev) => {
          const reverted = revertNudoRuleActionsOp(prev, receipt, Date.now());
          result = reverted.result;
          return reverted.state;
        });
      });
      return result;
    },
    []
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      state,
      quotaError,
      clearQuotaError,
      externalChangeDetected,
      corruptedSnapshot,
      hasCorruptCopy,
      sanitizedNoticeCount,
      downloadCorruptedBackup,
      discardCorruptCopy,
      startFreshAfterCorruption,
      registerBeforeFlush,
      createWeave,
      updateWeave,
      duplicateWeave,
      trashWeave,
      deleteWeavePermanently,
      updateWeaveNodesAndEdges,
      updateCard,
      addCards,
      removeCards,
      updateHiloComments,
      applyLienzoCommand,
      updateLienzo,
      setHiloUiPrefs,
      setHiloCardLabels,
      insertHybridTemplateIntoHilo,
      revertHybridTemplateInsert,
      setCardLabels,
      setHiddenViews,
      setDeckPanels,
      updateEntramado,
      applyPattern,
      revertPatternApply,
      saveCustomPattern,
      deleteCustomPattern,
      applyNudoRuleActions,
      revertNudoRuleActions,
      createProject,
      updateProject,
      deleteProject,
      moveFolderToProject,
      moveHiloToProject,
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
      replaceWorkspaceState,
      resetAllData,
    }),
    [
      state,
      quotaError,
      clearQuotaError,
      externalChangeDetected,
      corruptedSnapshot,
      hasCorruptCopy,
      sanitizedNoticeCount,
      downloadCorruptedBackup,
      discardCorruptCopy,
      startFreshAfterCorruption,
      registerBeforeFlush,
      createWeave,
      updateWeave,
      duplicateWeave,
      trashWeave,
      deleteWeavePermanently,
      updateWeaveNodesAndEdges,
      updateCard,
      addCards,
      removeCards,
      updateHiloComments,
      applyLienzoCommand,
      updateLienzo,
      setHiloUiPrefs,
      setHiloCardLabels,
      insertHybridTemplateIntoHilo,
      revertHybridTemplateInsert,
      setCardLabels,
      setHiddenViews,
      setDeckPanels,
      updateEntramado,
      applyPattern,
      revertPatternApply,
      saveCustomPattern,
      deleteCustomPattern,
      applyNudoRuleActions,
      revertNudoRuleActions,
      createProject,
      updateProject,
      deleteProject,
      moveFolderToProject,
      moveHiloToProject,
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
      replaceWorkspaceState,
      resetAllData,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}

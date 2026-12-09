import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Icon } from '../components/Icon';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { SiteFooter } from '../components/SiteFooter';
import { useWorkspace } from '../data/WorkspaceContext';
import { formatRelativeTime, getStorageStats, type WeaveProject, type WeaveSpace } from '../data/store';
import type { PatternApplyReceipt } from '../types/patterns';
import { useMediaUrl } from '../hooks/useMediaUrl';
import {
  getLienzoTypeLabel,
  getPriorityLabel,
  getStatusLabel,
  getViewLabel,
  t,
} from '../i18n/es';
import { newId } from '../utils/ids';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { isPocketCard, isPocketLienzoBlock } from '../utils/pocketOps';
import {
  matchesProjectFilter,
  PROJECT_FILTER_ALL,
  PROJECT_FILTER_UNASSIGNED,
  resolveHiloProjectId,
  type HubProjectFilter,
} from '../utils/projectScope';

const LazyPlantillasGallery = lazyWithRetry(() => import('../components/PlantillasGallery'));
const LazyEntramadoView = lazyWithRetry(() => import('../components/entramado/EntramadoView'));
const LazyBackupImportModal = lazyWithRetry(() => import('../components/BackupImportModal'));
const LazySavePatternModal = lazyWithRetry(() => import('../components/SavePatternModal'));
const LazyProjectManageModal = lazyWithRetry(() => import('../components/ProjectManageModal'));

type HubTab = 'dashboard' | 'all' | 'entramado' | 'pocket' | 'plantillas' | 'trash';
type PocketViewMode = 'folders' | 'grid' | 'list' | 'graph';
type PocketTypeFilter = 'all' | 'card' | 'lienzo' | 'pdf' | 'image' | 'note';

function PocketImagePreview({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const { url } = useMediaUrl(src);
  if (!url) {
    return (
      <div className={`${className} bg-muted/60 flex items-center justify-center text-[10px] text-muted-foreground`}>
        {alt}
      </div>
    );
  }
  return <img src={url} alt={alt} className={className} />;
}

function parseHubTabParam(view: string | null): HubTab {
  if (view === 'pocket') return 'pocket';
  if (view === 'entramado') return 'entramado';
  if (view === 'plantillas') return 'plantillas';
  if (view === 'trash') return 'trash';
  if (view === 'hilos') return 'all';
  return 'dashboard';
}

export function HubPage() {
  const {
    state,
    createWeave,
    updateWeave,
    duplicateWeave,
    trashWeave,
    deleteWeavePermanently,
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
    applyLienzoCommand,
    setCardLabels,
    setHiloUiPrefs,
    insertHybridTemplateIntoHilo,
    updateEntramado,
    applyPattern,
    revertPatternApply,
    saveCustomPattern,
    deleteCustomPattern,
    replaceWorkspaceState,
    resetAllData,
  } = useWorkspace();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<HubTab>(() => parseHubTabParam(searchParams.get('view')));
  const projects = useMemo(() => state.projects ?? [], [state.projects]);
  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const foldersById = useMemo(() => new Map(state.folders.map((f) => [f.id, f])), [state.folders]);

  const resolveProjectParam = (raw: string | null): HubProjectFilter => {
    if (!raw || raw === PROJECT_FILTER_ALL) return PROJECT_FILTER_ALL;
    if (raw === PROJECT_FILTER_UNASSIGNED) return PROJECT_FILTER_UNASSIGNED;
    return projects.some((p) => p.id === raw) ? raw : PROJECT_FILTER_ALL;
  };

  const [activeProjectId, setActiveProjectId] = useState<HubProjectFilter>(() =>
    resolveProjectParam(searchParams.get('project'))
  );
  const [projectModalState, setProjectModalState] = useState<{
    mode: 'create' | 'edit';
    project?: WeaveProject | null;
  } | null>(null);
  const [projectModalRetryNonce, setProjectModalRetryNonce] = useState(0);

  // O4-M1: Helper centralizado que preserva ?project= en todos los cambios de pestaña y degrada IDs huérfanos
  const updateHubSearchParams = (next: { view?: HubTab; project?: HubProjectFilter }) => {
    const nextTab = next.view ?? tab;
    const nextProject = next.project ?? activeProjectId;
    const params: Record<string, string> = {};
    if (
      nextTab === 'pocket' ||
      nextTab === 'entramado' ||
      nextTab === 'plantillas' ||
      nextTab === 'trash'
    ) {
      params.view = nextTab;
    } else if (nextTab === 'all') {
      params.view = 'hilos';
    }
    if (nextProject !== PROJECT_FILTER_ALL) {
      params.project = nextProject;
    }
    setSearchParams(params);
  };

  const handleSelectProject = (nextProj: HubProjectFilter) => {
    setActiveProjectId(nextProj);
    setSelectedFolderId((cur) => {
      if (cur === 'all') return cur;
      const fld = foldersById.get(cur);
      if (!fld || !matchesProjectFilter(fld.projectId ?? null, nextProj)) return 'all';
      return cur;
    });
    updateHubSearchParams({ project: nextProj });
  };

  const [starredOnly, setStarredOnly] = useState(false);
  const [pocketView, setPocketView] = useState<PocketViewMode>('folders');
  const [pocketFilter, setPocketFilter] = useState<PocketTypeFilter>('all');
  const [pocketSearch, setPocketSearch] = useState('');
  const [collapsedPocketGroups, setCollapsedPocketGroups] = useState<Set<string>>(new Set());
  const pocketUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const viewParam = searchParams.get('view');
    if (viewParam) {
      setTab(parseHubTabParam(viewParam));
    }
    const projParam = searchParams.get('project');
    if (projParam !== null) {
      const resolved = resolveProjectParam(projParam);
      setActiveProjectId(resolved);
      if (resolved !== projParam) {
        updateHubSearchParams({ project: resolved });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, projects]);

  // Degradar a 'all' si el Proyecto activo fue eliminado o desapareció tras restaurar un respaldo
  useEffect(() => {
    if (
      activeProjectId !== PROJECT_FILTER_ALL &&
      activeProjectId !== PROJECT_FILTER_UNASSIGNED &&
      !projects.some((p) => p.id === activeProjectId)
    ) {
      setActiveProjectId(PROJECT_FILTER_ALL);
      updateHubSearchParams({ project: PROJECT_FILTER_ALL });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, activeProjectId]);
  const [search, setSearch] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'cards'>('updated');
  const [listMode, setListMode] = useState<'grid' | 'list'>('grid');
  const [entramadoRetryNonce, setEntramadoRetryNonce] = useState(0);
  const [plantillasRetryNonce, setPlantillasRetryNonce] = useState(0);
  const [backupRetryNonce, setBackupRetryNonce] = useState(0);
  const [savePatternRetryNonce, setSavePatternRetryNonce] = useState(0);

  // Punto 2 (Patrones): navegación a pestaña Patrones, auto-enfoque Entramado, modal captura y toast Revertir (12s)
  const [plantillasSection, setPlantillasSection] = useState<'plantillas' | 'patrones'>('plantillas');
  const [plantillasSectionNonce, setPlantillasSectionNonce] = useState(0);
  const [entramadoFocusFolderId, setEntramadoFocusFolderId] = useState<string | null>(null);
  const [entramadoFocusNonce, setEntramadoFocusNonce] = useState(0);
  const [savePatternFolderId, setSavePatternFolderId] = useState<string | null | undefined>(undefined);
  const [patternToast, setPatternToast] = useState<PatternApplyReceipt | null>(null);

  useEffect(() => {
    if (!patternToast) return;
    const timer = window.setTimeout(() => {
      setPatternToast(null);
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [patternToast]);

  // Modals / inline creation
  const [newWeaveOpen, setNewWeaveOpen] = useState(false);
  const [newWeaveTitle, setNewWeaveTitle] = useState('');
  const [newWeaveFolder, setNewWeaveFolder] = useState<string>('');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  // Widget states
  const [now, setNow] = useState(() => new Date());
  const [taskInput, setTaskInput] = useState('');
  const [habitInput, setHabitInput] = useState('');
  const [pocketIdx, setPocketIdx] = useState(0);
  const [addingPocket, setAddingPocket] = useState(false);
  const [pocketTitle, setPocketTitle] = useState('');
  const [pocketNote, setPocketNote] = useState('');
  const [selectedCalDay, setSelectedCalDay] = useState(() => new Date().getDate());

  // Card action menu / rename
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const stats = useMemo(() => getStorageStats(state), [state]);

  const greetingText = useMemo(() => {
    const h = now.getHours();
    if (h < 12) return 'Buenos días';
    if (h < 19) return 'Buenas tardes';
    return 'Buenas noches';
  }, [now]);

  const activeWeaves = useMemo(
    () => state.weaves.filter((w) => !w.trashed),
    [state.weaves]
  );

  const activeRealProject = useMemo(
    () =>
      activeProjectId !== PROJECT_FILTER_ALL && activeProjectId !== PROJECT_FILTER_UNASSIGNED
        ? projectsById.get(activeProjectId) ?? null
        : null,
    [activeProjectId, projectsById]
  );

  const scopedFolders = useMemo(
    () =>
      activeProjectId === PROJECT_FILTER_ALL
        ? state.folders
        : state.folders.filter((f) => matchesProjectFilter(f.projectId ?? null, activeProjectId)),
    [state.folders, activeProjectId]
  );

  const scopedActiveWeaves = useMemo(
    () =>
      activeProjectId === PROJECT_FILTER_ALL
        ? activeWeaves
        : activeWeaves.filter((w) =>
            matchesProjectFilter(resolveHiloProjectId(w, foldersById), activeProjectId)
          ),
    [activeWeaves, foldersById, activeProjectId]
  );

  const scopedStats = useMemo(
    () => ({
      weaveCount: scopedActiveWeaves.length,
      folderCount: scopedFolders.length,
      totalCards: scopedActiveWeaves.reduce((sum, w) => sum + w.nodes.length, 0),
      totalEdges: scopedActiveWeaves.reduce((sum, w) => sum + w.edges.length, 0),
    }),
    [scopedActiveWeaves, scopedFolders]
  );

  const recentWeaves = useMemo(
    () => [...scopedActiveWeaves].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4),
    [scopedActiveWeaves]
  );

  const filteredWeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = state.weaves.filter((w) => {
      if (tab === 'trash') return w.trashed;
      if (w.trashed) return false;
      if (
        activeProjectId !== PROJECT_FILTER_ALL &&
        !matchesProjectFilter(resolveHiloProjectId(w, foldersById), activeProjectId)
      ) {
        return false;
      }
      if (starredOnly && !w.starred) return false;
      if (selectedFolderId !== 'all' && w.folderId !== selectedFolderId) return false;
      if (q) {
        const hay = `${w.title} ${w.description} ${w.nodes.map((n) => n.title).join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'cards') return b.nodes.length - a.nodes.length;
      return b.updatedAt - a.updatedAt;
    });
    return list;
  }, [state.weaves, tab, activeProjectId, foldersById, starredOnly, selectedFolderId, search, sortBy]);

  const handleCreateWeave = (e: React.FormEvent) => {
    e.preventDefault();
    const targetFolder = newWeaveFolder || null;
    const w = createWeave(
      newWeaveTitle || t('space.untitledHilo'),
      targetFolder,
      undefined,
      undefined,
      !targetFolder && activeRealProject ? { projectId: activeRealProject.id } : undefined
    );
    setNewWeaveTitle('');
    setNewWeaveOpen(false);
    navigate(`/hilo/${w.id}`);
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    createFolder(
      newFolderName.trim(),
      activeRealProject?.color ?? '#ee7c2b',
      activeRealProject?.id ?? null
    );
    setNewFolderName('');
    setNewFolderOpen(false);
  };

  const convertDraftToWeave = () => {
    const lines = state.quickDraft
      .split('\n')
      .map((l) => l.replace(/^[-*]\s*/, '').trim())
      .filter(Boolean);
    const title = lines[0] || 'Hilo desde borrador';
    const todayIso = new Date().toISOString().slice(0, 10);
    const nodes = (lines.length ? lines : [title]).map((line, idx) => ({
      id: newId('draft'),
      title: line,
      notes: idx === 0 ? 'Creado desde el Borrador rápido del Hub' : 'Elemento del borrador',
      x: idx === 0 ? 380 : 140 + ((idx - 1) % 3) * 260,
      y: idx === 0 ? 120 : 300 + Math.floor((idx - 1) / 3) * 140,
      width: 235,
      color: idx === 0 ? '#ee7c2b' : '#f4e8d0',
      status: 'Backlog' as const,
      priority: 'Medium' as const,
      startDate: todayIso,
      dueDate: todayIso,
      tags: ['borrador'],
      kind: 'card' as const,
    }));
    // Preservar contexto del Proyecto activo al convertir borrador (O4-A1 complemento)
    const targetFolderId = activeRealProject
      ? scopedFolders[0]?.id ?? null
      : state.folders[0]?.id ?? null;
    const created = createWeave(
      title,
      targetFolderId,
      nodes,
      undefined,
      !targetFolderId && activeRealProject ? { projectId: activeRealProject.id } : undefined
    );
    navigate(`/hilo/${created.id}`);
  };

  // Analog clock angles
  const secsAngle = now.getSeconds() * 6;
  const minsAngle = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hrsAngle = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;

  // Calendar grid
  const calYear = now.getFullYear();
  const calMonth = now.getMonth();
  const calMonthName = now.toLocaleString('es', { month: 'long' });
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const calCells: (number | null)[] = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const selectedDateIso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(
    selectedCalDay
  ).padStart(2, '0')}`;
  const dueOnSelectedDay = scopedActiveWeaves.flatMap((w) =>
    w.nodes
      .filter((n) => n.dueDate === selectedDateIso)
      .map((n) => ({ weaveId: w.id, weaveTitle: w.title, nodeTitle: n.title }))
  );

  const safePocketIdx = state.pocket.length ? pocketIdx % state.pocket.length : 0;
  const activePocket = state.pocket[safePocketIdx];

  const renderHilosExplorer = (extraClassName = '') => (
    <section className={`rounded-2xl hub-glass p-4 md:p-5 space-y-4 ${extraClassName}`.trim()}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon name="folder_open" className="w-[18px] h-[18px] text-primary" />
          <h2 className="text-lg font-bold text-foreground">
            {tab === 'trash'
              ? 'Papelera'
              : starredOnly
                ? 'Hilos destacados'
                : 'Lista de Hilos'}
          </h2>
          <span className="text-[12px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-semibold">
            {filteredWeaves.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'updated' | 'title' | 'cards')}
            className="h-8 px-3 rounded-full bg-card border border-border text-[12px] font-medium"
          >
            <option value="updated">Orden: Recientes</option>
            <option value="title">Orden: Título A–Z</option>
            <option value="cards">Orden: Más tarjetas</option>
          </select>

          <div className="flex items-center p-0.5 rounded-full bg-muted/80">
            <button
              type="button"
              onClick={() => setListMode('grid')}
              className={`w-7 h-7 rounded-full flex items-center justify-center ${
                listMode === 'grid' ? 'bg-card shadow-sm text-primary' : 'text-muted-foreground'
              }`}
              aria-label="Vista en cuadrícula"
            >
              <Icon name="grid_view" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setListMode('list')}
              className={`w-7 h-7 rounded-full flex items-center justify-center ${
                listMode === 'list' ? 'bg-card shadow-sm text-primary' : 'text-muted-foreground'
              }`}
              aria-label="Vista en lista"
            >
              <Icon name="view_list" className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Folder Filter Pills */}
      {tab !== 'trash' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStarredOnly((v) => !v)}
            className={`px-3 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 transition-colors ${
              starredOnly
                ? 'bg-primary text-white'
                : 'bg-card border border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon name="star" className="w-3.5 h-3.5" />
            <span>{t('hub.starredOnly')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedFolderId('all')}
            className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
              selectedFolderId === 'all'
                ? 'bg-primary text-white'
                : 'bg-card border border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            Todas las carpetas
          </button>
          {scopedFolders.map((fld) => (
            <div key={fld.id} className="inline-flex items-center group">
              <button
                type="button"
                onClick={() => setSelectedFolderId(fld.id)}
                className={`px-3 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  selectedFolderId === fld.id
                    ? 'bg-primary text-white'
                    : 'bg-card border border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: fld.color }}
                />
                <span>{fld.name}</span>
              </button>
              {activeWeaves.some((w) => w.folderId === fld.id) && (
                <button
                  type="button"
                  onClick={() => setSavePatternFolderId(fld.id)}
                  title="Guardar carpeta como Patrón propio"
                  className="ml-0.5 w-5 h-5 rounded-full text-muted-foreground hover:text-[#2a9d8f] opacity-60 hover:opacity-100 flex items-center justify-center"
                >
                  <Icon name="account_tree" className="w-3.5 h-3.5" />
                </button>
              )}
              {state.folders.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedFolderId === fld.id) setSelectedFolderId('all');
                    deleteFolder(fld.id);
                  }}
                  title="Eliminar carpeta"
                  className="ml-0.5 w-5 h-5 rounded-full text-muted-foreground hover:text-red-700 opacity-60 hover:opacity-100 flex items-center justify-center"
                >
                  <Icon name="close" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setNewFolderOpen(true)}
            className="px-2.5 py-1 rounded-full text-[12px] font-semibold text-primary hover:bg-primary/10 inline-flex items-center gap-1"
          >
            <Icon name="add" className="w-3.5 h-3.5" />
            <span>Carpeta</span>
          </button>
        </div>
      )}

      {/* Cuadrícula / Lista de Hilos */}
      {filteredWeaves.length === 0 ? (
        <div className="rounded-2xl bg-card/70 border border-dashed border-border p-10 text-center space-y-2">
          <Icon name="inventory_2" className="w-8 h-8 text-muted-foreground" />
          <p className="text-[14px] font-semibold text-foreground">No hay Hilos para mostrar</p>
          <p className="text-[12px] text-muted-foreground">
            Crea un Hilo nuevo o limpia el filtro de búsqueda.
          </p>
        </div>
      ) : (
        <div
          className={
            listMode === 'grid'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
              : 'space-y-2.5'
          }
        >
          {filteredWeaves.map((w: WeaveSpace) => {
            const folder = foldersById.get(w.folderId ?? '');
            const effProjId = resolveHiloProjectId(w, foldersById);
            const effProj = effProjId ? projectsById.get(effProjId) : undefined;
            return (
              <div
                key={w.id}
                className={`relative rounded-2xl bg-card border border-border p-4 shadow-sm hover:shadow-md transition-all ${
                  listMode === 'list'
                    ? 'flex flex-col sm:flex-row sm:items-center justify-between gap-3'
                    : 'flex flex-col justify-between gap-3'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      {activeProjectId === PROJECT_FILTER_ALL && effProj && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-card border border-border text-foreground">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: effProj.color }}
                          />
                          <span className="truncate max-w-[110px]">{effProj.name}</span>
                        </span>
                      )}
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {folder?.name ?? 'Sin carpeta'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {!w.trashed && (
                        <button
                          type="button"
                          onClick={() => updateWeave(w.id, { starred: !w.starred })}
                          aria-label="Destacar Hilo"
                          className={`w-7 h-7 rounded-full flex items-center justify-center hover:bg-muted ${
                            w.starred ? 'text-primary' : 'text-muted-foreground'
                          }`}
                        >
                          <Icon name={w.starred ? 'star' : 'star_outline'} className="w-4 h-4" />
                        </button>
                      )}
                      <div className="relative">
                        <button
                          type="button"
                          aria-label="Opciones del Hilo"
                          onClick={() => setOpenMenuId((cur) => (cur === w.id ? null : w.id))}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted"
                        >
                          <Icon name="more_horiz" className="w-[18px] h-[18px]" />
                        </button>
                        {openMenuId === w.id && (
                          <div className="absolute right-0 top-8 z-30 w-48 rounded-xl bg-card border border-border shadow-xl py-1 text-[12px]">
                            {!w.trashed ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    navigate(`/hilo/${w.id}`);
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-primary/10 flex items-center gap-2"
                                >
                                  <Icon name="open_in_new" className="w-3.5 h-3.5" />
                                  <span>Abrir Hilo</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingId(w.id);
                                    setRenameText(w.title);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-primary/10 flex items-center gap-2"
                                >
                                  <Icon name="edit" className="w-3.5 h-3.5" />
                                  <span>Renombrar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    duplicateWeave(w.id);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-primary/10 flex items-center gap-2"
                                >
                                  <Icon name="content_copy" className="w-3.5 h-3.5" />
                                  <span>Duplicar</span>
                                </button>
                                {projects.length > 0 && (
                                  <div className="px-3 py-1.5 border-t border-border/50 space-y-1">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                      {t('hub.projects.moveToProject')}
                                    </div>
                                    <select
                                      value={effProjId ?? ''}
                                      onChange={(e) => {
                                        moveHiloToProject(w.id, e.target.value || null);
                                        setOpenMenuId(null);
                                      }}
                                      className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none"
                                    >
                                      <option value="">{t('hub.projects.unassigned')}</option>
                                      {projects.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                                <div className="my-1 border-t border-border/60" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    trashWeave(w.id, true);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-red-700 hover:bg-red-500/10 flex items-center gap-2"
                                >
                                  <Icon name="delete" className="w-3.5 h-3.5" />
                                  <span>Mover a papelera</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    trashWeave(w.id, false);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-primary/10 flex items-center gap-2"
                                >
                                  <Icon name="restore_from_trash" className="w-3.5 h-3.5" />
                                  <span>Restaurar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteWeavePermanently(w.id);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-red-700 hover:bg-red-500/10 flex items-center gap-2"
                                >
                                  <Icon name="delete_forever" className="w-3.5 h-3.5" />
                                  <span>Eliminar definitivamente</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {renamingId === w.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        updateWeave(w.id, { title: renameText.trim() || w.title });
                        setRenamingId(null);
                      }}
                      className="flex gap-1.5 my-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-background border border-primary text-[13px] font-bold outline-none"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-semibold"
                      >
                        Guardar
                      </button>
                    </form>
                  ) : (
                    <h3
                      onClick={() => !w.trashed && navigate(`/hilo/${w.id}`)}
                      className="font-bold text-[15px] text-foreground truncate cursor-pointer hover:text-primary"
                    >
                      {w.title}
                    </h3>
                  )}
                  <p className="text-[12px] text-muted-foreground line-clamp-2 mt-1">
                    {w.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/50 text-[11px] text-muted-foreground shrink-0">
                  <span>
                    {w.nodes.length} tarjetas · {formatRelativeTime(w.updatedAt)}
                  </span>
                  {!w.trashed && (
                    <Link
                      to={`/hilo/${w.id}`}
                      className="px-3 py-1 rounded-full bg-primary/15 text-primary font-semibold hover:bg-primary/25 transition-colors"
                    >
                      Abrir
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="min-h-screen w-full canvas-grid-dots flex flex-col">
      {/* Hub Top Bar */}
      <header className="sticky top-0 z-40 px-4 pt-3 pb-2">
        <div className="max-w-7xl mx-auto rounded-[20px] hub-glass px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link to="/" className="flex items-center gap-2 font-bold text-foreground">
              <BrandMark className="w-7 h-7" />
              <span className="text-[15px] font-extrabold tracking-wide">{t('brand.name')}</span>
            </Link>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/15 text-primary">
              {t('brand.hub')}
            </span>
            {/* Ola 4 (D4.3): Selector persistente de Proyecto activo */}
            <div className="flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-card/90 border border-border">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: activeRealProject
                    ? activeRealProject.color
                    : activeProjectId === PROJECT_FILTER_UNASSIGNED
                      ? '#8f7868'
                      : '#2a9d8f',
                }}
              />
              <select
                aria-label={t('hub.projects.selectAria')}
                value={activeProjectId}
                onChange={(e) => handleSelectProject(e.target.value as HubProjectFilter)}
                className="h-6 bg-transparent text-[12px] font-semibold text-foreground outline-none max-w-[165px] truncate cursor-pointer"
              >
                <option value={PROJECT_FILTER_ALL}>{t('hub.projects.all')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                <option value={PROJECT_FILTER_UNASSIGNED}>{t('hub.projects.unassigned')}</option>
              </select>
              {activeRealProject && (
                <button
                  type="button"
                  title={t('hub.projects.manage')}
                  aria-label={t('hub.projects.manage')}
                  onClick={() =>
                    setProjectModalState({ mode: 'edit', project: activeRealProject })
                  }
                  className="w-6 h-6 rounded-full hover:bg-black/5 flex items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <Icon name="edit" className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                title={t('hub.projects.new')}
                aria-label={t('hub.projects.new')}
                onClick={() => setProjectModalState({ mode: 'create' })}
                className="w-6 h-6 rounded-full bg-primary/15 text-primary hover:bg-primary hover:text-white flex items-center justify-center transition-colors"
              >
                <Icon name="add" className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Nav Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-full">
            {(
              [
                ['dashboard', 'dashboard', t('hub.tab.dashboard')],
                ['all', 'grid_view', t('hub.tab.hilos')],
                ['entramado', 'hub', t('hub.tab.entramado')],
                ['pocket', 'bookmarks', t('hub.tab.bolsillo', { count: state.pocket.length })],
                ['plantillas', 'auto_awesome_mosaic', t('hub.tab.plantillas')],
                ['trash', 'delete', t('hub.tab.papelera', { count: stats.trashedCount })],
              ] as const
            ).map(([id, icon, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  updateHubSearchParams({ view: id });
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${
                  tab === id
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-black/5'
                }`}
              >
                <Icon name={icon} className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Search & Actions */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-56">
              <Icon name="search" className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('hub.searchPlaceholder')}
                className="w-full h-8 pl-8 pr-3 rounded-full bg-background/80 border border-border text-[12px] outline-none focus:border-primary"
              />
            </div>
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              title={t('hub.backupImport')}
              className="h-8 px-3 rounded-full bg-card border border-border text-foreground hover:border-primary/60 text-[12px] font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <Icon name="download" className="w-3.5 h-3.5 text-primary" />
              <span className="hidden sm:inline">{t('hub.backupImport')}</span>
            </button>
            <button
              type="button"
              onClick={() => setNewWeaveOpen(true)}
              className="h-8 px-3.5 rounded-full bg-primary text-white text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 hover:opacity-90"
            >
              <Icon name="add" className="w-4 h-4" />
              <span>{t('hub.newHilo')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Hub Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 space-y-5">
        {tab === 'dashboard' && (
          <section className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-4">
            {/* 1. Greeting Widget (12 cols) */}
            <div className="md:col-span-6 xl:col-span-12 rounded-2xl hub-glass p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1">
                  {now.toLocaleDateString('es', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                </p>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                  {greetingText}, tu espacio está listo
                </h1>
                <p className="text-[13px] text-muted-foreground mt-1">
                  {activeRealProject ? `${activeRealProject.name} · ` : ''}
                  {scopedStats.weaveCount} Hilos activos · {scopedStats.totalCards} tarjetas ·{' '}
                  {state.tasks.filter((t) => !t.done).length} tareas pendientes
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProjectModalState({ mode: 'create' })}
                  className="px-4 py-2 rounded-full bg-card border border-border text-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-muted"
                >
                  <Icon name="layers" className="w-[17px] h-[17px] text-[#2a9d8f]" />
                  <span>{t('hub.projects.new')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewWeaveOpen(true)}
                  className="px-4 py-2 rounded-full bg-primary text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-90"
                >
                  <Icon name="add_circle" className="w-[18px] h-[18px]" />
                  <span>Crear Hilo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(true)}
                  className="px-4 py-2 rounded-full bg-card border border-border text-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-muted"
                >
                  <Icon name="create_new_folder" className="w-[18px] h-[18px]" />
                  <span>Nueva carpeta</span>
                </button>
              </div>
            </div>

            {/* 1b. Resumen de Proyectos (12 cols — D4.3) */}
            <div className="md:col-span-6 xl:col-span-12 rounded-2xl hub-glass p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="layers" className="w-4 h-4 text-[#2a9d8f]" />
                  <span>{t('hub.projects.sectionTitle')}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-muted text-foreground text-[10px]">
                    {projects.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setProjectModalState({ mode: 'create' })}
                  className="text-[12px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  <Icon name="add" className="w-3.5 h-3.5" />
                  <span>{t('hub.projects.new')}</span>
                </button>
              </div>
              {projects.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">{t('hub.projects.empty')}</p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectProject(PROJECT_FILTER_ALL)}
                    className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold border transition-colors ${
                      activeProjectId === PROJECT_FILTER_ALL
                        ? 'bg-[#2a9d8f] border-[#2a9d8f] text-white shadow-sm'
                        : 'bg-card/85 border-border text-foreground hover:border-primary/50'
                    }`}
                  >
                    {t('hub.projects.all')} ({activeWeaves.length})
                  </button>
                  {projects.map((proj) => {
                    const fCount = state.folders.filter((f) => f.projectId === proj.id).length;
                    const hCount = activeWeaves.filter(
                      (w) => resolveHiloProjectId(w, foldersById) === proj.id
                    ).length;
                    const isActive = activeProjectId === proj.id;
                    return (
                      <div key={proj.id} className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleSelectProject(proj.id)}
                          className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold border inline-flex items-center gap-2 transition-colors ${
                            isActive
                              ? 'bg-primary border-primary text-white shadow-sm'
                              : 'bg-card/85 border-border text-foreground hover:border-primary/50'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: isActive ? '#fff' : proj.color }}
                          />
                          <span>{proj.name}</span>
                          <span
                            className={`text-[10.5px] font-bold ${
                              isActive ? 'text-white/90' : 'text-muted-foreground'
                            }`}
                          >
                            {fCount}c · {hCount}h
                          </span>
                        </button>
                        <button
                          type="button"
                          title={t('hub.projects.manage')}
                          aria-label={`${t('hub.projects.manage')}: ${proj.name}`}
                          onClick={() => setProjectModalState({ mode: 'edit', project: proj })}
                          className="w-6 h-6 rounded-full text-muted-foreground hover:text-foreground hover:bg-black/5 flex items-center justify-center"
                        >
                          <Icon name="edit" className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => handleSelectProject(PROJECT_FILTER_UNASSIGNED)}
                    className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold border transition-colors ${
                      activeProjectId === PROJECT_FILTER_UNASSIGNED
                        ? 'bg-[#8f7868] border-[#8f7868] text-white shadow-sm'
                        : 'bg-card/85 border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t('hub.projects.unassigned')} (
                    {activeWeaves.filter((w) => resolveHiloProjectId(w, foldersById) === null).length}
                    )
                  </button>
                </div>
              )}
            </div>

            {/* 1c. Lista de Hilos (12 cols — debajo de Proyectos y arriba de Hilos recientes) */}
            {renderHilosExplorer('md:col-span-6 xl:col-span-12')}

            {/* 2. Hilos recientes (8 cols) */}
            <div className="md:col-span-6 xl:col-span-8 rounded-2xl hub-glass p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="history" className="w-4 h-4 text-primary" />
                  <span>Hilos recientes</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTab('all');
                    updateHubSearchParams({ view: 'all' });
                  }}
                  className="text-[12px] font-semibold text-primary hover:underline"
                >
                  Ver todos ({scopedActiveWeaves.length})
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                {recentWeaves.map((w) => {
                  const folder = state.folders.find((f) => f.id === w.folderId);
                  return (
                    <div
                      key={w.id}
                      onClick={() => navigate(`/hilo/${w.id}`)}
                      className="rounded-2xl bg-card/90 border border-border p-3.5 cursor-pointer hover:border-primary/60 hover:shadow-md transition-all flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                            {folder?.name ?? 'Sin carpeta'}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {formatRelativeTime(w.updatedAt)}
                          </span>
                        </div>
                        <h3 className="font-bold text-[14px] text-foreground truncate">{w.title}</h3>
                        <p className="text-[12px] text-muted-foreground line-clamp-2 mt-0.5">
                          {w.description}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                        <span>
                          {w.nodes.length} tarjetas · {w.edges.length} enlaces
                        </span>
                        <span className="font-semibold text-primary">{getViewLabel(w.lastView)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Reloj digital y analógico (4 cols) */}
            <div className="md:col-span-3 xl:col-span-4 rounded-2xl hub-glass p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="schedule" className="w-4 h-4 text-primary" />
                  <span>Reloj</span>
                </div>
                <span className="text-[11px] font-medium text-muted-foreground">Hora local</span>
              </div>
              <div className="flex items-center justify-between gap-4 my-3">
                <div>
                  <div className="text-3xl font-bold tabular-nums tracking-tight text-foreground">
                    {now.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-[12px] text-muted-foreground mt-1">
                    {now.toLocaleTimeString('es', { second: '2-digit' })} s ·{' '}
                    {now.toLocaleDateString('es', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>
                <svg viewBox="0 0 100 100" className="w-24 h-24 shrink-0" aria-label="Reloj analógico">
                  <circle cx="50" cy="50" r="46" fill="#FAF4EB" stroke="#EE7C2B" strokeWidth="3" />
                  {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                    <line
                      key={deg}
                      x1="50"
                      y1="8"
                      x2="50"
                      y2="13"
                      stroke="#756357"
                      strokeWidth="2"
                      transform={`rotate(${deg} 50 50)`}
                    />
                  ))}
                  <line
                    x1="50"
                    y1="50"
                    x2="50"
                    y2="27"
                    stroke="#463F39"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    transform={`rotate(${hrsAngle} 50 50)`}
                  />
                  <line
                    x1="50"
                    y1="50"
                    x2="50"
                    y2="18"
                    stroke="#463F39"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    transform={`rotate(${minsAngle} 50 50)`}
                  />
                  <line
                    x1="50"
                    y1="54"
                    x2="50"
                    y2="14"
                    stroke="#EE7C2B"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    transform={`rotate(${secsAngle} 50 50)`}
                  />
                  <circle cx="50" cy="50" r="3.5" fill="#EE7C2B" />
                </svg>
              </div>
            </div>

            {/* 4. Borrador rápido (5 cols) */}
            <div className="md:col-span-6 xl:col-span-5 rounded-2xl hub-glass p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="edit_note" className="w-4 h-4 text-primary" />
                  <span>Borrador rápido</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickDraft('')}
                    className="text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Limpiar
                  </button>
                  <button
                    type="button"
                    onClick={convertDraftToWeave}
                    className="px-2.5 py-1 rounded-full bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25"
                  >
                    Convertir en Hilo
                  </button>
                </div>
              </div>
              <textarea
                rows={5}
                value={state.quickDraft}
                onChange={(e) => setQuickDraft(e.target.value)}
                placeholder="Anota ideas rápidas, listas o apuntes..."
                className="flex-1 w-full rounded-xl bg-card/80 border border-border p-3 text-[13px] text-foreground outline-none focus:border-primary resize-none leading-relaxed"
              />
              <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Guardado automático local</span>
                <span>{state.quickDraft.length} caracteres</span>
              </div>
            </div>

            {/* 5. Tareas (4 cols) */}
            <div className="md:col-span-3 xl:col-span-4 rounded-2xl hub-glass p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="checklist" className="w-4 h-4 text-primary" />
                  <span>Tareas</span>
                </div>
                <span className="text-[11px] font-semibold text-primary">
                  {state.tasks.filter((t) => t.done).length}/{state.tasks.length} listas
                </span>
              </div>
              <div className="flex gap-1.5 mb-2.5">
                <input
                  type="text"
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && taskInput.trim()) {
                      addTask(taskInput);
                      setTaskInput('');
                    }
                  }}
                  placeholder="Agregar una tarea..."
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-card/90 border border-border text-[12px] outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!taskInput.trim()) return;
                    addTask(taskInput);
                    setTaskInput('');
                  }}
                  className="h-8 px-3 rounded-xl bg-primary text-white text-[12px] font-semibold"
                >
                  Agregar
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {state.tasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-card/70 px-2.5 py-1.5 text-[12px]"
                  >
                    <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={t.done}
                        onChange={() => toggleTask(t.id)}
                        className="accent-[#ee7c2b]"
                      />
                      <span
                        className={`truncate ${
                          t.done ? 'line-through text-muted-foreground' : 'text-foreground'
                        }`}
                      >
                        {t.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => deleteTask(t.id)}
                      className="text-muted-foreground hover:text-red-700"
                      aria-label="Eliminar tarea"
                    >
                      <Icon name="close" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* 6. Almacenamiento (3 cols) */}
            <div className="md:col-span-3 xl:col-span-3 rounded-2xl hub-glass p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
                  <Icon name="database" className="w-4 h-4 text-primary" />
                  <span>Almacenamiento</span>
                </div>
                <div className="text-2xl font-bold text-foreground">{stats.kb} KB</div>
                <p className="text-[12px] text-muted-foreground mb-3">
                  de {stats.quotaKb} KB de cuota local estimada
                </p>
                <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden mb-3">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${Math.min(100, Math.max(4, (stats.kb / stats.quotaKb) * 100))}%` }}
                  />
                </div>
                <div className="space-y-1 text-[12px] text-muted-foreground">
                  <div className="flex justify-between">
                    <span>Hilos</span>
                    <span className="font-semibold text-foreground">{scopedStats.weaveCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Carpetas</span>
                    <span className="font-semibold text-foreground">{scopedStats.folderCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tarjetas y enlaces</span>
                    <span className="font-semibold text-foreground">
                      {scopedStats.totalCards} / {scopedStats.totalEdges}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={resetAllData}
                className="mt-3 w-full py-1.5 rounded-xl bg-muted hover:bg-accent text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                Restaurar datos de ejemplo
              </button>
            </div>

            {/* 7. Calendario (4 cols) */}
            <div className="md:col-span-6 xl:col-span-4 rounded-2xl hub-glass p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="calendar_month" className="w-4 h-4 text-primary" />
                  <span>Calendario</span>
                </div>
                <span className="text-[12px] font-bold text-foreground capitalize">
                  {calMonthName} {calYear}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground mb-1">
                {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
                {calCells.map((day, idx) =>
                  day === null ? (
                    <span key={idx} />
                  ) : (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedCalDay(day)}
                      className={`h-7 w-7 mx-auto rounded-full flex items-center justify-center font-medium transition-colors ${
                        day === selectedCalDay
                          ? 'bg-primary text-white font-bold'
                          : day === now.getDate()
                            ? 'bg-primary/15 text-primary font-bold'
                            : 'hover:bg-black/5 text-foreground'
                      }`}
                    >
                      {day}
                    </button>
                  )
                )}
              </div>
              <div className="mt-2.5 pt-2 border-t border-border/60 text-[11px]">
                {dueOnSelectedDay.length > 0 ? (
                  <div className="space-y-1">
                    {dueOnSelectedDay.slice(0, 2).map((item, i) => (
                      <Link
                        key={i}
                        to={`/hilo/${item.weaveId}`}
                        className="block truncate text-primary font-medium hover:underline"
                      >
                        • {item.nodeTitle} ({item.weaveTitle})
                      </Link>
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-foreground">Sin tarjetas para el {selectedDateIso}</span>
                )}
              </div>
            </div>

            {/* 8. Seguimiento de hábitos (4 cols) */}
            <div className="md:col-span-6 xl:col-span-4 rounded-2xl hub-glass p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="check_circle" className="w-4 h-4 text-primary" />
                  <span>Hábitos</span>
                </div>
                <span className="text-[11px] text-muted-foreground">Lun–Dom</span>
              </div>
              <div className="space-y-2 flex-1">
                {state.habits.map((h) => {
                  const count = h.days.filter(Boolean).length;
                  return (
                    <div key={h.id} className="rounded-xl bg-card/75 p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-semibold truncate">{h.name}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-bold text-primary">{count}/7</span>
                          <button
                            type="button"
                            onClick={() => deleteHabit(h.id)}
                            className="text-muted-foreground hover:text-red-700"
                            aria-label="Eliminar hábito"
                          >
                            <Icon name="close" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-7 gap-1">
                        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((lbl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => toggleHabitDay(h.id, idx)}
                            className={`h-6 rounded-lg text-[10px] font-bold transition-colors ${
                              h.days[idx]
                                ? 'bg-primary text-white'
                                : 'bg-muted/80 text-muted-foreground hover:bg-accent'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-1.5 mt-2.5">
                <input
                  type="text"
                  value={habitInput}
                  onChange={(e) => setHabitInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && habitInput.trim()) {
                      addHabit(habitInput);
                      setHabitInput('');
                    }
                  }}
                  placeholder="Nuevo hábito..."
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-card/90 border border-border text-[12px] outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!habitInput.trim()) return;
                    addHabit(habitInput);
                    setHabitInput('');
                  }}
                  className="h-8 px-3 rounded-xl bg-primary text-white text-[12px] font-semibold"
                >
                  Agregar
                </button>
              </div>
            </div>

            {/* 9. Carrusel del Bolsillo (4 cols) */}
            <div className="md:col-span-6 xl:col-span-4 rounded-2xl hub-glass p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <Icon name="bookmarks" className="w-4 h-4 text-primary" />
                  <span>Bolsillo rápido</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingPocket((v) => !v)}
                  className="text-[11px] font-semibold text-primary hover:underline"
                >
                  {addingPocket ? 'Cancelar' : '+ Agregar recorte'}
                </button>
              </div>

              {addingPocket ? (
                <div className="space-y-2 my-1">
                  <input
                    type="text"
                    value={pocketTitle}
                    onChange={(e) => setPocketTitle(e.target.value)}
                    placeholder="Título del recorte..."
                    className="w-full h-8 px-2.5 rounded-xl bg-card border border-border text-[12px] outline-none focus:border-primary"
                  />
                  <textarea
                    rows={3}
                    value={pocketNote}
                    onChange={(e) => setPocketNote(e.target.value)}
                    placeholder="Extracto o nota guardada..."
                    className="w-full p-2.5 rounded-xl bg-card border border-border text-[12px] outline-none focus:border-primary resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!pocketTitle.trim()) return;
                      addPocketItem({
                        title: pocketTitle.trim(),
                        category: 'Recorte',
                        note: pocketNote.trim() || 'Referencia rápida guardada',
                      });
                      setPocketTitle('');
                      setPocketNote('');
                      setAddingPocket(false);
                      setPocketIdx(0);
                    }}
                    className="w-full h-8 rounded-xl bg-primary text-white text-[12px] font-semibold"
                  >
                    Guardar en Bolsillo
                  </button>
                </div>
              ) : activePocket ? (
                <div className="rounded-2xl bg-card/85 border border-border p-3.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          isPocketLienzoBlock(activePocket)
                            ? 'bg-[#2a9d8f]/15 text-[#1d786d]'
                            : 'bg-primary/15 text-primary'
                        }`}
                      >
                        {isPocketLienzoBlock(activePocket)
                          ? `${t('pocket.badge.lienzo')} · ${
                              activePocket.lienzoObject
                                ? getLienzoTypeLabel(activePocket.lienzoObject.type)
                                : activePocket.category
                            }`
                          : isPocketCard(activePocket)
                            ? `${t('pocket.badge.card')} · ${activePocket.category}`
                            : activePocket.category}
                      </span>
                      {state.pocket.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deletePocketItem(activePocket.id)}
                          className="text-muted-foreground hover:text-red-700"
                          aria-label="Eliminar recorte"
                        >
                          <Icon name="delete" className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <h4 className="font-bold text-[14px] text-foreground">{activePocket.title}</h4>
                    <p className="text-[12px] text-muted-foreground mt-1 leading-relaxed">
                      {activePocket.note}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-3 mt-2 border-t border-border/50">
                    <button
                      type="button"
                      onClick={() =>
                        setPocketIdx((i) => (i - 1 + state.pocket.length) % state.pocket.length)
                      }
                      className="w-7 h-7 rounded-full bg-muted hover:bg-accent flex items-center justify-center"
                      aria-label="Recorte anterior"
                    >
                      <Icon name="chevron_left" className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-1">
                      {state.pocket.map((p, idx) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPocketIdx(idx)}
                          className={`w-2 h-2 rounded-full transition-colors ${
                            idx === safePocketIdx ? 'bg-primary' : 'bg-muted-foreground/30'
                          }`}
                          aria-label={`Recorte ${idx + 1}`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPocketIdx((i) => (i + 1) % state.pocket.length)}
                      className="w-7 h-7 rounded-full bg-muted hover:bg-accent flex items-center justify-center"
                      aria-label="Recorte siguiente"
                    >
                      <Icon name="chevron_right" className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        )}

        {tab === 'pocket' && (() => {
          const q = pocketSearch.trim().toLowerCase();
          const normalized = state.pocket.map((item) => {
            const isLienzo = isPocketLienzoBlock(item);
            const isCard = isPocketCard(item);
            const inferredKind =
              item.kind ??
              (item.url?.toLowerCase().endsWith('.pdf') || item.category.toLowerCase() === 'pdf'
                ? 'pdf'
                : item.url && /\.(png|jpe?g|gif|webp|svg)$/i.test(item.url)
                  ? 'image'
                  : 'note');
            const lienzoTypeLabel = item.lienzoObject
              ? getLienzoTypeLabel(item.lienzoObject.type)
              : null;
            return {
              ...item,
              isLienzo,
              isCard,
              lienzoTypeLabel,
              resolvedKind: inferredKind,
            };
          });
          const cardCount = normalized.filter((i) => i.isCard).length;
          const lienzoCount = normalized.filter((i) => i.isLienzo).length;
          const pdfCount = normalized.filter((i) => i.resolvedKind === 'pdf').length;
          const imgCount = normalized.filter((i) => i.resolvedKind === 'image').length;
          const noteCount = normalized.filter(
            (i) => !i.isCard && !i.isLienzo && i.resolvedKind === 'note'
          ).length;

          const visibleItems = normalized.filter((i) => {
            if (pocketFilter === 'card' && !i.isCard) return false;
            if (pocketFilter === 'lienzo' && !i.isLienzo) return false;
            if (
              (pocketFilter === 'pdf' || pocketFilter === 'image' || pocketFilter === 'note') &&
              i.resolvedKind !== pocketFilter
            ) {
              return false;
            }
            if (
              q &&
              !`${i.title} ${i.note} ${i.category} ${i.lienzoTypeLabel ?? ''}`
                .toLowerCase()
                .includes(q)
            ) {
              return false;
            }
            return true;
          });

          const groupMap = new Map<string, typeof visibleItems>();
          visibleItems.forEach((item) => {
            const grp = item.weaveTitle || item.category || 'Recursos guardados';
            const arr = groupMap.get(grp) ?? [];
            arr.push(item);
            groupMap.set(grp, arr);
          });
          const groups = Array.from(groupMap.entries());

          return (
            <section className="rounded-2xl hub-glass p-4 md:p-6 space-y-4">
              {/* Top Header Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Icon name="bookmarks" className="w-5 h-5 text-primary" />
                  <h1 className="text-xl font-bold text-foreground">Bolsillo</h1>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative w-52 sm:w-64">
                    <Icon
                      name="search"
                      className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                    />
                    <input
                      type="search"
                      value={pocketSearch}
                      onChange={(e) => setPocketSearch(e.target.value)}
                      placeholder="Buscar en tu Bolsillo"
                      className="w-full h-9 pl-9 pr-3 rounded-full bg-card/90 border border-border text-[12px] outline-none focus:border-primary"
                    />
                  </div>

                  {/* Selector de vista: Carpetas | Cuadrícula | Lista | Grafo */}
                  <div className="flex items-center p-1 rounded-full bg-card/90 border border-border shadow-sm">
                    {(
                      [
                        ['folders', 'folder', 'Carpetas'],
                        ['grid', 'grid_view', 'Cuadrícula'],
                        ['list', 'list', 'Lista'],
                        ['graph', 'hub', 'Grafo'],
                      ] as const
                    ).map(([vId, vIcon, vLabel]) => (
                      <button
                        key={vId}
                        type="button"
                        onClick={() => setPocketView(vId)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
                          pocketView === vId
                            ? 'bg-background text-foreground shadow-sm border border-border/60'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Icon name={vIcon} className="w-3.5 h-3.5" />
                        <span>{vLabel}</span>
                      </button>
                    ))}
                  </div>

                  {/* Subir archivo */}
                  <input
                    ref={pocketUploadRef}
                    type="file"
                    accept="image/*,application/pdf,.txt,.md"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
                      const isImg = file.type.startsWith('image/');
                      const kind = isPdf ? 'pdf' : isImg ? 'image' : 'file';
                      const reader = new FileReader();
                      reader.onload = () => {
                        const result = typeof reader.result === 'string' ? reader.result : '';
                        addPocketItem({
                          title: file.name,
                          category: isPdf ? 'PDF' : isImg ? 'Imagen' : 'Archivo',
                          note: `${(file.size / 1024).toFixed(1)} KB subidos`,
                          url: result || undefined,
                          kind,
                          createdAt: Date.now(),
                        });
                      };
                      if (file.size <= 1800000) {
                        reader.readAsDataURL(file);
                      } else {
                        addPocketItem({
                          title: file.name,
                          category: isPdf ? 'PDF' : isImg ? 'Imagen' : 'Archivo',
                          note: `${(file.size / 1024).toFixed(1)} KB subidos`,
                          url: URL.createObjectURL(file),
                          kind,
                          createdAt: Date.now(),
                        });
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => pocketUploadRef.current?.click()}
                    className="h-9 px-4 rounded-full bg-primary text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-90"
                  >
                    <Icon name="download" className="w-4 h-4 rotate-180" />
                    <span>Subir</span>
                  </button>
                </div>
              </div>

              {/* Filtros + Expandir/Contraer */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', `Todos (${normalized.length})`],
                      ['card', `Tarjetas ${cardCount}`],
                      ['lienzo', `Lienzo ${lienzoCount}`],
                      ['pdf', `PDF ${pdfCount}`],
                      ['image', `Imágenes ${imgCount}`],
                      ['note', `Notas ${noteCount}`],
                    ] as const
                  ).map(([fId, fLabel]) => (
                    <button
                      key={fId}
                      type="button"
                      onClick={() => setPocketFilter(fId)}
                      className={`px-3 py-1 rounded-full text-[12px] font-semibold border transition-colors ${
                        pocketFilter === fId
                          ? fId === 'lienzo'
                            ? 'bg-[#2a9d8f]/15 border-[#2a9d8f] text-[#1d786d]'
                            : 'bg-primary/15 border-primary text-primary'
                          : 'bg-card/80 border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {fLabel}
                    </button>
                  ))}
                </div>

                {(pocketView === 'grid' || pocketView === 'list') && groups.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCollapsedPocketGroups(new Set())}
                      className="px-3 py-1 rounded-full bg-card border border-border text-[11px] font-semibold hover:bg-muted"
                    >
                      Expandir todo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCollapsedPocketGroups(new Set(groups.map(([g]) => g)))}
                      className="px-3 py-1 rounded-full bg-card border border-border text-[11px] font-semibold hover:bg-muted"
                    >
                      Contraer todo
                    </button>
                  </div>
                )}
              </div>

              {/* Contenido del Bolsillo */}
              {visibleItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-2">
                  <p className="font-semibold text-foreground">No hay elementos en el Bolsillo</p>
                  <p className="text-[12px] text-muted-foreground">
                    Guarda tarjetas desde Vistas, bloques desde el Lienzo o haz clic en Subir para agregar PDFs, imágenes o notas.
                  </p>
                </div>
              ) : pocketView === 'folders' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {groups.map(([grpName, items]) => {
                    const grpCards = items.filter((i) => i.isCard).length;
                    const grpLienzo = items.filter((i) => i.isLienzo).length;
                    return (
                      <button
                        key={grpName}
                        type="button"
                        onClick={() => setPocketView('grid')}
                        className="rounded-2xl bg-card/90 border border-border p-3.5 text-left hover:border-primary/60 hover:shadow-md transition-all space-y-3"
                      >
                        <div className="grid grid-cols-2 gap-1.5 p-2 rounded-xl bg-background/70 border border-border/60 h-28">
                          {[0, 1, 2, 3].map((slot) => {
                            const slotItem = items[slot];
                            return (
                              <div
                                key={slot}
                                className={`rounded-lg overflow-hidden flex items-center justify-center text-[10px] font-semibold px-1.5 truncate ${
                                  !slotItem
                                    ? 'bg-muted/40 text-muted-foreground'
                                    : slotItem.isLienzo
                                      ? 'bg-[#2a9d8f]/14 text-[#1d786d] border border-[#2a9d8f]/25'
                                      : slotItem.isCard
                                        ? 'bg-primary/12 text-primary border border-primary/20'
                                        : 'bg-muted/70 text-muted-foreground'
                                }`}
                              >
                                {slotItem ? (
                                  slotItem.resolvedKind === 'image' && slotItem.url ? (
                                    <PocketImagePreview
                                      src={slotItem.url}
                                      alt={slotItem.title}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span className="truncate">{slotItem.title}</span>
                                  )
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-bold text-[13px] text-foreground truncate">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    grpLienzo > 0 && grpCards === 0 ? '#2a9d8f' : '#ee7c2b',
                                }}
                              />
                              <span className="truncate">{grpName}</span>
                            </span>
                            <span className="text-[12px] text-muted-foreground font-semibold shrink-0">
                              {items.length}
                            </span>
                          </div>
                          {(grpCards > 0 || grpLienzo > 0) && (
                            <div className="flex items-center gap-2 text-[10px] font-semibold text-muted-foreground">
                              {grpCards > 0 && (
                                <span className="text-primary">{grpCards} tarjetas</span>
                              )}
                              {grpLienzo > 0 && (
                                <span className="text-[#1d786d]">{grpLienzo} lienzo</span>
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : pocketView === 'grid' ? (
                <div className="space-y-5">
                  {groups.map(([grpName, items]) => {
                    const isCollapsed = collapsedPocketGroups.has(grpName);
                    const linkedWeaveId = items.find((i) => i.weaveId)?.weaveId;
                    return (
                      <div key={grpName} className="space-y-3">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedPocketGroups((prev) => {
                                const next = new Set(prev);
                                if (next.has(grpName)) next.delete(grpName);
                                else next.add(grpName);
                                return next;
                              })
                            }
                            className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wider text-foreground hover:text-primary"
                          >
                            <Icon
                              name={isCollapsed ? 'chevron_right' : 'expand_more'}
                              className="w-4 h-4"
                            />
                            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                            <span>{grpName}</span>
                            <span className="text-muted-foreground font-semibold">{items.length}</span>
                          </button>
                          {linkedWeaveId && (
                            <Link
                              to={`/hilo/${linkedWeaveId}`}
                              className="text-[12px] font-semibold text-primary hover:underline"
                            >
                              Abrir Hilo →
                            </Link>
                          )}
                        </div>
                        {!isCollapsed && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                            {items.map((item) => (
                              <div
                                key={item.id}
                                className={`rounded-2xl bg-card/90 border p-3.5 flex flex-col justify-between gap-2.5 hover:shadow-md transition-shadow ${
                                  item.isLienzo ? 'border-[#2a9d8f]/45' : 'border-border'
                                }`}
                              >
                                {item.resolvedKind === 'image' && item.url ? (
                                  <PocketImagePreview
                                    src={item.url}
                                    alt={item.title}
                                    className="w-full h-32 object-cover rounded-xl border border-border/60"
                                  />
                                ) : item.resolvedKind === 'pdf' ? (
                                  <div className="w-full h-24 rounded-xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center gap-1 text-primary">
                                    <Icon name="picture_as_pdf" className="w-7 h-7" />
                                    <span className="text-[10px] font-bold uppercase">Documento PDF</span>
                                  </div>
                                ) : item.isLienzo ? (
                                  <div className="w-full h-20 rounded-xl bg-[#2a9d8f]/10 border border-[#2a9d8f]/25 flex flex-col items-center justify-center gap-1 text-[#1d786d] px-2">
                                    <Icon name="space_dashboard" className="w-5 h-5" />
                                    <span className="text-[10px] font-bold uppercase truncate max-w-full">
                                      {item.lienzoTypeLabel ?? t('pocket.badge.lienzo')}
                                    </span>
                                  </div>
                                ) : null}
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full truncate ${
                                        item.isLienzo
                                          ? 'bg-[#2a9d8f]/15 text-[#1d786d]'
                                          : 'bg-primary/12 text-primary'
                                      }`}
                                    >
                                      {item.isLienzo
                                        ? `${t('pocket.badge.lienzo')} · ${item.lienzoTypeLabel ?? item.category}`
                                        : item.isCard
                                          ? `${t('pocket.badge.card')} · ${item.category}`
                                          : item.category}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => deletePocketItem(item.id)}
                                      className="p-1 rounded-full text-muted-foreground hover:text-red-600 hover:bg-red-500/10 shrink-0"
                                      title="Eliminar elemento"
                                    >
                                      <Icon name="delete" className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <h3 className="font-bold text-[13px] text-foreground truncate">
                                    {item.title}
                                  </h3>
                                  <p className="text-[12px] text-muted-foreground line-clamp-2">
                                    {item.note}
                                  </p>
                                  {item.card && (
                                    <div className="flex flex-wrap items-center gap-1 pt-1">
                                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-muted text-foreground">
                                        {getStatusLabel(item.card.status)}
                                      </span>
                                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-primary/10 text-primary">
                                        {getPriorityLabel(item.card.priority)}
                                      </span>
                                      {item.card.checklist && item.card.checklist.length > 0 && (
                                        <span className="text-[10px] text-muted-foreground">
                                          {item.card.checklist.filter((c) => c.done).length}/
                                          {item.card.checklist.length} tareas
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : pocketView === 'list' ? (
                <div className="space-y-4">
                  {groups.map(([grpName, items]) => {
                    const isCollapsed = collapsedPocketGroups.has(grpName);
                    const linkedWeaveId = items.find((i) => i.weaveId)?.weaveId;
                    return (
                      <div key={grpName} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedPocketGroups((prev) => {
                                const next = new Set(prev);
                                if (next.has(grpName)) next.delete(grpName);
                                else next.add(grpName);
                                return next;
                              })
                            }
                            className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wider text-foreground hover:text-primary"
                          >
                            <Icon
                              name={isCollapsed ? 'chevron_right' : 'expand_more'}
                              className="w-4 h-4"
                            />
                            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                            <span>{grpName}</span>
                            <span className="text-muted-foreground font-semibold">{items.length}</span>
                          </button>
                          {linkedWeaveId && (
                            <Link
                              to={`/hilo/${linkedWeaveId}`}
                              className="text-[12px] font-semibold text-primary hover:underline"
                            >
                              Abrir Hilo →
                            </Link>
                          )}
                        </div>
                        {!isCollapsed && (
                          <div className="rounded-2xl bg-card/85 border border-border divide-y divide-border/60">
                            {items.map((item) => (
                              <div
                                key={item.id}
                                className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-primary/5"
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: item.isLienzo
                                        ? '#2a9d8f'
                                        : item.isCard
                                          ? '#ee7c2b'
                                          : '#8f7868',
                                    }}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-[13px] text-foreground truncate">
                                      {item.title}
                                    </div>
                                    <div className="text-[11px] text-muted-foreground truncate">
                                      {item.note}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4 shrink-0 text-[11px] text-muted-foreground">
                                  <span
                                    className={`font-bold uppercase px-2 py-0.5 rounded-full ${
                                      item.isLienzo
                                        ? 'bg-[#2a9d8f]/15 text-[#1d786d]'
                                        : item.isCard
                                          ? 'bg-primary/15 text-primary'
                                          : 'bg-muted text-foreground'
                                    }`}
                                  >
                                    {item.isLienzo
                                      ? `LIENZO · ${item.lienzoTypeLabel ?? 'BLOQUE'}`
                                      : item.isCard
                                        ? 'TARJETA'
                                        : item.resolvedKind === 'pdf'
                                          ? 'PDF'
                                          : item.resolvedKind === 'image'
                                            ? 'IMAGEN'
                                            : 'NOTA'}
                                  </span>
                                  <span>
                                    {item.createdAt
                                      ? new Date(item.createdAt).toLocaleDateString('es')
                                      : 'Guardado'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => deletePocketItem(item.id)}
                                    className="p-1 rounded-full hover:text-red-600 hover:bg-red-500/10"
                                    title="Eliminar elemento"
                                  >
                                    <Icon name="delete" className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Vista Grafo con diferenciación visual Tarjetas vs. Bloques de Lienzo */
                <div className="rounded-2xl bg-card/85 border border-border p-4 overflow-x-auto space-y-3">
                  <svg viewBox="0 0 820 380" className="w-full h-[360px] min-w-[640px]">
                    {/* Center hub */}
                    <circle cx="410" cy="190" r="40" fill="#ee7c2b" fillOpacity="0.18" stroke="#ee7c2b" strokeWidth="2.5" />
                    <text x="410" y="194" textAnchor="middle" fill="#29170a" fontSize="13" fontWeight="700">
                      Bolsillo
                    </text>

                    {groups.map(([grpName, items], gIdx) => {
                      const gAngle = (gIdx / Math.max(1, groups.length)) * Math.PI * 2 - Math.PI / 2;
                      const gx = 410 + Math.cos(gAngle) * 145;
                      const gy = 190 + Math.sin(gAngle) * 110;
                      return (
                        <g key={grpName}>
                          <line x1="410" y1="190" x2={gx} y2={gy} stroke="#ee7c2b" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="4 4" />
                          {items.slice(0, 5).map((item, iIdx) => {
                            const spread = (iIdx - (Math.min(items.length, 5) - 1) / 2) * 0.42;
                            const ix = gx + Math.cos(gAngle + spread) * 115;
                            const iy = gy + Math.sin(gAngle + spread) * 75;
                            const nodeFill = item.isLienzo
                              ? '#e8f6f4'
                              : item.isCard
                                ? '#fff5ea'
                                : '#fffaf3';
                            const nodeStroke = item.isLienzo
                              ? '#2a9d8f'
                              : item.isCard
                                ? '#ee7c2b'
                                : '#e2ceb0';
                            return (
                              <g key={item.id}>
                                <line
                                  x1={gx}
                                  y1={gy}
                                  x2={ix}
                                  y2={iy}
                                  stroke={item.isLienzo ? '#2a9d8f' : '#8f7868'}
                                  strokeOpacity="0.45"
                                  strokeWidth="1.5"
                                />
                                <rect
                                  x={ix - 56}
                                  y={iy - 15}
                                  width="112"
                                  height="30"
                                  rx={item.isLienzo ? '6' : '12'}
                                  fill={nodeFill}
                                  stroke={nodeStroke}
                                  strokeWidth="1.6"
                                />
                                <text x={ix} y={iy + 4} textAnchor="middle" fill="#2f2419" fontSize="10" fontWeight="600">
                                  {item.title.length > 14 ? `${item.title.slice(0, 14)}…` : item.title}
                                </text>
                              </g>
                            );
                          })}
                          <rect x={gx - 56} y={gy - 16} width="112" height="32" rx="16" fill="#f4e8d0" stroke="#ee7c2b" strokeWidth="1.8" />
                          <text x={gx} y={gy + 4} textAnchor="middle" fill="#29170a" fontSize="11" fontWeight="700">
                            {grpName.length > 14 ? `${grpName.slice(0, 14)}…` : grpName}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                  <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold text-muted-foreground pt-1 border-t border-border/50">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#fff5ea] border border-[#ee7c2b]" />
                      <span>Tarjetas de Vistas</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-[#e8f6f4] border border-[#2a9d8f]" />
                      <span>Bloques de Lienzo</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#fffaf3] border border-[#e2ceb0]" />
                      <span>Notas y archivos</span>
                    </span>
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* Pestaña Entramado (lienzo panorámico interactivo lazy — Etapa 4) */}
        {tab === 'entramado' && (() => {
          const EntramadoViewComp = LazyEntramadoView.getComponent(entramadoRetryNonce);
          return (
            <ErrorBoundary
              scope="section"
              sectionTitle="Entramado"
              resetKeys={[tab]}
              onRetry={() => setEntramadoRetryNonce((n) => n + 1)}
              onGoHub={() => setTab('dashboard')}
            >
              <Suspense
                fallback={
                  <section className="rounded-2xl hub-glass p-10 text-center text-sm font-medium text-muted-foreground">
                    Cargando Entramado...
                  </section>
                }
              >
                <EntramadoViewComp
                  weaves={state.weaves}
                  folders={state.folders}
                  cardLabels={state.cardLabels}
                  deckPanels={state.deckPanels}
                  entramado={state.entramado}
                  onUpdateEntramado={updateEntramado}
                  onOpenHilo={(hiloId) => {
                    setPatternToast(null);
                    navigate(`/hilo/${hiloId}`);
                  }}
                  onRestoreHilo={(hiloId) => trashWeave(hiloId, false)}
                  onNewHilo={() => setNewWeaveOpen(true)}
                  projects={projects}
                  activeProjectId={activeProjectId}
                  focusFolderId={entramadoFocusFolderId}
                  focusNonce={entramadoFocusNonce}
                  onOpenPatternsCatalog={() => {
                    setPlantillasSection('patrones');
                    setPlantillasSectionNonce((n) => n + 1);
                    setTab('plantillas');
                    updateHubSearchParams({ view: 'plantillas' });
                  }}
                  onSaveFolderAsPattern={(folderId) => setSavePatternFolderId(folderId)}
                />
              </Suspense>
            </ErrorBoundary>
          );
        })()}

        {/* Pestaña Plantillas (catálogo lazy de 54 plantillas curadas: 21 Principales Híbridas + 33 Secundarias) */}
        {tab === 'plantillas' && (() => {
          const PlantillasGalleryComp = LazyPlantillasGallery.getComponent(plantillasRetryNonce);
          return (
            <ErrorBoundary
              scope="section"
              sectionTitle="Catálogo de plantillas"
              resetKeys={[tab]}
              onRetry={() => setPlantillasRetryNonce((n) => n + 1)}
              onGoHub={() => {
                setTab('dashboard');
                updateHubSearchParams({ view: 'dashboard' });
              }}
            >
              <Suspense
                fallback={
                  <section className="rounded-2xl hub-glass p-10 text-center text-sm font-medium text-muted-foreground">
                    Cargando catálogo de plantillas...
                  </section>
                }
              >
                <PlantillasGalleryComp
                  mode="hub"
                  activeWeaves={activeWeaves}
                  folders={state.folders}
                  projects={projects}
                  activeProjectId={activeProjectId}
                  existingCardLabels={state.cardLabels}
                  entramado={state.entramado}
                  customPatterns={state.customPatterns ?? []}
                  initialSection={plantillasSection}
                  sectionNonce={plantillasSectionNonce}
                  onCreateBlankHilo={() => setNewWeaveOpen(true)}
                  onApplyPattern={(payload) => {
                    const receipt = applyPattern(payload);
                    const destProject: HubProjectFilter = receipt.createdProjectId
                      ? receipt.createdProjectId
                      : payload.targetProjectId
                        ? payload.targetProjectId
                        : payload.targetProjectId === null
                          ? PROJECT_FILTER_UNASSIGNED
                          : activeProjectId;
                    setActiveProjectId(destProject);
                    setEntramadoFocusFolderId(receipt.createdFolderId);
                    setEntramadoFocusNonce((n) => n + 1);
                    setPatternToast(receipt);
                    setTab('entramado');
                    updateHubSearchParams({ view: 'entramado', project: destProject });
                  }}
                  onSaveCustomPattern={saveCustomPattern}
                  onDeleteCustomPattern={deleteCustomPattern}
                  onOpenSavePatternModal={(folderId) => setSavePatternFolderId(folderId ?? null)}
                  onCreateHiloFromTemplate={(payload) => {
                    if (payload.addedCardLabels.length > 0) {
                      setCardLabels((prev) => {
                        const seen = new Set(prev.map((l) => l.name.toLowerCase()));
                        const next = [...prev];
                        for (const lbl of payload.addedCardLabels) {
                          if (!seen.has(lbl.name.toLowerCase())) {
                            seen.add(lbl.name.toLowerCase());
                            next.push(lbl);
                          }
                        }
                        return next;
                      });
                    }
                    const created = createWeave(
                      payload.title,
                      payload.folderId,
                      payload.nodes,
                      payload.lienzo,
                      {
                        description: payload.description,
                        lastMode: payload.lastMode,
                        lastView: payload.lastView,
                        initialEdges: payload.edges,
                        initialCardLabels: payload.hiloCardLabels,
                      }
                    );
                    navigate(`/hilo/${created.id}`);
                  }}
                  onInsertIntoExistingHilo={(targetHiloId, cmd) => {
                    applyLienzoCommand(targetHiloId, cmd);
                    setHiloUiPrefs(targetHiloId, { lastMode: 'lienzo' });
                    navigate(`/hilo/${targetHiloId}`);
                  }}
                  onInsertHybridIntoHilo={(targetHiloId, payload) => {
                    insertHybridTemplateIntoHilo(targetHiloId, payload);
                    setHiloUiPrefs(targetHiloId, { lastMode: 'lienzo' });
                    navigate(`/hilo/${targetHiloId}`);
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          );
        })()}

        {/* 10. Explorador de Hilos y Carpetas (en pestañas Hilos y Papelera; en Panel vive debajo de Proyectos) */}
        {(tab === 'all' || tab === 'trash') && renderHilosExplorer()}
      </main>

      <SiteFooter />

      {/* Modal Crear Hilo */}
      {newWeaveOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateWeave}
            className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Crear nuevo Hilo</h3>
              <button
                type="button"
                onClick={() => setNewWeaveOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-muted flex items-center justify-center"
              >
                <Icon name="close" className="w-[18px] h-[18px]" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-muted-foreground">Título</label>
              <input
                type="text"
                autoFocus
                value={newWeaveTitle}
                onChange={(e) => setNewWeaveTitle(e.target.value)}
                placeholder="Ej. Planificación de ciclo de trabajo, Notas de libro..."
                className="w-full h-10 px-3 rounded-xl bg-background border border-border text-[14px] outline-none focus:border-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-muted-foreground">Carpeta</label>
              <select
                value={newWeaveFolder}
                onChange={(e) => setNewWeaveFolder(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-background border border-border text-[14px] outline-none focus:border-primary"
              >
                <option value="">Sin carpeta</option>
                {scopedFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewWeaveOpen(false)}
                className="px-4 py-2 rounded-full bg-muted text-foreground text-[13px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-primary text-white text-[13px] font-semibold"
              >
                Crear y abrir
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Nueva Carpeta */}
      {newFolderOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateFolder}
            className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Nueva carpeta</h3>
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-muted flex items-center justify-center"
              >
                <Icon name="close" className="w-[18px] h-[18px]" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Nombre de la carpeta..."
              className="w-full h-10 px-3 rounded-xl bg-background border border-border text-[14px] outline-none focus:border-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="px-4 py-2 rounded-full bg-muted text-foreground text-[13px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-primary text-white text-[13px] font-semibold"
              >
                Crear carpeta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Respaldo e Importación unificado (P2 / P4 / M5) */}
      {backupModalOpen && (() => {
        const BackupImportModalComp = LazyBackupImportModal.getComponent(backupRetryNonce);
        return (
          <ErrorBoundary
            scope="section"
            sectionTitle="Respaldo e importación"
            onRetry={() => setBackupRetryNonce((n) => n + 1)}
            onGoHub={() => setBackupModalOpen(false)}
          >
            <Suspense fallback={null}>
              <BackupImportModalComp
                state={state}
                onReplaceWorkspace={(next) => {
                  replaceWorkspaceState(next);
                  setActiveProjectId(PROJECT_FILTER_ALL);
                  updateHubSearchParams({ project: PROJECT_FILTER_ALL });
                }}
                onImportBoardOsHilo={(title, lienzo) => {
                  const created = createWeave(title, state.folders[0]?.id ?? null, [], lienzo, {
                    description: 'Tablero importado desde otra app (.json)',
                    lastMode: 'lienzo',
                  });
                  navigate(`/hilo/${created.id}`);
                }}
                onImportMindWeaverCardsHilo={(title, nodes, edges, lienzo, extra) => {
                  const created = createWeave(
                    title,
                    state.folders[0]?.id ?? null,
                    nodes,
                    lienzo,
                    {
                      description: extra?.description || 'Importado desde archivo externo',
                      lastMode: 'vistas',
                      initialEdges: edges,
                      initialCardLabels: extra?.cardLabels,
                    }
                  );
                  const patch: Partial<WeaveSpace> = {};
                  if (extra?.strokes && extra.strokes.length > 0) patch.strokes = extra.strokes;
                  if (extra?.comments && extra.comments.length > 0) patch.comments = extra.comments;
                  if (Object.keys(patch).length > 0) {
                    updateWeave(created.id, patch);
                  }
                  navigate(`/hilo/${created.id}`);
                }}
                onSaveCustomPattern={saveCustomPattern}
                onClose={() => setBackupModalOpen(false)}
              />
            </Suspense>
          </ErrorBoundary>
        );
      })()}

      {/* Modal Guardar como Patrón propio (lazy — Punto 2) */}
      {savePatternFolderId !== undefined && (() => {
        const SavePatternModalComp = LazySavePatternModal.getComponent(savePatternRetryNonce);
        return (
          <ErrorBoundary
            scope="section"
            sectionTitle="Guardar como Patrón"
            onRetry={() => setSavePatternRetryNonce((n) => n + 1)}
            onGoHub={() => setSavePatternFolderId(undefined)}
          >
            <Suspense fallback={null}>
              <SavePatternModalComp
                state={state}
                initialFolderId={savePatternFolderId}
                onSavePattern={saveCustomPattern}
                onClose={() => setSavePatternFolderId(undefined)}
              />
            </Suspense>
          </ErrorBoundary>
        );
      })()}

      {/* Modal Gestión de Proyectos (lazy — Ola 4 O4-M3) */}
      {projectModalState && (() => {
        const ProjectManageModalComp = LazyProjectManageModal.getComponent(projectModalRetryNonce);
        return (
          <ErrorBoundary
            scope="section"
            sectionTitle="Gestión de proyectos"
            onRetry={() => setProjectModalRetryNonce((n) => n + 1)}
            onGoHub={() => setProjectModalState(null)}
          >
            <Suspense fallback={null}>
              <ProjectManageModalComp
                mode={projectModalState.mode}
                project={projectModalState.project}
                projects={projects}
                folders={state.folders}
                activeWeaves={activeWeaves}
                onCreateProject={(name, options, folderIds) => {
                  const created = createProject(name, options);
                  for (const fid of folderIds) {
                    moveFolderToProject(fid, created.id);
                  }
                  handleSelectProject(created.id);
                }}
                onUpdateProject={(projectId, patch, assignedFolderIds) => {
                  updateProject(projectId, patch);
                  const assignedSet = new Set(assignedFolderIds);
                  for (const fld of state.folders) {
                    const wasIn = fld.projectId === projectId;
                    const nowIn = assignedSet.has(fld.id);
                    if (nowIn && !wasIn) {
                      moveFolderToProject(fld.id, projectId);
                    } else if (!nowIn && wasIn) {
                      moveFolderToProject(fld.id, null);
                    }
                  }
                }}
                onDeleteProject={(projectId, mode) => {
                  deleteProject(projectId, mode);
                  if (activeProjectId === projectId) {
                    handleSelectProject(PROJECT_FILTER_ALL);
                  }
                }}
                onClose={() => setProjectModalState(null)}
              />
            </Suspense>
          </ErrorBoundary>
        );
      })()}

      {/* Toast post-aplicación de Patrón con Abrir Panel Ejecutivo y Revertir atómico (12s — M2) */}
      {patternToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[120] max-w-md rounded-2xl bg-[#2f2419] text-[#fffaf2] border border-[#ee7c2b]/50 shadow-2xl px-4 py-3.5 flex flex-col gap-2.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[12.5px] font-bold">
                Patrón «{patternToast.patternTitle}» aplicado
              </div>
              <div className="text-[11px] text-[#f2e1c1]/85">
                1 carpeta · {patternToast.createdHiloIds.length}{' '}
                {patternToast.createdHiloIds.length === 1 ? 'Hilo' : 'Hilos'} ·{' '}
                {patternToast.createdConnectionIds.length} conexiones en Entramado
              </div>
            </div>
            <button
              type="button"
              aria-label="Cerrar aviso"
              onClick={() => setPatternToast(null)}
              className="text-[#f2e1c1]/70 hover:text-white text-[12px] font-bold px-1"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {patternToast.executiveHiloId && (
              <button
                type="button"
                onClick={() => {
                  const target = patternToast.executiveHiloId;
                  setPatternToast(null);
                  if (target) navigate(`/hilo/${target}`);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#ee7c2b] text-white text-[11.5px] font-bold hover:opacity-90"
              >
                Abrir Panel Ejecutivo ↗
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const createdProjId = patternToast.createdProjectId;
                revertPatternApply(patternToast);
                setPatternToast(null);
                if (createdProjId && activeProjectId === createdProjId) {
                  handleSelectProject(PROJECT_FILTER_ALL);
                }
              }}
              className="px-3 py-1.5 rounded-full bg-[#fffaf2]/15 border border-[#fffaf2]/30 text-[#fffaf2] text-[11.5px] font-semibold hover:bg-[#fffaf2]/25"
            >
              Revertir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

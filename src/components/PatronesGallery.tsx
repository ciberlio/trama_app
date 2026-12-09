import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { BUILTIN_PATTERNS, PATTERN_CATEGORY_IDS } from '../data/patterns/catalog';
import type { WeaveFolder, WeaveProject, WeaveSpace } from '../data/store';
import type { TemplatePopulateMode } from '../data/templates/types';
import { getPatternCategoryLabel, t } from '../i18n/es';
import { tp } from '../i18n/projectsUiEs';
import type { EntramadoState } from '../types/lienzo';
import type {
  BuiltinPatternDefinition,
  CustomPatternDefinition,
  InstantiatedPatternPayload,
  PatternCategoryId,
} from '../types/patterns';
import { downloadTextFile, slugifyFilename } from '../utils/exporters';
import { newId } from '../utils/ids';
import {
  buildTramaPatternExportPayload,
  estimatePatternSizeKb,
  instantiateBuiltinPattern,
  instantiateCustomPattern,
  parseTramaPatternFile,
} from '../utils/patternOps';
import {
  PROJECT_FILTER_ALL,
  PROJECT_FILTER_UNASSIGNED,
  type HubProjectFilter,
} from '../utils/projectScope';

const FOLDER_COLORS = [
  '#ee7c2b',
  '#2a9d8f',
  '#3b7a9e',
  '#8a5a8b',
  '#c9a050',
  '#5d9b6f',
  '#b86f6f',
  '#726a95',
];

type PatternFilter = 'all' | PatternCategoryId | 'custom';

type PreviewTarget =
  | { kind: 'builtin'; pattern: BuiltinPatternDefinition }
  | { kind: 'custom'; pattern: CustomPatternDefinition };

export interface PatronesGalleryProps {
  activeWeaves: WeaveSpace[];
  folders: WeaveFolder[];
  projects?: WeaveProject[];
  activeProjectId?: HubProjectFilter;
  entramado: EntramadoState;
  customPatterns: CustomPatternDefinition[];
  onApplyPattern: (payload: InstantiatedPatternPayload) => void;
  onSaveCustomPattern: (pattern: CustomPatternDefinition) => void;
  onDeleteCustomPattern: (patternId: string) => void;
  onOpenSavePatternModal: (folderId?: string | null) => void;
}

export function PatronesGallery({
  activeWeaves,
  folders,
  projects = [],
  activeProjectId = PROJECT_FILTER_ALL,
  entramado,
  customPatterns,
  onApplyPattern,
  onSaveCustomPattern,
  onDeleteCustomPattern,
  onOpenSavePatternModal,
}: PatronesGalleryProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PatternFilter>('all');
  const [importNotice, setImportNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Estado del Modal de Vista Previa Estructural
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderColorInput, setFolderColorInput] = useState('#ee7c2b');
  const [populateMode, setPopulateMode] = useState<TemplatePopulateMode>('sample');
  // Ola 4 (D4.6): Destino en Proyectos al aplicar Patrón
  const [projectDestMode, setProjectDestMode] = useState<'new' | 'existing' | 'none'>('new');
  const [newProjectNameInput, setNewProjectNameInput] = useState('');
  const [targetExistingProjectId, setTargetExistingProjectId] = useState<string>('');

  const totalCount = BUILTIN_PATTERNS.length + customPatterns.length;

  const filteredBuiltin = useMemo(() => {
    if (filter === 'custom') return [];
    const q = search.trim().toLowerCase();
    return BUILTIN_PATTERNS.filter((p) => {
      if (filter !== 'all' && p.category !== filter) return false;
      if (!q) return true;
      const hay = [
        p.title,
        p.description,
        getPatternCategoryLabel(p.category),
        ...p.hilos.map((h) => h.title),
        ...p.highlights,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [search, filter]);

  const filteredCustom = useMemo(() => {
    if (filter !== 'all' && filter !== 'custom') return [];
    const q = search.trim().toLowerCase();
    return customPatterns.filter((p) => {
      if (!q) return true;
      const hay = [p.title, p.description, ...p.hilos.map((h) => h.title)]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [customPatterns, search, filter]);

  const openPreview = (target: PreviewTarget) => {
    setPreviewTarget(target);
    setFolderNameInput(target.pattern.folderDefaultName || target.pattern.title);
    setFolderColorInput(target.pattern.folderColor || '#ee7c2b');
    setPopulateMode('sample');
    const activeIsRealProject =
      activeProjectId !== PROJECT_FILTER_ALL &&
      activeProjectId !== PROJECT_FILTER_UNASSIGNED &&
      projects.some((p) => p.id === activeProjectId);
    setNewProjectNameInput(target.pattern.title);
    if (activeIsRealProject) {
      setProjectDestMode('existing');
      setTargetExistingProjectId(activeProjectId);
    } else {
      setProjectDestMode('new');
      setTargetExistingProjectId(projects[0]?.id ?? '');
    }
  };

  const handleConfirmApply = () => {
    if (!previewTarget) return;
    const basePayload =
      previewTarget.kind === 'builtin'
        ? instantiateBuiltinPattern(previewTarget.pattern, populateMode, {
            folderName: folderNameInput.trim() || previewTarget.pattern.folderDefaultName,
            folderColor: folderColorInput,
            existingWeaves: activeWeaves,
            existingFolders: folders,
            entramado,
          })
        : instantiateCustomPattern(previewTarget.pattern, {
            folderName: folderNameInput.trim() || previewTarget.pattern.folderDefaultName,
            folderColor: folderColorInput,
            existingWeaves: activeWeaves,
            existingFolders: folders,
            entramado,
          });
    const now = Date.now();
    const payload: InstantiatedPatternPayload =
      projectDestMode === 'new'
        ? {
            ...basePayload,
            createProject: {
              id: newId('prj'),
              name: newProjectNameInput.trim() || previewTarget.pattern.title,
              color: folderColorInput,
              createdAt: now,
              updatedAt: now,
            },
          }
        : projectDestMode === 'existing' && targetExistingProjectId
          ? {
              ...basePayload,
              targetProjectId: targetExistingProjectId,
            }
          : {
              ...basePayload,
              targetProjectId: null,
            };
    setPreviewTarget(null);
    onApplyPattern(payload);
  };

  const handleExportCustom = (pattern: CustomPatternDefinition) => {
    const payload = buildTramaPatternExportPayload(pattern);
    downloadTextFile(
      `trama-patron-${slugifyFilename(pattern.title, 'patron')}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleImportFile = async (file: File) => {
    setImportNotice(null);
    try {
      const text = await file.text();
      const res = parseTramaPatternFile(text);
      if (!res.ok) {
        setImportNotice({ kind: 'err', text: res.message });
        return;
      }
      onSaveCustomPattern(res.pattern);
      setImportNotice({
        kind: res.hasLocalMediaWarning ? 'warn' : 'ok',
        text: res.hasLocalMediaWarning
          ? `Patrón «${res.pattern.title}» importado (${res.pattern.hilos.length} Hilos). Nota: contenía referencias multimedia locales que pueden no estar disponibles en este navegador.`
          : `Patrón «${res.pattern.title}» importado a Mis Patrones (${res.pattern.hilos.length} Hilos).`,
      });
    } catch {
      setImportNotice({
        kind: 'err',
        text: 'No se pudo leer el archivo seleccionado.',
      });
    }
  };

  const previewModalNode =
    previewTarget &&
    (() => {
      const pat = previewTarget.pattern;
      const hiloCount = pat.hilos.length;
      const connCount = pat.connections.length;
      const portalCount = pat.portals.length;
      const liveWidgetCount =
        previewTarget.kind === 'builtin'
          ? 4
          : previewTarget.pattern.hilos.reduce(
              (sum, h) =>
                sum +
                h.lienzo.objects.filter(
                  (o) =>
                    o.type === 'hilo-view' ||
                    (o.type === 'chart' && o.chartBinding && o.chartBinding.mode !== 'manual')
                ).length,
              0
            );

      return (
        <div
          className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewTarget(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#e2cfb0] flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: folderColorInput }}
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                    {previewTarget.kind === 'builtin'
                      ? getPatternCategoryLabel(previewTarget.pattern.category)
                      : 'Patrón propio'}
                  </span>
                </div>
                <h3 className="text-[17px] font-bold text-[#2f2419] leading-snug">{pat.title}</h3>
                <p className="text-[12px] text-[#5e4d3c]">{pat.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                aria-label="Cerrar"
                className="w-8 h-8 rounded-full hover:bg-[#f4e8d0] flex items-center justify-center text-[#5e4d3c] shrink-0"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              {/* Resumen cuantitativo estructural */}
              <div className="rounded-xl bg-[#2a9d8f]/10 border border-[#2a9d8f]/35 p-3.5 text-[12.5px] text-[#1c5e56] font-medium">
                Se crearán <strong>1 carpeta</strong>, <strong>{hiloCount} Hilos</strong>,{' '}
                <strong>{connCount} conexiones</strong> en Entramado,{' '}
                <strong>{portalCount} {portalCount === 1 ? 'portal' : 'portales'}</strong> y{' '}
                <strong>{liveWidgetCount} paneles/gráficos vivos</strong> en una zona libre del
                Entramado.
              </div>

              {/* Configuración: nombre de carpeta, color y modo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-[#68594e]">
                    Nombre de la nueva Carpeta
                  </label>
                  <input
                    type="text"
                    value={folderNameInput}
                    onChange={(e) => setFolderNameInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] font-medium text-[#2f2419] outline-none focus:border-[#ee7c2b]"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[#68594e]">Color de la Carpeta</div>
                  <div className="flex items-center gap-1.5 h-9">
                    {FOLDER_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setFolderColorInput(col)}
                        style={{ backgroundColor: col }}
                        aria-label={`Color ${col}`}
                        className={`w-6 h-6 rounded-full transition-transform ${
                          folderColorInput === col
                            ? 'ring-2 ring-offset-2 ring-[#2f2419] scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Ola 4 (D4.6): Destino en Proyectos */}
              <div className="space-y-2 rounded-xl bg-white/80 border border-[#e2cfb0] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                  {tp('proj.pattern.destTitle')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setProjectDestMode('new')}
                    className={`px-2.5 py-2 rounded-xl border text-[11.5px] font-semibold text-left transition-colors ${
                      projectDestMode === 'new'
                        ? 'bg-[#ee7c2b]/12 border-[#ee7c2b] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#5e4d3c]'
                    }`}
                  >
                    {tp('proj.pattern.modeNew')}
                  </button>
                  <button
                    type="button"
                    disabled={projects.length === 0}
                    onClick={() => {
                      setProjectDestMode('existing');
                      if (!targetExistingProjectId && projects[0]) {
                        setTargetExistingProjectId(projects[0].id);
                      }
                    }}
                    className={`px-2.5 py-2 rounded-xl border text-[11.5px] font-semibold text-left transition-colors disabled:opacity-45 ${
                      projectDestMode === 'existing'
                        ? 'bg-[#ee7c2b]/12 border-[#ee7c2b] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#5e4d3c]'
                    }`}
                  >
                    {tp('proj.pattern.modeExisting')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectDestMode('none')}
                    className={`px-2.5 py-2 rounded-xl border text-[11.5px] font-semibold text-left transition-colors ${
                      projectDestMode === 'none'
                        ? 'bg-[#ee7c2b]/12 border-[#ee7c2b] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#5e4d3c]'
                    }`}
                  >
                    {tp('proj.pattern.modeNone')}
                  </button>
                </div>

                {projectDestMode === 'new' && (
                  <input
                    type="text"
                    value={newProjectNameInput}
                    onChange={(e) => setNewProjectNameInput(e.target.value)}
                    placeholder={tp('proj.pattern.newNamePlaceholder')}
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
                  />
                )}

                {projectDestMode === 'existing' && (
                  projects.length > 0 ? (
                    <select
                      value={targetExistingProjectId}
                      onChange={(e) => setTargetExistingProjectId(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[11px] italic text-[#7a6855]">
                      {tp('proj.pattern.noProjects')}
                    </p>
                  )
                )}
              </div>

              {previewTarget.kind === 'builtin' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                    Contenido inicial de los Hilos
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPopulateMode('sample')}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        populateMode === 'sample'
                          ? 'bg-[#ee7c2b]/10 border-[#ee7c2b] text-[#2f2419]'
                          : 'bg-white border-[#e2cfb0] text-[#5e4d3c]'
                      }`}
                    >
                      <div className="text-[12px] font-bold">Con ejemplo realista</div>
                      <div className="text-[11px] text-[#7a6855]">
                        Tarjetas, propiedades y gráficos poblados listos para explorar o adaptar.
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPopulateMode('skeleton')}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        populateMode === 'skeleton'
                          ? 'bg-[#ee7c2b]/10 border-[#ee7c2b] text-[#2f2419]'
                          : 'bg-white border-[#e2cfb0] text-[#5e4d3c]'
                      }`}
                    >
                      <div className="text-[12px] font-bold">Solo estructura mínima</div>
                      <div className="text-[11px] text-[#7a6855]">
                        Etiquetas, columnas y Lienzos armados con 1–2 tarjetas guía por Hilo.
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Desglose visual de Hilos */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                  Hilos incluidos en este Patrón ({hiloCount})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pat.hilos.map((h) => (
                    <div
                      key={h.slotKey}
                      className={`rounded-xl p-2.5 border ${
                        h.isExecutivePanel
                          ? 'bg-[#2a9d8f]/10 border-[#2a9d8f]/45'
                          : 'bg-white border-[#e2cfb0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-[#2f2419] truncate">
                          {h.title}
                        </span>
                        {h.isExecutivePanel && (
                          <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2a9d8f] text-white">
                            {t('patterns.executiveBadge')}
                          </span>
                        )}
                      </div>
                      {h.description && (
                        <p className="text-[11px] text-[#7a6855] mt-1 line-clamp-2">
                          {h.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-[11px] text-[#7a6855] flex items-center gap-1.5">
                <Icon name="check_circle" className="w-3.5 h-3.5 text-[#2a9d8f] shrink-0" />
                <span>{t('patterns.additiveNotice')}</span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-[#e2cfb0] bg-[#f4e8d0]/40 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="px-4 py-2 rounded-full bg-white border border-[#e2cfb0] text-[#463f39] text-[12px] font-semibold hover:bg-[#f4e8d0]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmApply}
                className="px-5 py-2 rounded-full bg-[#ee7c2b] text-white text-[12.5px] font-bold hover:opacity-90 shadow-sm"
              >
                {t('patterns.applyNow')}
              </button>
            </div>
          </div>
        </div>
      );
    })();

  return (
    <div className="space-y-4">
      {/* Barra superior de acciones y filtros */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Icon
              name="search"
              className="w-4 h-4 text-[#7a6855] absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('patterns.searchPlaceholder', { count: totalCount })}
              className="w-full h-9 pl-9 pr-3 rounded-full bg-white border border-[#e2cfb0] text-[12px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleImportFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="px-3.5 py-1.5 rounded-full bg-white border border-[#e2cfb0] text-[#463f39] text-[12px] font-semibold hover:border-[#ee7c2b] inline-flex items-center gap-1.5"
            >
              <Icon name="folder_open" className="w-3.5 h-3.5 text-[#3b7a9e]" />
              <span>{t('patterns.importBtn')}</span>
            </button>
            <button
              type="button"
              disabled={activeWeaves.length === 0}
              onClick={() => onOpenSavePatternModal(null)}
              className="px-3.5 py-1.5 rounded-full bg-[#ee7c2b] text-white text-[12px] font-semibold hover:opacity-90 disabled:opacity-45 inline-flex items-center gap-1.5 shadow-sm"
            >
              <Icon name="add" className="w-3.5 h-3.5" />
              <span>{t('patterns.saveCustomBtn')}</span>
            </button>
          </div>
        </div>

        {/* Píldoras de categoría */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filter === 'all'
                ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white'
                : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/60'
            }`}
          >
            {t('patterns.allCategories')} ({totalCount})
          </button>
          {PATTERN_CATEGORY_IDS.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                filter === cat
                  ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white'
                  : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/60'
              }`}
            >
              {getPatternCategoryLabel(cat)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFilter('custom')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filter === 'custom'
                ? 'bg-[#2a9d8f] border-[#2a9d8f] text-white'
                : 'bg-white border-[#2a9d8f]/40 text-[#1f7a6f] hover:border-[#2a9d8f]'
            }`}
          >
            {t('patterns.myPatterns', { count: customPatterns.length })}
          </button>
        </div>

        {importNotice && (
          <div
            className={`rounded-xl px-3.5 py-2 text-[12px] font-medium border flex items-center justify-between gap-2 ${
              importNotice.kind === 'ok'
                ? 'bg-[#2a9d8f]/12 border-[#2a9d8f]/40 text-[#1d6e64]'
                : importNotice.kind === 'warn'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-red-50 border-red-300 text-red-800'
            }`}
          >
            <span>{importNotice.text}</span>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="text-[11px] font-bold opacity-75 hover:opacity-100"
            >
              Cerrar
            </button>
          </div>
        )}
      </div>

      {/* Sección 1: Patrones Curados */}
      {filteredBuiltin.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-[12px] font-extrabold uppercase tracking-wider text-[#7a6855]">
            {t('patterns.sectionBuiltin', { count: filteredBuiltin.length })}
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredBuiltin.map((pat) => (
              <article
                key={pat.id}
                className="rounded-2xl bg-white/95 border border-[#e2cfb0] p-4 flex flex-col justify-between gap-3 hover:border-[#ee7c2b]/70 hover:shadow-md transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-[#7a6855]">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: pat.folderColor }}
                      />
                      {getPatternCategoryLabel(pat.category)}
                    </span>
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#2a9d8f]/12 text-[#1f7a6f]">
                      {pat.hilos.length} Hilos · {pat.connections.length} conex.
                    </span>
                  </div>

                  <h5 className="text-[14.5px] font-bold text-[#2f2419] leading-snug">
                    {pat.title}
                  </h5>
                  <p className="text-[12px] text-[#5e4d3c] leading-relaxed">
                    {pat.description}
                  </p>

                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {pat.hilos.map((h) => (
                      <span
                        key={h.slotKey}
                        className={`text-[10.5px] px-2 py-0.5 rounded-full border ${
                          h.isExecutivePanel
                            ? 'bg-[#2a9d8f]/12 border-[#2a9d8f]/40 text-[#1d6e64] font-semibold'
                            : 'bg-[#f4e8d0]/60 border-[#e2cfb0] text-[#5e4d3c]'
                        }`}
                      >
                        {h.title}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#e2cfb0]/60 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#7a6855]">
                    + Portal vivo en Entramado
                  </span>
                  <button
                    type="button"
                    onClick={() => openPreview({ kind: 'builtin', pattern: pat })}
                    className="px-3.5 py-1.5 rounded-full bg-[#ee7c2b] text-white text-[11.5px] font-bold hover:opacity-90"
                  >
                    {t('patterns.previewAndApply')}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Sección 2: Mis Patrones propios */}
      {(filter === 'all' || filter === 'custom') && (
        <div className="space-y-2.5 pt-1">
          <h4 className="text-[12px] font-extrabold uppercase tracking-wider text-[#1f7a6f]">
            {t('patterns.sectionCustom', { count: filteredCustom.length })}
          </h4>

          {filteredCustom.length === 0 ? (
            <div className="rounded-2xl bg-[#fffaf2] border border-dashed border-[#d9c2a0] p-6 text-center space-y-2">
              <p className="text-[12.5px] text-[#7a6855] max-w-lg mx-auto">
                {search.trim() ? t('patterns.emptySearch') : t('patterns.emptyCustom')}
              </p>
              {!search.trim() && activeWeaves.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenSavePatternModal(null)}
                  className="px-4 py-1.5 rounded-full bg-[#2a9d8f] text-white text-[12px] font-semibold hover:opacity-90"
                >
                  {t('patterns.saveCustomBtn')}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredCustom.map((pat) => {
                const sizeKb = estimatePatternSizeKb(pat);
                const confirming = confirmDeleteId === pat.id;
                return (
                  <article
                    key={pat.id}
                    className="rounded-2xl bg-white/95 border border-[#2a9d8f]/40 p-4 flex flex-col justify-between gap-3 hover:shadow-md transition-all"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-[#1f7a6f]">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: pat.folderColor }}
                          />
                          {pat.captureMode === 'structure-only' ? 'Estructura limpia' : 'Con contenido'}
                        </span>
                        <span className="text-[10.5px] font-semibold text-[#7a6855]">
                          {pat.hilos.length} {pat.hilos.length === 1 ? 'Hilo' : 'Hilos'} · ~{sizeKb} KB
                        </span>
                      </div>
                      <h5 className="text-[14.5px] font-bold text-[#2f2419] leading-snug">
                        {pat.title}
                      </h5>
                      {pat.description && (
                        <p className="text-[12px] text-[#5e4d3c]">{pat.description}</p>
                      )}
                      <div className="flex flex-wrap gap-1">
                        {pat.hilos.map((h) => (
                          <span
                            key={h.slotKey}
                            className="text-[10.5px] px-2 py-0.5 rounded-full bg-[#f4e8d0]/60 border border-[#e2cfb0] text-[#5e4d3c]"
                          >
                            {h.title}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#e2cfb0]/60 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleExportCustom(pat)}
                          className="px-2.5 py-1 rounded-full bg-[#f4e8d0] text-[#463f39] text-[11px] font-semibold hover:bg-[#e8d5b3]"
                        >
                          {t('patterns.exportJson')}
                        </button>
                        {confirming ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteCustomPattern(pat.id);
                            }}
                            className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold"
                          >
                            {t('patterns.confirmDelete')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(pat.id)}
                            className="px-2.5 py-1 rounded-full bg-white border border-[#e2cfb0] text-red-700 text-[11px] font-semibold hover:bg-red-50"
                          >
                            {t('patterns.delete')}
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openPreview({ kind: 'custom', pattern: pat })}
                        className="px-3.5 py-1.5 rounded-full bg-[#ee7c2b] text-white text-[11.5px] font-bold hover:opacity-90"
                      >
                        {t('patterns.previewAndApply')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {filteredBuiltin.length === 0 && filteredCustom.length === 0 && filter !== 'custom' && (
        <div className="rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] p-8 text-center text-[13px] text-[#7a6855]">
          {t('patterns.emptySearch')}
        </div>
      )}

      {previewModalNode && typeof document !== 'undefined'
        ? createPortal(previewModalNode, document.body)
        : previewModalNode}
    </div>
  );
}

export default PatronesGallery;

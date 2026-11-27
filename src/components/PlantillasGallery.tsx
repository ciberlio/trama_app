import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import {
  INCLUDE_FILTERS,
  TEMPLATE_GROUPS,
  TEMPLATES,
  type TemplateBuildResult,
  type TemplateCategoryId,
  type TemplateGroupId,
  type TemplateIncludeId,
  type TemplateItem,
} from '../data/templates';
import type { CardLabelDef, HiloViewMode, WeaveFolder, WeaveSpace } from '../data/store';
import {
  getLienzoTypeLabel,
  getTemplateCategoryLabel,
  getTemplateIncludeLabel,
  t,
} from '../i18n/es';
import type { HiloLienzoState, LienzoCommand } from '../types/lienzo';
import {
  buildStandaloneTemplateInsert,
  computeInsertCenterForExistingLienzo,
  convertTemplateToHilo,
  detectConvertibleBlocks,
  type ConvertibleBlockInfo,
} from '../utils/templateToHilo';

export interface HubPlantillasProps {
  mode: 'hub';
  activeWeaves: WeaveSpace[];
  folders: WeaveFolder[];
  existingCardLabels: CardLabelDef[];
  onCreateHiloFromTemplate: (payload: {
    title: string;
    description: string;
    folderId: string | null;
    nodes: WeaveSpace['nodes'];
    lienzo: HiloLienzoState;
    addedCardLabels: CardLabelDef[];
    lastMode: HiloViewMode;
  }) => void;
  onInsertIntoExistingHilo: (hiloId: string, command: LienzoCommand) => void;
  onCreateBlankHilo?: () => void;
}

export interface LienzoModalPlantillasProps {
  mode: 'lienzo-modal';
  viewportCenter: { x: number; y: number };
  onInsertStandalone: (built: TemplateBuildResult, templateTitle: string) => void;
  onClose: () => void;
}

export type PlantillasGalleryProps = HubPlantillasProps | LienzoModalPlantillasProps;

export function PlantillasGallery(props: PlantillasGalleryProps) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | TemplateGroupId>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TemplateCategoryId>('all');
  const [includeFilter, setIncludeFilter] = useState<'all' | TemplateIncludeId>('all');

  // Diálogo P6 (solo modo Hub)
  const [p6Template, setP6Template] = useState<TemplateItem | null>(null);
  const [p6Blocks, setP6Blocks] = useState<ConvertibleBlockInfo[]>([]);
  const [p6SelectedIds, setP6SelectedIds] = useState<Set<string>>(new Set());
  const [p6Title, setP6Title] = useState('');
  const [p6FolderId, setP6FolderId] = useState<string>('');

  // Diálogo "Insertar en Hilo existente" (solo modo Hub)
  const [pickHiloTemplate, setPickHiloTemplate] = useState<TemplateItem | null>(null);
  const [selectedTargetHiloId, setSelectedTargetHiloId] = useState<string>('');

  const visibleCategories = useMemo(() => {
    if (groupFilter === 'all') return TEMPLATE_GROUPS.flatMap((g) => g.categories);
    return TEMPLATE_GROUPS.find((g) => g.group === groupFilter)?.categories ?? [];
  }, [groupFilter]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEMPLATES.filter((tpl) => {
      if (groupFilter !== 'all' && tpl.group !== groupFilter) return false;
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) return false;
      if (includeFilter !== 'all' && !tpl.includes.includes(includeFilter)) return false;
      if (q) {
        const catLabel = getTemplateCategoryLabel(tpl.category).toLowerCase();
        const hay = `${tpl.title} ${tpl.description} ${catLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [search, groupFilter, categoryFilter, includeFilter]);

  const hasActiveFilters =
    search.trim() !== '' ||
    groupFilter !== 'all' ||
    categoryFilter !== 'all' ||
    includeFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setGroupFilter('all');
    setCategoryFilter('all');
    setIncludeFilter('all');
  };

  const handleHubCreateClick = (tpl: TemplateItem) => {
    if (props.mode !== 'hub') return;
    const built = tpl.buildObjects();
    const convertible = detectConvertibleBlocks(built.objects);

    if (convertible.length === 0) {
      const converted = convertTemplateToHilo(tpl, {
        selectedBlockIds: new Set(),
        existingCardLabels: props.existingCardLabels,
      });
      props.onCreateHiloFromTemplate({
        title: tpl.title,
        description: tpl.description,
        folderId: props.folders[0]?.id ?? null,
        nodes: converted.nodes,
        lienzo: converted.lienzo,
        addedCardLabels: converted.addedCardLabels,
        lastMode: 'lienzo',
      });
      return;
    }

    setP6Template(tpl);
    setP6Blocks(convertible);
    setP6SelectedIds(new Set(convertible.filter((b) => b.defaultSelected).map((b) => b.objectId)));
    setP6Title(tpl.title);
    setP6FolderId(props.folders[0]?.id ?? '');
  };

  const handleConfirmP6 = (onlyLienzo: boolean) => {
    if (props.mode !== 'hub' || !p6Template) return;
    const selectedSet = onlyLienzo ? new Set<string>() : p6SelectedIds;
    const converted = convertTemplateToHilo(p6Template, {
      selectedBlockIds: selectedSet,
      existingCardLabels: props.existingCardLabels,
    });
    props.onCreateHiloFromTemplate({
      title: p6Title.trim() || p6Template.title,
      description: p6Template.description,
      folderId: p6FolderId || null,
      nodes: converted.nodes,
      lienzo: converted.lienzo,
      addedCardLabels: converted.addedCardLabels,
      lastMode: 'lienzo',
    });
    setP6Template(null);
  };

  const handleOpenPickHilo = (tpl: TemplateItem) => {
    if (props.mode !== 'hub') return;
    setPickHiloTemplate(tpl);
    setSelectedTargetHiloId(props.activeWeaves[0]?.id ?? '');
  };

  const handleConfirmInsertIntoExisting = () => {
    if (props.mode !== 'hub' || !pickHiloTemplate || !selectedTargetHiloId) return;
    const target = props.activeWeaves.find((w) => w.id === selectedTargetHiloId);
    if (!target) return;
    const anchor = computeInsertCenterForExistingLienzo(target.lienzo?.objects ?? []);
    const standalone = buildStandaloneTemplateInsert(pickHiloTemplate, anchor);
    const cmd: LienzoCommand = {
      type: 'batch',
      commands: [
        { type: 'addObjects', objects: standalone.objects },
        ...standalone.connectors.map((connector) => ({
          type: 'addConnector' as const,
          connector,
        })),
      ],
    };
    props.onInsertIntoExistingHilo(target.id, cmd);
    setPickHiloTemplate(null);
  };

  const handleLienzoInsertClick = (tpl: TemplateItem) => {
    if (props.mode !== 'lienzo-modal') return;
    const standalone = buildStandaloneTemplateInsert(tpl, props.viewportCenter);
    props.onInsertStandalone(standalone, tpl.title);
  };

  const isModal = props.mode === 'lienzo-modal';

  const body = (
    <div className={isModal ? 'flex flex-col h-full min-h-0' : 'space-y-5'}>
      {/* Header */}
      <div
        className={`flex flex-wrap items-start justify-between gap-3 ${
          isModal ? 'px-5 py-4 border-b border-[#e2cfb0] shrink-0' : ''
        }`}
      >
        <div>
          {!isModal && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-bold uppercase tracking-wider mb-2">
              <Icon name="auto_awesome_mosaic" className="w-3.5 h-3.5" />
              <span>{t('hub.plantillas.badge')}</span>
            </span>
          )}
          <h2 className={isModal ? 'text-lg font-bold text-[#2f2419]' : 'text-2xl font-bold text-foreground'}>
            {isModal ? t('templates.modalTitle') : t('hub.plantillas.title')}
          </h2>
          <p className="text-[12px] text-[#7a6855] mt-0.5 max-w-2xl">
            {isModal ? t('templates.modalSubtitle') : t('hub.plantillas.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isModal && props.onCreateBlankHilo && (
            <button
              type="button"
              onClick={props.onCreateBlankHilo}
              className="px-4 py-2 rounded-full bg-primary text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-90"
            >
              <Icon name="add" className="w-4 h-4" />
              <span>{t('hub.plantillas.createBlank')}</span>
            </button>
          )}
          {isModal && (
            <button
              type="button"
              onClick={props.onClose}
              aria-label={t('common.close')}
              className="w-8 h-8 rounded-full bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] flex items-center justify-center"
            >
              <Icon name="close" className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filters bar */}
      <div className={`space-y-3 ${isModal ? 'px-5 py-3 border-b border-[#e2cfb0]/70 shrink-0 bg-[#fffaf2]' : ''}`}>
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
              placeholder={t('templates.searchPlaceholder', { count: TEMPLATES.length })}
              className="w-full h-9 pl-9 pr-3 rounded-full bg-white border border-[#e2cfb0] text-[12px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
            />
          </div>

          <div className="flex items-center p-0.5 rounded-full bg-[#f4e8d0] border border-[#e2cfb0]">
            {(
              [
                ['all', t('templates.allGroups')],
                ['standard', t('templates.group.standard')],
                ['specialty', t('templates.group.specialty')],
              ] as const
            ).map(([gId, gLabel]) => (
              <button
                key={gId}
                type="button"
                onClick={() => {
                  setGroupFilter(gId);
                  setCategoryFilter('all');
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  groupFilter === gId
                    ? 'bg-white text-[#2f2419] shadow-sm'
                    : 'text-[#7a6855] hover:text-[#2f2419]'
                }`}
              >
                {gLabel}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-semibold text-[#7a6855] ml-auto">
            {t('templates.showingCount', {
              shown: filteredTemplates.length,
              total: TEMPLATES.length,
            })}
          </span>
        </div>

        {/* Category pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              categoryFilter === 'all'
                ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white'
                : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/60'
            }`}
          >
            {t('templates.allCategories')}
          </button>
          {visibleCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white'
                  : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/60'
              }`}
            >
              {getTemplateCategoryLabel(cat)}
            </button>
          ))}
        </div>

        {/* Include element filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a6855] mr-1">
            {t('templates.includesLabel')}:
          </span>
          {INCLUDE_FILTERS.map((inc) => (
            <button
              key={inc}
              type="button"
              onClick={() => setIncludeFilter((cur) => (cur === inc ? 'all' : inc))}
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                includeFilter === inc
                  ? 'bg-[#2a9d8f]/15 border-[#2a9d8f] text-[#1d786d]'
                  : 'bg-[#fffaf2] border-[#e2cfb0] text-[#7a6855] hover:text-[#2f2419]'
              }`}
            >
              {getTemplateIncludeLabel(inc)}
            </button>
          ))}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-2 text-[11px] font-semibold text-[#ee7c2b] hover:underline"
            >
              {t('templates.clearFilters')}
            </button>
          )}
        </div>
      </div>

      {/* Grid of templates */}
      <div className={isModal ? 'flex-1 min-h-0 overflow-y-auto p-5' : ''}>
        {filteredTemplates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#e2cfb0] p-10 text-center space-y-2 bg-[#fffaf2]/60">
            <p className="text-[14px] font-semibold text-[#2f2419]">{t('templates.empty')}</p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-1.5 rounded-full bg-[#ee7c2b] text-white text-[12px] font-semibold"
            >
              {t('templates.clearFilters')}
            </button>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              isModal ? 'lg:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-4'
            } gap-3.5`}
          >
            {filteredTemplates.map((tpl) => {
              const hasOperational = tpl.includes.some(
                (i) => i === 'kanban' || i === 'gantt' || i === 'hub' || i === 'table'
              );
              return (
                <div
                  key={tpl.id}
                  className="rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] p-4 flex flex-col justify-between gap-3 hover:border-[#ee7c2b]/70 hover:shadow-md transition-all"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full truncate ${
                          tpl.group === 'specialty'
                            ? 'bg-[#3b7a9e]/12 text-[#2c6180]'
                            : 'bg-[#ee7c2b]/12 text-[#c45b12]'
                        }`}
                      >
                        {getTemplateCategoryLabel(tpl.category)}
                      </span>
                      {hasOperational && !isModal && (
                        <span
                          title="Incluye bloques convertibles a Tarjetas vivas"
                          className="w-2 h-2 rounded-full bg-[#2a9d8f] shrink-0"
                        />
                      )}
                    </div>
                    <h3 className="font-bold text-[14px] text-[#2f2419] leading-snug">
                      {tpl.title}
                    </h3>
                    <p className="text-[12px] text-[#7a6855] line-clamp-2 leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[#e2cfb0]/60">
                    <div className="flex flex-wrap gap-1">
                      {tpl.includes.slice(0, 4).map((inc) => (
                        <span
                          key={inc}
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#f4e8d0] text-[#5e4d3c]"
                        >
                          {getTemplateIncludeLabel(inc)}
                        </span>
                      ))}
                    </div>

                    {isModal ? (
                      <button
                        type="button"
                        onClick={() => handleLienzoInsertClick(tpl)}
                        className="w-full py-1.5 px-3 rounded-xl bg-[#2a9d8f] hover:bg-[#23867a] text-white text-[12px] font-semibold transition-colors"
                      >
                        {t('templates.insertHere')}
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleHubCreateClick(tpl)}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[11px] font-semibold transition-opacity"
                        >
                          {t('templates.createHilo')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPickHilo(tpl)}
                          disabled={props.activeWeaves.length === 0}
                          className="py-1.5 px-2.5 rounded-xl bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] text-[11px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                        >
                          {t('templates.insertInHilo')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Diálogo compacto P6 (portalizado a document.body para centrarse siempre en el viewport visible) */}
      {!isModal && p6Template && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setP6Template(null)}
        >
          <div
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-bold text-[#2f2419]">{t('templates.p6.title')}</h3>
                <p className="text-[12px] text-[#7a6855] mt-1">{t('templates.p6.subtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => setP6Template(null)}
                aria-label={t('common.close')}
                className="w-7 h-7 rounded-full hover:bg-[#f4e8d0] flex items-center justify-center text-[#5e4d3c]"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#7a6855]">
                  {t('templates.p6.hiloTitleLabel')}
                </label>
                <input
                  type="text"
                  value={p6Title}
                  onChange={(e) => setP6Title(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[13px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#7a6855]">
                  {t('templates.p6.folderLabel')}
                </label>
                <select
                  value={p6FolderId}
                  onChange={(e) => setP6FolderId(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[13px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
                >
                  <option value="">{t('space.unfiled')}</option>
                  {props.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {p6Blocks.map((blk) => {
                const checked = p6SelectedIds.has(blk.objectId);
                return (
                  <label
                    key={blk.objectId}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#2a9d8f]/10 border-[#2a9d8f]/60'
                        : 'bg-white border-[#e2cfb0] hover:border-[#ee7c2b]/50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setP6SelectedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(blk.objectId)) next.delete(blk.objectId);
                            else next.add(blk.objectId);
                            return next;
                          })
                        }
                        className="accent-[#2a9d8f] w-4 h-4 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-[#2f2419] truncate">
                          {blk.title}
                        </span>
                        <span className="text-[11px] text-[#7a6855]">
                          {getLienzoTypeLabel(blk.type)}
                        </span>
                      </span>
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#f4e8d0] text-[#5e4d3c] shrink-0">
                      {t('templates.p6.cardsPreview', { count: blk.estimatedCards })}
                    </span>
                  </label>
                );
              })}
            </div>

            <p className="text-[11px] text-[#7a6855] bg-[#f4e8d0]/70 rounded-xl px-3 py-2">
              {t('templates.p6.allLiveNote')}
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleConfirmP6(true)}
                className="px-3.5 py-2 rounded-xl bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] text-[12px] font-semibold"
              >
                {t('templates.p6.onlyLienzo')}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmP6(false)}
                className="px-4 py-2 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[12px] font-semibold"
              >
                {t('templates.p6.confirm')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal "Insertar en Hilo existente" (portalizado a document.body para centrarse en el viewport) */}
      {!isModal && pickHiloTemplate && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPickHiloTemplate(null)}
        >
          <div
            className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-bold text-[#2f2419]">
                  {t('templates.pickHilo.title')}
                </h3>
                <p className="text-[12px] text-[#7a6855] mt-1">
                  {pickHiloTemplate.title} — {t('templates.pickHilo.subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickHiloTemplate(null)}
                aria-label={t('common.close')}
                className="w-7 h-7 rounded-full hover:bg-[#f4e8d0] flex items-center justify-center text-[#5e4d3c]"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>

            {props.activeWeaves.length === 0 ? (
              <p className="text-[12px] text-[#7a6855] italic">{t('templates.pickHilo.empty')}</p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {props.activeWeaves.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedTargetHiloId(w.id)}
                    className={`w-full px-3 py-2 rounded-xl border text-left transition-colors ${
                      selectedTargetHiloId === w.id
                        ? 'bg-[#2a9d8f]/12 border-[#2a9d8f] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#2f2419] hover:border-[#ee7c2b]/60'
                    }`}
                  >
                    <div className="text-[13px] font-semibold truncate">{w.title}</div>
                    <div className="text-[11px] text-[#7a6855]">
                      {w.nodes.length} tarjetas · {w.lienzo?.objects.length ?? 0} objetos en Lienzo
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPickHiloTemplate(null)}
                className="px-3.5 py-2 rounded-xl bg-[#f4e8d0] text-[#2f2419] text-[12px] font-semibold"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={!selectedTargetHiloId}
                onClick={handleConfirmInsertIntoExisting}
                className="px-4 py-2 rounded-xl bg-[#2a9d8f] hover:bg-[#23867a] text-white text-[12px] font-semibold disabled:opacity-45"
              >
                {t('templates.pickHilo.confirm')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );

  if (isModal) {
    const modalContent = (
      <div
        className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onClick={props.onClose}
      >
        <div
          className="w-full max-w-5xl h-[82vh] rounded-2xl bg-[#f7efe2] border border-[#e2cfb0] shadow-2xl overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {body}
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
  }

  return <section className="rounded-2xl hub-glass p-5 md:p-6">{body}</section>;
}

export default PlantillasGallery;

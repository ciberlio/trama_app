import { Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ErrorBoundary } from './ErrorBoundary';
import { Icon } from './Icon';
import {
  PRINCIPAL_PILLARS,
  PRINCIPAL_TEMPLATES,
  SECONDARY_CATEGORIES,
  SECONDARY_TEMPLATES,
  TEMPLATES,
  type TemplateBuildResult,
  type TemplateCategoryId,
  type TemplateDefinition,
  type TemplatePopulateMode,
  type TemplateTier,
} from '../data/templates';
import type {
  CardLabelDef,
  HiloViewMode,
  ViewLens,
  WeaveEdge,
  WeaveFolder,
  WeaveProject,
  WeaveSpace,
} from '../data/store';
import type { HubProjectFilter } from '../utils/projectScope';
import type { HybridTemplateInsertPayload } from '../data/workspaceOps';
import {
  getLienzoTypeLabel,
  getTemplateCategoryLabel,
  getTemplateIncludeLabel,
  getViewLabel,
  t,
} from '../i18n/es';
import type { EntramadoState, HiloLienzoState, LienzoCommand } from '../types/lienzo';
import type { CustomPatternDefinition, InstantiatedPatternPayload } from '../types/patterns';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import {
  buildStandaloneTemplateInsert,
  computeInsertCenterForExistingLienzo,
  convertTemplateToHilo,
  detectConvertibleBlocks,
  instantiatePrincipalTemplate,
  type ConvertibleBlockInfo,
} from '../utils/templateToHilo';

const LazyPatronesGallery = lazyWithRetry(() => import('./PatronesGallery'));
const BUILTIN_PATTERNS_COUNT = 6;

export interface CreateHiloFromTemplatePayload {
  title: string;
  description: string;
  folderId: string | null;
  nodes: WeaveSpace['nodes'];
  edges?: WeaveEdge[];
  lienzo: HiloLienzoState;
  /** Etiquetas globales agregadas (solo fallback P6 para Secundarias). */
  addedCardLabels: CardLabelDef[];
  /** Etiquetas aisladas propias del Hilo nuevo (Plantillas Principales Híbridas, C1). */
  hiloCardLabels?: CardLabelDef[];
  lastMode: HiloViewMode;
  lastView?: ViewLens;
}

export interface HubPlantillasProps {
  mode: 'hub';
  activeWeaves: WeaveSpace[];
  folders: WeaveFolder[];
  projects?: WeaveProject[];
  activeProjectId?: HubProjectFilter;
  existingCardLabels: CardLabelDef[];
  entramado?: EntramadoState;
  customPatterns?: CustomPatternDefinition[];
  initialSection?: 'plantillas' | 'patrones';
  sectionNonce?: number;
  onCreateHiloFromTemplate: (payload: CreateHiloFromTemplatePayload) => void;
  onInsertIntoExistingHilo: (hiloId: string, command: LienzoCommand) => void;
  onInsertHybridIntoHilo: (
    hiloId: string,
    payload: HybridTemplateInsertPayload,
    templateTitle: string
  ) => void;
  onApplyPattern?: (payload: InstantiatedPatternPayload) => void;
  onSaveCustomPattern?: (pattern: CustomPatternDefinition) => void;
  onDeleteCustomPattern?: (patternId: string) => void;
  onOpenSavePatternModal?: (folderId?: string | null) => void;
  onCreateBlankHilo?: () => void;
}

export interface LienzoModalPlantillasProps {
  mode: 'lienzo-modal';
  viewportCenter: { x: number; y: number };
  onInsertStandalone: (built: TemplateBuildResult, templateTitle: string) => void;
  onInsertHybridIntoHilo?: (
    payload: HybridTemplateInsertPayload,
    templateTitle: string
  ) => void;
  onClose: () => void;
}

export type PlantillasGalleryProps = HubPlantillasProps | LienzoModalPlantillasProps;

type PrincipalActionTarget = 'new-hilo' | 'existing-hilo';
type OptionBMode = 'visual-only' | 'hybrid';

export function PlantillasGallery(props: PlantillasGalleryProps) {
  const [activeSection, setActiveSection] = useState<'plantillas' | 'patrones'>(
    props.mode === 'hub' && props.initialSection === 'patrones' ? 'patrones' : 'plantillas'
  );
  const [patronesRetryNonce, setPatronesRetryNonce] = useState(0);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | TemplateTier>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TemplateCategoryId>('all');

  const hubInitialSection = props.mode === 'hub' ? props.initialSection : undefined;
  const hubSectionNonce = props.mode === 'hub' ? props.sectionNonce : undefined;

  useEffect(() => {
    if (props.mode === 'hub' && hubInitialSection) {
      setActiveSection(hubInitialSection);
    }
  }, [props.mode, hubInitialSection, hubSectionNonce]);

  // Modal de Vista Previa y Configuración (Plantillas Principales)
  const [principalModalTpl, setPrincipalModalTpl] = useState<TemplateDefinition | null>(null);
  const [principalAction, setPrincipalAction] = useState<PrincipalActionTarget>('new-hilo');
  const [principalTitle, setPrincipalTitle] = useState('');
  const [principalFolderId, setPrincipalFolderId] = useState('');
  const [principalTargetHiloId, setPrincipalTargetHiloId] = useState('');
  const [principalPopulateMode, setPrincipalPopulateMode] = useState<TemplatePopulateMode>('sample');
  const [principalOptionB, setPrincipalOptionB] = useState<OptionBMode>('hybrid');

  // Modal ligero de Vista Previa (Plantillas Secundarias)
  const [secondaryPreviewTpl, setSecondaryPreviewTpl] = useState<TemplateDefinition | null>(null);

  // Diálogo P6 (fallback en Hub solo para Secundarias con bloques convertibles)
  const [p6Template, setP6Template] = useState<TemplateDefinition | null>(null);
  const [p6Blocks, setP6Blocks] = useState<ConvertibleBlockInfo[]>([]);
  const [p6SelectedIds, setP6SelectedIds] = useState<Set<string>>(new Set());
  const [p6Title, setP6Title] = useState('');
  const [p6FolderId, setP6FolderId] = useState<string>('');

  // Diálogo "Insertar en Hilo existente" (solo Secundarias en modo Hub)
  const [pickHiloTemplate, setPickHiloTemplate] = useState<TemplateDefinition | null>(null);
  const [selectedTargetHiloId, setSelectedTargetHiloId] = useState<string>('');

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEMPLATES.filter((tpl) => {
      if (tierFilter !== 'all' && tpl.tier !== tierFilter) return false;
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) return false;
      if (q) {
        const catLabel = getTemplateCategoryLabel(tpl.category).toLowerCase();
        const keyProps = tpl.preview?.keyProperties.join(' ').toLowerCase() ?? '';
        const hay = `${tpl.title} ${tpl.description} ${catLabel} ${keyProps}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [search, tierFilter, categoryFilter]);

  const filteredPrincipals = useMemo(
    () => filteredTemplates.filter((tpl) => tpl.tier === 'principal'),
    [filteredTemplates]
  );

  const filteredSecondaries = useMemo(
    () => filteredTemplates.filter((tpl) => tpl.tier === 'secundaria'),
    [filteredTemplates]
  );

  const secondaryPreviewStats = useMemo(() => {
    if (!secondaryPreviewTpl) return null;
    const built = secondaryPreviewTpl.buildObjects();
    return {
      objects: built.objects.length,
      connectors: built.connectors.length,
    };
  }, [secondaryPreviewTpl]);

  const hasActiveFilters =
    search.trim() !== '' || tierFilter !== 'all' || categoryFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setTierFilter('all');
    setCategoryFilter('all');
  };

  const openPrincipalModal = (
    tpl: TemplateDefinition,
    initialAction: PrincipalActionTarget = 'new-hilo'
  ) => {
    setPrincipalModalTpl(tpl);
    setPrincipalTitle(tpl.title);
    setPrincipalPopulateMode('sample');
    if (props.mode === 'hub') {
      setPrincipalAction(
        initialAction === 'existing-hilo' && props.activeWeaves.length > 0
          ? 'existing-hilo'
          : 'new-hilo'
      );
      setPrincipalFolderId(props.folders[0]?.id ?? '');
      setPrincipalTargetHiloId(props.activeWeaves[0]?.id ?? '');
      setPrincipalOptionB('hybrid');
    } else {
      setPrincipalOptionB(props.onInsertHybridIntoHilo ? 'hybrid' : 'visual-only');
    }
  };

  const handleConfirmPrincipal = () => {
    if (!principalModalTpl) return;

    if (props.mode === 'hub') {
      if (principalAction === 'new-hilo') {
        // M-3: instantiatePrincipalTemplate corre dentro del chunk lazy PlantillasGallery
        const instantiated = instantiatePrincipalTemplate(
          principalModalTpl,
          principalPopulateMode,
          { scope: 'new-hilo' }
        );
        props.onCreateHiloFromTemplate({
          title: principalTitle.trim() || principalModalTpl.title,
          description: principalModalTpl.description,
          folderId: principalFolderId || null,
          nodes: instantiated.nodes,
          edges: instantiated.edges,
          lienzo: instantiated.lienzo,
          addedCardLabels: [],
          hiloCardLabels: instantiated.cardLabels,
          lastMode: instantiated.defaultMode,
          lastView: instantiated.defaultView,
        });
        setPrincipalModalTpl(null);
        return;
      }

      // Hub -> Insertar en Hilo existente (Opción B)
      const target = props.activeWeaves.find((w) => w.id === principalTargetHiloId);
      if (!target) return;

      if (principalOptionB === 'visual-only') {
        const anchor = computeInsertCenterForExistingLienzo(target.lienzo?.objects ?? []);
        const standalone = buildStandaloneTemplateInsert(principalModalTpl, anchor);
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
        setPrincipalModalTpl(null);
        return;
      }

      // Opción B Modo 2: Híbrido con originBlockId fresco (scope: 'insert-existing')
      const instantiated = instantiatePrincipalTemplate(
        principalModalTpl,
        principalPopulateMode,
        { scope: 'insert-existing' }
      );
      props.onInsertHybridIntoHilo(
        target.id,
        {
          nodes: instantiated.nodes,
          edges: instantiated.edges,
          cardLabels: instantiated.cardLabels,
          lienzo: instantiated.lienzo,
        },
        principalModalTpl.title
      );
      setPrincipalModalTpl(null);
      return;
    }

    // Modo lienzo-modal (Opción B dentro del Hilo actual)
    if (principalOptionB === 'visual-only' || !props.onInsertHybridIntoHilo) {
      const standalone = buildStandaloneTemplateInsert(principalModalTpl, props.viewportCenter);
      props.onInsertStandalone(standalone, principalModalTpl.title);
      setPrincipalModalTpl(null);
      return;
    }

    const instantiated = instantiatePrincipalTemplate(
      principalModalTpl,
      principalPopulateMode,
      { scope: 'insert-existing' }
    );
    props.onInsertHybridIntoHilo(
      {
        nodes: instantiated.nodes,
        edges: instantiated.edges,
        cardLabels: instantiated.cardLabels,
        lienzo: instantiated.lienzo,
      },
      principalModalTpl.title
    );
    setPrincipalModalTpl(null);
  };

  const handleSecondaryHubCreateClick = (tpl: TemplateDefinition) => {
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

  const handleOpenPickHilo = (tpl: TemplateDefinition) => {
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

  const handleSecondaryLienzoInsertClick = (tpl: TemplateDefinition) => {
    if (props.mode !== 'lienzo-modal') return;
    const standalone = buildStandaloneTemplateInsert(tpl, props.viewportCenter);
    props.onInsertStandalone(standalone, tpl.title);
  };

  const isModal = props.mode === 'lienzo-modal';
  const gridClass = `grid grid-cols-1 sm:grid-cols-2 ${
    isModal ? 'lg:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-4'
  } gap-3.5`;

  const renderPrincipalCard = (tpl: TemplateDefinition) => {
    const preview = tpl.preview;
    const keyProps = preview?.keyProperties ?? [];
    return (
      <div
        key={tpl.id}
        className="rounded-2xl bg-[#fffaf2] border border-[#ee7c2b]/35 p-4 flex flex-col justify-between gap-3 hover:border-[#ee7c2b] hover:shadow-md transition-all"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#ee7c2b]/12 text-[#c45b12] truncate max-w-[65%]">
              {getTemplateCategoryLabel(tpl.category)}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2a9d8f]/14 text-[#1d786d] shrink-0">
              {t('templates.badge.principalHybrid')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openPrincipalModal(tpl, 'new-hilo')}
            className="text-left group block w-full"
          >
            <h3 className="font-bold text-[14px] text-[#2f2419] leading-snug group-hover:text-[#c45b12] transition-colors">
              {tpl.title}
            </h3>
          </button>
          <p className="text-[12px] text-[#7a6855] line-clamp-2 leading-relaxed">
            {tpl.description}
          </p>
        </div>

        <div className="space-y-2.5 pt-2.5 border-t border-[#e2cfb0]/60">
          {preview && (
            <div className="flex items-center justify-between gap-2 text-[10px] text-[#5e4d3c]">
              <span className="font-semibold text-[#3b7a9e]">
                {t('templates.preview.defaultView', { view: getViewLabel(preview.defaultView) })}
              </span>
              <span className="font-semibold text-[#7a6855]">
                {preview.sampleCardCount} / {preview.skeletonCardCount} tarj.
              </span>
            </div>
          )}

          {keyProps.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {keyProps.slice(0, 3).map((propName) => (
                <span
                  key={propName}
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#f4e8d0] text-[#5e4d3c] truncate max-w-[130px]"
                >
                  {propName}
                </span>
              ))}
              {keyProps.length > 3 && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#f4e8d0]/70 text-[#7a6855]">
                  +{keyProps.length - 3}
                </span>
              )}
            </div>
          )}

          {isModal ? (
            <button
              type="button"
              onClick={() => openPrincipalModal(tpl, 'existing-hilo')}
              className="w-full py-1.5 px-3 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[12px] font-semibold transition-opacity"
            >
              {t('templates.configureBtn')}
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openPrincipalModal(tpl, 'new-hilo')}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[11px] font-semibold transition-opacity"
              >
                {t('templates.configureBtn')}
              </button>
              <button
                type="button"
                onClick={() => openPrincipalModal(tpl, 'existing-hilo')}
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
  };

  const renderSecondaryCard = (tpl: TemplateDefinition) => (
    <div
      key={tpl.id}
      className="rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] p-4 flex flex-col justify-between gap-3 hover:border-[#3b7a9e]/60 hover:shadow-md transition-all"
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#3b7a9e]/12 text-[#2c6180] truncate">
            {getTemplateCategoryLabel(tpl.category)}
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#f4e8d0] text-[#7a6855] shrink-0">
            {t('templates.badge.secondaryVisual')}
          </span>
        </div>
        <h3 className="font-bold text-[14px] text-[#2f2419] leading-snug">{tpl.title}</h3>
        <p className="text-[12px] text-[#7a6855] line-clamp-2 leading-relaxed">
          {tpl.description}
        </p>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-[#e2cfb0]/60">
        <div className="flex flex-wrap gap-1">
          {tpl.includes.slice(0, 3).map((inc) => (
            <span
              key={inc}
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#f4e8d0] text-[#5e4d3c]"
            >
              {getTemplateIncludeLabel(inc)}
            </span>
          ))}
        </div>

        {isModal ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSecondaryLienzoInsertClick(tpl)}
              className="flex-1 py-1.5 px-3 rounded-xl bg-[#2a9d8f] hover:bg-[#23867a] text-white text-[12px] font-semibold transition-colors"
            >
              {t('templates.insertHere')}
            </button>
            <button
              type="button"
              onClick={() => setSecondaryPreviewTpl(tpl)}
              className="py-1.5 px-2.5 rounded-xl bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] text-[11px] font-semibold transition-colors"
            >
              {t('templates.previewBtn')}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSecondaryHubCreateClick(tpl)}
              className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[11px] font-semibold transition-opacity"
            >
              {t('templates.createHilo')}
            </button>
            <button
              type="button"
              onClick={() => handleOpenPickHilo(tpl)}
              disabled={props.activeWeaves.length === 0}
              className="py-1.5 px-2 rounded-xl bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] text-[11px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {t('templates.insertInHilo')}
            </button>
            <button
              type="button"
              onClick={() => setSecondaryPreviewTpl(tpl)}
              title={t('templates.previewBtn')}
              aria-label={`${t('templates.previewBtn')}: ${tpl.title}`}
              className="py-1.5 px-2 rounded-xl border border-[#e2cfb0] bg-white hover:border-[#3b7a9e] text-[#5e4d3c] text-[11px] font-semibold transition-colors"
            >
              <Icon name="visibility" className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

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
            {isModal
              ? t('templates.modalTitle')
              : activeSection === 'patrones'
                ? t('patterns.title')
                : t('hub.plantillas.title')}
          </h2>
          <p className="text-[12px] text-[#7a6855] mt-0.5 max-w-2xl">
            {isModal
              ? t('templates.modalSubtitle')
              : activeSection === 'patrones'
                ? t('patterns.subtitle')
                : t('hub.plantillas.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isModal && props.mode === 'hub' && props.onApplyPattern && (
            <div
              role="tablist"
              aria-label="Modalidad de catálogo"
              className="flex items-center p-1 rounded-full bg-[#f4e8d0] border border-[#e2cfb0]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'plantillas'}
                onClick={() => setActiveSection('plantillas')}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold transition-colors ${
                  activeSection === 'plantillas'
                    ? 'bg-white text-[#2f2419] shadow-sm'
                    : 'text-[#7a6855] hover:text-[#2f2419]'
                }`}
              >
                {t('patterns.tab.templates', { count: TEMPLATES.length })}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'patrones'}
                onClick={() => setActiveSection('patrones')}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold transition-colors ${
                  activeSection === 'patrones'
                    ? 'bg-[#ee7c2b] text-white shadow-sm'
                    : 'text-[#7a6855] hover:text-[#2f2419]'
                }`}
              >
                {t('patterns.tab.patterns', {
                  count: BUILTIN_PATTERNS_COUNT + (props.customPatterns?.length ?? 0),
                })}
              </button>
            </div>
          )}
          {!isModal && activeSection === 'plantillas' && props.onCreateBlankHilo && (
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

      {/* Pestaña Patrones de Sistema (solo en Hub, cargada vía lazyWithRetry — A1) */}
      {!isModal && props.mode === 'hub' && activeSection === 'patrones' && props.onApplyPattern ? (() => {
        const PatronesGalleryComp = LazyPatronesGallery.getComponent(patronesRetryNonce);
        return (
          <ErrorBoundary
            scope="section"
            sectionTitle="Patrones de Sistema"
            resetKeys={[activeSection]}
            onRetry={() => setPatronesRetryNonce((n) => n + 1)}
            onGoHub={() => setActiveSection('plantillas')}
          >
            <Suspense
              fallback={
                <div className="rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] p-10 text-center text-[13px] font-medium text-[#7a6855]">
                  Cargando Patrones de Sistema...
                </div>
              }
            >
              <PatronesGalleryComp
                activeWeaves={props.activeWeaves}
                folders={props.folders}
                projects={props.projects}
                activeProjectId={props.activeProjectId}
                entramado={
                  props.entramado ?? {
                    positions: {},
                    connections: [],
                    portals: [],
                    folderFrames: {},
                    comments: [],
                    viewport: { x: 0, y: 0, zoom: 1 },
                  }
                }
                customPatterns={props.customPatterns ?? []}
                onApplyPattern={props.onApplyPattern}
                onSaveCustomPattern={(pat) => props.onSaveCustomPattern?.(pat)}
                onDeleteCustomPattern={(id) => props.onDeleteCustomPattern?.(id)}
                onOpenSavePatternModal={(folderId) => props.onOpenSavePatternModal?.(folderId)}
              />
            </Suspense>
          </ErrorBoundary>
        );
      })() : (
      <>
      {/* Filtros minimalistas en 2 filas (§6.1) */}
      <div className={`space-y-2.5 ${isModal ? 'px-5 py-3 border-b border-[#e2cfb0]/70 shrink-0 bg-[#fffaf2]' : ''}`}>
        {/* Fila 1: Buscador + Selector segmentado de Rango */}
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

          <div
            role="tablist"
            aria-label="Rango de plantillas"
            className="flex items-center p-0.5 rounded-full bg-[#f4e8d0] border border-[#e2cfb0]"
          >
            {(
              [
                ['all', t('templates.tier.all', { count: TEMPLATES.length })],
                ['principal', t('templates.tier.principal', { count: PRINCIPAL_TEMPLATES.length })],
                ['secundaria', t('templates.tier.secundaria', { count: SECONDARY_TEMPLATES.length })],
              ] as const
            ).map(([tId, tLabel]) => (
              <button
                key={tId}
                type="button"
                role="tab"
                aria-selected={tierFilter === tId}
                onClick={() => {
                  setTierFilter(tId);
                  setCategoryFilter('all');
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  tierFilter === tId
                    ? 'bg-white text-[#2f2419] shadow-sm'
                    : 'text-[#7a6855] hover:text-[#2f2419]'
                }`}
              >
                {tLabel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <span className="text-[11px] font-semibold text-[#7a6855]">
              {t('templates.showingCount', {
                shown: filteredTemplates.length,
                total: TEMPLATES.length,
              })}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[11px] font-semibold text-[#ee7c2b] hover:underline"
              >
                {t('templates.clearFilters')}
              </button>
            )}
          </div>
        </div>

        {/* Fila 2: Píldoras dinámicas de Categoría según Rango */}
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

          {(tierFilter === 'all' || tierFilter === 'principal') &&
            PRINCIPAL_PILLARS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                  categoryFilter === cat
                    ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white'
                    : 'bg-white border-[#ee7c2b]/35 text-[#5e4d3c] hover:border-[#ee7c2b]'
                }`}
              >
                {getTemplateCategoryLabel(cat)}
              </button>
            ))}

          {tierFilter === 'all' && (
            <span className="h-4 w-px bg-[#e2cfb0] mx-0.5 hidden sm:inline-block" aria-hidden="true" />
          )}

          {(tierFilter === 'all' || tierFilter === 'secundaria') &&
            SECONDARY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                  categoryFilter === cat
                    ? 'bg-[#3b7a9e] border-[#3b7a9e] text-white'
                    : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#3b7a9e]/70'
                }`}
              >
                {getTemplateCategoryLabel(cat)}
              </button>
            ))}
        </div>
      </div>

      {/* Grilla de plantillas (secciones separadas en "Todas") */}
      <div className={isModal ? 'flex-1 min-h-0 overflow-y-auto p-5 space-y-6' : 'space-y-6'}>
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
        ) : tierFilter === 'all' ? (
          <>
            {filteredPrincipals.length > 0 && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-bold text-[#2f2419]">
                      {t('templates.section.principals')}
                    </h3>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#ee7c2b]/15 text-[#c45b12]">
                      {filteredPrincipals.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#7a6855]">
                    {t('templates.section.principalsDesc')}
                  </p>
                </div>
                <div className={gridClass}>{filteredPrincipals.map(renderPrincipalCard)}</div>
              </section>
            )}

            {filteredSecondaries.length > 0 && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pt-2 border-t border-[#e2cfb0]/70">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-bold text-[#2f2419]">
                      {t('templates.section.secondaries')}
                    </h3>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#3b7a9e]/15 text-[#2c6180]">
                      {filteredSecondaries.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#7a6855]">
                    {t('templates.section.secondariesDesc')}
                  </p>
                </div>
                <div className={gridClass}>{filteredSecondaries.map(renderSecondaryCard)}</div>
              </section>
            )}
          </>
        ) : tierFilter === 'principal' ? (
          <div className={gridClass}>{filteredPrincipals.map(renderPrincipalCard)}</div>
        ) : (
          <div className={gridClass}>{filteredSecondaries.map(renderSecondaryCard)}</div>
        )}
      </div>
      </>
      )}

      {/* Modal de Vista Previa y Configuración para Plantillas Principales (§6.2) */}
      {principalModalTpl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onClick={() => setPrincipalModalTpl(null)}
          >
            <div
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl p-5 md:p-6 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Cabecera */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#ee7c2b]/15 text-[#c45b12]">
                      {getTemplateCategoryLabel(principalModalTpl.category)}
                    </span>
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#2a9d8f]/15 text-[#1d786d]">
                      {t('templates.badge.principalHybrid')}
                    </span>
                    {principalModalTpl.preview && (
                      <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#3b7a9e]/12 text-[#2c6180]">
                        {t('templates.preview.defaultView', {
                          view: getViewLabel(principalModalTpl.preview.defaultView),
                        })}
                      </span>
                    )}
                  </div>
                  <h3 className="text-[18px] font-bold text-[#2f2419]">
                    {principalModalTpl.title}
                  </h3>
                  <p className="text-[12px] text-[#7a6855] leading-relaxed">
                    {principalModalTpl.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrincipalModalTpl(null)}
                  aria-label={t('common.close')}
                  className="w-8 h-8 rounded-full hover:bg-[#f4e8d0] flex items-center justify-center text-[#5e4d3c] shrink-0"
                >
                  <Icon name="close" className="w-4 h-4" />
                </button>
              </div>

              {/* Vista previa estructural en 2 columnas */}
              {principalModalTpl.preview && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="rounded-xl bg-[#f7efe2] border border-[#e2cfb0] p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#2f2419]">
                      <Icon name="table_chart" className="w-4 h-4 text-[#ee7c2b]" />
                      <span>{t('templates.preview.hiloColTitle')}</span>
                    </div>
                    <p className="text-[11px] text-[#5e4d3c] leading-relaxed">
                      {t('templates.preview.hiloColDesc', {
                        sample: principalModalTpl.preview.sampleCardCount,
                        skeleton: principalModalTpl.preview.skeletonCardCount,
                      })}
                    </p>
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#7a6855]">
                        {t('templates.preview.keyPropsLabel')}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {principalModalTpl.preview.keyProperties.map((prop) => (
                          <span
                            key={prop}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-[#e2cfb0] text-[#2f2419]"
                          >
                            {prop}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#f7efe2] border border-[#e2cfb0] p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#2f2419]">
                      <Icon name="auto_awesome_mosaic" className="w-4 h-4 text-[#2a9d8f]" />
                      <span>{t('templates.preview.lienzoColTitle')}</span>
                    </div>
                    <p className="text-[11px] text-[#5e4d3c] leading-relaxed">
                      {t('templates.preview.lienzoColDesc')}
                    </p>
                    <ul className="space-y-1">
                      {principalModalTpl.preview.lienzoHighlights.map((hl) => (
                        <li
                          key={hl}
                          className="text-[11px] text-[#2f2419] flex items-start gap-1.5 leading-snug"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2a9d8f] mt-1.5 shrink-0" />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Controles integrados según modo */}
              <div className="space-y-3.5 pt-1 border-t border-[#e2cfb0]/80">
                {props.mode === 'hub' && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                      {t('templates.preview.actionLabel')}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPrincipalAction('new-hilo')}
                        className={`px-3 py-2 rounded-xl border text-[12px] font-semibold text-left transition-colors ${
                          principalAction === 'new-hilo'
                            ? 'bg-[#ee7c2b]/12 border-[#ee7c2b] text-[#2f2419]'
                            : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/50'
                        }`}
                      >
                        {t('templates.preview.actionNewHilo')}
                      </button>
                      <button
                        type="button"
                        disabled={props.activeWeaves.length === 0}
                        onClick={() => setPrincipalAction('existing-hilo')}
                        className={`px-3 py-2 rounded-xl border text-[12px] font-semibold text-left transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          principalAction === 'existing-hilo'
                            ? 'bg-[#2a9d8f]/12 border-[#2a9d8f] text-[#2f2419]'
                            : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#2a9d8f]/50'
                        }`}
                      >
                        {t('templates.preview.actionExistingHilo')}
                      </button>
                    </div>
                  </div>
                )}

                {props.mode === 'hub' && principalAction === 'new-hilo' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#7a6855]">
                        {t('templates.p6.hiloTitleLabel')}
                      </label>
                      <input
                        type="text"
                        value={principalTitle}
                        onChange={(e) => setPrincipalTitle(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[13px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#7a6855]">
                        {t('templates.p6.folderLabel')}
                      </label>
                      <select
                        value={principalFolderId}
                        onChange={(e) => setPrincipalFolderId(e.target.value)}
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
                )}

                {props.mode === 'hub' && principalAction === 'existing-hilo' && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-[#7a6855]">
                      {t('templates.preview.targetHiloLabel')}
                    </label>
                    <select
                      value={principalTargetHiloId}
                      onChange={(e) => setPrincipalTargetHiloId(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[13px] text-[#2f2419] outline-none focus:border-[#2a9d8f]"
                    >
                      {props.activeWeaves.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.title} ({w.nodes.length} tarjetas)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Selector Opción B cuando inserta en Hilo existente o en lienzo-modal */}
                {(props.mode === 'lienzo-modal' ||
                  (props.mode === 'hub' && principalAction === 'existing-hilo')) && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                      {t('templates.preview.optionBLabel')}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPrincipalOptionB('visual-only')}
                        className={`p-3 rounded-xl border text-left space-y-1 transition-colors ${
                          principalOptionB === 'visual-only'
                            ? 'bg-[#3b7a9e]/12 border-[#3b7a9e] text-[#2f2419]'
                            : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#3b7a9e]/50'
                        }`}
                      >
                        <div className="text-[12px] font-bold text-[#2f2419]">
                          {t('templates.preview.optionBVisualOnly')}
                        </div>
                        <div className="text-[11px] text-[#7a6855] leading-snug">
                          {t('templates.preview.optionBVisualOnlyDesc')}
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={props.mode === 'lienzo-modal' && !props.onInsertHybridIntoHilo}
                        onClick={() => setPrincipalOptionB('hybrid')}
                        className={`p-3 rounded-xl border text-left space-y-1 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          principalOptionB === 'hybrid'
                            ? 'bg-[#2a9d8f]/12 border-[#2a9d8f] text-[#2f2419]'
                            : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#2a9d8f]/50'
                        }`}
                      >
                        <div className="text-[12px] font-bold text-[#2f2419]">
                          {t('templates.preview.optionBHybrid')}
                        </div>
                        <div className="text-[11px] text-[#7a6855] leading-snug">
                          {t('templates.preview.optionBHybridDesc')}
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* Toggle Ejemplo realista vs Solo estructura mínima */}
                {((props.mode === 'hub' && principalAction === 'new-hilo') ||
                  principalOptionB === 'hybrid') && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                      {t('templates.preview.populateLabel')}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPrincipalPopulateMode('sample')}
                        className={`px-3 py-2 rounded-xl border text-[12px] font-semibold text-left transition-colors ${
                          principalPopulateMode === 'sample'
                            ? 'bg-[#ee7c2b]/12 border-[#ee7c2b] text-[#2f2419]'
                            : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/50'
                        }`}
                      >
                        {t('templates.preview.modeSample', {
                          count: principalModalTpl.preview?.sampleCardCount ?? 6,
                        })}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrincipalPopulateMode('skeleton')}
                        className={`px-3 py-2 rounded-xl border text-[12px] font-semibold text-left transition-colors ${
                          principalPopulateMode === 'skeleton'
                            ? 'bg-[#ee7c2b]/12 border-[#ee7c2b] text-[#2f2419]'
                            : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/50'
                        }`}
                      >
                        {t('templates.preview.modeSkeleton', {
                          count: principalModalTpl.preview?.skeletonCardCount ?? 2,
                        })}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Pie de acciones */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#e2cfb0]/60">
                <button
                  type="button"
                  onClick={() => setPrincipalModalTpl(null)}
                  className="px-4 py-2 rounded-xl bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] text-[12px] font-semibold"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={
                    props.mode === 'hub' &&
                    principalAction === 'existing-hilo' &&
                    !principalTargetHiloId
                  }
                  onClick={handleConfirmPrincipal}
                  className={`px-5 py-2 rounded-xl text-white text-[12px] font-semibold disabled:opacity-45 transition-opacity ${
                    principalOptionB === 'hybrid' &&
                    (props.mode === 'lienzo-modal' || principalAction === 'existing-hilo')
                      ? 'bg-[#2a9d8f] hover:bg-[#23867a]'
                      : 'bg-[#ee7c2b] hover:opacity-90'
                  }`}
                >
                  {props.mode === 'hub'
                    ? principalAction === 'new-hilo'
                      ? t('templates.preview.confirmCreate')
                      : principalOptionB === 'hybrid'
                        ? t('templates.preview.confirmInsertHybrid')
                        : t('templates.preview.confirmInsertVisual')
                    : principalOptionB === 'hybrid' && props.onInsertHybridIntoHilo
                      ? t('templates.preview.confirmInsertHybridHere')
                      : t('templates.preview.confirmInsertVisual')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal ligero de Vista Previa para Plantillas Secundarias */}
      {secondaryPreviewTpl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onClick={() => setSecondaryPreviewTpl(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#3b7a9e]/12 text-[#2c6180]">
                    {getTemplateCategoryLabel(secondaryPreviewTpl.category)}
                  </span>
                  <h3 className="text-[16px] font-bold text-[#2f2419]">
                    {secondaryPreviewTpl.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSecondaryPreviewTpl(null)}
                  aria-label={t('common.close')}
                  className="w-7 h-7 rounded-full hover:bg-[#f4e8d0] flex items-center justify-center text-[#5e4d3c]"
                >
                  <Icon name="close" className="w-4 h-4" />
                </button>
              </div>

              <p className="text-[12px] text-[#5e4d3c] leading-relaxed">
                {secondaryPreviewTpl.description}
              </p>

              <div className="rounded-xl bg-[#f7efe2] border border-[#e2cfb0] p-3 space-y-2">
                <div className="text-[11px] font-semibold text-[#2f2419]">
                  {secondaryPreviewStats &&
                    t('templates.secondaryPreview.objectsCount', secondaryPreviewStats)}
                </div>
                <p className="text-[11px] text-[#7a6855]">
                  {t('templates.secondaryPreview.desc')}
                </p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {secondaryPreviewTpl.includes.map((inc) => (
                    <span
                      key={inc}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-[#e2cfb0] text-[#5e4d3c]"
                    >
                      {getTemplateIncludeLabel(inc)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSecondaryPreviewTpl(null)}
                  className="px-3.5 py-2 rounded-xl bg-[#f4e8d0] text-[#2f2419] text-[12px] font-semibold"
                >
                  {t('common.close')}
                </button>
                {isModal ? (
                  <button
                    type="button"
                    onClick={() => {
                      const tpl = secondaryPreviewTpl;
                      setSecondaryPreviewTpl(null);
                      handleSecondaryLienzoInsertClick(tpl);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#2a9d8f] hover:bg-[#23867a] text-white text-[12px] font-semibold"
                  >
                    {t('templates.insertHere')}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={props.activeWeaves.length === 0}
                      onClick={() => {
                        const tpl = secondaryPreviewTpl;
                        setSecondaryPreviewTpl(null);
                        handleOpenPickHilo(tpl);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] text-[12px] font-semibold disabled:opacity-45"
                    >
                      {t('templates.insertInHilo')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tpl = secondaryPreviewTpl;
                        setSecondaryPreviewTpl(null);
                        handleSecondaryHubCreateClick(tpl);
                      }}
                      className="px-4 py-2 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[12px] font-semibold"
                    >
                      {t('templates.createHilo')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Diálogo compacto P6 (fallback en Hub solo para Secundarias con bloques convertibles) */}
      {!isModal &&
        p6Template &&
        typeof document !== 'undefined' &&
        createPortal(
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

      {/* Modal "Insertar en Hilo existente" (Secundarias en Hub) */}
      {!isModal &&
        pickHiloTemplate &&
        typeof document !== 'undefined' &&
        createPortal(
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
          className="w-full max-w-5xl h-[84vh] rounded-2xl bg-[#f7efe2] border border-[#e2cfb0] shadow-2xl overflow-hidden flex flex-col"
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

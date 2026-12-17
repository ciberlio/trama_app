import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpRight,
  ArrowUpToLine,
  Bold,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Copy,
  Grid,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Rows3,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { isMediaUri } from '../../data/mediaStore';
import type { WeaveCardNode, WeaveFolder, WeaveProject, WeaveSpace } from '../../data/store';
import { getLienzoTypeLabel, getStatusLabel, getViewLabel, t } from '../../i18n/es';
import { tam } from '../../i18n/advancedMapEs';
import { tn } from '../../i18n/nudosEs';
import { tp } from '../../i18n/projectsUiEs';
import { tw } from '../../i18n/webEmbedEs';
import type {
  ChartBindingMode,
  DeckLivePanelKind,
  HiloKanbanGroupBy,
  HiloViewKind,
  LienzoObject,
  LienzoObjectType,
} from '../../types/lienzo';
import { partitionWeavesByScope } from '../../utils/projectScope';
import { DECK_LIVE_PANEL_OPTIONS, resolveDeckSubViews } from '../../utils/liveMiniViews';
import {
  DESERT_DUNE_BORDER_SWATCHES,
  resolveDefaultObjectBorder,
  resolveDefaultObjectFillColor,
} from '../../utils/lienzoStyleDefaults';
import { DESERT_DUNE_SWATCHES, remapDarkColorOr } from '../../utils/paletteRemap';
import {
  buildMatrixResizePatch,
  clampSwimlaneHeaderSize,
  getDefaultSwimlaneHeaderSize,
  getMatrixSize,
} from '../../utils/lienzoEnhancements';
import { getNudoRowFieldValue, type LienzoNudosEvaluation } from '../../utils/nudoEngine';
import { resolveWebEmbed } from '../../utils/webEmbedResolver';
import { NudoPropertiesSection, type QuickNudoTargetType } from './nudos/NudoPropertiesSection';

const NON_PROMOTABLE_TYPES = new Set<LienzoObjectType>([
  'hilo-view',
  'hilo-card',
  'hilo-ref',
  'nudo-table',
  'nudo-rollup',
  'nudo-alerts',
  'frame',
  'swimlanes',
  'matrix',
  'drawing',
]);

const NON_POCKET_TYPES = new Set<LienzoObjectType>([
  'hilo-view',
  'hilo-card',
  'hilo-ref',
  'drawing',
]);

interface PropertiesPanelProps {
  obj: LienzoObject;
  sameTypeCount: number;
  readOnly: boolean;
  hiloNodes?: WeaveCardNode[];
  allWeaves?: WeaveSpace[];
  currentHiloId?: string;
  currentHilo?: WeaveSpace;
  folders?: WeaveFolder[];
  projects?: WeaveProject[];
  onPromoteToCard?: (obj: LienzoObject) => void;
  onSaveToPocket?: (obj: LienzoObject) => void;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onLayer: (id: string, action: 'front' | 'forward' | 'backward' | 'back') => void;
  onAddStickyInside: (container: LienzoObject) => void;
  onArrangeInside: (container: LienzoObject, layout: 'grid' | 'row') => void;
  onOpenComments: () => void;
  onClose: () => void;
  nudoEval?: LienzoNudosEvaluation;
  onQuickConnectNudo?: (originId: string, targetType: QuickNudoTargetType) => void;
  // Bloque I — Tarjeta Web Expandible
  isWebExpanded?: boolean;
  onToggleWebExpand?: (id: string, nextExpanded: boolean) => void;
  onOpenWebFocus?: (id: string) => void;
  // Bloque II — Mapa Avanzado
  onSyncAdvancedMap?: (frameId: string) => void;
}

function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  obj,
  sameTypeCount,
  readOnly,
  hiloNodes,
  allWeaves,
  currentHiloId,
  currentHilo,
  folders = [],
  projects = [],
  onPromoteToCard,
  onSaveToPocket,
  onUpdate,
  onDelete,
  onDuplicate,
  onLayer,
  onAddStickyInside,
  onArrangeInside,
  onOpenComments,
  onClose,
  nudoEval,
  onQuickConnectNudo,
  isWebExpanded = false,
  onToggleWebExpand,
  onOpenWebFocus,
  onSyncAdvancedMap,
}) => {
  const [colorsOpen, setColorsOpen] = useState(true);
  const [borderOpen, setBorderOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'simple' | 'advanced'>('advanced');
  const [showOtherProjects, setShowOtherProjects] = useState(false);
  const [draftBorderColor, setDraftBorderColor] = useState<string | null>(null);
  const [draftFillColor, setDraftFillColor] = useState<string | null>(null);
  const borderColorInputRef = useRef<HTMLInputElement>(null);
  const fillColorInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftBorderColor(null);
    setDraftFillColor(null);
  }, [obj.id]);

  useEffect(() => {
    const el = borderColorInputRef.current;
    if (!el) return;
    const handleNativeChange = () => {
      onUpdate(obj.id, { borderColor: el.value });
      setDraftBorderColor(null);
    };
    el.addEventListener('change', handleNativeChange);
    return () => el.removeEventListener('change', handleNativeChange);
  }, [obj.id, onUpdate, borderOpen]);

  useEffect(() => {
    const el = fillColorInputRef.current;
    if (!el) return;
    const handleNativeChange = () => {
      onUpdate(obj.id, { color: el.value });
      setDraftFillColor(null);
    };
    el.addEventListener('change', handleNativeChange);
    return () => el.removeEventListener('change', handleNativeChange);
  }, [obj.id, onUpdate, colorsOpen]);

  const hasIncomingNudoData = Boolean(
    nudoEval?.incomingByTargetId[obj.id]?.some(
      (c) => c.kind === 'nudo' && c.nudo?.mode === 'data'
    )
  );
  const defaultBorder = resolveDefaultObjectBorder(obj, hasIncomingNudoData);
  const effectiveBorderColor = remapDarkColorOr(
    obj.borderColor,
    defaultBorder.color ?? '#cfae82'
  );
  const effectiveBorderWidth = obj.borderWidth ?? defaultBorder.width ?? 1;
  const effectiveFillColor = remapDarkColorOr(
    obj.color,
    resolveDefaultObjectFillColor(obj)
  );

  const isContainer = obj.type === 'frame' || obj.type === 'swimlanes' || obj.type === 'matrix';
  const hasTypography = obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape';
  const isLocked = Boolean(obj.locked);
  const disabled = readOnly || isLocked;
  // C4: bloquear promoción accidental de receptores Nudo y de gráficos alimentados por Nudos
  const canPromote =
    !disabled &&
    Boolean(onPromoteToCard) &&
    !NON_PROMOTABLE_TYPES.has(obj.type) &&
    !(obj.type === 'chart' && hasIncomingNudoData);
  const canSaveToPocket = Boolean(onSaveToPocket) && !NON_POCKET_TYPES.has(obj.type);
  const operationalCards = (hiloNodes ?? []).filter((n) => n.kind !== 'widget');
  const resolvedCurrentHilo =
    currentHilo ?? (currentHiloId ? allWeaves?.find((w) => w.id === currentHiloId) : undefined);

  const renderScopedHiloSelect = (opts: {
    value: string;
    onChange: (nextVal: string) => void;
    emptyOptionLabel: string;
    includeCurrent?: boolean;
    marginBottom?: number;
  }) => {
    const weavesList = allWeaves ?? [];
    const scope = resolvedCurrentHilo
      ? partitionWeavesByScope(resolvedCurrentHilo, weavesList, folders, projects, {
          includeCurrent: Boolean(opts.includeCurrent),
        })
      : null;

    const visibleGroups = scope
      ? showOtherProjects
        ? [...scope.primaryGroups, ...scope.otherGroups]
        : scope.primaryGroups
      : [];
    const visibleIds = new Set(visibleGroups.flatMap((g) => g.weaves.map((w) => w.id)));

    const selectedWeave = opts.value ? weavesList.find((w) => w.id === opts.value) : undefined;
    const needsFallbackOption = Boolean(opts.value) && !visibleIds.has(opts.value);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: opts.marginBottom ?? 0 }}>
        <select
          className="dash-select"
          style={{ width: '100%' }}
          value={opts.value}
          onChange={(e) => opts.onChange(e.target.value)}
        >
          <option value="">{opts.emptyOptionLabel}</option>
          {scope ? (
            visibleGroups.map((grp) => (
              <optgroup key={grp.key} label={grp.label}>
                {grp.weaves.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}
                  </option>
                ))}
              </optgroup>
            ))
          ) : (
            weavesList
              .filter((w) => !w.trashed && (opts.includeCurrent || w.id !== currentHiloId))
              .map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))
          )}
          {needsFallbackOption && (
            <option value={opts.value}>
              {selectedWeave
                ? selectedWeave.trashed
                  ? `${selectedWeave.title} (en papelera)`
                  : `${selectedWeave.title} (${tp('proj.scope.externalBadge')})`
                : 'Hilo origen (no disponible)'}
            </option>
          )}
        </select>
        {scope && scope.otherCount > 0 && (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 10.5,
              color: 'var(--text-muted)',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={showOtherProjects}
              onChange={(e) => setShowOtherProjects(e.target.checked)}
              style={{ accentColor: 'var(--action-primary-bg)' }}
            />
            <span>
              {scope.scopeKind === 'folder-only'
                ? tp('proj.scope.showOthersAll', { count: scope.otherCount })
                : tp('proj.scope.showOthers', { count: scope.otherCount })}
            </span>
          </label>
        )}
      </div>
    );
  };
  const typeLabel = getLienzoTypeLabel(obj.type);

  const baseName = (obj.title || obj.type).toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const exportObjectJson = () => {
    downloadFile(`${baseName}.json`, JSON.stringify(obj, null, 2), 'application/json');
  };

  const exportObjectCsv = () => {
    let csv = '';
    const nudoTable = obj.type === 'nudo-table' ? nudoEval?.tableResults[obj.id] : undefined;
    const nudoRollup = obj.type === 'nudo-rollup' ? nudoEval?.rollupResults[obj.id] : undefined;
    const nudoAlerts = obj.type === 'nudo-alerts' ? nudoEval?.alertsResults[obj.id] : undefined;
    const nudoChart = obj.type === 'chart' ? nudoEval?.chartResults[obj.id] : undefined;

    if (nudoTable && nudoTable.rows.length > 0) {
      const headers = ['Origen', 'Título', 'Estado', 'Prioridad', 'Vencimiento', 'Etiqueta', ...nudoTable.columns];
      const lines = [
        headers.map((h) => JSON.stringify(h)).join(','),
        ...nudoTable.rows.map((r) =>
          [
            r.sourceLabel,
            r.title,
            r.status ?? '',
            r.priority ?? '',
            r.dueDate ?? '',
            r.label ?? '',
            ...nudoTable.columns.map((c) => {
              const v = getNudoRowFieldValue(r, c);
              return v === undefined || v === null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
            }),
          ]
            .map((cell) => JSON.stringify(cell))
            .join(',')
        ),
      ];
      csv = lines.join('\n');
    } else if (nudoRollup && nudoRollup.groups.length > 0) {
      const lines = ['grupo,metrica,valor,formateado'];
      for (const g of nudoRollup.groups) {
        for (const mv of g.values) {
          lines.push(
            `${JSON.stringify(g.groupKey)},${JSON.stringify(mv.metric.label)},${mv.value ?? ''},${JSON.stringify(mv.formatted)}`
          );
        }
      }
      csv = lines.join('\n');
    } else if (nudoAlerts && nudoAlerts.items.length > 0) {
      const lines = [
        'severidad,regla,origen,titulo,detalle',
        ...nudoAlerts.items.map(
          (it) =>
            `${JSON.stringify(it.severity)},${JSON.stringify(it.ruleLabel)},${JSON.stringify(it.row.sourceLabel)},${JSON.stringify(it.row.title)},${JSON.stringify(it.detail)}`
        ),
      ];
      csv = lines.join('\n');
    } else if (nudoChart && nudoChart.data.length > 0) {
      csv = [
        'etiqueta,valor,serie2',
        ...nudoChart.data.map((d) => `${JSON.stringify(d.label)},${d.value},${d.value2 ?? ''}`),
      ].join('\n');
    } else if (obj.rows && obj.rows.length > 0) {
      csv = obj.rows.map((r) => r.map((c) => JSON.stringify(c)).join(',')).join('\n');
    } else if (obj.chartData && obj.chartData.length > 0) {
      csv = [
        'etiqueta,valor,serie2',
        ...obj.chartData.map((d) => `${JSON.stringify(d.label)},${d.value},${d.value2 ?? ''}`),
      ].join('\n');
    } else if (obj.hubRecords && obj.hubRecords.length > 0) {
      csv = [
        'nombre,estado,responsable,prioridad',
        ...obj.hubRecords.map(
          (r) =>
            `${JSON.stringify(r.name)},${JSON.stringify(r.status)},${JSON.stringify(r.owner)},${JSON.stringify(r.priority)}`
        ),
      ].join('\n');
    } else if (obj.ganttTasks && obj.ganttTasks.length > 0) {
      csv = [
        'nombre,inicio,duracion,avance',
        ...obj.ganttTasks.map((tk) => `${JSON.stringify(tk.name)},${tk.start},${tk.duration},${tk.progress ?? 0}`),
      ].join('\n');
    } else {
      csv = `id,tipo,titulo,texto,x,y,ancho,alto\n${obj.id},${obj.type},${JSON.stringify(obj.title || '')},${JSON.stringify(obj.text || '')},${obj.x},${obj.y},${obj.width},${obj.height}`;
    }
    downloadFile(`${baseName}.csv`, csv, 'text/csv');
  };

  const exportObjectSvg = () => {
    const fill = effectiveFillColor;
    const stroke = effectiveBorderColor;
    const ink = remapDarkColorOr(obj.textColor, '#463f39');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${obj.width}" height="${obj.height}" viewBox="0 0 ${obj.width} ${obj.height}"><rect width="100%" height="100%" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${effectiveBorderWidth}"/><text x="16" y="28" fill="${ink}" font-family="Lexend,sans-serif" font-size="${obj.fontSize || 14}" font-weight="600">${(obj.title || obj.text || typeLabel).replace(/[<>&]/g, '')}</text></svg>`;
    downloadFile(`${baseName}.svg`, svg, 'image/svg+xml');
  };

  const exportObjectPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(120, obj.width);
    canvas.height = Math.max(80, obj.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = effectiveFillColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = effectiveBorderColor;
    ctx.lineWidth = effectiveBorderWidth;
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    ctx.fillStyle = remapDarkColorOr(obj.textColor, '#463f39');
    ctx.font = `600 ${obj.fontSize || 14}px Lexend, sans-serif`;
    ctx.fillText((obj.title || obj.text || typeLabel).slice(0, 48), 14, 28);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${baseName}.png`;
    a.click();
  };

  const hubViewLabels: Record<'table' | 'board' | 'timeline' | 'dashboard', string> = {
    table: t('lienzo.plan.hubView.table'),
    board: t('lienzo.plan.hubView.board'),
    timeline: t('lienzo.plan.hubView.timeline'),
    dashboard: t('lienzo.plan.hubView.dashboard'),
  };

  return (
    <aside className="floating-panel properties-panel" onPointerDown={(e) => e.stopPropagation()}>
      <div className="prop-head">
        <span>
          {typeLabel} ({sameTypeCount})
        </span>
        <button
          type="button"
          className="spaces-close-btn"
          aria-label={t('lienzo.props.close')}
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>

      {/* Top quick actions */}
      <div className="prop-quick-row">
        <button type="button" className="tool-btn" onClick={onOpenComments}>
          <MessageSquare size={12} />
          <span>{t('lienzo.props.comment')}</span>
        </button>
        {!readOnly && (
          <>
            <button
              type="button"
              className={`icon-square-btn ${isLocked ? 'active' : ''}`}
              title={isLocked ? t('lienzo.props.unlock') : t('lienzo.props.lock')}
              onClick={() => onUpdate(obj.id, { locked: !isLocked })}
            >
              {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
            </button>
            <button
              type="button"
              className="icon-square-btn"
              title={t('lienzo.props.duplicate')}
              onClick={() => onDuplicate(obj.id)}
            >
              <Copy size={13} />
            </button>
            <button
              type="button"
              className="icon-square-btn"
              title={t('lienzo.props.delete')}
              style={{ color: 'var(--danger-color)' }}
              disabled={isLocked}
              onClick={() => onDelete(obj.id)}
            >
              <Trash2 size={13} />
            </button>
          </>
        )}
      </div>

      {/* Promover a Tarjeta del Hilo (M7) y Guardar en Bolsillo (Etapa 3b) */}
      {(canPromote || canSaveToPocket) && (
        <div className="prop-section">
          {canSaveToPocket && (
            <button
              type="button"
              className="tool-btn"
              style={{ width: '100%' }}
              onClick={() => onSaveToPocket?.(obj)}
            >
              <Bookmark size={13} />
              <span>{t('pocket.saveBlock')}</span>
            </button>
          )}
          {canPromote && (
            <>
              <button
                type="button"
                className="tool-btn primary-fill"
                style={{
                  width: '100%',
                  background: 'var(--accent-teal)',
                  borderColor: 'var(--accent-teal)',
                  color: '#ffffff',
                }}
                onClick={() => onPromoteToCard?.(obj)}
              >
                <ArrowUpRight size={13} />
                <span>{t('lienzo.props.promoteToCard')}</span>
              </button>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.35 }}>
                {t('lienzo.props.promoteHint')}
              </span>
            </>
          )}
        </div>
      )}

      {/* Live block options */}
      {obj.type === 'hilo-view' && !disabled && (
        <div className="prop-section">
          {allWeaves && (
            <>
              <div className="sub-label">Hilo origen</div>
              {renderScopedHiloSelect({
                value:
                  obj.sourceHiloId && obj.sourceHiloId !== currentHiloId
                    ? obj.sourceHiloId
                    : '',
                emptyOptionLabel: tp('proj.scope.thisHilo'),
                onChange: (val) => {
                  const nextSourceId = val || undefined;
                  onUpdate(obj.id, {
                    sourceHiloId: nextSourceId,
                    originBlockId: undefined,
                    filterLabels: undefined,
                    visibleColumns: undefined,
                  });
                },
              })}
            </>
          )}
          <div className="sub-label">{t('lienzo.props.liveViewKind')}</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.viewKind || 'table'}
            onChange={(e) => {
              const nextKind = e.target.value as HiloViewKind;
              onUpdate(obj.id, {
                viewKind: nextKind,
                ...(nextKind === 'deck' && !obj.deckSubViews
                  ? { deckSubViews: resolveDeckSubViews() }
                  : {}),
              });
            }}
          >
            <option value="table">{getViewLabel('table')}</option>
            <option value="kanban">{getViewLabel('kanban')}</option>
            <option value="gantt">{getViewLabel('gantt')}</option>
            <option value="doc">{getViewLabel('doc')}</option>
            <option value="calendar">{getViewLabel('calendar')}</option>
            <option value="gallery">{getViewLabel('gallery')}</option>
            <option value="deck">{getViewLabel('deck')}</option>
            <option value="mindmap">{getViewLabel('mindmap')}</option>
          </select>
          {(obj.viewKind || 'table') === 'kanban' && (
            <>
              <div className="sub-label">{t('lienzo.props.liveKanbanGroup')}</div>
              <select
                className="dash-select"
                style={{ width: '100%' }}
                value={obj.groupBy || 'status'}
                onChange={(e) => onUpdate(obj.id, { groupBy: e.target.value as HiloKanbanGroupBy })}
              >
                <option value="status">{t('lienzo.live.groupByStatus')}</option>
                <option value="label">{t('lienzo.live.groupByLabel')}</option>
              </select>
            </>
          )}
          {obj.viewKind === 'deck' && (() => {
            const subViews = resolveDeckSubViews(obj.deckSubViews);
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="sub-label" style={{ margin: 0 }}>
                    {t('lienzo.props.deckPanels')}
                  </span>
                  <div style={{ display: 'flex', gap: 3 }}>
                    <button
                      type="button"
                      className="icon-btn-sm"
                      disabled={subViews.length >= 3}
                      onClick={() => onUpdate(obj.id, { deckSubViews: [...subViews, 'table'] })}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="icon-btn-sm"
                      disabled={subViews.length <= 2}
                      onClick={() => onUpdate(obj.id, { deckSubViews: subViews.slice(0, -1) })}
                    >
                      −
                    </button>
                  </div>
                </div>
                {subViews.map((pv, idx) => (
                  <select
                    key={idx}
                    className="dash-select"
                    style={{ width: '100%', padding: '3px 6px', fontSize: 11 }}
                    value={pv}
                    onChange={(e) => {
                      const next = subViews.map((cur, i) =>
                        i === idx ? (e.target.value as DeckLivePanelKind) : cur
                      );
                      onUpdate(obj.id, { deckSubViews: next });
                    }}
                  >
                    {DECK_LIVE_PANEL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        Panel {idx + 1}: {getViewLabel(opt)}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {obj.type === 'hilo-card' && !disabled && (() => {
        const isExt = Boolean(obj.sourceHiloId && obj.sourceHiloId !== currentHiloId);
        const extWeave = isExt ? allWeaves?.find((w) => w.id === obj.sourceHiloId) : undefined;
        const cardSourceCards = isExt
          ? (extWeave && !extWeave.trashed
              ? extWeave.nodes.filter((n) => n.kind !== 'widget')
              : [])
          : operationalCards;

        return (
          <div className="prop-section">
            {allWeaves && (
              <>
                <div className="sub-label">{tn('nudo.ui.cardHiloOrigin')}</div>
                {renderScopedHiloSelect({
                  value: isExt ? obj.sourceHiloId ?? '' : '',
                  emptyOptionLabel: tp('proj.scope.thisHilo'),
                  marginBottom: 6,
                  onChange: (val) => {
                    const nextSourceId = val || undefined;
                    const nextWeave = nextSourceId
                      ? allWeaves.find((w) => w.id === nextSourceId && !w.trashed)
                      : undefined;
                    const nextCards = nextSourceId
                      ? (nextWeave?.nodes ?? []).filter((n) => n.kind !== 'widget')
                      : operationalCards;
                    const first = nextCards[0];
                    onUpdate(obj.id, {
                      sourceHiloId: nextSourceId,
                      targetCardId: first?.id,
                      ...(first ? { title: first.title } : {}),
                    });
                  },
                })}
              </>
            )}
            <div className="sub-label">{tn('nudo.ui.cardTarget')}</div>
            <select
              className="dash-select"
              style={{ width: '100%' }}
              value={obj.targetCardId || ''}
              onChange={(e) => {
                const card = cardSourceCards.find((c) => c.id === e.target.value);
                onUpdate(obj.id, {
                  targetCardId: e.target.value || undefined,
                  title: card ? card.title : obj.title,
                });
              }}
            >
              <option value="">{t('lienzo.props.selectCard')}</option>
              {cardSourceCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.35 }}>
              {tn('nudo.ui.cardHint')}
            </span>
          </div>
        );
      })()}

      {obj.type === 'hilo-ref' && !disabled && allWeaves && (
        <div className="prop-section">
          <div className="sub-label">{tn('nudo.ui.refHiloTarget')}</div>
          {renderScopedHiloSelect({
            value: obj.targetHiloId || '',
            emptyOptionLabel: t('lienzo.props.selectHilo'),
            includeCurrent: true,
            onChange: (val) => {
              const w = allWeaves.find((item) => item.id === val);
              onUpdate(obj.id, {
                targetHiloId: val || undefined,
                title: w ? w.title : obj.title,
              });
            },
          })}
          <span style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.35 }}>
            {tn('nudo.ui.refHint')}
          </span>
        </div>
      )}

      {/* Nudos reactivos: creación en 1 paso y configuración de receptores */}
      <NudoPropertiesSection
        obj={obj}
        disabled={disabled}
        nudoEval={nudoEval}
        onUpdate={onUpdate}
        onQuickConnectNudo={onQuickConnectNudo}
      />

      {/* Simple / Advanced toggle + Title */}
      <div className="prop-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <span className="sub-label" style={{ margin: 0 }}>
            {typeLabel}
          </span>
          <div style={{ display: 'flex', gap: 3 }}>
            <button
              type="button"
              className="icon-btn-sm"
              style={
                detailTab === 'simple'
                  ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)', borderColor: 'var(--action-primary-bg)' }
                  : undefined
              }
              onClick={() => setDetailTab('simple')}
            >
              {t('lienzo.props.simple')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              style={
                detailTab === 'advanced'
                  ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)', borderColor: 'var(--action-primary-bg)' }
                  : undefined
              }
              onClick={() => setDetailTab('advanced')}
            >
              {t('lienzo.props.advanced')}
            </button>
          </div>
        </div>

        <input
          type="text"
          className="board-title-input"
          value={obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape' ? obj.text || '' : obj.title || ''}
          readOnly={disabled}
          placeholder={t('lienzo.props.titlePlaceholder')}
          onChange={(e) => {
            if (obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape') {
              onUpdate(obj.id, { text: e.target.value });
            } else {
              onUpdate(obj.id, { title: e.target.value });
            }
          }}
        />
      </div>

      {/* Typography (Sticky, Text, Shape) */}
      {hasTypography && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.typography')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              type="number"
              min={10}
              max={40}
              className="board-title-input"
              style={{ width: 54, padding: '4px 6px', fontSize: 11 }}
              value={obj.fontSize || 13}
              aria-label={t('lienzo.props.fontSize')}
              onChange={(e) =>
                onUpdate(obj.id, { fontSize: Math.max(10, Math.min(40, Number(e.target.value) || 13)) })
              }
            />
            <button
              type="button"
              className={`icon-square-btn ${obj.fontWeight === 'bold' ? 'active' : ''}`}
              title={t('lienzo.props.bold')}
              onClick={() => onUpdate(obj.id, { fontWeight: obj.fontWeight === 'bold' ? 'normal' : 'bold' })}
            >
              <Bold size={12} />
            </button>
            <button
              type="button"
              className={`icon-square-btn ${(obj.textAlign || 'left') === 'left' ? 'active' : ''}`}
              title={t('lienzo.props.alignLeft')}
              onClick={() => onUpdate(obj.id, { textAlign: 'left' })}
            >
              <AlignLeft size={12} />
            </button>
            <button
              type="button"
              className={`icon-square-btn ${obj.textAlign === 'center' ? 'active' : ''}`}
              title={t('lienzo.props.alignCenter')}
              onClick={() => onUpdate(obj.id, { textAlign: 'center' })}
            >
              <AlignCenter size={12} />
            </button>
            <button
              type="button"
              className={`icon-square-btn ${obj.textAlign === 'right' ? 'active' : ''}`}
              title={t('lienzo.props.alignRight')}
              onClick={() => onUpdate(obj.id, { textAlign: 'right' })}
            >
              <AlignRight size={12} />
            </button>
            <input
              type="color"
              className="rt-color"
              title={t('lienzo.props.textColor')}
              value={remapDarkColorOr(obj.textColor, '#463f39')}
              onChange={(e) => onUpdate(obj.id, { textColor: e.target.value })}
            />
          </div>
        </div>
      )}

      {/* Bloque II — Marco de Mapa Avanzado (origen y sincronización aditiva) */}
      {obj.type === 'frame' && obj.advancedMapFrame && (() => {
        const isExt = Boolean(obj.sourceHiloId && obj.sourceHiloId !== currentHiloId);
        const extHilo = isExt ? allWeaves?.find((w) => w.id === obj.sourceHiloId) : undefined;
        const sourceLabel = !isExt
          ? tam('amap.props.currentHilo')
          : extHilo
            ? extHilo.trashed
              ? `${extHilo.title} (en papelera)`
              : extHilo.title
            : 'Hilo origen (no disponible)';
        const filterSummaryParts: string[] = [];
        if (obj.filterLabels && obj.filterLabels.length > 0) {
          filterSummaryParts.push(obj.filterLabels.join(', '));
        }
        if (obj.advancedMapFilterStatuses && obj.advancedMapFilterStatuses.length > 0) {
          filterSummaryParts.push(
            obj.advancedMapFilterStatuses.map((s) => getStatusLabel(s)).join(', ')
          );
        }
        return (
          <div className="prop-section">
            <div className="prop-section-title">{tam('amap.props.sectionTitle')}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              <strong>{tam('amap.props.sourceHilo')}:</strong> {sourceLabel}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.35 }}>
              <strong>{tam('amap.props.filtersLabel')}:</strong>{' '}
              {filterSummaryParts.length > 0
                ? filterSummaryParts.join(' · ')
                : tam('amap.props.noFilters')}
            </div>
            {!disabled && onSyncAdvancedMap && (
              <>
                <button
                  type="button"
                  className="tool-btn primary-fill"
                  style={{
                    width: '100%',
                    background: 'var(--accent-teal)',
                    borderColor: 'var(--accent-teal)',
                    color: '#ffffff',
                  }}
                  onClick={() => onSyncAdvancedMap(obj.id)}
                >
                  <span>↻ {tam('amap.props.syncNow')}</span>
                </button>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.3 }}>
                  {tam('amap.props.syncHint')}
                </span>
              </>
            )}
          </div>
        );
      })()}

      {/* Container contents actions (Frame, Swimlanes, Matrix) */}
      {isContainer && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.contents')}</div>
          <button
            type="button"
            className="tool-btn primary-fill"
            style={{ width: '100%' }}
            onClick={() => onAddStickyInside(obj)}
          >
            <Plus size={13} />
            <span>{t('lienzo.props.addSticky')}</span>
          </button>
          <div className="tool-grid-2" style={{ marginTop: 4 }}>
            <button type="button" className="tool-btn" onClick={() => onArrangeInside(obj, 'grid')}>
              <Grid size={12} />
              <span>{t('lienzo.props.grid')}</span>
            </button>
            <button type="button" className="tool-btn" onClick={() => onArrangeInside(obj, 'row')}>
              <Rows3 size={12} />
              <span>{t('lienzo.props.row')}</span>
            </button>
          </div>
          {obj.type === 'swimlanes' && (() => {
            const orient = obj.swimlaneOrientation || 'horizontal';
            const headerSize = clampSwimlaneHeaderSize(
              obj.swimlaneHeaderSize ?? getDefaultSwimlaneHeaderSize(orient),
              orient
            );
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                <div className="sub-label">{t('lienzo.swimlanes.orientation')}</div>
                <div className="tool-grid-2">
                  <button
                    type="button"
                    className={`tool-btn ${orient === 'horizontal' ? 'active' : ''}`}
                    onClick={() =>
                      onUpdate(obj.id, {
                        swimlaneOrientation: 'horizontal',
                        swimlaneHeaderSize: getDefaultSwimlaneHeaderSize('horizontal'),
                      })
                    }
                  >
                    {t('lienzo.swimlanes.horizontal')}
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${orient === 'vertical' ? 'active' : ''}`}
                    onClick={() =>
                      onUpdate(obj.id, {
                        swimlaneOrientation: 'vertical',
                        swimlaneHeaderSize: getDefaultSwimlaneHeaderSize('vertical'),
                      })
                    }
                  >
                    {t('lienzo.swimlanes.vertical')}
                  </button>
                </div>
                <div className="sub-label">
                  {orient === 'vertical'
                    ? t('lienzo.swimlanes.headerHeight')
                    : t('lienzo.swimlanes.headerWidth')}
                </div>
                <input
                  type="number"
                  min={orient === 'vertical' ? 36 : 64}
                  max={orient === 'vertical' ? 180 : 320}
                  className="board-title-input"
                  value={headerSize}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isFinite(num)) {
                      onUpdate(obj.id, {
                        swimlaneHeaderSize: clampSwimlaneHeaderSize(num, orient),
                      });
                    }
                  }}
                />
              </div>
            );
          })()}
          {obj.type === 'matrix' && (() => {
            const curSize = getMatrixSize(obj);
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                <div className="sub-label">{t('lienzo.matrix.format')}</div>
                <div className="tool-grid-2">
                  <button
                    type="button"
                    className={`tool-btn ${curSize === 2 ? 'active' : ''}`}
                    onClick={() => curSize !== 2 && onUpdate(obj.id, buildMatrixResizePatch(obj, 2))}
                  >
                    {t('lienzo.matrix.2x2')}
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${curSize === 3 ? 'active' : ''}`}
                    onClick={() => curSize !== 3 && onUpdate(obj.id, buildMatrixResizePatch(obj, 3))}
                  >
                    {t('lienzo.matrix.3x3')}
                  </button>
                </div>
                <div className="tool-grid-2">
                  <button
                    type="button"
                    className="icon-btn-sm"
                    onClick={() =>
                      onUpdate(obj.id, {
                        title: 'Matriz FODA',
                        matrixSize: 2,
                        rows: [
                          ['Fortalezas', 'Debilidades', 'Oportunidades', 'Amenazas'],
                          obj.rows?.[1] || ['', '', '', ''],
                        ],
                      })
                    }
                  >
                    {t('lienzo.props.swotPreset')}
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    onClick={() =>
                      onUpdate(obj.id, {
                        title: 'Matriz 2×2',
                        matrixSize: 2,
                        rows: [
                          [
                            'Alto impacto / Bajo esfuerzo',
                            'Alto impacto / Alto esfuerzo',
                            'Bajo impacto / Bajo esfuerzo',
                            'Bajo impacto / Alto esfuerzo',
                          ],
                          obj.rows?.[1] || ['', '', '', ''],
                        ],
                      })
                    }
                  >
                    {t('lienzo.props.impactEffort')}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Table / Spreadsheet quick actions */}
      {(obj.type === 'table' || obj.type === 'spreadsheet') && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.tableStructure')}</div>
          <div className="tool-grid-2">
            <button
              type="button"
              className="tool-btn"
              onClick={() => {
                const rows = obj.rows || [['Col A', 'Col B'], ['', '']];
                onUpdate(obj.id, { rows: [...rows, Array.from({ length: rows[0]?.length || 2 }, () => '')] });
              }}
            >
              {t('lienzo.props.addRow')}
            </button>
            <button
              type="button"
              className="tool-btn"
              onClick={() => {
                const rows = obj.rows || [['Col A', 'Col B'], ['', '']];
                onUpdate(obj.id, { rows: rows.map((r, ri) => [...r, ri === 0 ? `Col ${r.length + 1}` : '']) });
              }}
            >
              {t('lienzo.props.addCol')}
            </button>
          </div>
        </div>
      )}

      {/* Bloque I — Tarjeta Web Expandible y Google Drive */}
      {obj.type === 'webpage' && !disabled && (() => {
        const resolved = obj.url ? resolveWebEmbed(obj.url, { driveFolderView: obj.webDriveFolderView }) : null;
        const bookmarkOnly = Boolean(obj.webBookmarkOnly);
        const folderView = obj.webDriveFolderView === 'list' ? 'list' : 'grid';
        return (
          <div className="prop-section">
            <div className="prop-section-title">{tw('web.props.sectionTitle')}</div>
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 7,
                fontSize: 11.5,
                color: 'var(--text-primary)',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <input
                type="checkbox"
                checked={bookmarkOnly}
                onChange={(e) => {
                  const nextBookmark = e.target.checked;
                  onUpdate(obj.id, { webBookmarkOnly: nextBookmark });
                  if (nextBookmark) {
                    onToggleWebExpand?.(obj.id, false);
                  }
                }}
                style={{ marginTop: 2, accentColor: 'var(--action-primary-bg)' }}
              />
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <strong style={{ fontWeight: 700 }}>{tw('web.props.bookmarkToggle')}</strong>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.3 }}>
                  {tw('web.props.bookmarkDesc')}
                </span>
              </span>
            </label>

            {resolved?.supportsFolderView && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div className="sub-label">{tw('web.props.folderViewLabel')}</div>
                <div className="tool-grid-2">
                  <button
                    type="button"
                    className={`tool-btn ${folderView === 'grid' ? 'active' : ''}`}
                    onClick={() => onUpdate(obj.id, { webDriveFolderView: 'grid' })}
                  >
                    {tw('web.drive.grid')}
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${folderView === 'list' ? 'active' : ''}`}
                    onClick={() => onUpdate(obj.id, { webDriveFolderView: 'list' })}
                  >
                    {tw('web.drive.list')}
                  </button>
                </div>
              </div>
            )}

            {resolved && !resolved.blockedSameOrigin && (
              <div className="tool-grid-2">
                {!bookmarkOnly && onToggleWebExpand && (
                  <button
                    type="button"
                    className="tool-btn"
                    onClick={() => onToggleWebExpand(obj.id, !isWebExpanded)}
                  >
                    {isWebExpanded ? tw('web.props.collapseBtn') : tw('web.props.expandBtn')}
                  </button>
                )}
                {onOpenWebFocus && (
                  <button
                    type="button"
                    className="tool-btn primary-fill"
                    style={bookmarkOnly ? { gridColumn: '1 / -1' } : undefined}
                    onClick={() => onOpenWebFocus(obj.id)}
                  >
                    {tw('web.props.focusBtn')}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Shape properties */}
      {obj.type === 'shape' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.shapeStyle')}</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.shapeKind || 'rounded'}
            onChange={(e) => onUpdate(obj.id, { shapeKind: e.target.value as LienzoObject['shapeKind'] })}
          >
            <option value="rect">{t('lienzo.props.shape.rect')}</option>
            <option value="rounded">{t('lienzo.props.shape.rounded')}</option>
            <option value="diamond">{t('lienzo.props.shape.diamond')}</option>
            <option value="ellipse">{t('lienzo.props.shape.ellipse')}</option>
          </select>
        </div>
      )}

      {/* Chart properties */}
      {obj.type === 'chart' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.chartOptions')}</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.chartKind || 'bar'}
            onChange={(e) => onUpdate(obj.id, { chartKind: e.target.value as LienzoObject['chartKind'] })}
          >
            <option value="bar">{t('lienzo.chart.bar')}</option>
            <option value="stacked">{t('lienzo.chart.stacked')}</option>
            <option value="line">{t('lienzo.chart.line')}</option>
            <option value="area">{t('lienzo.chart.area')}</option>
            <option value="pie">{t('lienzo.chart.pie')}</option>
            <option value="donut">{t('lienzo.chart.donut')}</option>
            <option value="scatter">{t('lienzo.chart.scatter')}</option>
            <option value="radar">{t('lienzo.chart.radar')}</option>
            <option value="funnel">{t('lienzo.chart.funnel')}</option>
            <option value="gauge">{t('lienzo.chart.gauge')}</option>
          </select>
          {hiloNodes && (
            <>
              <div className="sub-label">{t('lienzo.chart.dataSource')}</div>
              <select
                className="dash-select"
                style={{ width: '100%' }}
                value={obj.chartBinding?.mode ?? 'manual'}
                onChange={(e) =>
                  onUpdate(obj.id, {
                    chartBinding: {
                      ...(obj.chartBinding ?? {}),
                      mode: e.target.value as ChartBindingMode,
                    },
                  })
                }
              >
                <option value="manual">{t('lienzo.chart.source.manual')}</option>
                <option value="by-status">{t('lienzo.chart.source.byStatus')}</option>
                <option value="by-priority">{t('lienzo.chart.source.byPriority')}</option>
                <option value="by-label">{t('lienzo.chart.source.byLabel')}</option>
              </select>
              {(obj.chartBinding?.mode ?? 'manual') !== 'manual' && allWeaves && (
                <>
                  <div className="sub-label">Hilo origen</div>
                  {renderScopedHiloSelect({
                    value:
                      obj.chartBinding?.sourceHiloId &&
                      obj.chartBinding.sourceHiloId !== currentHiloId
                        ? obj.chartBinding.sourceHiloId
                        : '',
                    emptyOptionLabel: tp('proj.scope.thisHilo'),
                    onChange: (val) => {
                      const nextSourceId = val || undefined;
                      onUpdate(obj.id, {
                        chartBinding: {
                          mode: obj.chartBinding?.mode ?? 'by-status',
                          sourceHiloId: nextSourceId,
                          originBlockId: undefined,
                          filterLabels: undefined,
                        },
                      });
                    },
                  })}
                </>
              )}
            </>
          )}
          {(obj.chartBinding?.mode ?? 'manual') === 'manual' && (
            <button
              type="button"
              className="tool-btn"
              onClick={() => {
                const cur = obj.chartData || [{ label: 'T1', value: 45, value2: 20 }];
                onUpdate(obj.id, { chartData: [...cur, { label: `P${cur.length + 1}`, value: 60, value2: 25 }] });
              }}
            >
              <Plus size={12} />
              <span>{t('lienzo.props.addDataPoint')}</span>
            </button>
          )}
        </div>
      )}

      {/* Diagram properties */}
      {obj.type === 'smartart' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.smartartLayout')}</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.diagramKind || 'process'}
            onChange={(e) => onUpdate(obj.id, { diagramKind: e.target.value })}
          >
            <option value="process">{t('lienzo.diagram.smartart.process')}</option>
            <option value="pyramid">{t('lienzo.diagram.smartart.pyramid')}</option>
            <option value="cycle">{t('lienzo.diagram.smartart.cycle')}</option>
          </select>
        </div>
      )}

      {obj.type === 'hierarchy' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.treeLayout')}</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.diagramKind || 'org'}
            onChange={(e) => onUpdate(obj.id, { diagramKind: e.target.value })}
          >
            <option value="org">{t('lienzo.diagram.hierarchy.org')}</option>
            <option value="mindmap">{t('lienzo.diagram.hierarchy.mindmap')}</option>
          </select>
        </div>
      )}

      {/* Planning & Data properties */}
      {obj.type === 'hub' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.hubView')}</div>
          <div className="tool-grid-2">
            {(['table', 'board', 'timeline', 'dashboard'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`tool-btn ${(obj.hubView || 'table') === v ? 'active' : ''}`}
                style={{ fontSize: 11, padding: '5px 4px' }}
                onClick={() => onUpdate(obj.id, { hubView: v })}
              >
                {hubViewLabels[v]}
              </button>
            ))}
          </div>
        </div>
      )}

      {obj.type === 'equation' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.equationMode')}</div>
          <div className="tool-grid-2">
            <button
              type="button"
              className={`tool-btn ${obj.equationMode === 'calc' ? 'active' : ''}`}
              onClick={() => onUpdate(obj.id, { equationMode: 'calc' })}
            >
              {t('lienzo.plan.calculate')}
            </button>
            <button
              type="button"
              className={`tool-btn ${(obj.equationMode || 'graph') === 'graph' ? 'active' : ''}`}
              onClick={() => onUpdate(obj.id, { equationMode: 'graph' })}
            >
              {t('lienzo.plan.graphFx')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {['sin(x) * 3', 'x^2 / 4', '2 * x + 1'].map((preset) => (
              <button
                key={preset}
                type="button"
                className="icon-btn-sm"
                onClick={() => onUpdate(obj.id, { text: preset, equationMode: 'graph' })}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Embeds URL / Language */}
      {(obj.type === 'video' || obj.type === 'webpage' || obj.type === 'pdf' || obj.type === 'image') && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.sourceUrl')}</div>
          <input
            type="url"
            className="board-title-input"
            value={obj.url && !obj.url.startsWith('data:') && !isMediaUri(obj.url) ? obj.url : ''}
            placeholder={isMediaUri(obj.url) ? t('lienzo.props.localIndexedDb') : 'https://...'}
            onChange={(e) => onUpdate(obj.id, { url: e.target.value })}
          />
        </div>
      )}

      {obj.type === 'code-snippet' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.language')}</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.language || 'javascript'}
            onChange={(e) => onUpdate(obj.id, { language: e.target.value })}
          >
            <option value="javascript">JavaScript</option>
            <option value="typescript">TypeScript</option>
            <option value="python">Python</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="sql">SQL</option>
            <option value="json">JSON</option>
          </select>
        </div>
      )}

      {/* Geometry, Opacity & Rotation (Advanced) */}
      {detailTab === 'advanced' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.positionSize')}</div>
          <div className="prop-geo-grid">
            <label>
              <span>X</span>
              <input type="number" value={obj.x} onChange={(e) => onUpdate(obj.id, { x: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>Y</span>
              <input type="number" value={obj.y} onChange={(e) => onUpdate(obj.id, { y: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>An</span>
              <input
                type="number"
                min={60}
                value={obj.width}
                onChange={(e) => onUpdate(obj.id, { width: Math.max(60, Number(e.target.value) || 60) })}
              />
            </label>
            <label>
              <span>Al</span>
              <input
                type="number"
                min={40}
                value={obj.height}
                onChange={(e) => onUpdate(obj.id, { height: Math.max(40, Number(e.target.value) || 40) })}
              />
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--text-secondary)',
              marginTop: 4,
            }}
          >
            <span>{t('lienzo.props.opacity')}</span>
            <span>{obj.opacity ?? 100}%</span>
          </div>
          <input
            type="range"
            min={15}
            max={100}
            value={obj.opacity ?? 100}
            onChange={(e) => onUpdate(obj.id, { opacity: Number(e.target.value) })}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--text-secondary)',
            }}
          >
            <span>{t('lienzo.props.rotation', { deg: obj.rotation ?? 0 })}</span>
            <button
              type="button"
              className="icon-btn-sm"
              style={{ padding: '1px 5px' }}
              title={t('lienzo.props.resetRotation')}
              onClick={() => onUpdate(obj.id, { rotation: 0 })}
            >
              <RotateCcw size={10} />
            </button>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            value={obj.rotation ?? 0}
            onChange={(e) => onUpdate(obj.id, { rotation: Number(e.target.value) })}
          />
        </div>
      )}

      {/* Diseño visual agrupado: Capa → Borde → Colores (D7 / O5-M2) */}
      {!disabled && (
        <div className="prop-section">
          <div className="sub-label">{t('lienzo.props.layer')}</div>
          <div className="prop-layer-row">
            <button type="button" className="icon-square-btn" title={t('lienzo.props.bringFront')} onClick={() => onLayer(obj.id, 'front')}>
              <ArrowUpToLine size={13} />
            </button>
            <button type="button" className="icon-square-btn" title={t('lienzo.props.bringForward')} onClick={() => onLayer(obj.id, 'forward')}>
              <ArrowUp size={13} />
            </button>
            <button type="button" className="icon-square-btn" title={t('lienzo.props.sendBackward')} onClick={() => onLayer(obj.id, 'backward')}>
              <ArrowDown size={13} />
            </button>
            <button type="button" className="icon-square-btn" title={t('lienzo.props.sendBack')} onClick={() => onLayer(obj.id, 'back')}>
              <ArrowDownToLine size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Border accordion */}
      {!disabled && (
        <div className="prop-section">
          <button type="button" className="accordion-trigger" onClick={() => setBorderOpen((v) => !v)}>
            <span>{t('lienzo.props.border')}</span>
            {borderOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          {borderOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="prop-swatches">
                {DESERT_DUNE_BORDER_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`prop-swatch ${effectiveBorderColor.toLowerCase() === c.toLowerCase() ? 'active' : ''}`}
                    style={{ backgroundColor: c }}
                    aria-label={`Color de borde ${c}`}
                    onClick={() => onUpdate(obj.id, { borderColor: c })}
                  />
                ))}
                <input
                  ref={borderColorInputRef}
                  type="color"
                  className="rt-color"
                  title={t('lienzo.props.borderColor')}
                  value={draftBorderColor ?? effectiveBorderColor}
                  onChange={(e) => setDraftBorderColor(e.target.value)}
                  onBlur={() => {
                    if (draftBorderColor) {
                      onUpdate(obj.id, { borderColor: draftBorderColor });
                      setDraftBorderColor(null);
                    }
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <select
                  className="dash-select"
                  style={{ flex: 1, fontSize: 11, padding: '3px 6px' }}
                  value={obj.borderStyle || 'solid'}
                  onChange={(e) => onUpdate(obj.id, { borderStyle: e.target.value as LienzoObject['borderStyle'] })}
                >
                  <option value="solid">{t('lienzo.props.border.solid')}</option>
                  <option value="dashed">{t('lienzo.props.border.dashed')}</option>
                  <option value="dotted">{t('lienzo.props.border.dotted')}</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={6}
                  className="board-title-input"
                  style={{ width: 44, padding: '3px 5px', fontSize: 11 }}
                  value={effectiveBorderWidth}
                  aria-label={t('lienzo.props.borderWidth')}
                  onChange={(e) =>
                    onUpdate(obj.id, { borderWidth: Math.max(0, Math.min(6, Number(e.target.value) || 0)) })
                  }
                />
                {(obj.borderColor !== undefined ||
                  obj.borderWidth !== undefined ||
                  obj.borderStyle !== undefined) && (
                  <button
                    type="button"
                    className="icon-btn-sm"
                    title={tn('nudo.ui.reset')}
                    onClick={() =>
                      onUpdate(obj.id, {
                        borderColor: undefined,
                        borderWidth: undefined,
                        borderStyle: undefined,
                      })
                    }
                  >
                    <RotateCcw size={11} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Colors accordion */}
      {!disabled && (
        <div className="prop-section">
          <button type="button" className="accordion-trigger" onClick={() => setColorsOpen((v) => !v)}>
            <span>{t('lienzo.props.colors')}</span>
            {colorsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          {colorsOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="prop-swatches">
                {DESERT_DUNE_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`prop-swatch ${obj.color?.toLowerCase() === c.toLowerCase() ? 'active' : ''}`}
                    style={{ backgroundColor: c }}
                    aria-label={`Color ${c}`}
                    onClick={() => onUpdate(obj.id, { color: c })}
                  />
                ))}
                <input
                  ref={fillColorInputRef}
                  type="color"
                  className="rt-color"
                  title={t('lienzo.props.customColor')}
                  value={draftFillColor ?? effectiveFillColor}
                  onChange={(e) => setDraftFillColor(e.target.value)}
                  onBlur={() => {
                    if (draftFillColor) {
                      onUpdate(obj.id, { color: draftFillColor });
                      setDraftFillColor(null);
                    }
                  }}
                />
                {obj.color !== undefined && (
                  <button
                    type="button"
                    className="icon-btn-sm"
                    title={tn('nudo.ui.reset')}
                    onClick={() => onUpdate(obj.id, { color: undefined })}
                  >
                    <RotateCcw size={11} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Export this object (pie absoluto, D7) */}
      <div className="prop-section">
        <div className="sub-label">{t('lienzo.props.exportObject')}</div>
        <div className="prop-layer-row">
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectPng}>
            PNG
          </button>
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectSvg}>
            SVG
          </button>
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectCsv}>
            CSV
          </button>
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectJson}>
            JSON
          </button>
        </div>
      </div>
    </aside>
  );
};

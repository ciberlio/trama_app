import React, { useMemo, useState } from 'react';
import type {
  CardLabelDef,
  DeckPanelItem,
  NodePriority,
  NodeStatus,
  ViewLens,
  WeaveCardNode,
  WeaveFolder,
  WeaveSpace,
} from '../../data/store';
import { filterLiveBlockNodes } from '../../utils/chartBinding';
import { getPriorityLabel, getStatusLabel, getViewLabel, t } from '../../i18n/es';
import type { DeckLivePanelKind, LienzoObject } from '../../types/lienzo';
import {
  collectTablePropertyColumns,
  computeSystemPropertyDisplay,
  findCardProperty,
  isSystemPropertyType,
  upsertCardPropertyValue,
  type TablePropertyColDef,
} from '../../utils/cardProperties';
import { DECK_LIVE_PANEL_OPTIONS, resolveDeckSubViews } from '../../utils/liveMiniViews';
import { formatEsArNumber } from '../../utils/numberFormat';
import {
  computeTableColumnLayout,
  type TableColumnKind,
  type TableColumnSizeSpec,
} from '../../utils/tableColumnSizing';
import { toSafeExternalHref } from '../../utils/urlSafety';
import { FormattedNumberInput } from './FormattedNumberInput';
import {
  LiveMiniCalendarView,
  LiveMiniDocView,
  LiveMiniGalleryView,
  LiveMiniMapView,
} from './LiveHiloMiniViews';

export interface LiveHiloViewWidgetProps {
  obj: LienzoObject;
  hilo: WeaveSpace;
  allWeaves: WeaveSpace[];
  folders: WeaveFolder[];
  cardLabels: CardLabelDef[];
  deckPanels?: DeckPanelItem[];
  readOnly: boolean;
  compact?: boolean;
  onUpdateCard: (hiloId: string, cardId: string, patch: Partial<WeaveCardNode>) => void;
  onUpdateObject?: (id: string, patch: Partial<LienzoObject>) => void;
  onOpenFullView: (view: ViewLens) => void;
  onNavigateToHilo: (hiloId: string, targetView?: ViewLens) => void;
  onRestoreHilo: (hiloId: string) => void;
}

const STATUS_VALUES: NodeStatus[] = ['Backlog', 'In Progress', 'Done'];
const PRIORITY_VALUES: NodePriority[] = ['Low', 'Medium', 'High'];

function parseIsoDay(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function statusColor(status: NodeStatus): string {
  if (status === 'Done') return '#2a9d8f';
  if (status === 'In Progress') return '#ee7c2b';
  return '#3b7a9e';
}

export const LiveHiloViewWidget: React.FC<LiveHiloViewWidgetProps> = ({
  obj,
  hilo,
  allWeaves,
  folders,
  cardLabels,
  deckPanels,
  readOnly,
  compact = false,
  onUpdateCard,
  onUpdateObject,
  onOpenFullView,
  onNavigateToHilo,
  onRestoreHilo,
}) => {
  const [dragCardId, setDragCardId] = useState<string | null>(null);

  const isExternalSource = Boolean(obj.sourceHiloId && obj.sourceHiloId !== hilo.id);
  const externalSource = useMemo(() => {
    if (!isExternalSource || !obj.sourceHiloId) return null;
    return allWeaves.find((w) => w.id === obj.sourceHiloId) ?? null;
  }, [isExternalSource, obj.sourceHiloId, allWeaves]);

  const sourceHilo = useMemo(() => {
    if (isExternalSource) {
      return externalSource ?? hilo;
    }
    return hilo;
  }, [isExternalSource, externalSource, hilo]);

  const effectiveLabels = useMemo(
    () => sourceHilo.cardLabels ?? cardLabels,
    [sourceHilo.cardLabels, cardLabels]
  );

  const filteredCards = useMemo(
    () =>
      filterLiveBlockNodes(sourceHilo.nodes, {
        originBlockId: obj.originBlockId,
        filterLabels: obj.filterLabels,
      }),
    [sourceHilo.nodes, obj.originBlockId, obj.filterLabels]
  );

  const labelByKey = useMemo(() => {
    const map = new Map<string, CardLabelDef>();
    for (const def of effectiveLabels) {
      map.set(def.id.toLowerCase(), def);
      map.set(def.name.toLowerCase(), def);
    }
    return map;
  }, [effectiveLabels]);

  // --- 1. HILO-REF (Referencia viva a otro Hilo) ---
  if (obj.type === 'hilo-ref') {
    const target = allWeaves.find((w) => w.id === obj.targetHiloId);

    if (!target) {
      return (
        <div
          className="lienzo-stub-banner"
          style={{ height: '100%', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <strong style={{ color: 'var(--danger-color)' }}>{t('lienzo.live.hiloUnavailable')}</strong>
          <span>{t('lienzo.live.hiloUnavailableHint')}</span>
        </div>
      );
    }

    if (target.trashed) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            height: '100%',
            gap: 8,
            padding: 4,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-secondary)' }}>
              {target.title}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
              {target.description}
            </div>
          </div>
          <button
            type="button"
            className="tool-btn primary-fill"
            disabled={readOnly}
            onClick={() => onRestoreHilo(target.id)}
          >
            {t('lienzo.live.inTrashRestore')}
          </button>
        </div>
      );
    }

    const folder = folders.find((f) => f.id === target.folderId) ?? null;
    const opsCards = target.nodes.filter((n) => n.kind !== 'widget');
    const doneCards = opsCards.filter((n) => n.status === 'Done').length;
    const pct = opsCards.length > 0 ? Math.round((doneCards / opsCards.length) * 100) : 0;

    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          height: '100%',
          gap: 8,
          padding: 4,
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: 10,
                fontWeight: 600,
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: folder?.color || '#8a7768',
                }}
              />
              {folder?.name || t('space.unfiled')}
            </span>
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 600 }}>
              {t('lienzo.live.cardsCount', { count: opsCards.length })}
            </span>
          </div>

          <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)' }}>
            {target.title}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div
              style={{
                width: '100%',
                height: 7,
                borderRadius: 999,
                background: 'var(--bg-surface-2)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  background: '#2a9d8f',
                  borderRadius: 999,
                  transition: 'width 0.2s ease',
                }}
              />
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              {t('lienzo.live.progress', { done: doneCards, total: opsCards.length, pct })}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="tool-btn primary-fill"
          onClick={() => onNavigateToHilo(target.id)}
        >
          {t('lienzo.live.openHilo')}
        </button>
      </div>
    );
  }

  // --- 2. HILO-CARD (Tarjeta operativa viva individual) ---
  if (obj.type === 'hilo-card') {
    // O-M2: evaluar missing / trashed antes de buscar la tarjeta para evitar fallback engañoso
    if (isExternalSource) {
      if (!externalSource) {
        return (
          <div
            className="lienzo-stub-banner"
            style={{ height: '100%', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: 12 }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <strong style={{ color: 'var(--danger-color)', fontSize: 12 }}>
              {t('lienzo.live.hiloUnavailable')}
            </strong>
            <span style={{ fontSize: 11 }}>{t('lienzo.live.hiloUnavailableHint')}</span>
          </div>
        );
      }

      if (externalSource.trashed) {
        return (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              textAlign: 'center',
              height: '100%',
              gap: 8,
              padding: 12,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <strong style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {externalSource.title}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Hilo origen en papelera
            </span>
            {!readOnly && (
              <button
                type="button"
                className="tool-btn primary-fill"
                onClick={() => onRestoreHilo(externalSource.id)}
              >
                {t('lienzo.live.inTrashRestore')}
              </button>
            )}
          </div>
        );
      }
    }

    const card = sourceHilo.nodes.find((n) => n.id === obj.targetCardId && n.kind !== 'widget');

    if (!card) {
      return (
        <div
          className="lienzo-stub-banner"
          style={{ height: '100%', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <strong style={{ color: 'var(--danger-color)' }}>{t('lienzo.live.cardDeleted')}</strong>
          <span>{t('lienzo.live.cardDeletedHint')}</span>
        </div>
      );
    }

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {isExternalSource && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              fontSize: 10,
              color: '#1f7a6f',
              fontWeight: 600,
            }}
          >
            <span
              style={{
                padding: '1px 7px',
                borderRadius: 999,
                background: 'rgba(42, 157, 143, 0.12)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={sourceHilo.title}
            >
              De: {sourceHilo.title}
            </span>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <input
            type="text"
            className="board-title-input"
            style={{ fontSize: 12, fontWeight: 700, padding: '4px 7px' }}
            value={card.title}
            readOnly={readOnly}
            onChange={(e) => onUpdateCard(sourceHilo.id, card.id, { title: e.target.value })}
          />
          {!readOnly && (
            <button
              type="button"
              className="icon-btn-sm"
              style={{ whiteSpace: 'nowrap' }}
              onClick={() =>
                isExternalSource
                  ? onNavigateToHilo(sourceHilo.id)
                  : onOpenFullView('mindmap')
              }
            >
              {isExternalSource ? 'Abrir Hilo' : t('lienzo.live.openInVistas')}
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
          <select
            className="dash-select"
            style={{ padding: '3px 5px', fontSize: 10.5 }}
            value={card.status}
            disabled={readOnly}
            onChange={(e) =>
              onUpdateCard(sourceHilo.id, card.id, { status: e.target.value as NodeStatus })
            }
          >
            {STATUS_VALUES.map((st) => (
              <option key={st} value={st}>
                {getStatusLabel(st)}
              </option>
            ))}
          </select>

          <select
            className="dash-select"
            style={{ padding: '3px 5px', fontSize: 10.5 }}
            value={card.priority}
            disabled={readOnly}
            onChange={(e) =>
              onUpdateCard(sourceHilo.id, card.id, { priority: e.target.value as NodePriority })
            }
          >
            {PRIORITY_VALUES.map((pr) => (
              <option key={pr} value={pr}>
                {getPriorityLabel(pr)}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="board-title-input"
            style={{ padding: '2px 4px', fontSize: 10 }}
            value={card.dueDate || ''}
            readOnly={readOnly}
            onChange={(e) => onUpdateCard(sourceHilo.id, card.id, { dueDate: e.target.value })}
          />
        </div>

        <textarea
          value={card.notes || ''}
          readOnly={readOnly}
          placeholder={t('lienzo.live.notesPlaceholder')}
          onChange={(e) => onUpdateCard(sourceHilo.id, card.id, { notes: e.target.value })}
          style={{
            flex: 1,
            width: '100%',
            padding: 6,
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 6,
            fontSize: 11.5,
            lineHeight: 1.45,
            resize: 'none',
            outline: 'none',
          }}
        />
      </div>
    );
  }

  // --- 3. HILO-VIEW (Mini-vistas ligeras sincronizadas en vivo) ---
  // R1 + R2-M1: evaluar 'missing' / 'trashed' para bloques cruzados antes de subdividir deck
  if (isExternalSource) {
    if (!externalSource) {
      return (
        <div
          className="lienzo-stub-banner"
          style={{ height: '100%', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: 12 }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <strong style={{ color: 'var(--danger-color)', fontSize: 12 }}>
            {t('lienzo.live.hiloUnavailable')}
          </strong>
          <span style={{ fontSize: 11 }}>{t('lienzo.live.hiloUnavailableHint')}</span>
        </div>
      );
    }

    if (externalSource.trashed) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            height: '100%',
            gap: 8,
            padding: 12,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <strong style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {externalSource.title}
          </strong>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Hilo origen en papelera
          </span>
          {!readOnly && (
            <button
              type="button"
              className="tool-btn primary-fill"
              onClick={() => onRestoreHilo(externalSource.id)}
            >
              {t('lienzo.live.inTrashRestore')}
            </button>
          )}
        </div>
      );
    }
  }

  const viewKind = obj.viewKind || 'table';

  const headerBar = (targetFullView: ViewLens, extraBadge?: string) =>
    compact ? null : (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        <span
          style={{
            padding: '2px 7px',
            borderRadius: 999,
            background: 'rgba(42, 157, 143, 0.14)',
            color: '#1f7a6f',
            fontSize: 10,
            fontWeight: 700,
          }}
        >
          {t('lienzo.chart.liveBadge')} · {t('lienzo.live.cardsCount', { count: filteredCards.length })}
        </span>
        {isExternalSource && externalSource && (
          <span
            title={externalSource.title}
            style={{
              padding: '2px 7px',
              borderRadius: 999,
              background: 'rgba(59, 122, 158, 0.12)',
              color: '#2c5f7c',
              fontSize: 10,
              fontWeight: 600,
              maxWidth: 160,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {externalSource.title}
          </span>
        )}
        {(obj.originBlockId || (obj.filterLabels && obj.filterLabels.length > 0)) && (
          <span
            style={{
              padding: '2px 6px',
              borderRadius: 999,
              background: 'var(--bg-surface-2)',
              color: 'var(--text-muted)',
              fontSize: 10,
              fontWeight: 600,
            }}
          >
            {t('lienzo.live.filteredByBlock')}
          </span>
        )}
        {extraBadge && (
          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>
            {extraBadge}
          </span>
        )}
      </div>
      <button
        type="button"
        className="icon-btn-sm"
        onClick={() =>
          isExternalSource && externalSource
            ? onNavigateToHilo(externalSource.id, targetFullView)
            : onOpenFullView(targetFullView)
        }
      >
        {isExternalSource ? 'Abrir en Hilo origen' : t('lienzo.live.openFullView')} ↗
      </button>
    </div>
  );

  // 3d. Mini-Documento
  if (viewKind === 'doc') {
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {headerBar('doc')}
        <LiveMiniDocView
          cards={filteredCards}
          hiloId={sourceHilo.id}
          labelByKey={labelByKey}
          readOnly={readOnly}
          compact={compact}
          onUpdateCard={onUpdateCard}
        />
      </div>
    );
  }

  // 3e. Mini-Calendario
  if (viewKind === 'calendar') {
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {headerBar('calendar')}
        <LiveMiniCalendarView cards={filteredCards} labelByKey={labelByKey} />
      </div>
    );
  }

  // 3f. Mini-Galería
  if (viewKind === 'gallery') {
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {headerBar('gallery')}
        <LiveMiniGalleryView cards={filteredCards} labelByKey={labelByKey} />
      </div>
    );
  }

  // 3g. Mini-Mapa ligero solo visualización (con zoom/paneo interno en Lienzo, estático en Entramado)
  if (viewKind === 'mindmap') {
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {headerBar('mindmap')}
        <LiveMiniMapView
          cards={filteredCards}
          edges={sourceHilo.edges}
          interactive={!readOnly}
        />
      </div>
    );
  }

  // 3h. Mini-Deck configurable (2-3 mini-vistas lado a lado)
  if (viewKind === 'deck') {
    const subViews = resolveDeckSubViews(obj.deckSubViews, deckPanels);
    const updatePanelAt = (idx: number, nextView: DeckLivePanelKind) => {
      if (readOnly || !onUpdateObject) return;
      const next = subViews.map((v, i) => (i === idx ? nextView : v));
      onUpdateObject(obj.id, { deckSubViews: next });
    };

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {headerBar('deck', `${subViews.length} paneles`)}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: `repeat(${subViews.length}, minmax(160px, 1fr))`,
            gap: 6,
            overflowX: 'auto',
          }}
        >
          {subViews.map((panelKind, idx) => (
            <div
              key={`${panelKind}-${idx}`}
              style={{
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                padding: 6,
                borderRadius: 8,
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-subtle)',
                overflow: 'hidden',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                {!readOnly && onUpdateObject ? (
                  <select
                    className="dash-select"
                    style={{ padding: '2px 5px', fontSize: 10.5, width: '100%' }}
                    value={panelKind}
                    onChange={(e) => updatePanelAt(idx, e.target.value as DeckLivePanelKind)}
                  >
                    {DECK_LIVE_PANEL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {getViewLabel(opt)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {getViewLabel(panelKind)}
                  </span>
                )}
              </div>
              <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
                <LiveHiloViewWidget
                  obj={{ ...obj, viewKind: panelKind }}
                  hilo={hilo}
                  allWeaves={allWeaves}
                  folders={folders}
                  cardLabels={effectiveLabels}
                  readOnly={readOnly}
                  compact
                  onUpdateCard={onUpdateCard}
                  onOpenFullView={onOpenFullView}
                  onNavigateToHilo={onNavigateToHilo}
                  onRestoreHilo={onRestoreHilo}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 3a. Mini-Tabla (soporta M6 `visibleColumns` con edición inline y nombres nativos)
  if (viewKind === 'table') {
    const requestedCols =
      obj.visibleColumns && obj.visibleColumns.length > 0
        ? obj.visibleColumns.map((c) => c.trim()).filter(Boolean).slice(0, 5)
        : [];

    if (requestedCols.length > 0) {
      const propColDefs = collectTablePropertyColumns(filteredCards, effectiveLabels);
      const colDefByKey = new Map<string, TablePropertyColDef>();
      for (const def of propColDefs) {
        colDefByKey.set(def.name.trim().toLowerCase(), def);
      }

      const hasExplicitStatusCol = requestedCols.some(
        (c) => c.toLowerCase() === 'estado' || c.toLowerCase() === 'status'
      );
      const showTrailingStatus = requestedCols.length <= 4 && !hasExplicitStatusCol;

      const resolveCustomColKind = (colName: string): TableColumnKind => {
        const lower = colName.toLowerCase();
        if (lower === 'vencimiento' || lower === 'due') return 'due';
        if (lower === 'estado' || lower === 'status') return 'status';
        if (lower === 'prioridad' || lower === 'priority') return 'priority';
        const def = colDefByKey.get(lower);
        switch (def?.type) {
          case 'checkbox':
            return 'checkbox';
          case 'number':
            return 'number';
          case 'date':
            return 'date';
          case 'select':
            return 'select';
          case 'url':
            return 'url';
          case 'multiselect':
            return 'multiselect';
          default:
            return 'text';
        }
      };

      const sampleCellTextForWidth = (
        card: WeaveCardNode,
        colName: string,
        kind: TableColumnKind
      ): string => {
        const lower = colName.toLowerCase();
        if (lower === 'vencimiento' || lower === 'due') return card.dueDate || '';
        if (lower === 'estado' || lower === 'status') return getStatusLabel(card.status);
        if (lower === 'prioridad' || lower === 'priority') return getPriorityLabel(card.priority);
        const existingProp = findCardProperty(card, colName);
        if (!existingProp || existingProp.value === undefined || existingProp.value === null) {
          return '';
        }
        if (kind === 'number') {
          if (typeof existingProp.value === 'number' && Number.isFinite(existingProp.value)) {
            return formatEsArNumber(existingProp.value);
          }
          const rawStr = String(existingProp.value).trim();
          const asNum = Number(rawStr);
          return rawStr !== '' && Number.isFinite(asNum) ? formatEsArNumber(asNum) : rawStr;
        }
        if (Array.isArray(existingProp.value)) return existingProp.value.join(' ');
        return String(existingProp.value);
      };

      const customTableSpecs: TableColumnSizeSpec[] = [
        {
          key: '__title__',
          header: t('lienzo.live.colTitle'),
          kind: 'title',
          sampleValues: filteredCards.map((c) => c.title),
          isTitle: true,
        },
        ...requestedCols.map((colName) => {
          const kind = resolveCustomColKind(colName);
          return {
            key: `col:${colName}`,
            header: colName,
            kind,
            sampleValues: filteredCards.map((c) => sampleCellTextForWidth(c, colName, kind)),
          };
        }),
        ...(showTrailingStatus
          ? [
              {
                key: '__status__',
                header: t('lienzo.live.colStatus'),
                kind: 'status' as const,
                sampleValues: filteredCards.map((c) => getStatusLabel(c.status)),
              },
            ]
          : []),
      ];
      const customTableLayout = computeTableColumnLayout(customTableSpecs);

      const renderCustomCell = (card: WeaveCardNode, colName: string) => {
        const lower = colName.toLowerCase();

        if (lower === 'vencimiento' || lower === 'due') {
          return (
            <input
              type="date"
              className="table-cell-input"
              style={{ fontSize: 10 }}
              value={card.dueDate || ''}
              readOnly={readOnly}
              onChange={(e) => onUpdateCard(sourceHilo.id, card.id, { dueDate: e.target.value })}
            />
          );
        }

        if (lower === 'estado' || lower === 'status') {
          return (
            <select
              className="dash-select"
              style={{ padding: '1px 4px', fontSize: 10.5, width: '100%', minWidth: 0 }}
              value={card.status}
              disabled={readOnly}
              onChange={(e) =>
                onUpdateCard(sourceHilo.id, card.id, {
                  status: e.target.value as NodeStatus,
                })
              }
            >
              {STATUS_VALUES.map((st) => (
                <option key={st} value={st}>
                  {getStatusLabel(st)}
                </option>
              ))}
            </select>
          );
        }

        if (lower === 'prioridad' || lower === 'priority') {
          return (
            <select
              className="dash-select"
              style={{ padding: '1px 4px', fontSize: 10.5, width: '100%', minWidth: 0 }}
              value={card.priority}
              disabled={readOnly}
              onChange={(e) =>
                onUpdateCard(sourceHilo.id, card.id, {
                  priority: e.target.value as NodePriority,
                })
              }
            >
              {PRIORITY_VALUES.map((pr) => (
                <option key={pr} value={pr}>
                  {getPriorityLabel(pr)}
                </option>
              ))}
            </select>
          );
        }

        const existingProp = findCardProperty(card, colName);
        const colDef: TablePropertyColDef = colDefByKey.get(lower) ?? {
          id: `prop:${colName}`,
          name: colName,
          type: existingProp?.type ?? 'text',
          options: existingProp?.options,
          isSystem: isSystemPropertyType(existingProp?.type ?? 'text'),
        };
        const effectiveType = existingProp?.type ?? colDef.type;

        if (isSystemPropertyType(effectiveType)) {
          return (
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {computeSystemPropertyDisplay(card, sourceHilo.edges, effectiveType)}
            </span>
          );
        }

        const commitProp = (
          nextValue: string | number | boolean | string[],
          extraOptions?: string[]
        ) => {
          if (readOnly) return;
          const nextProps = upsertCardPropertyValue(
            card,
            { ...colDef, type: effectiveType },
            nextValue,
            extraOptions
          );
          onUpdateCard(sourceHilo.id, card.id, { properties: nextProps });
        };

        if (effectiveType === 'checkbox') {
          const checked = Boolean(existingProp?.value);
          return (
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 10.5,
                cursor: readOnly ? 'default' : 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={readOnly}
                onChange={(e) => commitProp(e.target.checked)}
              />
              <span>{checked ? 'Sí' : 'No'}</span>
            </label>
          );
        }

        if (effectiveType === 'number') {
          return (
            <FormattedNumberInput
              className="table-cell-input"
              style={{ fontSize: 10.5 }}
              value={
                typeof existingProp?.value === 'number' || typeof existingProp?.value === 'string'
                  ? existingProp.value
                  : ''
              }
              readOnly={readOnly}
              placeholder="0"
              onCommit={(nextVal) => commitProp(nextVal)}
            />
          );
        }

        if (effectiveType === 'date') {
          const dateVal = typeof existingProp?.value === 'string' ? existingProp.value : '';
          return (
            <input
              type="date"
              className="table-cell-input"
              style={{ fontSize: 10 }}
              value={dateVal}
              readOnly={readOnly}
              onChange={(e) => commitProp(e.target.value)}
            />
          );
        }

        if (effectiveType === 'select') {
          const selVal = typeof existingProp?.value === 'string' ? existingProp.value : '';
          const options = Array.from(
            new Set([
              ...(existingProp?.options ?? colDef.options ?? []),
              ...(selVal ? [selVal] : []),
            ])
          );
          return (
              <select
                className="dash-select"
                style={{ padding: '1px 4px', fontSize: 10.5, width: '100%', minWidth: 0 }}
                value={selVal}
              disabled={readOnly}
              onChange={(e) => commitProp(e.target.value, options)}
            >
              <option value="">—</option>
              {options.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          );
        }

        if (effectiveType === 'url') {
          const urlVal = typeof existingProp?.value === 'string' ? existingProp.value : '';
          const safeHref = toSafeExternalHref(urlVal);
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <input
                type="url"
                size={1}
                className="table-cell-input"
                style={{ fontSize: 10.5, flex: 1, minWidth: 0 }}
                value={urlVal}
                readOnly={readOnly}
                placeholder="https://..."
                onChange={(e) => commitProp(e.target.value)}
              />
              {safeHref && (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('lienzo.live.openDoc')}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: '#3b7a9e',
                    textDecoration: 'none',
                    padding: '0 3px',
                    flexShrink: 0,
                  }}
                >
                  ↗
                </a>
              )}
            </div>
          );
        }

        if (effectiveType === 'multiselect') {
          const values = Array.isArray(existingProp?.value) ? existingProp.value : [];
          if (values.length === 0) {
            return <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>—</span>;
          }
          return (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              {values.map((item) => (
                <span
                  key={item}
                  style={{
                    padding: '1px 5px',
                    borderRadius: 999,
                    fontSize: 9.5,
                    fontWeight: 600,
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {item}
                </span>
              ))}
            </div>
          );
        }

        // text / user / relation
        const textVal =
          existingProp?.value === undefined || Array.isArray(existingProp.value)
            ? ''
            : String(existingProp.value);
        return (
          <input
            type="text"
            size={1}
            className="table-cell-input"
            style={{ fontSize: 10.5, minWidth: 0 }}
            value={textVal}
            readOnly={readOnly}
            onChange={(e) => commitProp(e.target.value)}
          />
        );
      };

      return (
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {headerBar('table')}
          {filteredCards.length === 0 ? (
            <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>
              {t('lienzo.live.emptyCards')}
            </div>
          ) : (
            <div style={{ flex: 1, overflow: 'auto' }}>
              <table
                className="mini-table is-auto-sized"
                style={{
                  tableLayout: 'fixed',
                  width: customTableLayout.totalWidthPx,
                  minWidth: '100%',
                }}
              >
                <colgroup>
                  {/* O5b-A2: único <col /> elástico en Tarjeta; el resto queda clavado al ancho calculado */}
                  <col />
                  {requestedCols.map((colName) => (
                    <col
                      key={colName}
                      style={{ width: `${customTableLayout.widthsByKey[`col:${colName}`]}px` }}
                    />
                  ))}
                  {showTrailingStatus && (
                    <col style={{ width: `${customTableLayout.widthsByKey.__status__}px` }} />
                  )}
                </colgroup>
                <thead>
                  <tr>
                    <th title={t('lienzo.live.colTitle')}>{t('lienzo.live.colTitle')}</th>
                    {requestedCols.map((colName) => (
                      <th key={colName} title={colName}>
                        {colName}
                      </th>
                    ))}
                    {showTrailingStatus && (
                      <th title={t('lienzo.live.colStatus')}>{t('lienzo.live.colStatus')}</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredCards.map((card) => (
                    <tr key={card.id}>
                      <td>
                        <input
                          type="text"
                          size={1}
                          className="table-cell-input"
                          value={card.title}
                          readOnly={readOnly}
                          onChange={(e) =>
                            onUpdateCard(sourceHilo.id, card.id, { title: e.target.value })
                          }
                        />
                      </td>
                      {requestedCols.map((colName) => (
                        <td key={colName}>{renderCustomCell(card, colName)}</td>
                      ))}
                      {showTrailingStatus && (
                        <td>
                          <select
                            className="dash-select"
                            style={{ padding: '1px 4px', fontSize: 10.5, width: '100%', minWidth: 0 }}
                            value={card.status}
                            disabled={readOnly}
                            onChange={(e) =>
                              onUpdateCard(sourceHilo.id, card.id, {
                                status: e.target.value as NodeStatus,
                              })
                            }
                          >
                            {STATUS_VALUES.map((st) => (
                              <option key={st} value={st}>
                                {getStatusLabel(st)}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    const defaultTableLayout = computeTableColumnLayout([
      {
        key: '__title__',
        header: t('lienzo.live.colTitle'),
        kind: 'title',
        sampleValues: filteredCards.map((c) => c.title),
        isTitle: true,
      },
      {
        key: '__status__',
        header: t('lienzo.live.colStatus'),
        kind: 'status',
        sampleValues: filteredCards.map((c) => getStatusLabel(c.status)),
      },
      {
        key: '__priority__',
        header: t('lienzo.live.colPriority'),
        kind: 'priority',
        sampleValues: filteredCards.map((c) => getPriorityLabel(c.priority)),
      },
      {
        key: '__due__',
        header: t('lienzo.live.colDue'),
        kind: 'due',
        sampleValues: filteredCards.map((c) => c.dueDate || ''),
      },
    ]);

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {headerBar('table')}
        {filteredCards.length === 0 ? (
          <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>
            {t('lienzo.live.emptyCards')}
          </div>
        ) : (
          <div style={{ flex: 1, overflow: 'auto' }}>
            <table
              className="mini-table is-auto-sized"
              style={{
                tableLayout: 'fixed',
                width: defaultTableLayout.totalWidthPx,
                minWidth: '100%',
              }}
            >
              <colgroup>
                <col />
                <col style={{ width: `${defaultTableLayout.widthsByKey.__status__}px` }} />
                <col style={{ width: `${defaultTableLayout.widthsByKey.__priority__}px` }} />
                <col style={{ width: `${defaultTableLayout.widthsByKey.__due__}px` }} />
              </colgroup>
              <thead>
                <tr>
                  <th title={t('lienzo.live.colTitle')}>{t('lienzo.live.colTitle')}</th>
                  <th title={t('lienzo.live.colStatus')}>{t('lienzo.live.colStatus')}</th>
                  <th title={t('lienzo.live.colPriority')}>{t('lienzo.live.colPriority')}</th>
                  <th title={t('lienzo.live.colDue')}>{t('lienzo.live.colDue')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredCards.map((card) => (
                  <tr key={card.id}>
                    <td>
                      <input
                        type="text"
                        size={1}
                        className="table-cell-input"
                        value={card.title}
                        readOnly={readOnly}
                        onChange={(e) =>
                          onUpdateCard(sourceHilo.id, card.id, { title: e.target.value })
                        }
                      />
                    </td>
                    <td>
                      <select
                        className="dash-select"
                        style={{ padding: '1px 4px', fontSize: 10.5, width: '100%', minWidth: 0 }}
                        value={card.status}
                        disabled={readOnly}
                        onChange={(e) =>
                          onUpdateCard(sourceHilo.id, card.id, {
                            status: e.target.value as NodeStatus,
                          })
                        }
                      >
                        {STATUS_VALUES.map((st) => (
                          <option key={st} value={st}>
                            {getStatusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="dash-select"
                        style={{ padding: '1px 4px', fontSize: 10.5, width: '100%', minWidth: 0 }}
                        value={card.priority}
                        disabled={readOnly}
                        onChange={(e) =>
                          onUpdateCard(sourceHilo.id, card.id, {
                            priority: e.target.value as NodePriority,
                          })
                        }
                      >
                        {PRIORITY_VALUES.map((pr) => (
                          <option key={pr} value={pr}>
                            {getPriorityLabel(pr)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="date"
                        className="table-cell-input"
                        style={{ fontSize: 10 }}
                        value={card.dueDate || ''}
                        readOnly={readOnly}
                        onChange={(e) =>
                          onUpdateCard(sourceHilo.id, card.id, { dueDate: e.target.value })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // 3b. Mini-Kanban (soporta groupBy: 'status' | 'label' y columnOrder exacto)
  if (viewKind === 'kanban') {
    const groupBy = obj.groupBy || 'status';

    type LiveKanbanCol = { key: string; title: string; color?: string; cards: WeaveCardNode[] };
    const columns: LiveKanbanCol[] = [];

    if (groupBy === 'status') {
      const order: NodeStatus[] =
        obj.columnOrder && obj.columnOrder.length > 0
          ? (obj.columnOrder.filter((k): k is NodeStatus =>
              STATUS_VALUES.includes(k as NodeStatus)
            ) as NodeStatus[])
          : STATUS_VALUES;
      const finalOrder = order.length > 0 ? order : STATUS_VALUES;
      for (const st of finalOrder) {
        columns.push({
          key: st,
          title: getStatusLabel(st),
          color: statusColor(st),
          cards: filteredCards.filter((c) => c.status === st),
        });
      }
    } else {
      const orderedKeys: string[] = [];
      const seen = new Set<string>();
      for (const colKey of obj.columnOrder ?? []) {
        const trimmed = colKey.trim();
        if (trimmed && !seen.has(trimmed.toLowerCase())) {
          seen.add(trimmed.toLowerCase());
          orderedKeys.push(trimmed);
        }
      }
      let hasUnlabeled = false;
      for (const card of filteredCards) {
        const lbl = (card.label ?? '').trim();
        if (!lbl) {
          hasUnlabeled = true;
        } else if (!seen.has(lbl.toLowerCase())) {
          seen.add(lbl.toLowerCase());
          orderedKeys.push(lbl);
        }
      }
      if (orderedKeys.length === 0 && !hasUnlabeled) {
        for (const def of effectiveLabels.slice(0, 3)) {
          orderedKeys.push(def.name);
        }
      }
      for (const colKey of orderedKeys) {
        const def = labelByKey.get(colKey.toLowerCase());
        columns.push({
          key: colKey,
          title: def?.name ?? colKey,
          color: def?.color,
          cards: filteredCards.filter(
            (c) => (c.label ?? '').trim().toLowerCase() === colKey.toLowerCase()
          ),
        });
      }
      if (hasUnlabeled) {
        columns.push({
          key: '',
          title: t('lienzo.live.noLabel'),
          color: '#8a7768',
          cards: filteredCards.filter((c) => !(c.label ?? '').trim()),
        });
      }
    }

    const moveCardToColumn = (cardId: string, colKey: string) => {
      if (readOnly) return;
      if (groupBy === 'status') {
        onUpdateCard(sourceHilo.id, cardId, { status: colKey as NodeStatus });
      } else {
        onUpdateCard(sourceHilo.id, cardId, { label: colKey || undefined });
      }
    };

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {headerBar(
          'kanban',
          groupBy === 'label' ? t('lienzo.live.groupByLabel') : t('lienzo.live.groupByStatus')
        )}
        <div className="mini-kanban" style={{ flex: 1, overflowX: 'auto' }}>
          {columns.map((col, ci) => (
            <div
              key={col.key || '__none__'}
              className="mini-kanban-col"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragCardId) {
                  moveCardToColumn(dragCardId, col.key);
                  setDragCardId(null);
                }
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: 10.5 }}>
                  {col.color && (
                    <span style={{ width: 7, height: 7, borderRadius: 999, background: col.color }} />
                  )}
                  {col.title}
                </span>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{col.cards.length}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1, overflowY: 'auto' }}>
                {col.cards.map((card) => (
                  <div
                    key={card.id}
                    className="mini-kanban-card"
                    draggable={!readOnly}
                    onDragStart={() => setDragCardId(card.id)}
                  >
                    <div style={{ fontWeight: 600, fontSize: 11, color: 'var(--text-primary)' }}>
                      {card.title}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: 4,
                        fontSize: 9.5,
                        color: 'var(--text-muted)',
                      }}
                    >
                      <span>{getPriorityLabel(card.priority)}</span>
                      {!readOnly && (
                        <div style={{ display: 'flex', gap: 2 }}>
                          {ci > 0 && (
                            <button
                              type="button"
                              className="icon-btn-sm"
                              style={{ padding: '0px 4px', fontSize: 10 }}
                              title={t('lienzo.plan.moveLeft')}
                              onClick={() => moveCardToColumn(card.id, columns[ci - 1].key)}
                            >
                              ←
                            </button>
                          )}
                          {ci < columns.length - 1 && (
                            <button
                              type="button"
                              className="icon-btn-sm"
                              style={{ padding: '0px 4px', fontSize: 10 }}
                              title={t('lienzo.plan.moveRight')}
                              onClick={() => moveCardToColumn(card.id, columns[ci + 1].key)}
                            >
                              →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 3c. Mini-Gantt
  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const spans = filteredCards.map((card, idx) => {
    const startMs = parseIsoDay(card.startDate) ?? parseIsoDay(card.dueDate) ?? nowMs + idx * dayMs;
    const endRaw = parseIsoDay(card.dueDate) ?? startMs + 3 * dayMs;
    const endMs = Math.max(startMs + dayMs, endRaw);
    return { card, startMs, endMs };
  });

  const minMs = spans.length > 0 ? Math.min(...spans.map((s) => s.startMs)) : nowMs;
  const maxMs = spans.length > 0 ? Math.max(...spans.map((s) => s.endMs)) : nowMs + 14 * dayMs;
  const totalRange = Math.max(dayMs, maxMs - minMs);

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {headerBar('gantt')}
      {spans.length === 0 ? (
        <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>
          {t('lienzo.live.emptyCards')}
        </div>
      ) : (
        <div style={{ flex: 1, overflow: 'auto' }}>
          {spans.map(({ card, startMs, endMs }) => {
            const leftPct = Math.max(0, Math.min(88, ((startMs - minMs) / totalRange) * 100));
            const widthPct = Math.max(12, Math.min(100 - leftPct, ((endMs - startMs) / totalRange) * 100));
            const progressPct = card.status === 'Done' ? 100 : card.status === 'In Progress' ? 50 : 10;
            return (
              <div key={card.id} className="gantt-row" style={{ gridTemplateColumns: '115px 1fr' }}>
                <span
                  title={card.title}
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}
                >
                  {card.title}
                </span>
                <div className="gantt-track" style={{ height: 20 }}>
                  <div
                    className="gantt-bar"
                    title={`${card.startDate || ''} → ${card.dueDate || ''}`}
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      background: statusColor(card.status),
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${progressPct}%`,
                        background: 'rgba(255,255,255,0.24)',
                      }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        left: 5,
                        fontSize: 9.5,
                        color: '#ffffff',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {getStatusLabel(card.status)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

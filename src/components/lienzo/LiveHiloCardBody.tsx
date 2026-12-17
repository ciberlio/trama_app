import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CardLabelDef,
  CardProperty,
  NodePriority,
  NodeStatus,
  ViewLens,
  WeaveCardNode,
  WeaveSpace,
} from '../../data/store';
import { getPriorityLabel, getStatusLabel, t } from '../../i18n/es';
import { tam } from '../../i18n/advancedMapEs';
import {
  computeSystemPropertyDisplay,
  isSystemPropertyType,
} from '../../utils/cardProperties';
import { newId } from '../../utils/ids';
import { formatEsArNumber } from '../../utils/numberFormat';
import { toSafeExternalHref } from '../../utils/urlSafety';
import { UrlQuickPreviewButton } from '../web/WebQuickPreviewContext';
import { FormattedNumberInput } from './FormattedNumberInput';
import { useRegisterFlush } from './flushRegistry';

const STATUS_VALUES: NodeStatus[] = ['Backlog', 'In Progress', 'Done'];
const PRIORITY_VALUES: NodePriority[] = ['Low', 'Medium', 'High'];

interface CardDraftInputProps {
  value: string;
  readOnly: boolean;
  type?: 'text' | 'url';
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  onCommit: (nextVal: string) => void;
}

/**
 * Input controlado localmente con commit en onBlur/Enter + flush en desmontaje/pagehide (A-2).
 * Evita disparar `evaluateLienzoNudos` en cada pulsación de tecla.
 */
const CardDraftInput: React.FC<CardDraftInputProps> = ({
  value,
  readOnly,
  type = 'text',
  placeholder,
  className,
  style,
  onCommit,
}) => {
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(draft);
  const committedRef = useRef(value);
  const onCommitRef = useRef(onCommit);
  draftRef.current = draft;
  committedRef.current = value;
  onCommitRef.current = onCommit;

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const flush = () => {
    if (!readOnly && draftRef.current !== committedRef.current) {
      committedRef.current = draftRef.current;
      onCommitRef.current(draftRef.current);
    }
  };

  useRegisterFlush(flush);

  return (
    <input
      type={type}
      className={className}
      style={style}
      value={draft}
      readOnly={readOnly}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={flush}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          flush();
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(committedRef.current);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
};

interface CardDraftTextareaProps {
  value: string;
  readOnly: boolean;
  placeholder?: string;
  className?: string;
  onCommit: (nextVal: string) => void;
}

const CardDraftTextarea: React.FC<CardDraftTextareaProps> = ({
  value,
  readOnly,
  placeholder,
  className,
  onCommit,
}) => {
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(draft);
  const committedRef = useRef(value);
  const onCommitRef = useRef(onCommit);
  draftRef.current = draft;
  committedRef.current = value;
  onCommitRef.current = onCommit;

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const flush = () => {
    if (!readOnly && draftRef.current !== committedRef.current) {
      committedRef.current = draftRef.current;
      onCommitRef.current(draftRef.current);
    }
  };

  useRegisterFlush(flush);

  return (
    <textarea
      className={className}
      value={draft}
      readOnly={readOnly}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={flush}
    />
  );
};

function formatPropSummaryValue(prop: CardProperty): string | null {
  if (prop.value === undefined || prop.value === null) return null;
  if (typeof prop.value === 'boolean') return prop.value ? 'Sí' : 'No';
  if (Array.isArray(prop.value)) {
    const joined = prop.value.map((v) => v.trim()).filter(Boolean).join(', ');
    return joined || null;
  }
  if (typeof prop.value === 'number') {
    return Number.isFinite(prop.value) ? formatEsArNumber(prop.value) : null;
  }
  const str = String(prop.value).trim();
  if (!str) return null;
  if (prop.type === 'number') {
    const parsed = Number(str);
    return Number.isFinite(parsed) ? formatEsArNumber(parsed) : str;
  }
  if (prop.type === 'url') {
    return str.replace(/^https?:\/\//i, '').slice(0, 26);
  }
  return str.length > 26 ? `${str.slice(0, 25)}…` : str;
}

export interface LiveHiloCardBodyProps {
  card: WeaveCardNode;
  sourceHilo: WeaveSpace;
  isExternalSource: boolean;
  labelByKey: Map<string, CardLabelDef>;
  readOnly: boolean;
  onUpdateCard: (hiloId: string, cardId: string, patch: Partial<WeaveCardNode>) => void;
  onOpenFullView: (view: ViewLens) => void;
  onNavigateToHilo: (hiloId: string, targetView?: ViewLens) => void;
}

export const LiveHiloCardBody: React.FC<LiveHiloCardBodyProps> = ({
  card,
  sourceHilo,
  isExternalSource,
  labelByKey,
  readOnly,
  onUpdateCard,
  onOpenFullView,
  onNavigateToHilo,
}) => {
  const [activeTab, setActiveTab] = useState<'summary' | 'props'>('summary');
  const [newCheckText, setNewCheckText] = useState('');

  const propsList = card.properties ?? [];
  const checklist = card.checklist ?? [];
  const doneCheckCount = checklist.filter((c) => c.done).length;
  const totalDetailsCount = propsList.length + checklist.length;

  const labelDef = card.label ? labelByKey.get(card.label.trim().toLowerCase()) : undefined;

  const summaryProps = useMemo(() => {
    const out: { id: string; name: string; display: string }[] = [];
    for (const p of propsList) {
      if (isSystemPropertyType(p.type)) continue;
      const display = formatPropSummaryValue(p);
      if (!display) continue;
      out.push({ id: p.id, name: p.name, display });
      if (out.length >= 3) break;
    }
    return out;
  }, [propsList]);

  // M-3: enlaces directos de la tarjeta (`card.url` y `card.media?.url`)
  const directLinks = useMemo(() => {
    const list: { key: string; label: string; href: string }[] = [];
    const safeCardUrl = toSafeExternalHref(card.url);
    if (safeCardUrl) {
      list.push({ key: 'card-url', label: tam('amap.card.linkLabel'), href: safeCardUrl });
    }
    const safeMediaUrl = toSafeExternalHref(card.media?.url);
    if (safeMediaUrl && safeMediaUrl !== safeCardUrl) {
      list.push({
        key: 'media-url',
        label: card.media?.name?.trim() || tam('amap.card.mediaLinkLabel'),
        href: safeMediaUrl,
      });
    }
    return list;
  }, [card.url, card.media?.url, card.media?.name]);

  const updatePropValue = (
    propId: string,
    nextValue: string | number | boolean | string[]
  ) => {
    if (readOnly) return;
    const nextProps = propsList.map((p) =>
      p.id === propId ? { ...p, value: nextValue } : p
    );
    onUpdateCard(sourceHilo.id, card.id, { properties: nextProps });
  };

  const toggleChecklistItem = (itemId: string) => {
    if (readOnly) return;
    const next = checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c));
    onUpdateCard(sourceHilo.id, card.id, { checklist: next });
  };

  const removeChecklistItem = (itemId: string) => {
    if (readOnly) return;
    const next = checklist.filter((c) => c.id !== itemId);
    onUpdateCard(sourceHilo.id, card.id, { checklist: next });
  };

  const handleAddChecklistItem = () => {
    if (readOnly) return;
    const trimmed = newCheckText.trim();
    if (!trimmed) return;
    const next = [...checklist, { id: newId('chk'), text: trimmed, done: false }];
    setNewCheckText('');
    onUpdateCard(sourceHilo.id, card.id, { checklist: next });
  };

  return (
    <div
      className="live-card-body"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Fila superior: origen, etiqueta, tabs Resumen/Propiedades y acceso al Hilo */}
      <div className="live-card-top-bar">
        <div className="live-card-badges">
          {isExternalSource && (
            <span className="live-card-source-pill" title={sourceHilo.title}>
              De: {sourceHilo.title}
            </span>
          )}
          {card.label && (
            <span className="live-card-label-pill">
              <span
                className="live-card-label-dot"
                style={{ backgroundColor: labelDef?.color ?? '#ee7c2b' }}
              />
              <span>{card.label}</span>
            </span>
          )}
        </div>

        <div className="live-card-top-actions">
          <div className="live-card-tabs">
            <button
              type="button"
              className={`live-card-tab ${activeTab === 'summary' ? 'active' : ''}`}
              onClick={() => setActiveTab('summary')}
            >
              {tam('amap.card.tabSummary')}
            </button>
            <button
              type="button"
              className={`live-card-tab ${activeTab === 'props' ? 'active' : ''}`}
              onClick={() => setActiveTab('props')}
            >
              {totalDetailsCount > 0
                ? tam('amap.card.tabPropsCount', { count: totalDetailsCount })
                : tam('amap.card.tabProps')}
            </button>
          </div>
          {!readOnly && (
            <button
              type="button"
              className="icon-btn-sm"
              style={{ whiteSpace: 'nowrap', fontSize: 10 }}
              title={isExternalSource ? tam('amap.card.openHilo') : t('lienzo.live.openInVistas')}
              onClick={() =>
                isExternalSource
                  ? onNavigateToHilo(sourceHilo.id)
                  : onOpenFullView('mindmap')
              }
            >
              ↗
            </button>
          )}
        </div>
      </div>

      {/* Estado, Prioridad y Vencimiento */}
      <div className="live-card-meta-grid">
        <select
          className="dash-select live-card-select"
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
          className="dash-select live-card-select"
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
          className="board-title-input live-card-date"
          value={card.dueDate || ''}
          readOnly={readOnly}
          onChange={(e) => onUpdateCard(sourceHilo.id, card.id, { dueDate: e.target.value })}
        />
      </div>

      {/* Región inferior conmutable (A-2: flex:1; min-height:0) */}
      {activeTab === 'summary' ? (
        <div className="live-card-summary-region">
          <CardDraftInput
            className="board-title-input live-card-title-input"
            value={card.title}
            readOnly={readOnly}
            onCommit={(nextTitle) => {
              const trimmed = nextTitle.trim();
              if (trimmed && trimmed !== card.title) {
                onUpdateCard(sourceHilo.id, card.id, { title: trimmed });
              }
            }}
          />

          {(summaryProps.length > 0 || checklist.length > 0 || directLinks.length > 0) && (
            <div className="live-card-pills-row">
              {checklist.length > 0 && (
                <button
                  type="button"
                  className="live-card-check-pill"
                  onClick={() => setActiveTab('props')}
                  title={tam('amap.card.checklistTitle')}
                >
                  ✓ {tam('amap.card.checklistBadge', { done: doneCheckCount, total: checklist.length })}
                </button>
              )}
              {summaryProps.map((sp) => (
                <span key={sp.id} className="live-card-prop-pill" title={`${sp.name}: ${sp.display}`}>
                  <strong>{sp.name}:</strong> {sp.display}
                </span>
              ))}
              {directLinks.map((lnk) => (
                <span key={lnk.key} className="live-card-link-pill">
                  <span className="live-card-link-label">{lnk.label}</span>
                  {!readOnly && <UrlQuickPreviewButton url={lnk.href} title={lnk.label} />}
                  <a
                    href={lnk.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={lnk.href}
                    className="live-card-link-ext"
                  >
                    ↗
                  </a>
                </span>
              ))}
            </div>
          )}

          <CardDraftTextarea
            className="live-card-notes lienzo-inner-scroll"
            value={card.notes || ''}
            readOnly={readOnly}
            placeholder={tam('amap.card.notesPlaceholder')}
            onCommit={(nextNotes) => onUpdateCard(sourceHilo.id, card.id, { notes: nextNotes })}
          />
        </div>
      ) : (
        <div className="live-card-props-region lienzo-inner-scroll">
          {propsList.length === 0 && checklist.length === 0 && readOnly && (
            <div className="live-card-empty-hint">{tam('amap.card.noProps')}</div>
          )}

          {propsList.length > 0 && (
            <div className="live-card-props-list">
              {propsList.map((prop) => {
                if (isSystemPropertyType(prop.type)) {
                  return (
                    <div key={prop.id} className="live-card-prop-row">
                      <span className="live-card-prop-name">{prop.name}</span>
                      <span className="live-card-prop-system">
                        {computeSystemPropertyDisplay(card, sourceHilo.edges, prop.type)}
                      </span>
                    </div>
                  );
                }

                if (prop.type === 'checkbox') {
                  const checked = Boolean(prop.value);
                  return (
                    <div key={prop.id} className="live-card-prop-row">
                      <span className="live-card-prop-name">{prop.name}</span>
                      <label className="live-card-prop-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={readOnly}
                          onChange={(e) => updatePropValue(prop.id, e.target.checked)}
                        />
                        <span>{checked ? 'Sí' : 'No'}</span>
                      </label>
                    </div>
                  );
                }

                if (prop.type === 'number') {
                  return (
                    <div key={prop.id} className="live-card-prop-row">
                      <span className="live-card-prop-name">{prop.name}</span>
                      <FormattedNumberInput
                        className="board-title-input live-card-prop-input"
                        value={
                          typeof prop.value === 'number' || typeof prop.value === 'string'
                            ? prop.value
                            : ''
                        }
                        readOnly={readOnly}
                        placeholder="0"
                        onCommit={(nextNum) => updatePropValue(prop.id, nextNum)}
                      />
                    </div>
                  );
                }

                if (prop.type === 'date') {
                  return (
                    <div key={prop.id} className="live-card-prop-row">
                      <span className="live-card-prop-name">{prop.name}</span>
                      <input
                        type="date"
                        className="board-title-input live-card-prop-input"
                        value={typeof prop.value === 'string' ? prop.value : ''}
                        readOnly={readOnly}
                        onChange={(e) => updatePropValue(prop.id, e.target.value)}
                      />
                    </div>
                  );
                }

                if (prop.type === 'select') {
                  const val = typeof prop.value === 'string' ? prop.value : '';
                  const opts = Array.from(
                    new Set([...(prop.options ?? []), ...(val ? [val] : [])])
                  );
                  return (
                    <div key={prop.id} className="live-card-prop-row">
                      <span className="live-card-prop-name">{prop.name}</span>
                      <select
                        className="dash-select live-card-prop-input"
                        value={val}
                        disabled={readOnly}
                        onChange={(e) => updatePropValue(prop.id, e.target.value)}
                      >
                        <option value="">—</option>
                        {opts.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (prop.type === 'multiselect') {
                  const selected = Array.isArray(prop.value) ? prop.value : [];
                  const opts = Array.from(new Set([...(prop.options ?? []), ...selected]));
                  return (
                    <div key={prop.id} className="live-card-prop-row vertical">
                      <span className="live-card-prop-name">{prop.name}</span>
                      <div className="live-card-multi-chips">
                        {opts.map((opt) => {
                          const active = selected.includes(opt);
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={readOnly}
                              className={`live-card-multi-chip ${active ? 'active' : ''}`}
                              onClick={() => {
                                const next = active
                                  ? selected.filter((item) => item !== opt)
                                  : [...selected, opt];
                                updatePropValue(prop.id, next);
                              }}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                if (prop.type === 'url') {
                  const strVal = typeof prop.value === 'string' ? prop.value : '';
                  const safeHref = toSafeExternalHref(strVal);
                  return (
                    <div key={prop.id} className="live-card-prop-row">
                      <span className="live-card-prop-name">{prop.name}</span>
                      <div className="live-card-prop-url-wrap">
                        <CardDraftInput
                          type="url"
                          className="board-title-input live-card-prop-input"
                          value={strVal}
                          readOnly={readOnly}
                          placeholder="https://..."
                          onCommit={(nextUrl) => updatePropValue(prop.id, nextUrl)}
                        />
                        {safeHref && (
                          <>
                            {!readOnly && (
                              <UrlQuickPreviewButton url={safeHref} title={prop.name} />
                            )}
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={safeHref}
                              className="live-card-link-ext"
                            >
                              ↗
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  );
                }

                // text / user / relation fallback
                const strVal =
                  prop.value === undefined || Array.isArray(prop.value)
                    ? ''
                    : String(prop.value);
                return (
                  <div key={prop.id} className="live-card-prop-row">
                    <span className="live-card-prop-name">{prop.name}</span>
                    <CardDraftInput
                      className="board-title-input live-card-prop-input"
                      value={strVal}
                      readOnly={readOnly}
                      placeholder={prop.type === 'user' ? '@persona' : '…'}
                      onCommit={(nextVal) => updatePropValue(prop.id, nextVal)}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Checklist interactivo */}
          {(checklist.length > 0 || !readOnly) && (
            <div className="live-card-checklist">
              <div className="live-card-checklist-head">
                <span>{tam('amap.card.checklistTitle')}</span>
                {checklist.length > 0 && (
                  <span>
                    {tam('amap.card.checklistBadge', {
                      done: doneCheckCount,
                      total: checklist.length,
                    })}
                  </span>
                )}
              </div>
              {checklist.map((item) => (
                <div key={item.id} className="live-card-check-item">
                  <label className="live-card-check-label">
                    <input
                      type="checkbox"
                      checked={item.done}
                      disabled={readOnly}
                      onChange={() => toggleChecklistItem(item.id)}
                    />
                    <span className={item.done ? 'done' : ''}>{item.text}</span>
                  </label>
                  {!readOnly && (
                    <button
                      type="button"
                      className="live-card-check-del"
                      aria-label={t('common.delete')}
                      onClick={() => removeChecklistItem(item.id)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              {!readOnly && (
                <div className="live-card-check-add">
                  <input
                    type="text"
                    className="board-title-input live-card-prop-input"
                    value={newCheckText}
                    placeholder={tam('amap.card.addChecklistPlaceholder')}
                    onChange={(e) => setNewCheckText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklistItem();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="icon-btn-sm"
                    disabled={!newCheckText.trim()}
                    onClick={handleAddChecklistItem}
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

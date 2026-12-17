import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CardProperty,
  NodePriority,
  NodeStatus,
  WeaveCardNode,
} from '../../../data/store';
import { getPriorityLabel, getStatusLabel } from '../../../i18n/es';
import { tn } from '../../../i18n/nudosEs';
import type { LienzoObject } from '../../../types/lienzo';
import { newId } from '../../../utils/ids';
import {
  coercePropertyWriteValue,
  getNudoRowFieldValue,
  resolveCardPropertySchema,
  type NudoRow,
  type NudoTableEvalResult,
} from '../../../utils/nudoEngine';
import { formatEsArNumber } from '../../../utils/numberFormat';
import {
  computeTableColumnLayout,
  type TableColumnKind,
  type TableColumnSizeSpec,
} from '../../../utils/tableColumnSizing';
import { toSafeExternalHref } from '../../../utils/urlSafety';
import { UrlQuickPreviewButton } from '../../web/WebQuickPreviewContext';
import { FormattedNumberInput } from '../FormattedNumberInput';
import { useRegisterFlush } from '../flushRegistry';

interface NudoTableWidgetProps {
  obj: LienzoObject;
  evalResult?: NudoTableEvalResult;
  allObjects: LienzoObject[];
  readOnly: boolean;
  onUpdateCard?: (hiloId: string, cardId: string, patch: Partial<WeaveCardNode>) => void;
  onUpdateObject?: (id: string, patch: Partial<LienzoObject>) => void;
  onNavigateToHilo?: (hiloId: string) => void;
  onSelectObject?: (id: string) => void;
}

/**
 * Input de texto/número con borrador local, commit en onBlur/Enter y registro en flushRegistry (C3).
 */
const DraftCellInput: React.FC<{
  value: string;
  type?: 'text' | 'number' | 'date';
  readOnly: boolean;
  placeholder?: string;
  onCommit: (nextValue: string) => void;
}> = ({ value, type = 'text', readOnly, placeholder, onCommit }) => {
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(draft);
  const committedRef = useRef(value);
  draftRef.current = draft;
  committedRef.current = value;

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const flush = () => {
    if (draftRef.current !== committedRef.current) {
      committedRef.current = draftRef.current;
      onCommit(draftRef.current);
    }
  };

  useRegisterFlush(flush);

  return (
    <input
      type={type}
      size={type === 'text' ? 1 : undefined}
      className="nudo-cell-input"
      value={draft}
      readOnly={readOnly}
      placeholder={placeholder}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={flush}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(committedRef.current);
          e.currentTarget.blur();
        }
      }}
    />
  );
};

export const NudoTableWidget: React.FC<NudoTableWidgetProps> = ({
  obj,
  evalResult,
  allObjects,
  readOnly,
  onUpdateCard,
  onUpdateObject,
  onNavigateToHilo,
  onSelectObject,
}) => {
  const [search, setSearch] = useState('');
  const cfg = obj.nudoTableConfig ?? {};
  const showSource = cfg.showSourceColumn !== false;

  const visibleRows = useMemo(() => {
    const base = evalResult?.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((row) => {
      if (row.title.toLowerCase().includes(q)) return true;
      if (row.sourceLabel.toLowerCase().includes(q)) return true;
      if ((row.label ?? '').toLowerCase().includes(q)) return true;
      for (const v of Object.values(row.props)) {
        if (v !== undefined && v !== null && String(v).toLowerCase().includes(q)) {
          return true;
        }
      }
      return false;
    });
  }, [evalResult?.rows, search]);

  // O5b-A2 + O5b-M2.2 + O5b-B3: calcular anchos sobre evalResult.rows sin filtrar por search
  const nudoTableLayout = useMemo(() => {
    const allRows = evalResult?.rows ?? [];
    const cols = evalResult?.columns ?? [];
    const sampleRows = allRows.slice(0, 60);

    const inferColKind = (colName: string): TableColumnKind => {
      let detected: TableColumnKind | null = null;
      for (const row of sampleRows) {
        if (!row.card) continue;
        const realName = row.originRef.fieldOriginMap[colName.toLowerCase()] ?? colName;
        const schema = resolveCardPropertySchema(row.card, realName, row.sourceCardLabels);
        let mapped: TableColumnKind = 'text';
        if (
          schema.type === 'checkbox' ||
          schema.type === 'number' ||
          schema.type === 'date' ||
          schema.type === 'select' ||
          schema.type === 'multiselect' ||
          schema.type === 'url'
        ) {
          mapped = schema.type;
        }
        if (detected === null) {
          detected = mapped;
        } else if (detected !== mapped) {
          return 'text';
        }
      }
      return detected ?? 'text';
    };

    const specs: TableColumnSizeSpec[] = [
      ...(showSource
        ? [
            {
              key: '__source__',
              header: tn('nudo.table.sourceCol'),
              kind: 'source' as const,
              sampleValues: sampleRows.map((r) => r.sourceLabel),
            },
          ]
        : []),
      {
        key: '__title__',
        header: tn('nudo.table.titleCol'),
        kind: 'title',
        sampleValues: sampleRows.map((r) => r.title),
        isTitle: true,
      },
      {
        key: '__status__',
        header: tn('nudo.table.statusCol'),
        kind: 'status',
        sampleValues: sampleRows.map((r) => (r.status ? getStatusLabel(r.status) : '')),
      },
      {
        key: '__priority__',
        header: tn('nudo.table.priorityCol'),
        kind: 'priority',
        sampleValues: sampleRows.map((r) => (r.priority ? getPriorityLabel(r.priority) : '')),
      },
      {
        key: '__due__',
        header: tn('nudo.table.dueCol'),
        kind: 'due',
        sampleValues: sampleRows.map((r) => r.dueDate ?? ''),
      },
      {
        key: '__label__',
        header: tn('nudo.table.labelCol'),
        kind: 'label',
        sampleValues: sampleRows.map((r) => r.label ?? ''),
      },
      ...cols.map((col) => {
        const kind = inferColKind(col);
        const sampleValues = sampleRows.map((r) => {
          const val = getNudoRowFieldValue(r, col);
          if (val === undefined || val === null) return '';
          if (kind === 'number') {
            if (typeof val === 'number' && Number.isFinite(val)) {
              return formatEsArNumber(val);
            }
            const rawStr = String(val).trim();
            const asNum = Number(rawStr);
            return rawStr !== '' && Number.isFinite(asNum) ? formatEsArNumber(asNum) : rawStr;
          }
          if (Array.isArray(val)) return val.join(' ');
          return String(val);
        });
        return {
          key: `col:${col}`,
          header: col,
          kind,
          sampleValues,
        };
      }),
    ];

    return computeTableColumnLayout(specs);
  }, [evalResult?.rows, evalResult?.columns, showSource]);

  if (!evalResult || evalResult.status === 'empty') {
    return (
      <div className="nudo-empty-state" onPointerDown={(e) => e.stopPropagation()}>
        <strong>{tn('nudo.add.table')}</strong>
        <span>{tn('nudo.empty.table')}</span>
      </div>
    );
  }

  if (evalResult.status === 'cycle-error' || evalResult.status === 'depth-error') {
    return (
      <div className="nudo-error-state" onPointerDown={(e) => e.stopPropagation()}>
        <span>
          {evalResult.status === 'cycle-error' ? tn('nudo.error.cycle') : tn('nudo.error.depth')}
        </span>
      </div>
    );
  }

  const columns = evalResult.columns;

  const commitCardProp = (row: NudoRow, colName: string, rawVal: string | boolean) => {
    if (readOnly || !onUpdateCard || !row.card || !row.originRef.sourceHiloId) return;
    const realName = row.originRef.fieldOriginMap[colName.toLowerCase()] ?? colName;
    const rawStr = typeof rawVal === 'boolean' ? (rawVal ? 'true' : 'false') : rawVal;
    const coerced = coercePropertyWriteValue(row.card, realName, rawStr, row.sourceCardLabels);
    if (!coerced.ok || !coerced.property) return;

    const currentProps = row.card.properties ?? [];
    const propKey = realName.trim().toLowerCase();
    const idx = currentProps.findIndex((p) => p.name.trim().toLowerCase() === propKey);
    let nextProps: CardProperty[];
    if (idx >= 0) {
      nextProps = currentProps.map((p, i) =>
        i === idx
          ? {
              ...p,
              value: coerced.property!.value,
              ...(coerced.property!.options ? { options: coerced.property!.options } : {}),
            }
          : p
      );
    } else {
      nextProps = [...currentProps, { ...coerced.property, id: newId('prop') }];
    }
    onUpdateCard(row.originRef.sourceHiloId, row.card.id, { properties: nextProps });
  };

  // O-A1: commit interactivo para celdas numéricas permitiendo vaciado `''` y guardando `number` puro
  const commitCardNumericProp = (row: NudoRow, colName: string, nextVal: number | '') => {
    if (readOnly || !onUpdateCard || !row.card || !row.originRef.sourceHiloId) return;
    const realName = row.originRef.fieldOriginMap[colName.toLowerCase()] ?? colName;
    const currentProps = row.card.properties ?? [];
    const propKey = realName.trim().toLowerCase();
    const idx = currentProps.findIndex((p) => p.name.trim().toLowerCase() === propKey);
    let nextProps: CardProperty[];
    if (idx >= 0) {
      nextProps = currentProps.map((p, i) =>
        i === idx ? { ...p, type: 'number', value: nextVal } : p
      );
    } else {
      nextProps = [
        ...currentProps,
        { id: newId('prop'), name: realName, type: 'number', value: nextVal },
      ];
    }
    onUpdateCard(row.originRef.sourceHiloId, row.card.id, { properties: nextProps });
  };

  const commitTableCell = (row: NudoRow, colName: string, nextVal: string) => {
    if (readOnly || !onUpdateObject || row.originRef.rowIndex === undefined) return;
    const srcObj = allObjects.find((o) => o.id === row.originRef.sourceObjectId);
    if (!srcObj?.rows || srcObj.rows.length <= row.originRef.rowIndex) return;

    const realName = row.originRef.fieldOriginMap[colName.toLowerCase()] ?? colName;
    const colIdx = row.tableColIndexMap?.[realName.toLowerCase()];
    if (colIdx === undefined) return;

    const nextRows = srcObj.rows.map((r, ri) =>
      ri === row.originRef.rowIndex
        ? r.map((cell, ci) => (ci === colIdx ? nextVal : cell))
        : [...r]
    );
    onUpdateObject(srcObj.id, { rows: nextRows });
  };

  const renderCustomCell = (row: NudoRow, colName: string) => {
    if (row.originRef.sourceKind === 'table-row') {
      const val = getNudoRowFieldValue(row, colName);
      const strVal = val === undefined || val === null ? '' : String(val);
      return (
        <DraftCellInput
          value={strVal}
          readOnly={readOnly}
          onCommit={(nextVal) => commitTableCell(row, colName, nextVal)}
        />
      );
    }

    if (!row.card || !row.originRef.sourceHiloId) {
      return <span className="nudo-cell-muted">—</span>;
    }

    const realName = row.originRef.fieldOriginMap[colName.toLowerCase()] ?? colName;
    const schema = resolveCardPropertySchema(row.card, realName, row.sourceCardLabels);

    // M1 + R3: si la propiedad no existe ni en card.properties ni en CardLabelDef.defaultProperties -> deshabilitado
    if (!schema.inSchema) {
      return (
        <span className="nudo-cell-muted" title="Propiedad no definida en el esquema de este Hilo">
          —
        </span>
      );
    }

    const rawVal = schema.existingProp?.value;

    if (schema.type === 'checkbox') {
      const checked = Boolean(rawVal);
      return (
        <label className="nudo-cell-check" onPointerDown={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={checked}
            disabled={readOnly}
            onChange={(e) => commitCardProp(row, colName, e.target.checked)}
          />
          <span>{checked ? 'Sí' : 'No'}</span>
        </label>
      );
    }

    if (schema.type === 'select') {
      const strVal = rawVal === undefined || rawVal === null ? '' : String(rawVal);
      const opts = schema.options ?? [];
      return (
        <select
          className="nudo-cell-select"
          value={strVal}
          disabled={readOnly}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => commitCardProp(row, colName, e.target.value)}
        >
          <option value="">—</option>
          {opts.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
          {strVal && !opts.includes(strVal) && <option value={strVal}>{strVal}</option>}
        </select>
      );
    }

    if (schema.type === 'url') {
      const strVal = rawVal === undefined || rawVal === null ? '' : String(rawVal);
      const safeHref = toSafeExternalHref(strVal);
      return (
        <div className="nudo-cell-url" onPointerDown={(e) => e.stopPropagation()}>
          <DraftCellInput
            value={strVal}
            readOnly={readOnly}
            placeholder="https://..."
            onCommit={(nextVal) => commitCardProp(row, colName, nextVal)}
          />
          {safeHref && (
            <>
              {!readOnly && <UrlQuickPreviewButton url={safeHref} title={colName} />}
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="nudo-url-link"
                title={safeHref}
              >
                ↗
              </a>
            </>
          )}
        </div>
      );
    }

    if (schema.type === 'date') {
      const strVal = rawVal === undefined || rawVal === null ? '' : String(rawVal);
      return (
        <DraftCellInput
          type="date"
          value={strVal}
          readOnly={readOnly}
          onCommit={(nextVal) => commitCardProp(row, colName, nextVal)}
        />
      );
    }

    if (schema.type === 'number') {
      return (
        <FormattedNumberInput
          className="nudo-cell-input"
          value={
            typeof rawVal === 'number' || typeof rawVal === 'string'
              ? rawVal
              : ''
          }
          readOnly={readOnly}
          onCommit={(nextVal) => commitCardNumericProp(row, colName, nextVal)}
        />
      );
    }

    const strVal = Array.isArray(rawVal)
      ? rawVal.join(', ')
      : rawVal === undefined || rawVal === null
        ? ''
        : String(rawVal);

    return (
      <DraftCellInput
        value={strVal}
        readOnly={readOnly}
        onCommit={(nextVal) => commitCardProp(row, colName, nextVal)}
      />
    );
  };

  return (
    <div className="nudo-widget nudo-table-widget">
      <div className="nudo-widget-bar" onPointerDown={(e) => e.stopPropagation()}>
        <span className="nudo-badge-teal">
          {tn('nudo.table.sourcesBadge', {
            sources: evalResult.sourceCount,
            rows: evalResult.rows.length,
          })}
        </span>
        {evalResult.deduplicatedCount > 0 && (
          <span className="nudo-badge-muted">
            {tn('nudo.table.dedupNotice', { count: evalResult.deduplicatedCount })}
          </span>
        )}
        {!readOnly && (
          <input
            type="text"
            className="nudo-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tn('nudo.table.searchPlaceholder', { count: evalResult.rows.length })}
          />
        )}
      </div>

      <div className="nudo-scroll-body">
        <table
          className="nudo-table"
          style={{
            tableLayout: 'fixed',
            width: nudoTableLayout.totalWidthPx,
            minWidth: '100%',
          }}
        >
          <colgroup>
            {showSource && (
              <col style={{ width: `${nudoTableLayout.widthsByKey.__source__}px` }} />
            )}
            {/* O5b-A2: único <col /> elástico en Título */}
            <col />
            <col style={{ width: `${nudoTableLayout.widthsByKey.__status__}px` }} />
            <col style={{ width: `${nudoTableLayout.widthsByKey.__priority__}px` }} />
            <col style={{ width: `${nudoTableLayout.widthsByKey.__due__}px` }} />
            <col style={{ width: `${nudoTableLayout.widthsByKey.__label__}px` }} />
            {columns.map((col) => (
              <col
                key={col}
                style={{ width: `${nudoTableLayout.widthsByKey[`col:${col}`]}px` }}
              />
            ))}
          </colgroup>
          <thead>
            <tr>
              {showSource && <th title={tn('nudo.table.sourceCol')}>{tn('nudo.table.sourceCol')}</th>}
              <th title={tn('nudo.table.titleCol')}>{tn('nudo.table.titleCol')}</th>
              <th title={tn('nudo.table.statusCol')}>{tn('nudo.table.statusCol')}</th>
              <th title={tn('nudo.table.priorityCol')}>{tn('nudo.table.priorityCol')}</th>
              <th title={tn('nudo.table.dueCol')}>{tn('nudo.table.dueCol')}</th>
              <th title={tn('nudo.table.labelCol')}>{tn('nudo.table.labelCol')}</th>
              {columns.map((col) => (
                <th key={col} title={col}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={(showSource ? 6 : 5) + columns.length} className="nudo-empty-row">
                  {tn('nudo.table.noMatches')}
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                const isCard = row.originRef.sourceKind === 'card' && Boolean(row.card);
                const hiloId = row.originRef.sourceHiloId;
                const cardId = row.originRef.cardId;
                const rowLabels = row.sourceCardLabels ?? [];

                return (
                  <tr key={row.rowKey}>
                    {showSource && (
                      <td>
                        <button
                          type="button"
                          className="nudo-origin-pill"
                          disabled={readOnly}
                          title={
                            isCard
                              ? tn('nudo.table.openHilo', { title: row.sourceLabel })
                              : tn('nudo.table.focusBlock', { title: row.sourceLabel })
                          }
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => {
                            if (readOnly) return;
                            if (isCard && hiloId) {
                              onNavigateToHilo?.(hiloId);
                            } else {
                              onSelectObject?.(row.originRef.sourceObjectId);
                            }
                          }}
                        >
                          {row.sourceLabel}
                        </button>
                      </td>
                    )}

                    <td className="nudo-col-title">
                      {isCard && hiloId && cardId ? (
                        <DraftCellInput
                          value={row.title}
                          readOnly={readOnly}
                          onCommit={(title) => onUpdateCard?.(hiloId, cardId, { title })}
                        />
                      ) : (
                        <DraftCellInput
                          value={row.title}
                          readOnly={readOnly}
                          onCommit={(nextVal) => {
                            const firstHeader = Object.keys(row.props)[0];
                            if (firstHeader) commitTableCell(row, firstHeader, nextVal);
                          }}
                        />
                      )}
                    </td>

                    <td>
                      {isCard && hiloId && cardId && row.status ? (
                        <select
                          className="nudo-cell-select"
                          value={row.status}
                          disabled={readOnly}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onUpdateCard?.(hiloId, cardId, {
                              status: e.target.value as NodeStatus,
                            })
                          }
                        >
                          {(['Backlog', 'In Progress', 'Done'] as NodeStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {getStatusLabel(st)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="nudo-cell-muted">—</span>
                      )}
                    </td>

                    <td>
                      {isCard && hiloId && cardId && row.priority ? (
                        <select
                          className="nudo-cell-select"
                          value={row.priority}
                          disabled={readOnly}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onUpdateCard?.(hiloId, cardId, {
                              priority: e.target.value as NodePriority,
                            })
                          }
                        >
                          {(['High', 'Medium', 'Low'] as NodePriority[]).map((pr) => (
                            <option key={pr} value={pr}>
                              {getPriorityLabel(pr)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="nudo-cell-muted">—</span>
                      )}
                    </td>

                    <td>
                      {isCard && hiloId && cardId ? (
                        <DraftCellInput
                          type="date"
                          value={row.dueDate ?? ''}
                          readOnly={readOnly}
                          onCommit={(dueDate) => onUpdateCard?.(hiloId, cardId, { dueDate })}
                        />
                      ) : (
                        <span className="nudo-cell-muted">—</span>
                      )}
                    </td>

                    <td>
                      {isCard && hiloId && cardId ? (
                        <select
                          className="nudo-cell-select"
                          value={row.label ?? ''}
                          disabled={readOnly}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onUpdateCard?.(hiloId, cardId, { label: e.target.value || undefined })
                          }
                        >
                          <option value="">{tn('nudo.table.noLabel')}</option>
                          {rowLabels.map((lbl) => (
                            <option key={lbl.id} value={lbl.name}>
                              {lbl.name}
                            </option>
                          ))}
                          {row.label && !rowLabels.some((l) => l.name === row.label) && (
                            <option value={row.label}>{row.label}</option>
                          )}
                        </select>
                      ) : (
                        <span className="nudo-cell-muted">—</span>
                      )}
                    </td>

                    {columns.map((col) => (
                      <td key={col}>{renderCustomCell(row, col)}</td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

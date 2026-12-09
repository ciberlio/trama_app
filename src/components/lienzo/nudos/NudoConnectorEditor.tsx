import React, { useId, useState } from 'react';
import { tn } from '../../../i18n/nudosEs';
import type { LienzoObject } from '../../../types/lienzo';
import type {
  NudoConfig,
  NudoFilterOperator,
  NudoFilterRule,
  NudoMode,
  NudoRuleActionKind,
  NudoRuleConfig,
  ResolvedNudoAction,
} from '../../../types/nudos';
import { newId } from '../../../utils/ids';
import type {
  NudoColumnCatalog,
  NudoConnectionClassification,
  NudoConnectorEvalState,
  NudoRuleConnectorResult,
} from '../../../utils/nudoEngine';

export interface NudoPopoverContext {
  nudo?: NudoConfig;
  classification: NudoConnectionClassification;
  evalState?: NudoConnectorEvalState;
  ruleResult?: NudoRuleConnectorResult;
  sourceCatalog?: NudoColumnCatalog;
  targetCatalog?: NudoColumnCatalog;
  targetObject?: LienzoObject;
  onUpdateNudo: (nextNudo: NudoConfig) => void;
  onApplyActions?: (actions: ResolvedNudoAction[]) => void;
  onFocusTarget?: (targetId: string) => void;
}

const NATIVE_CARD_FIELDS: { value: string; label: string }[] = [
  { value: 'title', label: 'Título' },
  { value: 'status', label: 'Estado' },
  { value: 'priority', label: 'Prioridad' },
  { value: 'label', label: 'Etiqueta' },
  { value: 'dueDate', label: 'Vencimiento' },
];

function summarizeTargetUsage(targetObj?: LienzoObject): { heading: string; details: string[] } | null {
  if (!targetObj) return null;
  const title = targetObj.title || targetObj.type;
  if (targetObj.type === 'chart') {
    const cfg = targetObj.chartNudoConfig;
    const axis = cfg?.groupBy || 'sourceHilo';
    const axisLabel =
      axis === 'sourceHilo'
        ? 'Hilo origen'
        : axis === 'status'
          ? 'Estado'
          : axis === 'priority'
            ? 'Prioridad'
            : axis === 'label'
              ? 'Etiqueta'
              : axis;
    const op = cfg?.valueOp ?? 'count';
    const series =
      op === 'count'
        ? 'Conteo'
        : `${op === 'avg' ? 'Promedio' : 'Suma'}(${[cfg?.valueColumn, cfg?.value2Column].filter(Boolean).join(', ') || 'sin columna'})`;
    const details = [`Eje: ${axisLabel} · ${series}`];
    if (cfg?.currencyFilter) details.push(`Moneda activa: ${cfg.currencyFilter}`);
    return { heading: `Gráfico · ${title}`, details };
  }
  if (targetObj.type === 'nudo-rollup') {
    const cfg = targetObj.nudoRollupConfig;
    const groupLabel =
      cfg?.groupByColumn && cfg.groupByColumn.trim()
        ? cfg.groupByColumn
        : cfg?.autoGroupCurrency === false || cfg?.groupByColumn === ''
          ? 'General'
          : 'Por Moneda';
    const cols = Array.from(
      new Set(
        (cfg?.metrics ?? [])
          .flatMap((m) => [m.column, m.columnB])
          .filter((c): c is string => Boolean(c && c.trim()))
      )
    );
    return {
      heading: `Cuadro Resumen · ${title}`,
      details: [
        `Agrupación: ${groupLabel} · ${(cfg?.metrics ?? []).length} métricas`,
        cols.length > 0 ? `Columnas: ${cols.slice(0, 4).join(', ')}${cols.length > 4 ? '…' : ''}` : 'Sin columnas numéricas asignadas',
      ],
    };
  }
  if (targetObj.type === 'nudo-table') {
    const cols = targetObj.nudoTableConfig?.visibleColumns ?? [];
    return {
      heading: `Tabla Maestra · ${title}`,
      details: [cols.length > 0 ? `Columnas: ${cols.join(', ')}` : 'Columnas: detección automática'],
    };
  }
  if (targetObj.type === 'nudo-alerts') {
    const rules = targetObj.nudoAlertsConfig?.rules ?? [];
    return {
      heading: `Alertas · ${title}`,
      details: [
        rules.length > 0
          ? `${rules.length} reglas: ${rules.map((r) => r.label).slice(0, 2).join(', ')}${rules.length > 2 ? '…' : ''}`
          : 'Sin reglas configuradas',
      ],
    };
  }
  return null;
}

const FILTER_OPS: { id: NudoFilterOperator; label: string; needsValue: boolean }[] = [
  { id: 'eq', label: '=', needsValue: true },
  { id: 'neq', label: '≠', needsValue: true },
  { id: 'contains', label: 'contiene', needsValue: true },
  { id: 'gt', label: '>', needsValue: true },
  { id: 'gte', label: '≥', needsValue: true },
  { id: 'lt', label: '<', needsValue: true },
  { id: 'lte', label: '≤', needsValue: true },
  { id: 'isEmpty', label: 'vacío', needsValue: false },
  { id: 'isNotEmpty', label: 'con dato', needsValue: false },
  { id: 'overdue', label: 'vencido', needsValue: false },
  { id: 'dueWithinDays', label: 'vence ≤ días', needsValue: true },
];

export const NudoConnectorEditor: React.FC<{ ctx: NudoPopoverContext }> = ({ ctx }) => {
  const {
    nudo,
    classification,
    evalState,
    ruleResult,
    sourceCatalog,
    targetCatalog,
    targetObject,
    onUpdateNudo,
    onApplyActions,
    onFocusTarget,
  } = ctx;
  const [aliasFrom, setAliasFrom] = useState('');
  const [aliasTo, setAliasTo] = useState('');
  const [aliasEditorOpen, setAliasEditorOpen] = useState(false);
  const datalistUid = useId();
  const aliasDestListId = `nudo-alias-dest-${datalistUid}`;
  const propDestListId = `nudo-prop-dest-${datalistUid}`;

  if (!nudo) return null;

  const sourceCols = sourceCatalog?.allColumns ?? [];
  const targetCols = targetCatalog?.allColumns ?? [];
  const hasCardSource = sourceCatalog ? sourceCatalog.hasCardSource : true;
  const targetColsLower = new Set(targetCols.map((c) => c.toLowerCase()));
  const commonMatchCols = sourceCols.filter((c) => targetColsLower.has(c.toLowerCase()));
  const otherMatchCols = Array.from(
    new Set([
      ...sourceCols.filter((c) => !targetColsLower.has(c.toLowerCase())),
      ...targetCols.filter((c) => !commonMatchCols.some((m) => m.toLowerCase() === c.toLowerCase())),
    ])
  );
  const targetUsage = nudo.mode === 'data' ? summarizeTargetUsage(targetObject) : null;

  const switchMode = (nextMode: NudoMode) => {
    if (nextMode === nudo.mode || !classification.allowedModes.includes(nextMode)) return;
    if (nextMode === 'data') {
      onUpdateNudo({
        mode: 'data',
        filters: nudo.filters ?? [],
        ...(nudo.columnAliases ? { columnAliases: nudo.columnAliases } : {}),
      });
    } else {
      const rule: NudoRuleConfig = nudo.rule ?? {
        scope: classification.ruleScope ?? 'match-by-key',
        ...(classification.ruleScope === 'match-by-key' ? { matchKey: 'Código' } : {}),
        conditions: [{ id: newId('nf'), field: 'status', op: 'eq', value: 'Done' }],
        action: { kind: 'set-status', value: 'In Progress' },
      };
      onUpdateNudo({ mode: 'rule', rule });
    }
  };

  const renderFilterList = (
    list: NudoFilterRule[],
    onChange: (next: NudoFilterRule[]) => void
  ) => (
    <div className="space-y-1.5">
      {list.map((f) => {
        const opMeta = FILTER_OPS.find((o) => o.id === f.op);
        const isNativeVal =
          hasCardSource && NATIVE_CARD_FIELDS.some((nf) => nf.value === f.field);
        const isSourceCol = sourceCols.some(
          (sc) => sc.toLowerCase() === (f.field ?? '').toLowerCase()
        );
        const hasCustomField = Boolean(f.field && !isNativeVal && !isSourceCol);

        return (
          <div key={f.id} className="flex items-center gap-1">
            <select
              value={f.field}
              onChange={(e) =>
                onChange(list.map((item) => (item.id === f.id ? { ...item, field: e.target.value } : item)))
              }
              className="w-28 px-1.5 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
            >
              <option value="">Campo…</option>
              {hasCardSource && (
                <optgroup label="Campos de tarjeta">
                  {NATIVE_CARD_FIELDS.map((nf) => (
                    <option key={nf.value} value={nf.value}>
                      {nf.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {sourceCols.length > 0 && (
                <optgroup label="Columnas origen">
                  {sourceCols.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </optgroup>
              )}
              {hasCustomField && <option value={f.field}>{f.field} (actual)</option>}
            </select>
            <select
              value={f.op}
              onChange={(e) =>
                onChange(
                  list.map((item) =>
                    item.id === f.id ? { ...item, op: e.target.value as NudoFilterOperator } : item
                  )
                )
              }
              className="px-1 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[10.5px]"
            >
              {FILTER_OPS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            {opMeta?.needsValue !== false && (
              <input
                type="text"
                value={f.value ?? ''}
                onChange={(e) =>
                  onChange(
                    list.map((item) => (item.id === f.id ? { ...item, value: e.target.value } : item))
                  )
                }
                placeholder="Valor"
                className="flex-1 min-w-0 px-1.5 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
              />
            )}
            <button
              type="button"
              onClick={() => onChange(list.filter((item) => item.id !== f.id))}
              className="px-1.5 py-1 rounded-lg text-[#c84b31] hover:bg-[#c84b31]/10 text-[11px] font-bold"
              title="Quitar filtro"
            >
              ×
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() =>
          onChange([
            ...list,
            {
              id: newId('nf'),
              field: hasCardSource ? 'status' : (sourceCols[0] ?? ''),
              op: hasCardSource ? 'neq' : 'isNotEmpty',
              ...(hasCardSource ? { value: 'Done' } : {}),
            },
          ])
        }
        className="px-2 py-1 rounded-lg border border-dashed border-[#cfae82] text-[10.5px] font-semibold text-[#7a6855] hover:bg-black/5"
      >
        {tn('nudo.editor.addFilter')}
      </button>
    </div>
  );

  const aliases = Object.entries(nudo.columnAliases ?? {});
  const rule = nudo.rule;
  const pending = ruleResult?.pendingActions ?? [];

  return (
    <div className="space-y-2.5 pt-1 border-t border-[#e2cfb0]/70">
      {/* Estado vivo + selector de modo */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {(['data', 'rule'] as NudoMode[]).map((m) => {
            const allowed = classification.allowedModes.includes(m);
            const active = nudo.mode === m;
            return (
              <button
                key={m}
                type="button"
                disabled={!allowed}
                onClick={() => switchMode(m)}
                className={`px-2.5 h-7 rounded-lg border text-[11px] font-semibold transition-colors ${
                  active
                    ? m === 'data'
                      ? 'bg-[#2a9d8f]/15 border-[#2a9d8f] text-[#1d786d]'
                      : 'bg-[#d97706]/15 border-[#d97706] text-[#9a5404]'
                    : allowed
                      ? 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
                      : 'border-[#e2cfb0]/50 text-[#b09d8b] cursor-not-allowed opacity-50'
                }`}
              >
                {m === 'data' ? tn('nudo.mode.data') : tn('nudo.mode.rule')}
              </button>
            );
          })}
        </div>
        {evalState && (
          <span
            className="px-2 py-0.5 rounded-full text-[10.5px] font-bold border"
            style={{
              borderColor: evalState.accentColor,
              color: evalState.accentColor,
              background: '#fffaf2',
            }}
          >
            {evalState.pillText}
          </span>
        )}
      </div>

      {/* Editor modo Datos */}
      {nudo.mode === 'data' && (
        <>
          {targetUsage && targetObject && (
            <div className="rounded-xl bg-[#f7ebd4]/70 border border-[#e2cfb0] p-2 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#7a6855]">
                  {tn('nudo.editor.targetUsageTitle')}
                </span>
                {onFocusTarget && (
                  <button
                    type="button"
                    onClick={() => onFocusTarget(targetObject.id)}
                    className="px-2 py-0.5 rounded-md bg-[#2a9d8f]/15 border border-[#2a9d8f]/40 text-[#1d786d] text-[10px] font-bold hover:bg-[#2a9d8f]/25 transition-colors"
                  >
                    {tn('nudo.editor.editTargetBtn')}
                  </button>
                )}
              </div>
              <div className="text-[11px] font-semibold text-[#463f39] truncate">
                {targetUsage.heading}
              </div>
              {targetUsage.details.map((line, i) => (
                <div key={i} className="text-[10.5px] text-[#7a6855] truncate" title={line}>
                  {line}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#7a6855]">
              {tn('nudo.editor.filtersTitle')}
            </div>
            {renderFilterList(nudo.filters ?? [], (nextFilters) =>
              onUpdateNudo({ ...nudo, filters: nextFilters })
            )}
          </div>

          <div className="space-y-1">
            <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#7a6855]">
              {tn('nudo.editor.aliasesTitle')}
            </div>
            <div className="text-[10px] text-[#8a7768] leading-snug">
              {tn('nudo.editor.aliasesHint')}
            </div>
            {aliases.map(([fromCol, toCol]) => (
              <div key={fromCol} className="flex items-center justify-between gap-1 text-[11px] bg-white border border-[#e2cfb0] rounded-lg px-2 py-1">
                <span className="truncate">
                  <strong>{fromCol}</strong> → {toCol}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...(nudo.columnAliases ?? {}) };
                    delete next[fromCol];
                    onUpdateNudo({
                      ...nudo,
                      columnAliases: Object.keys(next).length > 0 ? next : undefined,
                    });
                  }}
                  className="text-[#c84b31] font-bold px-1"
                >
                  ×
                </button>
              </div>
            ))}
            {aliases.length > 0 || aliasEditorOpen ? (
              <div className="flex items-center gap-1">
                {sourceCols.length > 0 ? (
                  <select
                    value={aliasFrom}
                    onChange={(e) => setAliasFrom(e.target.value)}
                    className="flex-1 min-w-0 px-1.5 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                  >
                    <option value="">Col. origen…</option>
                    {sourceCols.map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={aliasFrom}
                    onChange={(e) => setAliasFrom(e.target.value)}
                    placeholder="Col. origen"
                    className="flex-1 min-w-0 px-1.5 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                  />
                )}
                <span className="text-[#8a7768]">→</span>
                <input
                  type="text"
                  list={aliasDestListId}
                  value={aliasTo}
                  onChange={(e) => setAliasTo(e.target.value)}
                  placeholder="Col. destino"
                  className="flex-1 min-w-0 px-1.5 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                />
                <datalist id={aliasDestListId}>
                  {targetCols.map((tc) => (
                    <option key={tc} value={tc} />
                  ))}
                </datalist>
                <button
                  type="button"
                  disabled={!aliasFrom.trim() || !aliasTo.trim()}
                  onClick={() => {
                    const f = aliasFrom.trim();
                    const t = aliasTo.trim();
                    if (!f || !t || f === t) return;
                    onUpdateNudo({
                      ...nudo,
                      columnAliases: { ...(nudo.columnAliases ?? {}), [f]: t },
                    });
                    setAliasFrom('');
                    setAliasTo('');
                  }}
                  className="px-2 py-1 rounded-lg bg-[#2a9d8f] text-white text-[10.5px] font-bold disabled:opacity-40"
                >
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAliasEditorOpen(true)}
                className="px-2 py-1 rounded-lg border border-dashed border-[#cfae82] text-[10.5px] font-semibold text-[#7a6855] hover:bg-black/5"
              >
                {tn('nudo.editor.addAlias')}
              </button>
            )}
          </div>
        </>
      )}

      {/* Editor modo Regla Asistida */}
      {nudo.mode === 'rule' && rule && (
        <div className="space-y-2">
          {rule.scope === 'match-by-key' && (() => {
            const currentKey = rule.matchKey ?? 'Código';
            const allMatchOptions = [...commonMatchCols, ...otherMatchCols];
            const hasCustomKey = Boolean(
              currentKey && !allMatchOptions.some((c) => c.toLowerCase() === currentKey.toLowerCase())
            );
            return (
              <label className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#7a6855]">{tn('nudo.editor.matchKey')}</span>
                {allMatchOptions.length > 0 ? (
                  <select
                    value={currentKey}
                    onChange={(e) =>
                      onUpdateNudo({ ...nudo, rule: { ...rule, matchKey: e.target.value } })
                    }
                    className="w-40 px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                  >
                    {commonMatchCols.length > 0 && (
                      <optgroup label="Columnas comunes">
                        {commonMatchCols.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {otherMatchCols.length > 0 && (
                      <optgroup label="Otras columnas">
                        {otherMatchCols.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {hasCustomKey && <option value={currentKey}>{currentKey} (actual)</option>}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={currentKey}
                    onChange={(e) =>
                      onUpdateNudo({ ...nudo, rule: { ...rule, matchKey: e.target.value } })
                    }
                    className="w-36 px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                  />
                )}
              </label>
            );
          })()}

          <div className="space-y-1">
            <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#7a6855]">
              {tn('nudo.editor.conditionsTitle')}
            </div>
            {renderFilterList(rule.conditions, (nextConds) =>
              onUpdateNudo({ ...nudo, rule: { ...rule, conditions: nextConds } })
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#7a6855]">
              {tn('nudo.editor.actionTitle')}
            </div>
            <select
              value={rule.action.kind}
              onChange={(e) => {
                const nextKind = e.target.value as NudoRuleActionKind;
                const defaultAction =
                  nextKind === 'set-status'
                    ? { kind: nextKind, value: 'Done' }
                    : nextKind === 'set-priority'
                      ? { kind: nextKind, value: 'High' }
                      : nextKind === 'shift-due-date'
                        ? { kind: nextKind, daysOffset: 3 }
                        : { kind: nextKind, propertyName: 'Estado Certificación', value: 'Aprobado Técnico' };
                onUpdateNudo({ ...nudo, rule: { ...rule, action: defaultAction } });
              }}
              className="w-full px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
            >
              <option value="set-status">Cambiar Estado</option>
              <option value="set-priority">Cambiar Prioridad</option>
              <option value="shift-due-date">Desplazar fecha desde origen (+N días)</option>
              <option value="set-property">Actualizar Propiedad custom</option>
            </select>

            {rule.action.kind === 'set-status' && (
              <select
                value={rule.action.value ?? 'Done'}
                onChange={(e) =>
                  onUpdateNudo({
                    ...nudo,
                    rule: { ...rule, action: { ...rule.action, value: e.target.value } },
                  })
                }
                className="w-full px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
              >
                <option value="Backlog">Pendiente</option>
                <option value="In Progress">En progreso</option>
                <option value="Done">Completado</option>
              </select>
            )}

            {rule.action.kind === 'set-priority' && (
              <select
                value={rule.action.value ?? 'High'}
                onChange={(e) =>
                  onUpdateNudo({
                    ...nudo,
                    rule: { ...rule, action: { ...rule.action, value: e.target.value } },
                  })
                }
                className="w-full px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
              >
                <option value="High">Alta</option>
                <option value="Medium">Media</option>
                <option value="Low">Baja</option>
              </select>
            )}

            {rule.action.kind === 'shift-due-date' && (
              <label className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#7a6855]">Días desde fecha origen</span>
                <input
                  type="number"
                  value={rule.action.daysOffset ?? 0}
                  onChange={(e) =>
                    onUpdateNudo({
                      ...nudo,
                      rule: {
                        ...rule,
                        action: { ...rule.action, daysOffset: Number(e.target.value) || 0 },
                      },
                    })
                  }
                  className="w-20 px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                />
              </label>
            )}

            {rule.action.kind === 'set-property' && (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  list={propDestListId}
                  value={rule.action.propertyName ?? ''}
                  onChange={(e) =>
                    onUpdateNudo({
                      ...nudo,
                      rule: { ...rule, action: { ...rule.action, propertyName: e.target.value } },
                    })
                  }
                  placeholder="Propiedad destino"
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                />
                <datalist id={propDestListId}>
                  {targetCols.map((tc) => (
                    <option key={tc} value={tc} />
                  ))}
                </datalist>
                <input
                  type="text"
                  value={rule.action.value ?? ''}
                  onChange={(e) =>
                    onUpdateNudo({
                      ...nudo,
                      rule: { ...rule, action: { ...rule.action, value: e.target.value } },
                    })
                  }
                  placeholder="Nuevo valor"
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-white border border-[#e2cfb0] text-[11px]"
                />
              </div>
            )}
          </div>

          {/* Vista previa de propuestas y botón Aplicar en 1 clic */}
          <div className="rounded-xl bg-[#f9efe0] border border-[#e2cfb0] p-2 space-y-1.5">
            {ruleResult?.status === 'unassigned' ? (
              <div className="text-[11px] text-[#7a6855]">{tn('nudo.editor.unassigned')}</div>
            ) : pending.length === 0 ? (
              <div className="text-[11px] text-[#2a9d8f] font-semibold">
                ✓ {tn('nudo.editor.upToDate')}
              </div>
            ) : (
              <>
                <div className="text-[10.5px] font-bold text-[#9a5404]">
                  ⚡ {tn('nudo.editor.previewPending', { count: pending.length })}
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {pending.slice(0, 8).map((act) => (
                    <div key={act.id} className="text-[10.5px] text-[#463f39] bg-white/80 rounded px-1.5 py-1 border border-[#e2cfb0]/60">
                      <div className="font-semibold truncate">{act.targetCardTitle}</div>
                      <div className="text-[#7a6855] truncate">
                        {act.beforeDisplay} → <strong className="text-[#2a9d8f]">{act.afterDisplay}</strong>
                      </div>
                    </div>
                  ))}
                </div>
                {onApplyActions && (
                  <button
                    type="button"
                    onClick={() => onApplyActions(pending)}
                    className="w-full py-1.5 rounded-lg bg-[#d97706] text-white font-bold text-[11.5px] hover:opacity-90 transition-opacity"
                  >
                    ⚡ {tn('nudo.editor.applyBtn', { count: pending.length })}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

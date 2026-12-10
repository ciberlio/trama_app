import React from 'react';
import { tn } from '../../../i18n/nudosEs';
import type { LienzoObject } from '../../../types/lienzo';
import type {
  ChartNudoConfig,
  NudoAggOp,
  NudoAlertKind,
  NudoAlertRule,
  NudoMetricFormat,
  NudoRollupConfig,
  NudoRollupMetric,
} from '../../../types/nudos';
import { newId } from '../../../utils/ids';
import {
  isNudoDataSourceType,
  sanitizeMetricKey,
  type LienzoNudosEvaluation,
} from '../../../utils/nudoEngine';

export type QuickNudoTargetType = 'nudo-table' | 'nudo-rollup' | 'chart' | 'nudo-alerts';

interface NudoPropertiesSectionProps {
  obj: LienzoObject;
  disabled: boolean;
  nudoEval?: LienzoNudosEvaluation;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
  onQuickConnectNudo?: (originId: string, targetType: QuickNudoTargetType) => void;
}

const ROLLUP_PRESETS: Record<string, () => NudoRollupConfig> = {
  budget: () => ({
    autoGroupCurrency: true,
    metrics: [
      { id: newId('nm'), key: 'presupuesto', label: 'Presupuesto', kind: 'aggregate', op: 'sum', column: 'Presupuesto', format: 'currency' },
      { id: newId('nm'), key: 'comprometido', label: 'Comprometido', kind: 'aggregate', op: 'sum', column: 'Comprometido', format: 'currency' },
      { id: newId('nm'), key: 'ejecutado', label: 'Ejecutado', kind: 'aggregate', op: 'sum', column: 'Ejecutado', format: 'currency' },
      { id: newId('nm'), key: 'saldo_cert', label: 'Saldo a certificar', kind: 'formula', formula: 'comprometido - ejecutado', format: 'currency' },
      { id: newId('nm'), key: 'desvio_pct', label: 'Desvío %', kind: 'formula', formula: '(ejecutado - presupuesto) / presupuesto * 100', format: 'percent', warnWhen: 'positive' },
    ],
  }),
  pnl: () => ({
    autoGroupCurrency: true,
    metrics: [
      {
        id: newId('nm'),
        key: 'ingresos',
        label: 'Ingresos',
        kind: 'aggregate',
        op: 'sum',
        column: 'Real',
        filters: [{ id: newId('nf'), field: 'Tipo Movimiento', op: 'eq', value: 'Ingreso' }],
        format: 'currency',
      },
      {
        id: newId('nm'),
        key: 'egresos',
        label: 'Egresos',
        kind: 'aggregate',
        op: 'sum',
        column: 'Real',
        filters: [{ id: newId('nf'), field: 'Tipo Movimiento', op: 'eq', value: 'Egreso' }],
        format: 'currency',
      },
      {
        id: newId('nm'),
        key: 'resultado_neto',
        label: 'Resultado Neto',
        kind: 'formula',
        formula: 'ingresos - egresos',
        format: 'currency',
        warnWhen: 'negative',
      },
    ],
  }),
  m2: () => ({
    autoGroupCurrency: false,
    groupByColumn: '',
    metrics: [
      { id: newId('nm'), key: 'objetivo', label: 'm² Objetivo', kind: 'aggregate', op: 'sum', column: 'm² Objetivo', format: 'number', unit: 'm²' },
      { id: newId('nm'), key: 'proyectado', label: 'm² Proyectado', kind: 'aggregate', op: 'sum', column: 'm² Proyectado', format: 'number', unit: 'm²' },
      { id: newId('nm'), key: 'dif_m2', label: 'Diferencia', kind: 'formula', formula: 'proyectado - objetivo', format: 'number', unit: 'm²' },
      { id: newId('nm'), key: 'desvio_m2', label: 'Desvío %', kind: 'formula', formula: '(proyectado - objetivo) / objetivo * 100', format: 'percent' },
    ],
  }),
  stock: () => ({
    autoGroupCurrency: true,
    metrics: [
      { id: newId('nm'), key: 'items', label: 'Ítems', kind: 'aggregate', op: 'count', format: 'integer' },
      { id: newId('nm'), key: 'valorizado', label: 'Stock Valorizado', kind: 'aggregate', op: 'sum_product', column: 'Stock actual', columnB: 'Costo unitario', format: 'currency' },
    ],
  }),
  capacity: () => ({
    autoGroupCurrency: false,
    groupByColumn: '',
    metrics: [
      { id: newId('nm'), key: 'asignadas', label: 'Horas Asignadas', kind: 'aggregate', op: 'sum', column: 'Horas Asignadas', format: 'number', unit: 'hs' },
      { id: newId('nm'), key: 'capacidad', label: 'Capacidad Máx.', kind: 'aggregate', op: 'sum', column: 'Capacidad Máx. (hs)', format: 'number', unit: 'hs' },
      { id: newId('nm'), key: 'ocupacion', label: 'Ocupación %', kind: 'formula', formula: 'asignadas / capacidad * 100', format: 'percent', warnWhen: 'gt100' },
    ],
  }),
};

const ColumnSelect: React.FC<{
  value: string;
  options: string[];
  disabled?: boolean;
  emptyLabel?: string;
  style?: React.CSSProperties;
  onChange: (next: string) => void;
}> = ({ value, options, disabled, emptyLabel = '— Seleccionar —', style, onChange }) => {
  const hasCurrent = Boolean(
    value && !options.some((opt) => opt.toLowerCase() === value.toLowerCase())
  );
  return (
    <select
      className="prop-input"
      style={style}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{emptyLabel}</option>
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
      {hasCurrent && <option value={value}>{value} (actual)</option>}
    </select>
  );
};

export const NudoPropertiesSection: React.FC<NudoPropertiesSectionProps> = ({
  obj,
  disabled,
  nudoEval,
  onUpdate,
  onQuickConnectNudo,
}) => {
  const canBeSource = isNudoDataSourceType(obj.type);
  const incomingData = (nudoEval?.incomingByTargetId[obj.id] ?? []).filter(
    (c) => c.kind === 'nudo' && c.nudo?.mode === 'data'
  );
  const chartEval = obj.type === 'chart' ? nudoEval?.chartResults[obj.id] : undefined;
  const tableEval = obj.type === 'nudo-table' ? nudoEval?.tableResults[obj.id] : undefined;
  const rollupEval = obj.type === 'nudo-rollup' ? nudoEval?.rollupResults[obj.id] : undefined;
  const alertsEval = obj.type === 'nudo-alerts' ? nudoEval?.alertsResults[obj.id] : undefined;

  return (
    <>
      {/* Atajo 1 paso: Conectar Nudo a nuevo bloque (R3-A2) */}
      {canBeSource && !disabled && onQuickConnectNudo && (
        <div className="prop-group">
          <div className="prop-label">{tn('nudo.props.outgoingTitle')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              type="button"
              className="tool-btn"
              onClick={() => onQuickConnectNudo(obj.id, 'nudo-table')}
            >
              + {tn('nudo.add.table')}
            </button>
            <button
              type="button"
              className="tool-btn"
              onClick={() => onQuickConnectNudo(obj.id, 'nudo-rollup')}
            >
              + {tn('nudo.add.rollup')}
            </button>
            <button
              type="button"
              className="tool-btn"
              onClick={() => onQuickConnectNudo(obj.id, 'chart')}
            >
              + Gráfico
            </button>
            <button
              type="button"
              className="tool-btn"
              onClick={() => onQuickConnectNudo(obj.id, 'nudo-alerts')}
            >
              + {tn('nudo.add.alerts')}
            </button>
          </div>
        </div>
      )}

      {/* Configuración Tabla Maestra Consolidada */}
      {obj.type === 'nudo-table' && (
        <div className="prop-group">
          <div className="prop-label">{tn('nudo.props.configTitle')}</div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
            <input
              type="checkbox"
              checked={obj.nudoTableConfig?.showSourceColumn !== false}
              disabled={disabled}
              onChange={(e) =>
                onUpdate(obj.id, {
                  nudoTableConfig: {
                    ...(obj.nudoTableConfig ?? {}),
                    showSourceColumn: e.target.checked,
                  },
                })
              }
            />
            <span>{tn('nudo.props.showSource')}</span>
          </label>
          <div style={{ marginTop: 6 }}>
            <div className="prop-sublabel">{tn('nudo.props.columns')}</div>
            <input
              type="text"
              className="prop-input"
              disabled={disabled}
              value={(obj.nudoTableConfig?.visibleColumns ?? []).join(', ')}
              placeholder={(tableEval?.availableColumns ?? []).slice(0, 4).join(', ') || 'Auto'}
              onChange={(e) => {
                const cols = e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                onUpdate(obj.id, {
                  nudoTableConfig: {
                    ...(obj.nudoTableConfig ?? {}),
                    visibleColumns: cols.length > 0 ? cols : undefined,
                  },
                });
              }}
            />
          </div>
        </div>
      )}

      {/* Configuración Cuadro Resumen / Rollup */}
      {obj.type === 'nudo-rollup' && (() => {
        const cfg: NudoRollupConfig = obj.nudoRollupConfig ?? {
          autoGroupCurrency: true,
          metrics: [],
        };
        const patchRollup = (next: NudoRollupConfig) =>
          onUpdate(obj.id, { nudoRollupConfig: next });

        const updateMetric = (mId: string, patch: Partial<NudoRollupMetric>) => {
          patchRollup({
            ...cfg,
            metrics: cfg.metrics.map((m) => (m.id === mId ? { ...m, ...patch } : m)),
          });
        };

        const rollupAllCols = rollupEval?.availableColumns ?? [];
        const rollupNumCols = rollupEval?.numericColumns ?? [];
        const groupSelectValue =
          typeof cfg.groupByColumn === 'string' && cfg.groupByColumn.trim().length > 0
            ? cfg.groupByColumn.trim()
            : cfg.autoGroupCurrency !== false && cfg.groupByColumn !== ''
              ? '__auto_currency__'
              : '__none__';
        const hasCustomGroupCol =
          groupSelectValue !== '__auto_currency__' &&
          groupSelectValue !== '__none__' &&
          !rollupAllCols.some((c) => c.toLowerCase() === groupSelectValue.toLowerCase());

        return (
          <>
            <div className="prop-group">
              <div className="prop-label">{tn('nudo.props.presetsTitle')}</div>
              <select
                className="prop-input"
                value=""
                disabled={disabled}
                aria-label={tn('nudo.props.presetsTitle')}
                onChange={(e) => {
                  const key = e.target.value;
                  const factory = key ? ROLLUP_PRESETS[key] : undefined;
                  if (factory) {
                    patchRollup(factory());
                  }
                }}
              >
                <option value="">{tn('nudo.props.presetPlaceholder')}</option>
                <option value="budget">{tn('nudo.props.presetBudget')}</option>
                <option value="pnl">{tn('nudo.props.presetPnl')}</option>
                <option value="m2">{tn('nudo.props.presetM2')}</option>
                <option value="stock">{tn('nudo.props.presetStock')}</option>
                <option value="capacity">{tn('nudo.props.presetCapacity')}</option>
              </select>
            </div>

            <div className="prop-group">
              <div className="prop-label">{tn('nudo.props.rollupConfigTitle')}</div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, marginBottom: 4 }}>
                <span className="prop-sublabel">{tn('nudo.props.groupBy')}</span>
                <select
                  className="prop-input"
                  value={groupSelectValue}
                  disabled={disabled}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__auto_currency__') {
                      patchRollup({ ...cfg, autoGroupCurrency: true, groupByColumn: undefined });
                    } else if (val === '__none__') {
                      patchRollup({ ...cfg, autoGroupCurrency: false, groupByColumn: '' });
                    } else {
                      patchRollup({ ...cfg, autoGroupCurrency: false, groupByColumn: val });
                    }
                  }}
                >
                  <option value="__auto_currency__">{tn('nudo.props.groupAutoCurrency')}</option>
                  <option value="__none__">{tn('nudo.props.groupNone')}</option>
                  {rollupAllCols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {hasCustomGroupCol && (
                    <option value={groupSelectValue}>{groupSelectValue} (actual)</option>
                  )}
                </select>
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                {cfg.metrics.map((m, idx) => (
                  <div
                    key={m.id}
                    style={{
                      padding: 6,
                      borderRadius: 8,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input
                        type="text"
                        className="prop-input"
                        style={{ flex: 1 }}
                        value={m.label}
                        disabled={disabled}
                        placeholder="Nombre KPI"
                        onChange={(e) =>
                          updateMetric(m.id, {
                            label: e.target.value,
                            key: sanitizeMetricKey(m.key || e.target.value, idx + 1),
                          })
                        }
                      />
                      <button
                        type="button"
                        className="icon-btn-sm"
                        disabled={disabled}
                        onClick={() =>
                          patchRollup({ ...cfg, metrics: cfg.metrics.filter((item) => item.id !== m.id) })
                        }
                      >
                        ×
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input
                        type="text"
                        className="prop-input"
                        style={{ width: 92, fontFamily: 'var(--font-mono)', fontSize: 10.5 }}
                        value={m.key}
                        disabled={disabled}
                        placeholder="clave"
                        onChange={(e) =>
                          updateMetric(m.id, { key: sanitizeMetricKey(e.target.value, idx + 1) })
                        }
                      />
                      <select
                        className="prop-input"
                        style={{ flex: 1 }}
                        value={m.format ?? 'number'}
                        disabled={disabled}
                        onChange={(e) =>
                          updateMetric(m.id, { format: e.target.value as NudoMetricFormat })
                        }
                      >
                        <option value="number">Número</option>
                        <option value="currency">Moneda</option>
                        <option value="percent">%</option>
                        <option value="integer">Entero</option>
                      </select>
                    </div>
                    {m.kind === 'aggregate' ? (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <select
                          className="prop-input"
                          style={{ width: 92 }}
                          value={m.op ?? 'sum'}
                          disabled={disabled}
                          onChange={(e) => updateMetric(m.id, { op: e.target.value as NudoAggOp })}
                        >
                          <option value="count">COUNT</option>
                          <option value="sum">SUM</option>
                          <option value="avg">AVG</option>
                          <option value="min">MIN</option>
                          <option value="max">MAX</option>
                          <option value="sum_product">SUM×B</option>
                        </select>
                        {m.op !== 'count' && (
                          <ColumnSelect
                            style={{ flex: 1, minWidth: 0 }}
                            value={m.column ?? ''}
                            options={rollupNumCols}
                            disabled={disabled}
                            emptyLabel="Columna numérica…"
                            onChange={(nextCol) => updateMetric(m.id, { column: nextCol })}
                          />
                        )}
                        {m.op === 'sum_product' && (
                          <ColumnSelect
                            style={{ flex: 1, minWidth: 0 }}
                            value={m.columnB ?? ''}
                            options={rollupNumCols}
                            disabled={disabled}
                            emptyLabel="Columna B…"
                            onChange={(nextCol) => updateMetric(m.id, { columnB: nextCol })}
                          />
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        className="prop-input"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
                        value={m.formula ?? ''}
                        disabled={disabled}
                        placeholder="ej: comprometido - ejecutado"
                        onChange={(e) => updateMetric(m.id, { formula: e.target.value })}
                      />
                    )}
                  </div>
                ))}
                {!disabled && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="tool-btn"
                      style={{ flex: 1 }}
                      onClick={() =>
                        patchRollup({
                          ...cfg,
                          metrics: [
                            ...cfg.metrics,
                            {
                              id: newId('nm'),
                              key: `metric_${cfg.metrics.length + 1}`,
                              label: 'Nueva métrica',
                              kind: 'aggregate',
                              op: 'sum',
                              column: rollupNumCols[0] ?? '',
                              format: 'number',
                            },
                          ],
                        })
                      }
                    >
                      {tn('nudo.rollup.addMetric')}
                    </button>
                    <button
                      type="button"
                      className="tool-btn"
                      style={{ flex: 1 }}
                      onClick={() =>
                        patchRollup({
                          ...cfg,
                          metrics: [
                            ...cfg.metrics,
                            {
                              id: newId('nm'),
                              key: `formula_${cfg.metrics.length + 1}`,
                              label: 'Fórmula',
                              kind: 'formula',
                              formula: '',
                              format: 'number',
                            },
                          ],
                        })
                      }
                    >
                      {tn('nudo.rollup.addFormula')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        );
      })()}

      {/* Configuración Alertas y Compuertas */}
      {obj.type === 'nudo-alerts' && (() => {
        const rules = obj.nudoAlertsConfig?.rules ?? [];
        const patchRules = (next: NudoAlertRule[]) =>
          onUpdate(obj.id, { nudoAlertsConfig: { rules: next } });
        const alertAllCols = alertsEval?.availableColumns ?? [];
        const alertNumCols = alertsEval?.numericColumns ?? [];
        const alertChkCols =
          (alertsEval?.checkboxColumns ?? []).length > 0
            ? alertsEval!.checkboxColumns
            : alertAllCols;

        return (
          <div className="prop-group">
            <div className="prop-label">{tn('nudo.props.configTitle')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {rules.map((r) => (
                <div
                  key={r.id}
                  style={{
                    padding: 6,
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      type="text"
                      className="prop-input"
                      style={{ flex: 1 }}
                      value={r.label}
                      disabled={disabled}
                      onChange={(e) =>
                        patchRules(
                          rules.map((item) =>
                            item.id === r.id ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn-sm"
                      disabled={disabled}
                      onClick={() => patchRules(rules.filter((item) => item.id !== r.id))}
                    >
                      ×
                    </button>
                  </div>
                  <select
                    className="prop-input"
                    value={r.kind}
                    disabled={disabled}
                    onChange={(e) =>
                      patchRules(
                        rules.map((item) =>
                          item.id === r.id
                            ? { ...item, kind: e.target.value as NudoAlertKind }
                            : item
                        )
                      )
                    }
                  >
                    <option value="overdue">{tn('nudo.props.alertKind.overdue')}</option>
                    <option value="due-soon">{tn('nudo.props.alertKind.dueSoon')}</option>
                    <option value="blocked-owner">{tn('nudo.props.alertKind.blockedOwner')}</option>
                    <option value="gate-pending">{tn('nudo.props.alertKind.gatePending')}</option>
                    <option value="threshold">{tn('nudo.props.alertKind.threshold')}</option>
                  </select>
                  {(r.kind === 'gate-pending' || r.kind === 'blocked-owner' || r.kind === 'threshold') && (() => {
                    const fieldOptions =
                      r.kind === 'gate-pending'
                        ? alertChkCols
                        : r.kind === 'threshold'
                          ? alertNumCols
                          : alertAllCols;
                    const isLiteralMode =
                      r.kind === 'threshold' && !r.compareField && r.value !== undefined;
                    const compareSelectVal = isLiteralMode ? '__literal__' : (r.compareField ?? '');
                    const hasCustomCompare = Boolean(
                      r.compareField &&
                        !alertNumCols.some((c) => c.toLowerCase() === r.compareField!.toLowerCase())
                    );

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <ColumnSelect
                            style={{ flex: 1, minWidth: 0 }}
                            value={r.field ?? ''}
                            options={fieldOptions}
                            disabled={disabled}
                            emptyLabel="Campo / Propiedad…"
                            onChange={(nextField) =>
                              patchRules(
                                rules.map((item) =>
                                  item.id === r.id ? { ...item, field: nextField } : item
                                )
                              )
                            }
                          />
                          {r.kind === 'threshold' && (
                            <select
                              className="prop-input"
                              style={{ flex: 1, minWidth: 0 }}
                              value={compareSelectVal}
                              disabled={disabled}
                              onChange={(e) => {
                                const val = e.target.value;
                                patchRules(
                                  rules.map((item) => {
                                    if (item.id !== r.id) return item;
                                    if (val === '__literal__') {
                                      return {
                                        ...item,
                                        compareField: undefined,
                                        value: item.value ?? '0',
                                      };
                                    }
                                    return {
                                      ...item,
                                      compareField: val || undefined,
                                      value: undefined,
                                    };
                                  })
                                );
                              }}
                            >
                              <option value="">Col. límite…</option>
                              {alertNumCols.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                              {hasCustomCompare && r.compareField && (
                                <option value={r.compareField}>{r.compareField} (actual)</option>
                              )}
                              <option value="__literal__">{tn('nudo.props.literalValueOption')}</option>
                            </select>
                          )}
                        </div>
                        {isLiteralMode && (
                          <input
                            type="text"
                            className="prop-input"
                            value={r.value ?? ''}
                            disabled={disabled}
                            placeholder="Valor numérico límite (ej. 10)"
                            onChange={(e) =>
                              patchRules(
                                rules.map((item) =>
                                  item.id === r.id
                                    ? { ...item, compareField: undefined, value: e.target.value }
                                    : item
                                )
                              )
                            }
                          />
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}
              {!disabled && (
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() =>
                    patchRules([
                      ...rules,
                      {
                        id: newId('na'),
                        label: 'Vencidos',
                        kind: 'overdue',
                        severity: 'critical',
                      },
                    ])
                  }
                >
                  + Regla de alerta
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Configuración Gráfico Multi-Hilo cuando recibe Nudos entrantes */}
      {obj.type === 'chart' && incomingData.length > 0 && (() => {
        const cfg: ChartNudoConfig = obj.chartNudoConfig ?? {
          groupBy: 'sourceHilo',
          valueOp: 'count',
        };
        const patchChartNudo = (patch: Partial<ChartNudoConfig>) =>
          onUpdate(obj.id, { chartNudoConfig: { ...cfg, ...patch } });
        const cols = chartEval?.availableColumns ?? [];
        const numCols = chartEval?.numericColumns ?? [];

        return (
          <div className="prop-group">
            <div className="prop-label">
              {tn('nudo.props.incomingTitle', { count: incomingData.length })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                  {tn('nudo.props.chartGroupBy')}
                </span>
                <select
                  className="prop-input"
                  style={{ width: '100%' }}
                  value={cfg.groupBy}
                  disabled={disabled}
                  onChange={(e) => patchChartNudo({ groupBy: e.target.value })}
                >
                  <option value="sourceHilo">Hilo / Bloque origen</option>
                  <option value="status">Estado</option>
                  <option value="priority">Prioridad</option>
                  <option value="label">Etiqueta</option>
                  {cols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                  {tn('nudo.props.valueOp')}
                </span>
                <select
                  className="prop-input"
                  style={{ width: '100%' }}
                  value={cfg.valueOp}
                  disabled={disabled}
                  onChange={(e) =>
                    patchChartNudo({ valueOp: e.target.value as ChartNudoConfig['valueOp'] })
                  }
                >
                  <option value="count">{tn('nudo.chart.allRows')}</option>
                  <option value="sum">{tn('nudo.chart.sum')}</option>
                  <option value="avg">{tn('nudo.chart.avg')}</option>
                </select>
              </label>

              {cfg.valueOp !== 'count' && (
                <>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                      {tn('nudo.props.valueCol')}
                    </span>
                    <ColumnSelect
                      style={{ width: '100%' }}
                      value={cfg.valueColumn ?? ''}
                      options={numCols}
                      disabled={disabled}
                      emptyLabel="Seleccionar columna numérica…"
                      onChange={(nextCol) => patchChartNudo({ valueColumn: nextCol || undefined })}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                      {tn('nudo.props.value2Col')}
                    </span>
                    <ColumnSelect
                      style={{ width: '100%' }}
                      value={cfg.value2Column ?? ''}
                      options={numCols}
                      disabled={disabled}
                      emptyLabel="Ninguna"
                      onChange={(nextCol) => patchChartNudo({ value2Column: nextCol || undefined })}
                    />
                  </label>
                </>
              )}
            </div>
          </div>
        );
      })()}
    </>
  );
};

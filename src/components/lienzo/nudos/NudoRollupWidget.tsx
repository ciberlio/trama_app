import React from 'react';
import { tn } from '../../../i18n/nudosEs';
import type { NudoRollupEvalResult } from '../../../utils/nudoEngine';

interface NudoRollupWidgetProps {
  evalResult?: NudoRollupEvalResult;
}

export const NudoRollupWidget: React.FC<NudoRollupWidgetProps> = ({ evalResult }) => {
  if (!evalResult || evalResult.status === 'empty') {
    return (
      <div className="nudo-empty-state" onPointerDown={(e) => e.stopPropagation()}>
        <strong>{tn('nudo.add.rollup')}</strong>
        <span>{tn('nudo.empty.rollup')}</span>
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

  const groupBadge =
    evalResult.groupedBy?.toLowerCase() === 'moneda'
      ? tn('nudo.rollup.byCurrency')
      : evalResult.groupedBy
        ? tn('nudo.rollup.byGroup', { col: evalResult.groupedBy })
        : tn('nudo.rollup.general');

  return (
    <div className="nudo-widget nudo-rollup-widget">
      <div className="nudo-widget-bar">
        <span className="nudo-badge-teal">{groupBadge}</span>
        <span className="nudo-badge-muted">
          {tn('nudo.table.sourcesBadge', {
            sources: evalResult.sourceCount,
            rows: evalResult.totalRows,
          })}
        </span>
      </div>

      <div className="nudo-scroll-body nudo-rollup-groups">
        {evalResult.groups.length === 0 ? (
          <div className="nudo-empty-row">{tn('nudo.rollup.noMetrics')}</div>
        ) : (
          evalResult.groups.map((grp) => (
            <div key={grp.groupKey} className="nudo-rollup-group">
              {(evalResult.groupedBy || evalResult.groups.length > 1) && (
                <div className="nudo-rollup-group-head">
                  <span className="nudo-rollup-group-title">{grp.groupKey}</span>
                  <span className="nudo-rollup-group-count">
                    {grp.rowCount === 1
                      ? tn('nudo.pill.rowSingle')
                      : tn('nudo.pill.rows', { count: grp.rowCount })}
                  </span>
                </div>
              )}
              <div className="nudo-rollup-grid">
                {grp.values.map((mv) => (
                  <div
                    key={mv.metric.id}
                    className={`nudo-kpi-card ${mv.isWarning ? 'is-warning' : ''} ${
                      mv.metric.kind === 'formula' ? 'is-formula' : ''
                    }`}
                  >
                    <div className="nudo-kpi-label" title={mv.metric.formula || mv.metric.column}>
                      {mv.metric.label}
                    </div>
                    <div className="nudo-kpi-value">{mv.formatted}</div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

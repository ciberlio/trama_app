import React from 'react';
import { tn } from '../../../i18n/nudosEs';
import type { ResolvedNudoAction } from '../../../types/nudos';
import type { NudoAlertsEvalResult } from '../../../utils/nudoEngine';

interface NudoAlertsWidgetProps {
  evalResult?: NudoAlertsEvalResult;
  readOnly: boolean;
  onApplyActions?: (actions: ResolvedNudoAction[]) => void;
  onNavigateToHilo?: (hiloId: string) => void;
  onSelectObject?: (id: string) => void;
}

export const NudoAlertsWidget: React.FC<NudoAlertsWidgetProps> = ({
  evalResult,
  readOnly,
  onApplyActions,
  onNavigateToHilo,
  onSelectObject,
}) => {
  if (!evalResult || evalResult.status === 'empty') {
    return (
      <div className="nudo-empty-state" onPointerDown={(e) => e.stopPropagation()}>
        <strong>{tn('nudo.add.alerts')}</strong>
        <span>{tn('nudo.empty.alerts')}</span>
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

  const actionable = evalResult.items
    .map((item) => item.suggestedAction)
    .filter((a): a is ResolvedNudoAction => Boolean(a));

  return (
    <div className="nudo-widget nudo-alerts-widget">
      <div className="nudo-widget-bar" onPointerDown={(e) => e.stopPropagation()}>
        <span className={evalResult.items.length > 0 ? 'nudo-badge-amber' : 'nudo-badge-teal'}>
          {evalResult.items.length > 0
            ? tn('nudo.alerts.countBadge', { count: evalResult.items.length })
            : tn('nudo.pill.upToDate')}
        </span>
        {!readOnly && actionable.length > 0 && onApplyActions && (
          <button
            type="button"
            className="nudo-action-btn primary"
            onClick={() => onApplyActions(actionable)}
          >
            ⚡ {tn('nudo.alerts.applyAll', { count: actionable.length })}
          </button>
        )}
      </div>

      <div className="nudo-scroll-body nudo-alerts-list">
        {evalResult.items.length === 0 ? (
          <div className="nudo-all-clear">✓ {tn('nudo.alerts.allClear')}</div>
        ) : (
          evalResult.items.map((item) => {
            const sevLabel =
              item.severity === 'critical'
                ? tn('nudo.alerts.severity.critical')
                : item.severity === 'warning'
                  ? tn('nudo.alerts.severity.warning')
                  : tn('nudo.alerts.severity.info');
            const isCard = item.row.originRef.sourceKind === 'card';
            const hiloId = item.row.originRef.sourceHiloId;

            return (
              <div key={item.id} className={`nudo-alert-item sev-${item.severity}`}>
                <div className="nudo-alert-top">
                  <span className={`nudo-sev-pill sev-${item.severity}`}>{sevLabel}</span>
                  <span className="nudo-alert-rule">{item.ruleLabel}</span>
                  <button
                    type="button"
                    className="nudo-origin-pill compact"
                    disabled={readOnly}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      if (readOnly) return;
                      if (isCard && hiloId) onNavigateToHilo?.(hiloId);
                      else onSelectObject?.(item.row.originRef.sourceObjectId);
                    }}
                  >
                    {item.row.sourceLabel}
                  </button>
                </div>
                <div className="nudo-alert-title">{item.row.title}</div>
                <div className="nudo-alert-bottom">
                  <span className="nudo-alert-detail">{item.detail}</span>
                  {!readOnly && item.suggestedAction && onApplyActions && (
                    <button
                      type="button"
                      className="nudo-action-btn"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onApplyActions([item.suggestedAction!])}
                      title={item.suggestedAction.summary}
                    >
                      ⚡ {tn('nudo.alerts.applyOne')}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

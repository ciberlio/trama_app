import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Copy,
  Lock,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { tm } from '../../i18n/lienzoMultiEs';
import type { LienzoObject } from '../../types/lienzo';
import type { AlignAxis, DistributeAxis } from '../../utils/lienzoSelection';
import { DESERT_DUNE_SWATCHES } from '../../utils/paletteRemap';

export interface MultiSelectionPanelProps {
  selectedObjects: LienzoObject[];
  internalConnectorCount: number;
  readOnly: boolean;
  onAlign: (axis: AlignAxis) => void;
  onDistribute: (axis: DistributeAxis) => void;
  onBatchColor: (color: string) => void;
  onToggleLockAll: (nextLocked: boolean) => void;
  onDuplicateGroup: () => void;
  onDeleteGroup: () => void;
  onClose: () => void;
}

export const MultiSelectionPanel: React.FC<MultiSelectionPanelProps> = ({
  selectedObjects,
  internalConnectorCount,
  readOnly,
  onAlign,
  onDistribute,
  onBatchColor,
  onToggleLockAll,
  onDuplicateGroup,
  onDeleteGroup,
  onClose,
}) => {
  const total = selectedObjects.length;
  const lockedCount = selectedObjects.filter((o) => o.locked).length;
  const movableCount = total - lockedCount;
  // O3-B2: "Bloquear todos" si alguno está desbloqueado; "Desbloquear todos" solo si todos están bloqueados
  const allLocked = total > 0 && selectedObjects.every((o) => Boolean(o.locked));
  const canEditMovable = !readOnly && movableCount > 0;
  const canAlign = !readOnly && movableCount >= 2;
  const canDistribute = !readOnly && movableCount >= 3;

  return (
    <aside
      className="floating-panel properties-panel"
      aria-label={tm('multi.title')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="prop-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span style={{ whiteSpace: 'nowrap' }}>{tm('multi.title')}</span>
          <span className="nudo-badge-teal">{tm('multi.count', { count: total })}</span>
        </div>
        <button
          type="button"
          className="icon-btn-sm"
          aria-label={tm('multi.action.close')}
          onClick={onClose}
        >
          <X size={13} />
        </button>
      </div>

      {lockedCount > 0 && (
        <div className="multi-locked-banner">
          {allLocked
            ? tm('multi.allLockedNotice')
            : tm('multi.lockedNotice', { count: lockedCount })}
        </div>
      )}

      {/* Alineación (6 ejes) */}
      <div className="prop-section">
        <div className="sub-label">{tm('multi.section.align')}</div>
        <div className="multi-align-grid">
          <button
            type="button"
            className="tool-btn"
            disabled={!canAlign}
            title={tm('multi.align.left')}
            aria-label={tm('multi.align.left')}
            onClick={() => onAlign('left')}
          >
            <AlignStartVertical size={13} />
          </button>
          <button
            type="button"
            className="tool-btn"
            disabled={!canAlign}
            title={tm('multi.align.centerH')}
            aria-label={tm('multi.align.centerH')}
            onClick={() => onAlign('center-h')}
          >
            <AlignCenterVertical size={13} />
          </button>
          <button
            type="button"
            className="tool-btn"
            disabled={!canAlign}
            title={tm('multi.align.right')}
            aria-label={tm('multi.align.right')}
            onClick={() => onAlign('right')}
          >
            <AlignEndVertical size={13} />
          </button>
          <button
            type="button"
            className="tool-btn"
            disabled={!canAlign}
            title={tm('multi.align.top')}
            aria-label={tm('multi.align.top')}
            onClick={() => onAlign('top')}
          >
            <AlignStartHorizontal size={13} />
          </button>
          <button
            type="button"
            className="tool-btn"
            disabled={!canAlign}
            title={tm('multi.align.centerV')}
            aria-label={tm('multi.align.centerV')}
            onClick={() => onAlign('center-v')}
          >
            <AlignCenterHorizontal size={13} />
          </button>
          <button
            type="button"
            className="tool-btn"
            disabled={!canAlign}
            title={tm('multi.align.bottom')}
            aria-label={tm('multi.align.bottom')}
            onClick={() => onAlign('bottom')}
          >
            <AlignEndHorizontal size={13} />
          </button>
        </div>
      </div>

      {/* Distribución (H/V) */}
      <div className="prop-section">
        <div className="sub-label">{tm('multi.section.distribute')}</div>
        <div className="tool-grid-2">
          <button
            type="button"
            className="tool-btn"
            disabled={!canDistribute}
            title={canDistribute ? tm('multi.dist.horizontal') : tm('multi.dist.hint')}
            onClick={() => onDistribute('horizontal')}
          >
            <AlignHorizontalSpaceAround size={13} />
            <span>{tm('multi.dist.horizontal')}</span>
          </button>
          <button
            type="button"
            className="tool-btn"
            disabled={!canDistribute}
            title={canDistribute ? tm('multi.dist.vertical') : tm('multi.dist.hint')}
            onClick={() => onDistribute('vertical')}
          >
            <AlignVerticalSpaceAround size={13} />
            <span>{tm('multi.dist.vertical')}</span>
          </button>
        </div>
      </div>

      {/* Color en lote */}
      <div className="prop-section">
        <div className="sub-label">{tm('multi.section.color')}</div>
        <div className="prop-swatches">
          {DESERT_DUNE_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              className="prop-swatch"
              disabled={!canEditMovable}
              style={{ backgroundColor: swatch }}
              aria-label={`Color ${swatch}`}
              onClick={() => onBatchColor(swatch)}
            />
          ))}
        </div>
      </div>

      {/* Acciones en grupo */}
      <div className="prop-section">
        <div className="sub-label">{tm('multi.section.actions')}</div>
        <button
          type="button"
          className="tool-btn"
          disabled={readOnly}
          style={{ width: '100%' }}
          onClick={() => onToggleLockAll(!allLocked)}
        >
          {allLocked ? <Unlock size={13} /> : <Lock size={13} />}
          <span>{allLocked ? tm('multi.action.unlockAll') : tm('multi.action.lockAll')}</span>
        </button>

        <button
          type="button"
          className="tool-btn"
          disabled={readOnly}
          style={{ width: '100%' }}
          onClick={onDuplicateGroup}
        >
          <Copy size={13} />
          <span>{tm('multi.action.duplicate')}</span>
        </button>
        {internalConnectorCount > 0 && (
          <span style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.3 }}>
            {tm('multi.action.duplicateWithConns', { count: internalConnectorCount })}
          </span>
        )}

        <button
          type="button"
          className="tool-btn danger"
          disabled={!canEditMovable}
          style={{ width: '100%' }}
          onClick={onDeleteGroup}
        >
          <Trash2 size={13} />
          <span>{tm('multi.action.delete')}</span>
        </button>
      </div>
    </aside>
  );
};

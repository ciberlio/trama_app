import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { NodeStatus, WeaveSpace } from '../../data/store';
import { getStatusLabel } from '../../i18n/es';
import { tam } from '../../i18n/advancedMapEs';
import type { LienzoObject } from '../../types/lienzo';
import { collectAdvancedMapSourceData } from '../../utils/advancedMapBuilder';

const ALL_STATUSES: NodeStatus[] = ['Backlog', 'In Progress', 'Done'];

export interface AdvancedMapConfirmModalProps {
  mapObj: LienzoObject;
  sourceHilo: WeaveSpace;
  attachedNudosCount: number;
  onConfirm: (selection: {
    filterLabels?: string[];
    filterStatuses?: NodeStatus[];
  }) => void;
  onClose: () => void;
}

export const AdvancedMapConfirmModal: React.FC<AdvancedMapConfirmModalProps> = ({
  mapObj,
  sourceHilo,
  attachedNudosCount,
  onConfirm,
  onClose,
}) => {
  const baseData = useMemo(
    () =>
      collectAdvancedMapSourceData(sourceHilo, {
        originBlockId: mapObj.originBlockId,
        filterLabels: mapObj.filterLabels,
      }),
    [sourceHilo, mapObj.originBlockId, mapObj.filterLabels]
  );

  const availableLabels = useMemo(() => {
    const set = new Set<string>();
    for (const c of baseData.cards) {
      const lbl = c.label?.trim();
      if (lbl) set.add(lbl);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [baseData.cards]);

  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<NodeStatus[]>([]);

  const previewData = useMemo(() => {
    const effectiveLabels =
      selectedLabels.length > 0 ? selectedLabels : mapObj.filterLabels;
    return collectAdvancedMapSourceData(sourceHilo, {
      originBlockId: mapObj.originBlockId,
      filterLabels: effectiveLabels,
      filterStatuses: selectedStatuses.length > 0 ? selectedStatuses : undefined,
    });
  }, [sourceHilo, mapObj.originBlockId, mapObj.filterLabels, selectedLabels, selectedStatuses]);

  // Esc en fase capture para aislar del tablero subyacente
  useEffect(() => {
    const onCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', onCaptureKeyDown, true);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  const toggleLabel = (lbl: string) => {
    setSelectedLabels((prev) =>
      prev.includes(lbl) ? prev.filter((x) => x !== lbl) : [...prev, lbl]
    );
  };

  const toggleStatus = (st: NodeStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
    );
  };

  const handleConfirm = () => {
    if (previewData.cards.length === 0) return;
    onConfirm({
      filterLabels:
        selectedLabels.length > 0
          ? selectedLabels
          : mapObj.filterLabels && mapObj.filterLabels.length > 0
            ? [...mapObj.filterLabels]
            : undefined,
      filterStatuses: selectedStatuses.length > 0 ? selectedStatuses : undefined,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[140] bg-[#2a2118]/50 backdrop-blur-sm flex items-center justify-center p-4"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tam('amap.modal.title')}
        className="w-full max-w-[480px] rounded-2xl bg-[#fffaf2] border border-[#dec7a2] shadow-2xl overflow-hidden text-[#3a3129]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#f4e8d0] border-b border-[#e2cfb0] flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-bold text-[#2f2419]">{tam('amap.modal.title')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tam('amap.modal.cancel')}
            className="w-7 h-7 rounded-lg hover:bg-black/5 text-[#7a6855] font-bold text-base flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-[12.5px]">
          <p className="text-[#5c4f44] leading-relaxed">{tam('amap.modal.subtitle')}</p>

          {baseData.cards.length > 25 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300/80 px-3.5 py-2.5 text-[11.5px] text-amber-950 font-medium leading-relaxed">
              {tam('amap.modal.largeWarn', { cards: baseData.cards.length })}
            </div>
          )}

          {attachedNudosCount > 0 && (
            <div className="rounded-xl bg-[#fdeceb] border border-[#e5a69b] px-3.5 py-2.5 text-[11.5px] text-[#a1331d] font-medium leading-relaxed">
              {tam('amap.modal.nudosWarn', { count: attachedNudosCount })}
            </div>
          )}

          {availableLabels.length > 1 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#7a6855]">
                {tam('amap.modal.filterLabels')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {availableLabels.map((lbl) => {
                  const active = selectedLabels.includes(lbl);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleLabel(lbl)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2a9d8f] border-[#2a9d8f] text-white'
                          : 'bg-[#fffdf8] border-[#d8c09c] text-[#5c4f44] hover:border-[#2a9d8f]'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#7a6855]">
              {tam('amap.modal.filterStatuses')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_STATUSES.map((st) => {
                const active = selectedStatuses.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleStatus(st)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#ee7c2b] border-[#ee7c2b] text-white'
                        : 'bg-[#fffdf8] border-[#d8c09c] text-[#5c4f44] hover:border-[#ee7c2b]'
                    }`}
                  >
                    {getStatusLabel(st)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[#f7efe2] border border-[#e2cfb0] px-3.5 py-2.5 text-[12px] font-semibold text-[#3a3129]">
            {previewData.cards.length === 0
              ? tam('amap.modal.noMatches')
              : tam('amap.modal.summary', {
                  cards: previewData.cards.length,
                  edges: previewData.edges.length,
                  hilo: sourceHilo.title,
                })}
          </div>
        </div>

        <div className="px-5 py-3 bg-[#f7efe2] border-t border-[#e2cfb0] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl border border-[#d8c09c] bg-[#fffaf2] text-[12px] font-semibold text-[#5c4f44] hover:bg-[#f4e8d0] cursor-pointer"
          >
            {tam('amap.modal.cancel')}
          </button>
          <button
            type="button"
            disabled={previewData.cards.length === 0}
            onClick={handleConfirm}
            className="px-4 py-1.5 rounded-xl bg-[#ee7c2b] hover:bg-[#d96b1f] disabled:opacity-45 text-white text-[12px] font-bold shadow-sm cursor-pointer disabled:cursor-not-allowed"
          >
            {tam('amap.modal.confirm', { count: previewData.cards.length })}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

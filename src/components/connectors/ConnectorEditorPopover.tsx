import React, { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import type {
  AnyConnectorStyle,
  ConnectorAnchor,
  ConnectorCurve,
  ConnectorEndCap,
  ConnectorStrokeStyle,
  ConnectorStyle,
} from '../../types/lienzo';
import { tn } from '../../i18n/nudosEs';
import { NudoConnectorEditor, type NudoPopoverContext } from '../lienzo/nudos/NudoConnectorEditor';
import { clampLabelT, resolveConnectorStyle } from './connectorGeometry';

interface ConnectorEditorPopoverProps {
  connector: AnyConnectorStyle;
  defaultStyle?: Partial<AnyConnectorStyle>;
  position: { x: number; y: number };
  onPatch: (patch: Partial<ConnectorStyle>) => void;
  onDelete: () => void;
  /** Solo inyectado desde LienzoWorkspace (C2: undefined en EntramadoView). */
  nudoContext?: NudoPopoverContext;
  onActivateNudo?: () => void;
  /** Indica si la pastilla de etiqueta está visible en el lienzo/entramado (O5-A1). */
  hasVisibleLabelPill?: boolean;
}

const COLOR_SWATCHES = ['#8b5cf6', '#ec4899', '#ee7c2b', '#eab308', '#2a9d8f', '#3b7a9e'];

export const ConnectorEditorPopover: React.FC<ConnectorEditorPopoverProps> = ({
  connector,
  defaultStyle,
  position,
  onPatch,
  onDelete,
  nudoContext,
  onActivateNudo,
  hasVisibleLabelPill,
}) => {
  const [colorOpen, setColorOpen] = useState(false);
  const [draftPct, setDraftPct] = useState<number | null>(null);
  const resolved = resolveConnectorStyle(connector, defaultStyle);
  const isNudo = Boolean(nudoContext && resolved.kind === 'nudo');
  const canActivateNudo = Boolean(
    nudoContext && nudoContext.classification.allowedModes.length > 0
  );
  const labelPillVisible =
    hasVisibleLabelPill !== undefined
      ? hasVisibleLabelPill
      : isNudo || Boolean((connector.label ?? '').trim());
  const persistedPct = Math.round(clampLabelT(connector.labelT ?? resolved.labelT) * 100);
  const displayPct = draftPct ?? persistedPct;

  // R2-O5-2: resetear borrador al cambiar el conector seleccionado o su labelT
  useEffect(() => {
    setDraftPct(null);
  }, [connector]);

  const commitDraftLabelT = () => {
    if (draftPct === null) return;
    const nextT = Math.round(draftPct) / 100;
    setDraftPct(null);
    if (Math.abs(nextT - clampLabelT(connector.labelT)) >= 0.005) {
      onPatch({ labelT: nextT });
    }
  };

  // M3 + R2-O5-1: dimensionamiento dinámico contemplando la fila de Posición etiqueta
  const popW = isNudo ? 368 : 276;
  const popH = isNudo ? 460 : 320;

  const clampedX =
    typeof window !== 'undefined'
      ? Math.max(12, Math.min(position.x - popW / 2, window.innerWidth - popW - 16))
      : position.x;
  const clampedY =
    typeof window !== 'undefined'
      ? Math.max(12, Math.min(position.y - Math.min(210, popH / 2), window.innerHeight - popH - 16))
      : position.y;

  const endCapLabel =
    resolved.endCap === 'tbar'
      ? 'Tope T'
      : resolved.endCap === 'none'
        ? 'Ninguna'
        : resolved.endCap === 'arrow'
          ? 'Flecha'
          : resolved.endCap === 'circle'
            ? 'Círculo'
            : 'Rombo';

  return (
    <div
      data-menu-root
      style={{ left: clampedX, top: clampedY }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`fixed z-[75] ${
        isNudo ? 'w-[368px] max-h-[min(520px,calc(100vh-32px))] overflow-y-auto' : 'w-[276px]'
      } rounded-2xl bg-[#fffaf2]/98 backdrop-blur-xl border border-[#e2cfb0] shadow-2xl p-3 space-y-2.5 text-[12px] text-[#463f39]`}
    >
      {/* Fila 1: Flecha | Rama (| Nudo solo en LienzoWorkspace, C2) */}
      <div className={`grid ${nudoContext ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5`}>
        <button
          type="button"
          onClick={() => onPatch({ kind: 'arrow', endCap: 'arrow' })}
          className={`h-8 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            resolved.kind === 'arrow'
              ? 'bg-[#ee7c2b]/15 border-[#ee7c2b] text-[#c45b12]'
              : 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
          }`}
        >
          <Icon name="arrow_forward" className="w-3.5 h-3.5" />
          <span>Flecha</span>
        </button>
        <button
          type="button"
          onClick={() => onPatch({ kind: 'branch', endCap: 'none' })}
          className={`h-8 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            resolved.kind === 'branch'
              ? 'bg-[#ee7c2b]/15 border-[#ee7c2b] text-[#c45b12]'
              : 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
          }`}
        >
          <Icon name="account_tree" className="w-3.5 h-3.5" />
          <span>Rama</span>
        </button>
        {nudoContext && (
          <button
            type="button"
            disabled={!canActivateNudo && !isNudo}
            title={!canActivateNudo && !isNudo ? tn('nudo.kind.incompatible') : tn('nudo.tool.title')}
            onClick={() => {
              if (!isNudo && canActivateNudo) onActivateNudo?.();
            }}
            className={`h-8 rounded-xl border font-semibold flex items-center justify-center gap-1 transition-colors ${
              isNudo
                ? 'bg-[#2a9d8f]/15 border-[#2a9d8f] text-[#1d786d]'
                : canActivateNudo
                  ? 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
                  : 'border-[#e2cfb0]/50 text-[#b09d8b] opacity-50 cursor-not-allowed'
            }`}
          >
            <Icon name="hub" className="w-3.5 h-3.5" />
            <span>{tn('nudo.kind.tab')}</span>
          </button>
        )}
      </div>

      {/* Panel especializado de Nudo reactivo */}
      {isNudo && nudoContext && <NudoConnectorEditor ctx={nudoContext} />}

      {/* Etiqueta */}
      <div>
        <input
          type="text"
          value={connector.label ?? ''}
          onChange={(e) => onPatch({ label: e.target.value })}
          placeholder="Agregar etiqueta..."
          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#e2cfb0] text-[12px] text-[#463f39] placeholder:text-[#8a7768] focus:outline-none focus:border-[#ee7c2b]"
        />
      </div>

      {/* Posición de la pastilla sobre el cable (O5-C / O5-A1 / R2-O5-2) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#7a6855] font-medium">
            {tn('nudo.ui.labelPos')}{' '}
            <span className="font-mono font-semibold text-[#463f39]">{displayPct}%</span>
          </span>
          <button
            type="button"
            disabled={!labelPillVisible || (draftPct === null && persistedPct === 50 && connector.labelT === undefined)}
            onClick={() => {
              setDraftPct(null);
              onPatch({ labelT: undefined });
            }}
            className="px-2 py-0.5 rounded-lg border border-[#e2cfb0] text-[10.5px] font-semibold text-[#7a6855] hover:bg-black/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {tn('nudo.ui.labelPosCenter')}
          </button>
        </div>
        <input
          type="range"
          min={15}
          max={85}
          step={1}
          disabled={!labelPillVisible}
          value={displayPct}
          aria-label={tn('nudo.ui.labelPos')}
          onChange={(e) => setDraftPct(Number(e.target.value))}
          onPointerUp={commitDraftLabelT}
          onTouchEnd={commitDraftLabelT}
          onKeyUp={commitDraftLabelT}
          onBlur={commitDraftLabelT}
          className="w-full h-1.5 accent-[#ee7c2b] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        />
        {!labelPillVisible && (
          <div className="text-[10px] text-[#8a7768]">{tn('nudo.ui.labelPosHint')}</div>
        )}
      </div>

      {/* Fila 2: Anclaje (Centro | Borde) + Curva (Recta | Curva | Ortogonal) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {(['center', 'edge'] as ConnectorAnchor[]).map((anc) => (
            <button
              key={anc}
              type="button"
              onClick={() => onPatch({ anchor: anc })}
              className={`px-2.5 h-7 rounded-lg border text-[11px] font-semibold transition-colors ${
                resolved.anchor === anc
                  ? 'bg-[#ee7c2b]/15 border-[#ee7c2b] text-[#c45b12]'
                  : 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
              }`}
            >
              {anc === 'center' ? 'Centro' : 'Borde'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'straight', label: '—', title: 'Recta' },
              { id: 'curved', label: '∿', title: 'Curva' },
              { id: 'elbow', label: '↳', title: 'Ortogonal' },
            ] as { id: ConnectorCurve; label: string; title: string }[]
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.title}
              onClick={() => onPatch({ curve: c.id })}
              className={`w-7 h-7 rounded-lg border text-[13px] font-bold flex items-center justify-center transition-colors ${
                resolved.curve === c.id
                  ? 'bg-[#ee7c2b]/15 border-[#ee7c2b] text-[#c45b12]'
                  : 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Fila 3: Trazo (Sólida | Discontinua | Punteada) + Grosor (- N +) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'solid', title: 'Sólida', cls: 'border-t-2 border-current' },
              { id: 'dashed', title: 'Discontinua', cls: 'border-t-2 border-dashed border-current' },
              { id: 'dotted', title: 'Punteada', cls: 'border-t-2 border-dotted border-current' },
            ] as { id: ConnectorStrokeStyle; title: string; cls: string }[]
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              title={st.title}
              onClick={() => onPatch({ strokeStyle: st.id })}
              className={`w-8 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                resolved.strokeStyle === st.id
                  ? 'bg-[#ee7c2b]/15 border-[#ee7c2b] text-[#c45b12]'
                  : 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
              }`}
            >
              <span className={`w-4 ${st.cls}`} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 px-2 h-7 rounded-lg border border-[#e2cfb0] bg-white">
          <button
            type="button"
            onClick={() =>
              onPatch({ strokeWidth: Math.max(1, Math.round(resolved.strokeWidth) - 1) })
            }
            className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5 font-bold"
          >
            −
          </button>
          <span className="w-4 text-center font-semibold text-[11px]">
            {Math.round(resolved.strokeWidth)}
          </span>
          <button
            type="button"
            onClick={() =>
              onPatch({ strokeWidth: Math.min(8, Math.round(resolved.strokeWidth) + 1) })
            }
            className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5 font-bold"
          >
            +
          </button>
        </div>
      </div>

      {/* Fila 4: Punta + Color */}
      <div className="space-y-1.5 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#7a6855] font-medium">
            Punta: <span className="text-[#463f39] font-semibold">{endCapLabel}</span>
          </span>
          <div className="relative flex items-center gap-1.5">
            <button
              type="button"
              title="Restablecer predeterminado"
              onClick={() =>
                onPatch({
                  color: undefined,
                  endCap: resolved.kind === 'branch' ? 'none' : 'arrow',
                })
              }
              className="w-6 h-6 rounded-full border border-dashed border-[#cfae82] flex items-center justify-center text-[10px] font-bold text-[#7a6855] hover:text-[#463f39]"
            >
              A
            </button>
            <button
              type="button"
              title="Color del conector"
              onClick={() => setColorOpen((v) => !v)}
              style={{ backgroundColor: resolved.color }}
              className="w-6 h-6 rounded-full border border-black/20 shadow-sm hover:scale-110 transition-transform"
            />
            {colorOpen && (
              <div className="absolute right-0 top-8 z-50 w-52 p-2.5 rounded-2xl bg-white border border-[#e2cfb0] shadow-2xl space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    title="Color automático"
                    onClick={() => {
                      onPatch({ color: undefined });
                      setColorOpen(false);
                    }}
                    className="w-6 h-6 rounded-full border border-dashed border-[#cfae82] flex items-center justify-center text-[10px] font-bold text-[#7a6855]"
                  >
                    A
                  </button>
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        onPatch({ color: c });
                        setColorOpen(false);
                      }}
                      style={{ backgroundColor: c }}
                      className="w-6 h-6 rounded-full border border-black/15 hover:scale-110 transition-transform"
                    />
                  ))}
                </div>
                <label className="flex items-center justify-between gap-2 text-[11px] text-[#7a6855] cursor-pointer pt-1 border-t border-[#e2cfb0]/60">
                  <span>Color personalizado</span>
                  <input
                    type="color"
                    value={resolved.color}
                    onChange={(e) => onPatch({ color: e.target.value })}
                    className="w-8 h-6 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {(
            [
              { id: 'none', label: 'Ning.' },
              { id: 'arrow', label: 'Flecha' },
              { id: 'circle', label: 'Círc.' },
              { id: 'tbar', label: 'Tope' },
              { id: 'diamond', label: 'Rombo' },
            ] as { id: ConnectorEndCap; label: string }[]
          ).map((cap) => (
            <button
              key={cap.id}
              type="button"
              onClick={() => onPatch({ endCap: cap.id })}
              className={`px-1 h-6 rounded-md text-[10px] font-semibold border transition-colors ${
                resolved.endCap === cap.id
                  ? 'bg-[#ee7c2b]/15 border-[#ee7c2b] text-[#c45b12]'
                  : 'border-[#e2cfb0] text-[#7a6855] hover:bg-black/5'
              }`}
            >
              {cap.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-[#e2cfb0]/60" />

      {/* Eliminar conexión */}
      <button
        type="button"
        onClick={onDelete}
        className="w-full py-1.5 rounded-xl flex items-center justify-center gap-1.5 text-[#c84b31] hover:bg-[#c84b31]/10 font-semibold transition-colors"
      >
        <Icon name="delete" className="w-4 h-4" />
        <span>Eliminar conexión</span>
      </button>
    </div>
  );
};

import React, { useMemo, useRef } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { t } from '../../i18n/es';
import type { LienzoObject, LienzoViewport } from '../../types/lienzo';
import {
  computeMinimapLayout,
  minimapPointToViewport,
} from '../../utils/lienzoEnhancements';
import { remapDarkColorOr } from '../../utils/paletteRemap';

interface LienzoMinimapProps {
  objects: LienzoObject[];
  viewport: LienzoViewport;
  canvasSize: { width: number; height: number };
  showOverview: boolean;
  onToggleOverview: () => void;
  onViewportPreview: (next: LienzoViewport) => void;
  onViewportCommit: (next: LienzoViewport) => void;
}

const BOX_W = 180;
const BOX_H = 78;

export const LienzoMinimap: React.FC<LienzoMinimapProps> = ({
  objects,
  viewport,
  canvasSize,
  showOverview,
  onToggleOverview,
  onViewportPreview,
  onViewportCommit,
}) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ pointerId: number; lastVp: LienzoViewport } | null>(null);

  const layout = useMemo(
    () =>
      computeMinimapLayout(objects, viewport, canvasSize, {
        width: BOX_W,
        height: BOX_H,
      }),
    [objects, viewport, canvasSize]
  );

  const computeFromClient = (clientX: number, clientY: number): LienzoViewport | null => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const localX = ((clientX - rect.left) / rect.width) * BOX_W;
    const localY = ((clientY - rect.top) / rect.height) * BOX_H;
    return minimapPointToViewport(localX, localY, layout, viewport, canvasSize);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const next = computeFromClient(e.clientX, e.clientY);
    if (!next) return;
    draggingRef.current = { pointerId: e.pointerId, lastVp: next };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar si no soporta captura
    }
    onViewportPreview(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = draggingRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const next = computeFromClient(e.clientX, e.clientY);
    if (!next) return;
    st.lastVp = next;
    onViewportPreview(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = draggingRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    draggingRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    onViewportCommit(st.lastVp);
  };

  return (
    <div className="floating-panel overview-card">
      <div className="overview-head">
        <span>
          {t('lienzo.overview.title')} · {Math.round(viewport.zoom * 100)}%
        </span>
        <button
          type="button"
          style={{ background: 'transparent', border: 'none', padding: 0 }}
          onClick={onToggleOverview}
          aria-label={t('lienzo.overview.toggle')}
        >
          {showOverview ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      </div>
      {showOverview && (
        <div
          ref={boxRef}
          className="overview-box"
          title={t('lienzo.overview.navigateHint')}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {layout.objectRects.map((item) => (
            <div
              key={item.id}
              style={{
                position: 'absolute',
                left: item.rect.x,
                top: item.rect.y,
                width: item.rect.width,
                height: item.rect.height,
                background: remapDarkColorOr(item.color, '#3b7a9e'),
                opacity: 0.72,
                borderRadius: 1.5,
                pointerEvents: 'none',
              }}
            />
          ))}
          <div
            className="overview-viewport-rect"
            style={{
              left: layout.viewportRect.x,
              top: layout.viewportRect.y,
              width: layout.viewportRect.width,
              height: layout.viewportRect.height,
            }}
          />
        </div>
      )}
    </div>
  );
};

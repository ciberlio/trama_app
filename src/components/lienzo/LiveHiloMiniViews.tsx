import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CardLabelDef,
  WeaveCardNode,
  WeaveEdge,
} from '../../data/store';
import { getPriorityLabel, getStatusLabel, t } from '../../i18n/es';
import {
  buildCalendarMonthGrid,
  computeMiniMapProjection,
  DEFAULT_MINIMAP_VIEWPORT,
  panMiniMap,
  zoomMiniMapAroundPoint,
  type MiniMapViewport,
} from '../../utils/liveMiniViews';

function statusBadgeColor(status: WeaveCardNode['status']): string {
  if (status === 'Done') return '#2a9d8f';
  if (status === 'In Progress') return '#ee7c2b';
  return '#3b7a9e';
}

const WEEKDAY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const LiveMiniDocView: React.FC<{
  cards: WeaveCardNode[];
  hiloId: string;
  labelByKey: Map<string, CardLabelDef>;
  readOnly: boolean;
  onUpdateCard: (hiloId: string, cardId: string, patch: Partial<WeaveCardNode>) => void;
}> = ({ cards, hiloId, labelByKey, readOnly, onUpdateCard }) => {
  if (cards.length === 0) {
    return (
      <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>
        {t('lienzo.live.emptyCards')}
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 2 }}>
      {cards.map((card) => {
        const lbl = card.label ? labelByKey.get(card.label.toLowerCase()) : undefined;
        return (
          <div
            key={card.id}
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              {readOnly ? (
                <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--text-primary)', flex: 1, minWidth: 0 }}>
                  {card.title}
                </div>
              ) : (
                <input
                  type="text"
                  className="table-cell-input header"
                  style={{ fontSize: 12, flex: 1 }}
                  value={card.title}
                  onChange={(e) => onUpdateCard(hiloId, card.id, { title: e.target.value })}
                />
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                {lbl && (
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: 999,
                      fontSize: 9.5,
                      fontWeight: 700,
                      background: `${lbl.color}22`,
                      color: lbl.color,
                    }}
                  >
                    {lbl.name}
                  </span>
                )}
                <span
                  style={{
                    padding: '1px 6px',
                    borderRadius: 999,
                    fontSize: 9.5,
                    fontWeight: 700,
                    background: `${statusBadgeColor(card.status)}1f`,
                    color: statusBadgeColor(card.status),
                  }}
                >
                  {getStatusLabel(card.status)}
                </span>
              </div>
            </div>

            {readOnly ? (
              <div
                style={{
                  fontSize: 11,
                  lineHeight: 1.45,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {card.notes || '—'}
              </div>
            ) : (
              <textarea
                rows={2}
                value={card.notes || ''}
                placeholder={t('lienzo.live.notesPlaceholder')}
                onChange={(e) => onUpdateCard(hiloId, card.id, { notes: e.target.value })}
                style={{
                  width: '100%',
                  border: '1px solid transparent',
                  background: 'transparent',
                  fontSize: 11,
                  lineHeight: 1.4,
                  color: 'var(--text-secondary)',
                  resize: 'vertical',
                  outline: 'none',
                  padding: 2,
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

export const LiveMiniCalendarView: React.FC<{
  cards: WeaveCardNode[];
  labelByKey: Map<string, CardLabelDef>;
}> = ({ cards, labelByKey }) => {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const grid = useMemo(
    () => buildCalendarMonthGrid(cursor.year, cursor.month, cards),
    [cursor.year, cursor.month, cards]
  );

  const todayIso = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }, []);

  const stepMonth = (delta: number) => {
    setCursor((prev) => {
      const nextDate = new Date(prev.year, prev.month + delta, 1);
      return { year: nextDate.getFullYear(), month: nextDate.getMonth() };
    });
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button type="button" className="icon-btn-sm" onClick={() => stepMonth(-1)} aria-label="Mes anterior">
            ‹
          </button>
          <span style={{ fontWeight: 700, fontSize: 11.5, minWidth: 108, textAlign: 'center' }}>
            {MONTH_NAMES[cursor.month]} {cursor.year}
          </span>
          <button type="button" className="icon-btn-sm" onClick={() => stepMonth(1)} aria-label="Mes siguiente">
            ›
          </button>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={() => {
              const now = new Date();
              setCursor({ year: now.getFullYear(), month: now.getMonth() });
            }}
          >
            Hoy
          </button>
        </div>
        {grid.unscheduledCount > 0 && (
          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>
            {t('lienzo.live.unscheduledCount', { count: grid.unscheduledCount })}
          </span>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: 2,
          fontSize: 9.5,
          fontWeight: 700,
          color: 'var(--text-muted)',
          textAlign: 'center',
        }}
      >
        {WEEKDAY_LABELS.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gridAutoRows: 'minmax(42px, 1fr)',
          gap: 3,
        }}
      >
        {grid.cells.map((cell) => {
          const isToday = cell.iso === todayIso;
          return (
            <div
              key={cell.iso}
              style={{
                padding: 3,
                borderRadius: 5,
                border: isToday
                  ? '1.5px solid #ee7c2b'
                  : '1px solid var(--border-subtle)',
                background: cell.inCurrentMonth ? 'var(--bg-input)' : 'var(--bg-surface-2)',
                opacity: cell.inCurrentMonth ? 1 : 0.55,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                overflow: 'hidden',
              }}
            >
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: isToday ? 800 : 600,
                  color: isToday ? '#ee7c2b' : 'var(--text-secondary)',
                }}
              >
                {cell.day}
              </span>
              {cell.cards.slice(0, 2).map((card) => {
                const lbl = card.label ? labelByKey.get(card.label.toLowerCase()) : undefined;
                const badgeCol = lbl?.color ?? statusBadgeColor(card.status);
                return (
                  <div
                    key={card.id}
                    title={`${card.title} (${getStatusLabel(card.status)})`}
                    style={{
                      fontSize: 9,
                      fontWeight: 600,
                      padding: '1px 3px',
                      borderRadius: 3,
                      background: `${badgeCol}22`,
                      color: 'var(--text-primary)',
                      borderLeft: `2px solid ${badgeCol}`,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {card.title}
                  </div>
                );
              })}
              {cell.cards.length > 2 && (
                <span style={{ fontSize: 8.5, color: 'var(--text-muted)', fontWeight: 700 }}>
                  +{cell.cards.length - 2}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const LiveMiniGalleryView: React.FC<{
  cards: WeaveCardNode[];
  labelByKey: Map<string, CardLabelDef>;
}> = ({ cards, labelByKey }) => {
  if (cards.length === 0) {
    return (
      <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>
        {t('lienzo.live.emptyCards')}
      </div>
    );
  }

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        overflow: 'auto',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))',
        gap: 8,
        alignContent: 'start',
      }}
    >
      {cards.map((card) => {
        const lbl = card.label ? labelByKey.get(card.label.toLowerCase()) : undefined;
        const imgSrc =
          card.imageUrl || (card.media?.kind === 'image' ? card.media.url : undefined);
        const accent =
          card.color && card.color !== '#f4e8d0'
            ? card.color
            : lbl?.color ?? statusBadgeColor(card.status);
        return (
          <div
            key={card.id}
            style={{
              borderRadius: 8,
              overflow: 'hidden',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {imgSrc ? (
              <div style={{ height: 64, background: 'var(--bg-surface-2)', overflow: 'hidden' }}>
                <img
                  src={imgSrc}
                  alt={card.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>
            ) : (
              <div style={{ height: 10, background: accent }} />
            )}
            <div style={{ padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 11,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={card.title}
              >
                {card.title}
              </div>
              {card.notes && (
                <div
                  style={{
                    fontSize: 10,
                    color: 'var(--text-secondary)',
                    lineHeight: 1.35,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {card.notes}
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 4,
                  fontSize: 9.5,
                  color: 'var(--text-muted)',
                  marginTop: 2,
                }}
              >
                <span style={{ fontWeight: 700, color: statusBadgeColor(card.status) }}>
                  {getStatusLabel(card.status)}
                </span>
                <span>{getPriorityLabel(card.priority)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const LiveMiniMapView: React.FC<{
  cards: WeaveCardNode[];
  edges: WeaveEdge[];
  interactive?: boolean;
}> = ({ cards, edges, interactive = false }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [vp, setVp] = useState<MiniMapViewport>(DEFAULT_MINIMAP_VIEWPORT);
  const [isPanning, setIsPanning] = useState(false);
  const panStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origVp: MiniMapViewport;
    svgPerPxX: number;
    svgPerPxY: number;
  } | null>(null);

  const proj = useMemo(
    () => computeMiniMapProjection(cards, edges, 520, 300),
    [cards, edges]
  );

  // Listener nativo de rueda no pasivo para hacer zoom interno sin afectar el Lienzo contenedor
  useEffect(() => {
    if (!interactive) return;
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const focalX = ((e.clientX - rect.left) / rect.width) * proj.viewBoxWidth;
      const focalY = ((e.clientY - rect.top) / rect.height) * proj.viewBoxHeight;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setVp((prev) => zoomMiniMapAroundPoint(prev, factor, focalX, focalY));
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, proj.viewBoxWidth, proj.viewBoxHeight, proj.nodes.length]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.button !== 0) return;
    e.stopPropagation();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignorar si el puntero no admite captura
    }
    panStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origVp: vp,
      svgPerPxX: proj.viewBoxWidth / rect.width,
      svgPerPxY: proj.viewBoxHeight / rect.height,
    };
    setIsPanning(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dxSvg = (e.clientX - pan.startClientX) * pan.svgPerPxX;
    const dySvg = (e.clientY - pan.startClientY) * pan.svgPerPxY;
    setVp(panMiniMap(pan.origVp, dxSvg, dySvg));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    e.stopPropagation();
    panStateRef.current = null;
    setIsPanning(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignorar errores de captura
    }
  };

  const stepZoom = (factor: number) => {
    setVp((prev) =>
      zoomMiniMapAroundPoint(prev, factor, proj.viewBoxWidth / 2, proj.viewBoxHeight / 2)
    );
  };

  if (proj.nodes.length === 0) {
    return (
      <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)' }}>
        {t('lienzo.live.emptyCards')}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={interactive ? handlePointerDown : undefined}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerUp={interactive ? handlePointerUp : undefined}
      onPointerCancel={interactive ? handlePointerUp : undefined}
      title={interactive ? t('lienzo.live.mapNavHint') : undefined}
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 0,
        borderRadius: 8,
        background: 'var(--canvas-bg, #f2e1c1)',
        border: '1px solid var(--border-subtle)',
        overflow: 'hidden',
        overscrollBehavior: 'contain',
        touchAction: interactive ? 'none' : undefined,
        cursor: interactive ? (isPanning ? 'grabbing' : 'grab') : 'default',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
      }}
    >
      <svg
        viewBox={`0 0 ${proj.viewBoxWidth} ${proj.viewBoxHeight}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <g
          transform={
            interactive ? `translate(${vp.panX} ${vp.panY}) scale(${vp.zoom})` : undefined
          }
        >
          {proj.edges.map((ed) => {
            const mx = (ed.x1 + ed.x2) / 2;
            const my = Math.min(ed.y1, ed.y2) - 18;
            return (
              <path
                key={ed.id}
                d={`M ${ed.x1} ${ed.y1} Q ${mx} ${my} ${ed.x2} ${ed.y2}`}
                fill="none"
                stroke={ed.color}
                strokeOpacity={0.72}
                strokeWidth={1.6}
                strokeDasharray={ed.dashed ? '4 3' : undefined}
              />
            );
          })}

          {proj.nodes.map((node) => {
            const fontSize = Math.max(7.5, Math.min(11, node.height * 0.34));
            const maxChars = Math.max(6, Math.floor((node.width - 14) / (fontSize * 0.56)));
            const label =
              node.title.length > maxChars ? `${node.title.slice(0, maxChars - 1)}…` : node.title;
            return (
              <g key={node.id}>
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.width}
                  height={node.height}
                  rx={6}
                  fill={node.color || '#fffaf2'}
                  stroke="#cfae82"
                  strokeWidth={1.2}
                />
                <circle
                  cx={node.x + 8}
                  cy={node.y + node.height / 2}
                  r={3}
                  fill={statusBadgeColor(node.status)}
                />
                <text
                  x={node.x + 15}
                  y={node.y + node.height / 2 + fontSize * 0.35}
                  fill="#463f39"
                  fontSize={fontSize}
                  fontWeight={600}
                  fontFamily="Lexend, sans-serif"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {interactive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            right: 6,
            bottom: 6,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            padding: '2px 4px',
            borderRadius: 999,
            background: 'rgba(255, 250, 242, 0.92)',
            border: '1px solid var(--border-subtle)',
            boxShadow: '0 2px 8px rgba(70, 63, 57, 0.12)',
            fontSize: 10,
          }}
        >
          <button
            type="button"
            className="icon-btn-sm"
            style={{ padding: '1px 5px', fontSize: 11, fontWeight: 700 }}
            title={t('lienzo.live.mapZoomOut')}
            aria-label={t('lienzo.live.mapZoomOut')}
            onClick={() => stepZoom(1 / 1.2)}
          >
            −
          </button>
          <span
            style={{
              minWidth: 32,
              textAlign: 'center',
              fontWeight: 700,
              color: 'var(--text-secondary)',
              fontSize: 9.5,
            }}
          >
            {Math.round(vp.zoom * 100)}%
          </span>
          <button
            type="button"
            className="icon-btn-sm"
            style={{ padding: '1px 5px', fontSize: 11, fontWeight: 700 }}
            title={t('lienzo.live.mapZoomIn')}
            aria-label={t('lienzo.live.mapZoomIn')}
            onClick={() => stepZoom(1.2)}
          >
            +
          </button>
          <button
            type="button"
            className="icon-btn-sm"
            style={{ padding: '1px 6px', fontSize: 9.5, fontWeight: 700 }}
            title={t('lienzo.live.mapReset')}
            onClick={() => setVp(DEFAULT_MINIMAP_VIEWPORT)}
          >
            {t('lienzo.live.mapReset')}
          </button>
        </div>
      )}
    </div>
  );
};

import React from 'react';
import type { AnyConnectorStyle } from '../../types/lienzo';
import { computeConnectorPath, type Rect2D } from './connectorGeometry';

export interface NudoConnectorRenderMeta {
  mode: 'data' | 'rule';
  accentColor: string;
  pillText: string;
  isError?: boolean;
  dimmed?: boolean;
}

export interface RenderableConnector {
  id: string;
  fromRect: Rect2D;
  toRect: Rect2D;
  style: AnyConnectorStyle;
  nudoMeta?: NudoConnectorRenderMeta;
}

interface ConnectorSvgLayerProps {
  instanceId: string;
  connectors: RenderableConnector[];
  selectedId?: string | null;
  readOnly?: boolean;
  defaultStyle?: Partial<AnyConnectorStyle>;
  showEmptyLabelPill?: boolean;
  onSelect?: (id: string, clientPos: { x: number; y: number }) => void;
}

export const ConnectorSvgLayer: React.FC<ConnectorSvgLayerProps> = ({
  instanceId,
  connectors,
  selectedId,
  readOnly = false,
  defaultStyle,
  showEmptyLabelPill = false,
  onSelect,
}) => {
  const computed = connectors.map((conn) => ({
    conn,
    geom: computeConnectorPath(conn.fromRect, conn.toRect, conn.style, defaultStyle),
  }));

  return (
    <>
      <svg
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 1,
          height: 1,
          overflow: 'visible',
          pointerEvents: 'none',
          zIndex: 6,
        }}
      >
        {computed.map(({ conn, geom }) => {
          const isSel = selectedId === conn.id;
          const nudoMeta = conn.nudoMeta;
          const isDimmed = Boolean(nudoMeta?.dimmed && !isSel);
          const strokeColor = nudoMeta
            ? nudoMeta.accentColor
            : isSel
              ? conn.style.color || '#ee7c2b'
              : geom.resolved.color;
          const markerId = `trama-cap-${instanceId}-${conn.id}`;
          const endCap = nudoMeta
            ? conn.style.endCap ?? (nudoMeta.mode === 'data' ? 'arrow' : 'diamond')
            : geom.resolved.endCap;
          const strokeWidth = nudoMeta
            ? Math.max(geom.resolved.strokeWidth, 2.4)
            : geom.resolved.strokeWidth;
          const dashArray = nudoMeta
            ? nudoMeta.isError
              ? '2 5'
              : nudoMeta.mode === 'rule'
                ? '6 4'
                : geom.dashArray
            : geom.dashArray;
          const baseOpacity = isDimmed ? 0.22 : isSel ? 1 : nudoMeta ? 0.94 : 0.85;

          return (
            <g key={conn.id}>
              {endCap !== 'none' && (
                <defs>
                  <marker
                    id={markerId}
                    markerWidth="12"
                    markerHeight="12"
                    refX="6"
                    refY="6"
                    orient="auto"
                    markerUnits="userSpaceOnUse"
                  >
                    {endCap === 'arrow' && (
                      <path d="M1,2 L10,6 L1,10 L3,6 z" fill={strokeColor} />
                    )}
                    {endCap === 'circle' && (
                      <circle cx="6" cy="6" r="4.5" fill={strokeColor} />
                    )}
                    {endCap === 'tbar' && (
                      <path
                        d="M6,1 L6,11"
                        stroke={strokeColor}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    )}
                    {endCap === 'diamond' && (
                      <path d="M6,1 L11,6 L6,11 L1,6 z" fill={strokeColor} />
                    )}
                  </marker>
                </defs>
              )}
              <path
                d={geom.d}
                fill="none"
                stroke={strokeColor}
                strokeOpacity={baseOpacity}
                strokeWidth={isSel ? Math.max(strokeWidth, 3) : strokeWidth}
                strokeDasharray={dashArray}
                strokeLinecap="round"
                markerEnd={endCap === 'none' ? undefined : `url(#${markerId})`}
              />
              {!readOnly && onSelect && (
                <path
                  d={geom.d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={16}
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(conn.id, { x: e.clientX, y: e.clientY });
                  }}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Etiquetas interactivas centradas sobre cada conector */}
      {computed.map(({ conn, geom }) => {
        const nudoMeta = conn.nudoMeta;
        const text = nudoMeta ? nudoMeta.pillText : (conn.style.label ?? '').trim();
        if (!text && !showEmptyLabelPill) return null;
        const isSel = selectedId === conn.id;
        const isDimmed = Boolean(nudoMeta?.dimmed && !isSel);
        const accent = nudoMeta
          ? nudoMeta.accentColor
          : isSel
            ? conn.style.color || '#ee7c2b'
            : geom.resolved.color;
        const pillBg = nudoMeta
          ? nudoMeta.isError
            ? '#fdeceb'
            : nudoMeta.mode === 'rule'
              ? '#fef7e6'
              : '#eef8f6'
          : '#fffaf2';
        return (
          <div
            key={`conn-lbl-${conn.id}`}
            onPointerDown={(e) => {
              if (!readOnly) e.stopPropagation();
            }}
            onClick={(e) => {
              if (readOnly || !onSelect) return;
              e.stopPropagation();
              onSelect(conn.id, { x: e.clientX, y: e.clientY });
            }}
            style={{
              position: 'absolute',
              left: geom.labelX,
              top: geom.labelY,
              transform: 'translate(-50%, -50%)',
              zIndex: isSel ? 14 : 12,
              padding: isDimmed ? '1px 6px' : '2px 8px',
              borderRadius: 999,
              background: pillBg,
              border: `1.5px solid ${accent}`,
              color: nudoMeta ? accent : '#2f2419',
              fontSize: isDimmed ? 9.5 : 10.5,
              fontWeight: 700,
              opacity: isDimmed ? 0.28 : 1,
              boxShadow: isSel
                ? '0 4px 12px rgba(238, 124, 43, 0.25)'
                : '0 2px 6px rgba(130, 82, 32, 0.14)',
              cursor: readOnly ? 'default' : 'pointer',
              pointerEvents: readOnly ? 'none' : 'auto',
              whiteSpace: 'nowrap',
            }}
          >
            {text || 'Relación'}
          </div>
        );
      })}
    </>
  );
};

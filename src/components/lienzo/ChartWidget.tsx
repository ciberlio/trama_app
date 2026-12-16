import React, { useMemo, useState } from 'react';
import type { CardLabelDef, WeaveCardNode, WeaveSpace } from '../../data/store';
import { t } from '../../i18n/es';
import { tn } from '../../i18n/nudosEs';
import type { ChartBindingMode, LienzoObject } from '../../types/lienzo';
import { computeBoundChartData, resolveChartBindingSource } from '../../utils/chartBinding';
import { computeBarChartScale, computeBarRectMetrics } from '../../utils/chartBarGeometry';
import type { NudoChartEvalResult } from '../../utils/nudoEngine';
import { formatEsArNumber } from '../../utils/numberFormat';
import { computeWidgetTintColors } from '../../utils/lienzoStyleDefaults';
import { DESERT_DUNE_CHART_COLORS } from '../../utils/paletteRemap';

function formatAxisLabel(raw: string, maxChars: number = 14): string {
  const trimmed = raw.trim();
  return trimmed.length > maxChars ? `${trimmed.slice(0, maxChars)}…` : trimmed;
}

interface ChartWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
  hiloNodes?: WeaveCardNode[];
  cardLabels?: CardLabelDef[];
  allWeaves?: WeaveSpace[];
  currentHiloId?: string;
  nudoChartEval?: NudoChartEvalResult;
}

const DEFAULT_DATA = [
  { label: 'T1', value: 45, value2: 20 },
  { label: 'T2', value: 72, value2: 32 },
  { label: 'T3', value: 90, value2: 40 },
  { label: 'T4', value: 64, value2: 28 },
];

export const ChartWidget: React.FC<ChartWidgetProps> = ({
  obj,
  readOnly,
  onUpdate,
  hiloNodes,
  cardLabels,
  allWeaves,
  currentHiloId,
  nudoChartEval,
}) => {
  const [editing, setEditing] = useState(false);
  const kind = obj.chartKind || 'bar';
  const isNudoDriven = Boolean(nudoChartEval && nudoChartEval.sourceCount > 0);
  const bindingMode: ChartBindingMode = obj.chartBinding?.mode ?? 'manual';
  const bindingSource = useMemo(
    () =>
      !isNudoDriven && bindingMode !== 'manual'
        ? resolveChartBindingSource(obj, hiloNodes, cardLabels, allWeaves, currentHiloId)
        : null,
    [isNudoDriven, bindingMode, obj, hiloNodes, cardLabels, allWeaves, currentHiloId]
  );
  const boundData = useMemo(() => {
    if (isNudoDriven) return nudoChartEval?.data ?? null;
    if (!bindingSource || bindingSource.status !== 'ok') return null;
    if (!bindingSource.isExternal && !hiloNodes) return null;
    return computeBoundChartData(bindingSource.nodes, obj.chartBinding, bindingSource.cardLabels);
  }, [isNudoDriven, nudoChartEval, bindingSource, hiloNodes, obj.chartBinding]);
  const isLiveBound = isNudoDriven || (bindingMode !== 'manual' && bindingSource !== null);
  const externalUnavailableStatus =
    !isNudoDriven && bindingSource && bindingSource.status !== 'ok' ? bindingSource.status : null;
  // O5c-A3: aislar etiquetas de 2.ª serie según fuente activa (evita heredar obj.chartSeriesLabels en 1 serie)
  const effectiveSeriesLabels = isNudoDriven
    ? nudoChartEval?.seriesLabels
    : bindingMode !== 'manual' && bindingSource !== null
      ? undefined
      : obj.chartSeriesLabels;
  const data = boundData ?? (obj.chartData && obj.chartData.length > 0 ? obj.chartData : DEFAULT_DATA);
  const supportsDualSeries = kind === 'bar' || kind === 'line' || kind === 'area';
  const hasSecondSeries = supportsDualSeries && Boolean(effectiveSeriesLabels);
  const showSeries2Column = kind === 'stacked' || hasSecondSeries;
  const maxVal = Math.max(
    1,
    ...data.map((d) => {
      const v1 = Math.max(0, d.value);
      const v2 = Math.max(0, d.value2 ?? 0);
      return kind === 'stacked'
        ? v1 + v2
        : hasSecondSeries
          ? Math.max(v1, v2)
          : v1;
    })
  );

  const updatePoint = (
    idx: number,
    patch: Partial<{ label: string; value: number; value2: number }>
  ) => {
    const next = data.map((d, i) => (i === idx ? { ...d, ...patch } : d));
    onUpdate(obj.id, { chartData: next });
  };

  const addPoint = () => {
    const nextPoint =
      kind === 'stacked' || Boolean(obj.chartSeriesLabels)
        ? { label: `P${data.length + 1}`, value: 50, value2: 25 }
        : { label: `P${data.length + 1}`, value: 50 };
    onUpdate(obj.id, {
      chartData: [...data, nextPoint],
    });
  };

  const removePoint = () => {
    if (data.length <= 1) return;
    onUpdate(obj.id, { chartData: data.slice(0, -1) });
  };

  const renderSvg = () => {
    const shouldRotateAxis = data.length > 4 || data.some((d) => d.label.length > 7);

    if (kind === 'bar' || kind === 'stacked') {
      const w = shouldRotateAxis ? 340 : 320;
      const h = shouldRotateAxis ? 192 : 160;
      const plotLeft = shouldRotateAxis ? 38 : 0;
      const plotW = shouldRotateAxis ? 290 : w;
      const slot = plotW / Math.max(1, data.length);
      const isGroupedDualBar = kind === 'bar' && hasSecondSeries && Boolean(effectiveSeriesLabels);
      const barW = Math.min(shouldRotateAxis ? 40 : 42, slot * 0.56);
      const groupW = Math.min(44, slot * 0.72);
      const pairGap = Math.min(3, slot * 0.12);
      const pairBarW = Math.max(2, (groupW - pairGap) / 2);
      const barScale =
        kind === 'bar'
          ? computeBarChartScale(
              isGroupedDualBar
                ? data.flatMap((d) => [d.value, d.value2 ?? 0])
                : data.map((d) => d.value),
              16,
              132
            )
          : null;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '100%', display: 'block' }}>
          {barScale ? (
            <>
              {barScale.hasNegative && (
                <>
                  <line
                    x1={plotLeft}
                    y1="132"
                    x2={plotLeft + plotW}
                    y2="132"
                    stroke="#eedec2"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <text
                    x={plotLeft >= 20 ? plotLeft - 4 : 2}
                    y={plotLeft >= 20 ? barScale.baselineY + 3 : barScale.baselineY - 3}
                    textAnchor={plotLeft >= 20 ? 'end' : 'start'}
                    fill="#756357"
                    fontSize="8.5"
                  >
                    0
                  </text>
                </>
              )}
              <line
                x1={plotLeft}
                y1={barScale.baselineY}
                x2={plotLeft + plotW}
                y2={barScale.baselineY}
                stroke={barScale.hasNegative ? '#c8b08a' : '#e2cfb0'}
                strokeWidth="1.2"
              />
            </>
          ) : (
            <line
              x1={plotLeft}
              y1="132"
              x2={plotLeft + plotW}
              y2="132"
              stroke="#e2cfb0"
              strokeWidth="1.2"
            />
          )}
          {data.map((d, i) => {
            if (isGroupedDualBar && effectiveSeriesLabels && barScale) {
              const m1 = computeBarRectMetrics(d.value, barScale, 16, 132);
              const m2 = computeBarRectMetrics(d.value2 ?? 0, barScale, 16, 132);
              const groupX = plotLeft + i * slot + (slot - groupW) / 2;
              const centerX = groupX + groupW / 2;
              const rotX = centerX + 4;
              return (
                <g key={i}>
                  <rect
                    x={groupX}
                    y={m1.y}
                    width={pairBarW}
                    height={m1.height}
                    rx={3}
                    fill="#ee7c2b"
                    opacity={m1.isNegative ? 0.78 : undefined}
                  >
                    <title>{`${d.label} · ${effectiveSeriesLabels[0]}: ${formatEsArNumber(m1.safeValue)}`}</title>
                  </rect>
                  <rect
                    x={groupX + pairBarW + pairGap}
                    y={m2.y}
                    width={pairBarW}
                    height={m2.height}
                    rx={3}
                    fill="#2a9d8f"
                    opacity={m2.isNegative ? 0.78 : undefined}
                  >
                    <title>{`${d.label} · ${effectiveSeriesLabels[1]}: ${formatEsArNumber(m2.safeValue)}`}</title>
                  </rect>
                  {shouldRotateAxis ? (
                    <text
                      x={rotX}
                      y={142}
                      textAnchor="end"
                      transform={`rotate(-25, ${rotX}, 142)`}
                      fill="#756357"
                      fontSize="9.2"
                    >
                      {formatAxisLabel(d.label, 14)}
                      <title>{d.label}</title>
                    </text>
                  ) : (
                    <text x={centerX} y={148} textAnchor="middle" fill="#756357" fontSize="10">
                      {formatAxisLabel(d.label, 14)}
                      <title>{d.label}</title>
                    </text>
                  )}
                </g>
              );
            }

            if (barScale) {
              const m1 = computeBarRectMetrics(d.value, barScale, 16, 132);
              const x = plotLeft + i * slot + (slot - barW) / 2;
              const centerX = x + barW / 2;
              const rotX = centerX + 4;
              return (
                <g key={i}>
                  <rect
                    x={x}
                    y={m1.y}
                    width={barW}
                    height={m1.height}
                    rx={4}
                    fill={DESERT_DUNE_CHART_COLORS[i % DESERT_DUNE_CHART_COLORS.length]}
                    opacity={m1.isNegative ? 0.78 : undefined}
                  >
                    <title>{`${d.label}: ${formatEsArNumber(m1.safeValue)}`}</title>
                  </rect>
                  {shouldRotateAxis ? (
                    <text
                      x={rotX}
                      y={142}
                      textAnchor="end"
                      transform={`rotate(-25, ${rotX}, 142)`}
                      fill="#756357"
                      fontSize="9.2"
                    >
                      {formatAxisLabel(d.label, 14)}
                      <title>{d.label}</title>
                    </text>
                  ) : (
                    <text x={centerX} y={148} textAnchor="middle" fill="#756357" fontSize="10">
                      {formatAxisLabel(d.label, 14)}
                      <title>{d.label}</title>
                    </text>
                  )}
                </g>
              );
            }

            const v1 = Math.max(0, d.value);
            const v2 = Math.max(0, d.value2 ?? 0);
            const h1 = (v1 / maxVal) * 116;
            const y1 = 132 - h1;
            const x = plotLeft + i * slot + (slot - barW) / 2;
            const h2 = (v2 / maxVal) * 116;
            const y2 = y1 - h2;
            const centerX = x + barW / 2;
            const rotX = centerX + 4;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y1}
                  width={barW}
                  height={h1}
                  rx={4}
                  fill={DESERT_DUNE_CHART_COLORS[i % DESERT_DUNE_CHART_COLORS.length]}
                >
                  <title>{`${d.label}: ${formatEsArNumber(d.value)}`}</title>
                </rect>
                {h2 > 0 && (
                  <rect x={x} y={y2} width={barW} height={h2} rx={4} fill="#726a95" opacity={0.88}>
                    <title>{`${d.label}: ${formatEsArNumber(d.value2 ?? 0)}`}</title>
                  </rect>
                )}
                {shouldRotateAxis ? (
                  <text
                    x={rotX}
                    y={142}
                    textAnchor="end"
                    transform={`rotate(-25, ${rotX}, 142)`}
                    fill="#756357"
                    fontSize="9.2"
                  >
                    {formatAxisLabel(d.label, 14)}
                    <title>{d.label}</title>
                  </text>
                ) : (
                  <text x={centerX} y={148} textAnchor="middle" fill="#756357" fontSize="10">
                    {formatAxisLabel(d.label, 14)}
                    <title>{d.label}</title>
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      );
    }

    if (kind === 'line' || kind === 'area') {
      const w = shouldRotateAxis ? 340 : 320;
      const h = shouldRotateAxis ? 192 : 160;
      const plotLeft = shouldRotateAxis ? 58 : 30;
      const plotRight = shouldRotateAxis ? 326 : 290;
      const step = data.length > 1 ? (plotRight - plotLeft) / (data.length - 1) : 0;
      const pts = data.map((d, i) => ({
        x: plotLeft + i * step,
        y: 130 - (Math.max(0, d.value) / maxVal) * 105,
        label: d.label,
        value: d.value,
      }));
      const lineStr = pts.map((p) => `${p.x},${p.y}`).join(' ');
      const areaStr = `${plotLeft},130 ${lineStr} ${pts[pts.length - 1]?.x || plotLeft},130`;
      const pts2 = hasSecondSeries
        ? data.map((d, i) => ({
            x: plotLeft + i * step,
            y: 130 - (Math.max(0, d.value2 ?? 0) / maxVal) * 105,
            label: d.label,
            value: d.value2 ?? 0,
          }))
        : [];
      const lineStr2 = pts2.map((p) => `${p.x},${p.y}`).join(' ');
      const areaStr2 =
        pts2.length > 0 ? `${plotLeft},130 ${lineStr2} ${pts2[pts2.length - 1]?.x || plotLeft},130` : '';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '100%', display: 'block' }}>
          <line
            x1={plotLeft - 6}
            y1="130"
            x2={plotRight + 6}
            y2="130"
            stroke="#e2cfb0"
            strokeWidth="1.2"
          />
          {kind === 'area' && <polygon points={areaStr} fill="#ee7c2b" opacity="0.2" />}
          {kind === 'area' && hasSecondSeries && areaStr2 && (
            <polygon points={areaStr2} fill="#2a9d8f" opacity="0.16" />
          )}
          <polyline fill="none" stroke="#ee7c2b" strokeWidth="2.5" points={lineStr} />
          {hasSecondSeries && lineStr2 && (
            <polyline fill="none" stroke="#2a9d8f" strokeWidth="2.5" points={lineStr2} />
          )}
          {pts.map((p, i) => {
            const rotX = p.x + 4;
            return (
              <g key={i}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="4"
                  fill={hasSecondSeries ? '#ee7c2b' : '#2a9d8f'}
                  stroke="#fffaf2"
                  strokeWidth="1.2"
                >
                  <title>{`${p.label}: ${formatEsArNumber(p.value)}`}</title>
                </circle>
                {shouldRotateAxis ? (
                  <text
                    x={rotX}
                    y={142}
                    textAnchor="end"
                    transform={`rotate(-25, ${rotX}, 142)`}
                    fill="#756357"
                    fontSize="9.2"
                  >
                    {formatAxisLabel(p.label, 14)}
                    <title>{p.label}</title>
                  </text>
                ) : (
                  <text x={p.x} y="148" textAnchor="middle" fill="#756357" fontSize="10">
                    {formatAxisLabel(p.label, 14)}
                    <title>{p.label}</title>
                  </text>
                )}
              </g>
            );
          })}
          {hasSecondSeries &&
            pts2.map((p, i) => (
              <circle
                key={`s2-${i}`}
                cx={p.x}
                cy={p.y}
                r="4"
                fill="#2a9d8f"
                stroke="#fffaf2"
                strokeWidth="1.2"
              >
                <title>{`${p.label}: ${formatEsArNumber(p.value)}`}</title>
              </circle>
            ))}
        </svg>
      );
    }

    if (kind === 'pie' || kind === 'donut') {
      const rawTotal = data.reduce((s, d) => s + Math.max(0, d.value), 0);
      const donutCenterFill = computeWidgetTintColors(obj.color).surfaceBg ?? '#fffaf2';
      let acc = 0;
      const cx = 74;
      const cy = 74;
      const r = 64;
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            width: '100%',
            height: '100%',
            minHeight: 0,
            padding: '2px 4px',
          }}
        >
          <svg
            viewBox="0 0 148 148"
            style={{
              width: 'min(44%, 148px)',
              maxHeight: '100%',
              aspectRatio: '1 / 1',
              flex: '0 0 auto',
              display: 'block',
            }}
          >
            {rawTotal <= 0 ? (
              <circle cx={cx} cy={cy} r={r} fill="#eedec2">
                <title>0</title>
              </circle>
            ) : (
              data.map((d, i) => {
                const val = Math.max(0, d.value);
                if (val <= 0) return null;
                const fill = DESERT_DUNE_CHART_COLORS[i % DESERT_DUNE_CHART_COLORS.length];
                const sliceTitle = `${d.label}: ${formatEsArNumber(val)}`;
                // O5b-A3: una porción al 100 % se dibuja con <circle> (evita arco SVG degenerado invisible)
                if (val >= rawTotal - 1e-9) {
                  return (
                    <circle key={i} cx={cx} cy={cy} r={r} fill={fill}>
                      <title>{sliceTitle}</title>
                    </circle>
                  );
                }
                const startAngle = (acc / rawTotal) * Math.PI * 2 - Math.PI / 2;
                acc += val;
                const endAngle = (acc / rawTotal) * Math.PI * 2 - Math.PI / 2;
                const x1 = cx + r * Math.cos(startAngle);
                const y1 = cy + r * Math.sin(startAngle);
                const x2 = cx + r * Math.cos(endAngle);
                const y2 = cy + r * Math.sin(endAngle);
                const large = endAngle - startAngle > Math.PI ? 1 : 0;
                const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
                return (
                  <path key={i} d={path} fill={fill}>
                    <title>{sliceTitle}</title>
                  </path>
                );
              })
            )}
            {kind === 'donut' && (
              <>
                <circle cx={cx} cy={cy} r={35} fill={donutCenterFill} />
                <text
                  x={cx}
                  y={cy + 4}
                  textAnchor="middle"
                  fill="#463f39"
                  fontSize="12"
                  fontWeight="700"
                >
                  {formatEsArNumber(rawTotal)}
                  <title>{formatEsArNumber(rawTotal)}</title>
                </text>
              </>
            )}
          </svg>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              maxHeight: '100%',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              paddingRight: 2,
            }}
          >
            {data.map((d, i) => {
              const formattedVal = formatEsArNumber(d.value);
              const fullTitle = `${d.label}: ${formattedVal}`;
              return (
                <div
                  key={i}
                  title={fullTitle}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 6,
                    fontSize: 11,
                    lineHeight: 1.25,
                    color: '#463f39',
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      backgroundColor: DESERT_DUNE_CHART_COLORS[i % DESERT_DUNE_CHART_COLORS.length],
                      marginTop: 2,
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {d.label}
                  </span>
                  <span
                    style={{
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      color: '#2f2419',
                    }}
                  >
                    {formattedVal}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (kind === 'scatter') {
      return (
        <svg viewBox="0 0 320 160" style={{ width: '100%', height: '100%', display: 'block' }}>
          <line x1="28" y1="134" x2="298" y2="134" stroke="#e2cfb0" strokeWidth="1.2" />
          <line x1="28" y1="16" x2="28" y2="134" stroke="#e2cfb0" strokeWidth="1.2" />
          {data.map((d, i) => {
            const x = 44 + ((i + 0.5) / data.length) * 240;
            const y = 128 - (d.value / maxVal) * 102;
            return (
              <g key={i}>
                <circle
                  cx={x}
                  cy={y}
                  r="6"
                  fill={DESERT_DUNE_CHART_COLORS[i % DESERT_DUNE_CHART_COLORS.length]}
                  opacity="0.92"
                />
                <text x={x} y={y - 9} textAnchor="middle" fill="#756357" fontSize="9.5">
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      );
    }

    if (kind === 'radar') {
      const cx = 160;
      const cy = 82;
      const r = 56;
      const n = Math.max(3, data.length);
      const poly = data
        .map((d, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          const dist = (d.value / maxVal) * r;
          return `${cx + dist * Math.cos(a)},${cy + dist * Math.sin(a)}`;
        })
        .join(' ');
      return (
        <svg viewBox="0 0 320 164" style={{ width: '100%', height: '100%', display: 'block' }}>
          {[0.33, 0.66, 1].map((s) => (
            <circle key={s} cx={cx} cy={cy} r={r * s} fill="none" stroke="#e2cfb0" />
          ))}
          <polygon points={poly} fill="#ee7c2b" fillOpacity="0.26" stroke="#ee7c2b" strokeWidth="2" />
          {data.map((d, i) => {
            const a = (i / n) * Math.PI * 2 - Math.PI / 2;
            const lx = cx + (r + 14) * Math.cos(a);
            const ly = cy + (r + 14) * Math.sin(a);
            return (
              <text key={i} x={lx} y={ly} textAnchor="middle" fill="#756357" fontSize="9.5">
                {d.label}
              </text>
            );
          })}
        </svg>
      );
    }

    if (kind === 'funnel') {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            height: '100%',
            justifyContent: 'center',
            padding: 6,
          }}
        >
          {data.map((d, i) => {
            const pct = Math.max(20, Math.round((d.value / maxVal) * 100));
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div
                  style={{
                    width: `${pct}%`,
                    padding: '4px 8px',
                    background: DESERT_DUNE_CHART_COLORS[i % DESERT_DUNE_CHART_COLORS.length],
                    color: '#ffffff',
                    borderRadius: 4,
                    fontSize: 10.5,
                    fontWeight: 700,
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{d.label}</span>
                  <span>{formatEsArNumber(d.value)}</span>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // Gauge
    const val = data[0]?.value ?? 72;
    const pct = Math.min(1, Math.max(0, val / 100));
    const dash = Math.round(pct * 220);
    return (
      <svg viewBox="0 0 240 140" style={{ width: '100%', height: '100%', display: 'block' }}>
        <path
          d="M 30 115 A 90 90 0 0 1 210 115"
          fill="none"
          stroke="#e2cfb0"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <path
          d="M 30 115 A 90 90 0 0 1 210 115"
          fill="none"
          stroke="#ee7c2b"
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray={`${dash} 283`}
        />
        <text x="120" y="100" textAnchor="middle" fill="#463f39" fontSize="24" fontWeight="700">
          {val}%
        </text>
        <text x="120" y="122" textAnchor="middle" fill="#756357" fontSize="11">
          {data[0]?.label || t('lienzo.chart.defaultTarget')}
        </text>
      </svg>
    );
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!readOnly && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <select
              className="dash-select"
              style={{ padding: '2px 5px', fontSize: 10.5 }}
              value={kind}
              onChange={(e) => onUpdate(obj.id, { chartKind: e.target.value as LienzoObject['chartKind'] })}
            >
              <option value="bar">{t('lienzo.chart.bar')}</option>
              <option value="stacked">{t('lienzo.chart.stacked')}</option>
              <option value="line">{t('lienzo.chart.line')}</option>
              <option value="area">{t('lienzo.chart.area')}</option>
              <option value="pie">{t('lienzo.chart.pie')}</option>
              <option value="donut">{t('lienzo.chart.donut')}</option>
              <option value="scatter">{t('lienzo.chart.scatter')}</option>
              <option value="radar">{t('lienzo.chart.radar')}</option>
              <option value="funnel">{t('lienzo.chart.funnel')}</option>
              <option value="gauge">{t('lienzo.chart.gauge')}</option>
            </select>
            {hiloNodes && (
              <select
                className="dash-select"
                style={{ padding: '2px 5px', fontSize: 10.5 }}
                aria-label={t('lienzo.chart.dataSource')}
                value={bindingMode}
                onChange={(e) => {
                  const nextMode = e.target.value as ChartBindingMode;
                  if (nextMode !== 'manual') setEditing(false);
                  onUpdate(obj.id, {
                    chartBinding: { ...(obj.chartBinding ?? {}), mode: nextMode },
                  });
                }}
              >
                <option value="manual">{t('lienzo.chart.source.manual')}</option>
                <option value="by-status">{t('lienzo.chart.source.byStatus')}</option>
                <option value="by-priority">{t('lienzo.chart.source.byPriority')}</option>
                <option value="by-label">{t('lienzo.chart.source.byLabel')}</option>
              </select>
            )}
          </div>
          {isNudoDriven && nudoChartEval ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span
                style={{
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(42, 157, 143, 0.14)',
                  color: '#1f7a6f',
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {nudoChartEval.sourceCount === 1
                  ? tn('nudo.chart.badgeSingle')
                  : tn('nudo.chart.badge', { sources: nudoChartEval.sourceCount })}
              </span>
              {nudoChartEval.availableCurrencies.length > 0 && nudoChartEval.activeCurrency && (
                <select
                  className="dash-select"
                  style={{ fontSize: 10, padding: '1px 6px', height: 22 }}
                  value={nudoChartEval.activeCurrency}
                  onChange={(e) =>
                    onUpdate(obj.id, {
                      chartNudoConfig: {
                        ...(obj.chartNudoConfig ?? { groupBy: 'sourceHilo', valueOp: 'count' }),
                        currencyFilter: e.target.value,
                      },
                    })
                  }
                >
                  {nudoChartEval.availableCurrencies.map((cur) => (
                    <option key={cur} value={cur}>
                      {cur}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : isLiveBound ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span
                style={{
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(42, 157, 143, 0.14)',
                  color: '#1f7a6f',
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {t('lienzo.chart.liveBadge')}
              </span>
              {bindingSource?.isExternal && bindingSource.sourceHiloTitle && (
                <span
                  title={bindingSource.sourceHiloTitle}
                  style={{
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: 'rgba(59, 122, 158, 0.12)',
                    color: '#2c5f7c',
                    fontSize: 10,
                    fontWeight: 600,
                    maxWidth: 150,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {bindingSource.sourceHiloTitle}
                </span>
              )}
            </div>
          ) : (
            <button type="button" className="icon-btn-sm" onClick={() => setEditing((v) => !v)}>
              {editing ? t('lienzo.chart.viewChart') : t('lienzo.chart.editData')}
            </button>
          )}
        </div>
      )}

      {/* M7 + R3-B3: En Portales readOnly mostrar solo badges estáticos (sin <select>) */}
      {readOnly && isNudoDriven && nudoChartEval && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <span
            style={{
              padding: '1px 6px',
              borderRadius: 999,
              background: 'rgba(42, 157, 143, 0.14)',
              color: '#1f7a6f',
              fontSize: 9.5,
              fontWeight: 700,
            }}
          >
            {nudoChartEval.sourceCount === 1
              ? tn('nudo.chart.badgeSingle')
              : tn('nudo.chart.badge', { sources: nudoChartEval.sourceCount })}
          </span>
          {nudoChartEval.activeCurrency && (
            <span
              style={{
                padding: '1px 6px',
                borderRadius: 999,
                background: 'rgba(238, 124, 43, 0.14)',
                color: '#b8530d',
                fontSize: 9.5,
                fontWeight: 700,
              }}
            >
              {nudoChartEval.activeCurrency}
            </span>
          )}
        </div>
      )}

      {readOnly && !isNudoDriven && isLiveBound && bindingSource?.isExternal && bindingSource.sourceHiloTitle && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <span
            style={{
              padding: '1px 6px',
              borderRadius: 999,
              background: 'rgba(42, 157, 143, 0.14)',
              color: '#1f7a6f',
              fontSize: 9.5,
              fontWeight: 700,
            }}
          >
            {t('lienzo.chart.liveBadge')}
          </span>
          <span
            style={{
              padding: '1px 6px',
              borderRadius: 999,
              background: 'rgba(59, 122, 158, 0.12)',
              color: '#2c5f7c',
              fontSize: 9.5,
              fontWeight: 600,
              maxWidth: 160,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {bindingSource.sourceHiloTitle}
          </span>
        </div>
      )}

      {externalUnavailableStatus ? (
        <div
          className="lienzo-stub-banner"
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            padding: 12,
          }}
        >
          <strong style={{ color: 'var(--danger-color)', fontSize: 12 }}>
            {externalUnavailableStatus === 'trashed'
              ? 'Hilo origen en papelera'
              : 'Hilo origen no disponible'}
          </strong>
          <span style={{ fontSize: 11 }}>
            {externalUnavailableStatus === 'trashed'
              ? 'Restaura el Hilo desde el Hub para volver a visualizar este gráfico en vivo.'
              : 'El Hilo vinculado fue eliminado. Puedes reasignar otro Hilo origen desde Propiedades.'}
          </span>
        </div>
      ) : editing && !isLiveBound ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, overflow: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="icon-btn-sm" onClick={addPoint}>
              {t('lienzo.chart.addRow')}
            </button>
            <button type="button" className="icon-btn-sm" onClick={removePoint} disabled={data.length <= 1}>
              {t('lienzo.chart.removeRow')}
            </button>
            {supportsDualSeries && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  marginLeft: 'auto',
                }}
              >
                <input
                  type="checkbox"
                  checked={hasSecondSeries}
                  onChange={(e) => {
                    if (e.target.checked) {
                      onUpdate(obj.id, {
                        chartSeriesLabels: [
                          t('lienzo.chart.series1Default'),
                          t('lienzo.chart.series2Default'),
                        ],
                      });
                    } else {
                      onUpdate(obj.id, { chartSeriesLabels: undefined });
                    }
                  }}
                />
                <span>{t('lienzo.chart.secondSeries')}</span>
              </label>
            )}
          </div>
          {hasSecondSeries && obj.chartSeriesLabels && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              <input
                type="text"
                className="table-cell-input"
                value={obj.chartSeriesLabels[0]}
                placeholder={t('lienzo.chart.series1Default')}
                onChange={(e) =>
                  onUpdate(obj.id, {
                    chartSeriesLabels: [e.target.value, obj.chartSeriesLabels?.[1] ?? t('lienzo.chart.series2Default')],
                  })
                }
              />
              <input
                type="text"
                className="table-cell-input"
                value={obj.chartSeriesLabels[1]}
                placeholder={t('lienzo.chart.series2Default')}
                onChange={(e) =>
                  onUpdate(obj.id, {
                    chartSeriesLabels: [obj.chartSeriesLabels?.[0] ?? t('lienzo.chart.series1Default'), e.target.value],
                  })
                }
              />
            </div>
          )}
          <table className="mini-table">
            <thead>
              <tr>
                <th>{t('lienzo.chart.colLabel')}</th>
                <th>{obj.chartSeriesLabels?.[0] || t('lienzo.chart.colValue')}</th>
                {showSeries2Column && (
                  <th>{obj.chartSeriesLabels?.[1] || t('lienzo.chart.colSeries2')}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.map((d, i) => (
                <tr key={i}>
                  <td>
                    <input
                      type="text"
                      className="table-cell-input"
                      value={d.label}
                      onChange={(e) => updatePoint(i, { label: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="table-cell-input"
                      value={d.value}
                      onChange={(e) => updatePoint(i, { value: Number(e.target.value) || 0 })}
                    />
                  </td>
                  {showSeries2Column && (
                    <td>
                      <input
                        type="number"
                        className="table-cell-input"
                        value={d.value2 ?? 0}
                        onChange={(e) => updatePoint(i, { value2: Number(e.target.value) || 0 })}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {hasSecondSeries && effectiveSeriesLabels && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                fontSize: 10,
                fontWeight: 700,
                color: '#463f39',
                flexShrink: 0,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 9, height: 9, borderRadius: 999, background: '#ee7c2b' }} />
                {effectiveSeriesLabels[0]}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 9, height: 9, borderRadius: 999, background: '#2a9d8f' }} />
                {effectiveSeriesLabels[1]}
              </span>
            </div>
          )}
          <div style={{ flex: 1, minHeight: 0 }}>{renderSvg()}</div>
        </div>
      )}
    </div>
  );
};

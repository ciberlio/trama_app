import React, { useState } from 'react';
import type { LienzoObject } from '../../types/lienzo';

interface ChartWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}

const COLORS = ['#74afff', '#ffce47', '#ff8a65', '#4ade80', '#a78bfa', '#38bdf8'];

const DEFAULT_DATA = [
  { label: 'Q1', value: 45, value2: 20 },
  { label: 'Q2', value: 72, value2: 32 },
  { label: 'Q3', value: 90, value2: 40 },
  { label: 'Q4', value: 64, value2: 28 },
];

export const ChartWidget: React.FC<ChartWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const [editing, setEditing] = useState(false);
  const kind = obj.chartKind || 'bar';
  const data = obj.chartData && obj.chartData.length > 0 ? obj.chartData : DEFAULT_DATA;
  const maxVal = Math.max(
    1,
    ...data.map((d) =>
      kind === 'stacked' ? d.value + (d.value2 || 0) : Math.max(d.value, d.value2 || 0)
    )
  );

  const updatePoint = (
    idx: number,
    patch: Partial<{ label: string; value: number; value2: number }>
  ) => {
    const next = data.map((d, i) => (i === idx ? { ...d, ...patch } : d));
    onUpdate(obj.id, { chartData: next });
  };

  const addPoint = () => {
    onUpdate(obj.id, {
      chartData: [...data, { label: `P${data.length + 1}`, value: 50, value2: 25 }],
    });
  };

  const removePoint = () => {
    if (data.length <= 1) return;
    onUpdate(obj.id, { chartData: data.slice(0, -1) });
  };

  const renderSvg = () => {
    if (kind === 'bar' || kind === 'stacked') {
      const w = 320;
      const h = 160;
      const slot = w / data.length;
      const barW = Math.min(42, slot * 0.56);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '100%', display: 'block' }}>
          {data.map((d, i) => {
            const x = i * slot + (slot - barW) / 2;
            const h1 = (d.value / maxVal) * 116;
            const h2 = kind === 'stacked' ? ((d.value2 || 0) / maxVal) * 116 : 0;
            const y1 = 132 - h1;
            const y2 = y1 - h2;
            return (
              <g key={i}>
                <rect x={x} y={y1} width={barW} height={h1} rx={3} fill={COLORS[i % COLORS.length]} />
                {kind === 'stacked' && h2 > 0 && (
                  <rect x={x} y={y2} width={barW} height={h2} rx={3} fill="#a78bfa" opacity={0.85} />
                )}
                <text x={x + barW / 2} y={148} textAnchor="middle" fill="#94a3b8" fontSize="10">
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      );
    }

    if (kind === 'line' || kind === 'area') {
      const w = 320;
      const h = 160;
      const step = data.length > 1 ? 260 / (data.length - 1) : 0;
      const pts = data.map((d, i) => ({
        x: 30 + i * step,
        y: 130 - (d.value / maxVal) * 105,
        label: d.label,
      }));
      const lineStr = pts.map((p) => `${p.x},${p.y}`).join(' ');
      const areaStr = `30,130 ${lineStr} ${pts[pts.length - 1]?.x || 30},130`;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '100%', display: 'block' }}>
          <line x1="24" y1="130" x2="296" y2="130" stroke="#2c384e" strokeWidth="1" />
          {kind === 'area' && <polygon points={areaStr} fill="#74afff" opacity="0.22" />}
          <polyline fill="none" stroke="#74afff" strokeWidth="2.5" points={lineStr} />
          {pts.map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r="4" fill="#ffce47" />
              <text x={p.x} y="148" textAnchor="middle" fill="#94a3b8" fontSize="10">
                {p.label}
              </text>
            </g>
          ))}
        </svg>
      );
    }

    if (kind === 'pie' || kind === 'donut') {
      const total = data.reduce((s, d) => s + Math.max(0, d.value), 0) || 1;
      let acc = 0;
      const cx = 86;
      const cy = 80;
      const r = 62;
      return (
        <svg viewBox="0 0 320 160" style={{ width: '100%', height: '100%', display: 'block' }}>
          {data.map((d, i) => {
            const startAngle = (acc / total) * Math.PI * 2 - Math.PI / 2;
            acc += Math.max(0, d.value);
            const endAngle = (acc / total) * Math.PI * 2 - Math.PI / 2;
            const x1 = cx + r * Math.cos(startAngle);
            const y1 = cy + r * Math.sin(startAngle);
            const x2 = cx + r * Math.cos(endAngle);
            const y2 = cy + r * Math.sin(endAngle);
            const large = endAngle - startAngle > Math.PI ? 1 : 0;
            const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
            return <path key={i} d={path} fill={COLORS[i % COLORS.length]} />;
          })}
          {kind === 'donut' && (
            <>
              <circle cx={cx} cy={cy} r={34} fill="#111620" />
              <text x={cx} y={cy + 4} textAnchor="middle" fill="#eef2f7" fontSize="13" fontWeight="700">
                {total}
              </text>
            </>
          )}
          {data.slice(0, 6).map((d, i) => (
            <g key={i} transform={`translate(174, ${26 + i * 20})`}>
              <rect width="10" height="10" rx="2" fill={COLORS[i % COLORS.length]} />
              <text x="16" y="9" fill="#cbd5e1" fontSize="10.5">
                {d.label}: {d.value}
              </text>
            </g>
          ))}
        </svg>
      );
    }

    if (kind === 'scatter') {
      return (
        <svg viewBox="0 0 320 160" style={{ width: '100%', height: '100%', display: 'block' }}>
          <line x1="28" y1="134" x2="298" y2="134" stroke="#2c384e" />
          <line x1="28" y1="16" x2="28" y2="134" stroke="#2c384e" />
          {data.map((d, i) => {
            const x = 44 + ((i + 0.5) / data.length) * 240;
            const y = 128 - (d.value / maxVal) * 102;
            return (
              <g key={i}>
                <circle cx={x} cy={y} r="6" fill={COLORS[i % COLORS.length]} opacity="0.9" />
                <text x={x} y={y - 9} textAnchor="middle" fill="#94a3b8" fontSize="9.5">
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
            <circle key={s} cx={cx} cy={cy} r={r * s} fill="none" stroke="#263044" />
          ))}
          <polygon points={poly} fill="#74afff" fillOpacity="0.3" stroke="#74afff" strokeWidth="2" />
          {data.map((d, i) => {
            const a = (i / n) * Math.PI * 2 - Math.PI / 2;
            const lx = cx + (r + 14) * Math.cos(a);
            const ly = cy + (r + 14) * Math.sin(a);
            return (
              <text key={i} x={lx} y={ly} textAnchor="middle" fill="#94a3b8" fontSize="9.5">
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
                    background: COLORS[i % COLORS.length],
                    color: '#0b0e14',
                    borderRadius: 3,
                    fontSize: 10.5,
                    fontWeight: 700,
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{d.label}</span>
                  <span>{d.value}</span>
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
        <path d="M 30 115 A 90 90 0 0 1 210 115" fill="none" stroke="#1e2636" strokeWidth="18" strokeLinecap="round" />
        <path
          d="M 30 115 A 90 90 0 0 1 210 115"
          fill="none"
          stroke="#74afff"
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray={`${dash} 283`}
        />
        <text x="120" y="100" textAnchor="middle" fill="#eef2f7" fontSize="24" fontWeight="700">
          {val}%
        </text>
        <text x="120" y="122" textAnchor="middle" fill="#94a3b8" fontSize="11">
          {data[0]?.label || 'Target'}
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
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <select
            className="dash-select"
            style={{ padding: '2px 6px', fontSize: 10.5 }}
            value={kind}
            onChange={(e) => onUpdate(obj.id, { chartKind: e.target.value as LienzoObject['chartKind'] })}
          >
            <option value="bar">Bar chart</option>
            <option value="stacked">Stacked bar</option>
            <option value="line">Line chart</option>
            <option value="area">Area chart</option>
            <option value="pie">Pie chart</option>
            <option value="donut">Donut chart</option>
            <option value="scatter">Scatter plot</option>
            <option value="radar">Radar chart</option>
            <option value="funnel">Funnel chart</option>
            <option value="gauge">Gauge KPI</option>
          </select>
          <button type="button" className="icon-btn-sm" onClick={() => setEditing((v) => !v)}>
            {editing ? 'View chart' : 'Edit data'}
          </button>
        </div>
      )}

      {editing ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, overflow: 'auto' }}>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="icon-btn-sm" onClick={addPoint}>+ Row</button>
            <button type="button" className="icon-btn-sm" onClick={removePoint} disabled={data.length <= 1}>- Row</button>
          </div>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Label</th>
                <th>Value</th>
                {kind === 'stacked' && <th>Series 2</th>}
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
                  {kind === 'stacked' && (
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
        <div style={{ flex: 1, minHeight: 0 }}>{renderSvg()}</div>
      )}
    </div>
  );
};

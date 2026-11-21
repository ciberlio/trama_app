import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Bold,
  ChevronDown,
  ChevronRight,
  Copy,
  Grid,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Rows3,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { isMediaUri } from '../../data/mediaStore';
import type { LienzoObject } from '../../types/lienzo';

interface PropertiesPanelProps {
  obj: LienzoObject;
  sameTypeCount: number;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onLayer: (id: string, action: 'front' | 'forward' | 'backward' | 'back') => void;
  onAddStickyInside: (container: LienzoObject) => void;
  onArrangeInside: (container: LienzoObject, layout: 'grid' | 'row') => void;
  onOpenComments: () => void;
  onClose: () => void;
}

const SWATCHES = [
  '#ffce47',
  '#ff8a65',
  '#74afff',
  '#4ade80',
  '#a78bfa',
  '#f472b6',
  '#1a5fbd',
  '#1e293b',
  '#7c3aed',
];

function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  obj,
  sameTypeCount,
  readOnly,
  onUpdate,
  onDelete,
  onDuplicate,
  onLayer,
  onAddStickyInside,
  onArrangeInside,
  onOpenComments,
  onClose,
}) => {
  const [colorsOpen, setColorsOpen] = useState(true);
  const [borderOpen, setBorderOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'simple' | 'advanced'>('advanced');

  const isContainer = obj.type === 'frame' || obj.type === 'swimlanes' || obj.type === 'matrix';
  const hasTypography = obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape';
  const isLocked = Boolean(obj.locked);
  const disabled = readOnly || isLocked;

  const baseName = (obj.title || obj.type).toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const exportObjectJson = () => {
    downloadFile(`${baseName}.json`, JSON.stringify(obj, null, 2), 'application/json');
  };

  const exportObjectCsv = () => {
    let csv = '';
    if (obj.rows && obj.rows.length > 0) {
      csv = obj.rows.map((r) => r.map((c) => JSON.stringify(c)).join(',')).join('\n');
    } else if (obj.chartData && obj.chartData.length > 0) {
      csv = [
        'label,value,value2',
        ...obj.chartData.map((d) => `${JSON.stringify(d.label)},${d.value},${d.value2 ?? ''}`),
      ].join('\n');
    } else if (obj.hubRecords && obj.hubRecords.length > 0) {
      csv = [
        'name,status,owner,priority',
        ...obj.hubRecords.map(
          (r) =>
            `${JSON.stringify(r.name)},${JSON.stringify(r.status)},${JSON.stringify(r.owner)},${JSON.stringify(r.priority)}`
        ),
      ].join('\n');
    } else if (obj.ganttTasks && obj.ganttTasks.length > 0) {
      csv = [
        'name,start,duration,progress',
        ...obj.ganttTasks.map((t) => `${JSON.stringify(t.name)},${t.start},${t.duration},${t.progress ?? 0}`),
      ].join('\n');
    } else {
      csv = `id,type,title,text,x,y,width,height\n${obj.id},${obj.type},${JSON.stringify(obj.title || '')},${JSON.stringify(obj.text || '')},${obj.x},${obj.y},${obj.width},${obj.height}`;
    }
    downloadFile(`${baseName}.csv`, csv, 'text/csv');
  };

  const exportObjectSvg = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${obj.width}" height="${obj.height}" viewBox="0 0 ${obj.width} ${obj.height}"><rect width="100%" height="100%" rx="6" fill="${obj.color || '#111620'}" stroke="${obj.borderColor || '#2c384e'}" stroke-width="${obj.borderWidth ?? 2}"/><text x="16" y="28" fill="${obj.textColor || '#eef2f7'}" font-family="Inter,sans-serif" font-size="${obj.fontSize || 14}" font-weight="600">${(obj.title || obj.text || obj.type).replace(/[<>&]/g, '')}</text></svg>`;
    downloadFile(`${baseName}.svg`, svg, 'image/svg+xml');
  };

  const exportObjectPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(120, obj.width);
    canvas.height = Math.max(80, obj.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = obj.color || '#111620';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = obj.borderColor || '#2c384e';
    ctx.lineWidth = obj.borderWidth ?? 2;
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    ctx.fillStyle = obj.textColor || (obj.type === 'sticky' ? '#14161a' : '#eef2f7');
    ctx.font = `600 ${obj.fontSize || 14}px Inter, sans-serif`;
    ctx.fillText((obj.title || obj.text || obj.type).slice(0, 48), 14, 28);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${baseName}.png`;
    a.click();
  };

  return (
    <aside className="floating-panel properties-panel" onPointerDown={(e) => e.stopPropagation()}>
      <div className="prop-head">
        <span style={{ textTransform: 'capitalize' }}>
          {obj.type.replace('-', ' ')} ({sameTypeCount})
        </span>
        <button type="button" className="spaces-close-btn" aria-label="Close inspector" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      {/* Top quick actions */}
      <div className="prop-quick-row">
        <button type="button" className="tool-btn" onClick={onOpenComments}>
          <MessageSquare size={12} />
          <span>Comment</span>
        </button>
        {!readOnly && (
          <>
            <button
              type="button"
              className={`icon-square-btn ${isLocked ? 'active' : ''}`}
              title={isLocked ? 'Unlock object' : 'Lock object'}
              onClick={() => onUpdate(obj.id, { locked: !isLocked })}
            >
              {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
            </button>
            <button type="button" className="icon-square-btn" title="Duplicate" onClick={() => onDuplicate(obj.id)}>
              <Copy size={13} />
            </button>
            <button
              type="button"
              className="icon-square-btn"
              title="Delete (Suprimir)"
              style={{ color: '#f87171' }}
              disabled={isLocked}
              onClick={() => onDelete(obj.id)}
            >
              <Trash2 size={13} />
            </button>
          </>
        )}
      </div>

      {/* Layer order */}
      {!disabled && (
        <div className="prop-section">
          <div className="sub-label">Layer</div>
          <div className="prop-layer-row">
            <button type="button" className="icon-square-btn" title="Bring to front" onClick={() => onLayer(obj.id, 'front')}>
              <ArrowUpToLine size={13} />
            </button>
            <button type="button" className="icon-square-btn" title="Bring forward" onClick={() => onLayer(obj.id, 'forward')}>
              <ArrowUp size={13} />
            </button>
            <button type="button" className="icon-square-btn" title="Send backward" onClick={() => onLayer(obj.id, 'backward')}>
              <ArrowDown size={13} />
            </button>
            <button type="button" className="icon-square-btn" title="Send to back" onClick={() => onLayer(obj.id, 'back')}>
              <ArrowDownToLine size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Export this object */}
      <div className="prop-section">
        <div className="sub-label">Export this object</div>
        <div className="prop-layer-row">
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectPng}>
            PNG
          </button>
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectSvg}>
            SVG
          </button>
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectCsv}>
            CSV
          </button>
          <button type="button" className="tool-btn" style={{ fontSize: 10.5, padding: '5px 2px' }} onClick={exportObjectJson}>
            JSON
          </button>
        </div>
      </div>

      {/* Simple / Advanced toggle + Title */}
      <div className="prop-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <span className="sub-label" style={{ margin: 0, textTransform: 'capitalize' }}>
            {obj.type.replace('-', ' ')}
          </span>
          <div style={{ display: 'flex', gap: 3 }}>
            <button
              type="button"
              className="icon-btn-sm"
              style={detailTab === 'simple' ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)' } : undefined}
              onClick={() => setDetailTab('simple')}
            >
              Simple
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              style={detailTab === 'advanced' ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)' } : undefined}
              onClick={() => setDetailTab('advanced')}
            >
              Advanced
            </button>
          </div>
        </div>

        <input
          type="text"
          className="board-title-input"
          value={obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape' ? obj.text || '' : obj.title || ''}
          readOnly={disabled}
          placeholder="Title or label..."
          onChange={(e) => {
            if (obj.type === 'sticky' || obj.type === 'text' || obj.type === 'shape') {
              onUpdate(obj.id, { text: e.target.value });
            } else {
              onUpdate(obj.id, { title: e.target.value });
            }
          }}
        />
      </div>

      {/* Typography (Sticky, Text, Shape) */}
      {hasTypography && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Typography</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              type="number"
              min={10}
              max={40}
              className="board-title-input"
              style={{ width: 54, padding: '4px 6px', fontSize: 11 }}
              value={obj.fontSize || 13}
              aria-label="Font size"
              onChange={(e) =>
                onUpdate(obj.id, { fontSize: Math.max(10, Math.min(40, Number(e.target.value) || 13)) })
              }
            />
            <button
              type="button"
              className={`icon-square-btn ${obj.fontWeight === 'bold' ? 'active' : ''}`}
              title="Bold"
              onClick={() => onUpdate(obj.id, { fontWeight: obj.fontWeight === 'bold' ? 'normal' : 'bold' })}
            >
              <Bold size={12} />
            </button>
            <button
              type="button"
              className={`icon-square-btn ${(obj.textAlign || 'left') === 'left' ? 'active' : ''}`}
              title="Align left"
              onClick={() => onUpdate(obj.id, { textAlign: 'left' })}
            >
              <AlignLeft size={12} />
            </button>
            <button
              type="button"
              className={`icon-square-btn ${obj.textAlign === 'center' ? 'active' : ''}`}
              title="Align center"
              onClick={() => onUpdate(obj.id, { textAlign: 'center' })}
            >
              <AlignCenter size={12} />
            </button>
            <button
              type="button"
              className={`icon-square-btn ${obj.textAlign === 'right' ? 'active' : ''}`}
              title="Align right"
              onClick={() => onUpdate(obj.id, { textAlign: 'right' })}
            >
              <AlignRight size={12} />
            </button>
            <input
              type="color"
              className="rt-color"
              title="Text color"
              value={obj.textColor || (obj.type === 'sticky' ? '#14161a' : '#eef2f7')}
              onChange={(e) => onUpdate(obj.id, { textColor: e.target.value })}
            />
          </div>
        </div>
      )}

      {/* Container contents actions (Frame, Swimlanes, Matrix) */}
      {isContainer && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Contents</div>
          <button
            type="button"
            className="tool-btn primary-fill"
            style={{ width: '100%' }}
            onClick={() => onAddStickyInside(obj)}
          >
            <Plus size={13} />
            <span>Add sticky</span>
          </button>
          <div className="tool-grid-2" style={{ marginTop: 4 }}>
            <button type="button" className="tool-btn" onClick={() => onArrangeInside(obj, 'grid')}>
              <Grid size={12} />
              <span>Grid</span>
            </button>
            <button type="button" className="tool-btn" onClick={() => onArrangeInside(obj, 'row')}>
              <Rows3 size={12} />
              <span>Row</span>
            </button>
          </div>
          {obj.type === 'matrix' && (
            <div className="tool-grid-2" style={{ marginTop: 4 }}>
              <button
                type="button"
                className="icon-btn-sm"
                onClick={() =>
                  onUpdate(obj.id, {
                    title: 'SWOT Matrix',
                    rows: [
                      ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'],
                      obj.rows?.[1] || ['', '', '', ''],
                    ],
                  })
                }
              >
                SWOT preset
              </button>
              <button
                type="button"
                className="icon-btn-sm"
                onClick={() =>
                  onUpdate(obj.id, {
                    title: 'Matrix 2×2',
                    rows: [
                      [
                        'High Impact / Low Effort',
                        'High Impact / High Effort',
                        'Low Impact / Low Effort',
                        'Low Impact / High Effort',
                      ],
                      obj.rows?.[1] || ['', '', '', ''],
                    ],
                  })
                }
              >
                Impact/Effort
              </button>
            </div>
          )}
        </div>
      )}

      {/* Table / Spreadsheet quick actions */}
      {(obj.type === 'table' || obj.type === 'spreadsheet') && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Table structure</div>
          <div className="tool-grid-2">
            <button
              type="button"
              className="tool-btn"
              onClick={() => {
                const rows = obj.rows || [['Col A', 'Col B'], ['', '']];
                onUpdate(obj.id, { rows: [...rows, Array.from({ length: rows[0]?.length || 2 }, () => '')] });
              }}
            >
              + Row
            </button>
            <button
              type="button"
              className="tool-btn"
              onClick={() => {
                const rows = obj.rows || [['Col A', 'Col B'], ['', '']];
                onUpdate(obj.id, { rows: rows.map((r, ri) => [...r, ri === 0 ? `Col ${r.length + 1}` : '']) });
              }}
            >
              + Column
            </button>
          </div>
        </div>
      )}

      {/* Shape properties */}
      {obj.type === 'shape' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Shape style</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.shapeKind || 'rounded'}
            onChange={(e) => onUpdate(obj.id, { shapeKind: e.target.value as LienzoObject['shapeKind'] })}
          >
            <option value="rect">Rectangle</option>
            <option value="rounded">Rounded rectangle</option>
            <option value="diamond">Diamond</option>
            <option value="ellipse">Ellipse / Pill</option>
          </select>
        </div>
      )}

      {/* Chart properties */}
      {obj.type === 'chart' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Chart options</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.chartKind || 'bar'}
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
          <button
            type="button"
            className="tool-btn"
            onClick={() => {
              const cur = obj.chartData || [{ label: 'Q1', value: 45, value2: 20 }];
              onUpdate(obj.id, { chartData: [...cur, { label: `P${cur.length + 1}`, value: 60, value2: 25 }] });
            }}
          >
            <Plus size={12} />
            <span>Add data point</span>
          </button>
        </div>
      )}

      {/* Diagram properties */}
      {obj.type === 'smartart' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">SmartArt layout</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.diagramKind || 'process'}
            onChange={(e) => onUpdate(obj.id, { diagramKind: e.target.value })}
          >
            <option value="process">Process bar</option>
            <option value="pyramid">Pyramid</option>
            <option value="cycle">Cycle</option>
          </select>
        </div>
      )}

      {obj.type === 'hierarchy' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Tree layout</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.diagramKind || 'org'}
            onChange={(e) => onUpdate(obj.id, { diagramKind: e.target.value })}
          >
            <option value="org">Org chart</option>
            <option value="mindmap">Mind map</option>
          </select>
        </div>
      )}

      {/* Planning & Data properties */}
      {obj.type === 'hub' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Hub view</div>
          <div className="tool-grid-2">
            {(['table', 'board', 'timeline', 'dashboard'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`tool-btn ${(obj.hubView || 'table') === v ? 'active' : ''}`}
                style={{ fontSize: 11, padding: '5px 4px', textTransform: 'capitalize' }}
                onClick={() => onUpdate(obj.id, { hubView: v })}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      )}

      {obj.type === 'equation' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Equation mode</div>
          <div className="tool-grid-2">
            <button
              type="button"
              className={`tool-btn ${obj.equationMode === 'calc' ? 'active' : ''}`}
              onClick={() => onUpdate(obj.id, { equationMode: 'calc' })}
            >
              Calculate
            </button>
            <button
              type="button"
              className={`tool-btn ${(obj.equationMode || 'graph') === 'graph' ? 'active' : ''}`}
              onClick={() => onUpdate(obj.id, { equationMode: 'graph' })}
            >
              Graph f(x)
            </button>
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {['sin(x) * 3', 'x^2 / 4', '2 * x + 1'].map((preset) => (
              <button
                key={preset}
                type="button"
                className="icon-btn-sm"
                onClick={() => onUpdate(obj.id, { text: preset, equationMode: 'graph' })}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Embeds URL / Language */}
      {(obj.type === 'video' || obj.type === 'webpage' || obj.type === 'pdf' || obj.type === 'image') && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Source URL</div>
          <input
            type="url"
            className="board-title-input"
            value={obj.url && !obj.url.startsWith('data:') && !isMediaUri(obj.url) ? obj.url : ''}
            placeholder={isMediaUri(obj.url) ? 'Local file (IndexedDB)' : 'https://...'}
            onChange={(e) => onUpdate(obj.id, { url: e.target.value })}
          />
        </div>
      )}

      {obj.type === 'code-snippet' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Language</div>
          <select
            className="dash-select"
            style={{ width: '100%' }}
            value={obj.language || 'javascript'}
            onChange={(e) => onUpdate(obj.id, { language: e.target.value })}
          >
            <option value="javascript">JavaScript</option>
            <option value="typescript">TypeScript</option>
            <option value="python">Python</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="sql">SQL</option>
            <option value="json">JSON</option>
          </select>
        </div>
      )}

      {/* Geometry, Opacity & Rotation (Advanced) */}
      {detailTab === 'advanced' && !disabled && (
        <div className="prop-section">
          <div className="sub-label">Position & size</div>
          <div className="prop-geo-grid">
            <label>
              <span>X</span>
              <input type="number" value={obj.x} onChange={(e) => onUpdate(obj.id, { x: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>Y</span>
              <input type="number" value={obj.y} onChange={(e) => onUpdate(obj.id, { y: Number(e.target.value) || 0 })} />
            </label>
            <label>
              <span>W</span>
              <input
                type="number"
                min={60}
                value={obj.width}
                onChange={(e) => onUpdate(obj.id, { width: Math.max(60, Number(e.target.value) || 60) })}
              />
            </label>
            <label>
              <span>H</span>
              <input
                type="number"
                min={40}
                value={obj.height}
                onChange={(e) => onUpdate(obj.id, { height: Math.max(40, Number(e.target.value) || 40) })}
              />
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--text-secondary)',
              marginTop: 4,
            }}
          >
            <span>Opacity</span>
            <span>{obj.opacity ?? 100}%</span>
          </div>
          <input
            type="range"
            min={15}
            max={100}
            value={obj.opacity ?? 100}
            onChange={(e) => onUpdate(obj.id, { opacity: Number(e.target.value) })}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--text-secondary)',
            }}
          >
            <span>Rotation ({obj.rotation ?? 0}°)</span>
            <button
              type="button"
              className="icon-btn-sm"
              style={{ padding: '1px 5px' }}
              title="Reset rotation"
              onClick={() => onUpdate(obj.id, { rotation: 0 })}
            >
              <RotateCcw size={10} />
            </button>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            value={obj.rotation ?? 0}
            onChange={(e) => onUpdate(obj.id, { rotation: Number(e.target.value) })}
          />
        </div>
      )}

      {/* Border accordion */}
      {!disabled && (
        <div className="prop-section">
          <button type="button" className="accordion-trigger" onClick={() => setBorderOpen((v) => !v)}>
            <span>Border</span>
            {borderOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          {borderOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="color"
                  className="rt-color"
                  title="Border color"
                  value={obj.borderColor || '#2c384e'}
                  onChange={(e) => onUpdate(obj.id, { borderColor: e.target.value })}
                />
                <select
                  className="dash-select"
                  style={{ flex: 1, fontSize: 11, padding: '3px 6px' }}
                  value={obj.borderStyle || 'solid'}
                  onChange={(e) => onUpdate(obj.id, { borderStyle: e.target.value as LienzoObject['borderStyle'] })}
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={6}
                  className="board-title-input"
                  style={{ width: 44, padding: '3px 5px', fontSize: 11 }}
                  value={obj.borderWidth ?? 1}
                  aria-label="Border width"
                  onChange={(e) =>
                    onUpdate(obj.id, { borderWidth: Math.max(0, Math.min(6, Number(e.target.value) || 0)) })
                  }
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Colors accordion */}
      {!disabled && (
        <div className="prop-section">
          <button type="button" className="accordion-trigger" onClick={() => setColorsOpen((v) => !v)}>
            <span>Colors</span>
            {colorsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          {colorsOpen && (
            <div className="prop-swatches">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`prop-swatch ${obj.color === c ? 'active' : ''}`}
                  style={{ backgroundColor: c }}
                  aria-label={`Color ${c}`}
                  onClick={() => onUpdate(obj.id, { color: c })}
                />
              ))}
              <input
                type="color"
                className="rt-color"
                title="Custom color"
                value={obj.color || '#74afff'}
                onChange={(e) => onUpdate(obj.id, { color: e.target.value })}
              />
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

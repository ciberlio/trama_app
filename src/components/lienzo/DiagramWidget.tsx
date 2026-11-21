import React, { useState } from 'react';
import type { LienzoObject } from '../../types/lienzo';

interface DiagramWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}

export const DiagramWidget: React.FC<DiagramWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const [editingSeq, setEditingSeq] = useState(false);

  if (obj.type === 'smartart') {
    const layout = obj.diagramKind || 'process';
    const steps = obj.rows?.[0] || ['Discover', 'Design', 'Build', 'Launch'];
    const setSteps = (next: string[]) => onUpdate(obj.id, { rows: [next] });

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!readOnly && (
          <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="dash-select"
              style={{ padding: '2px 6px', fontSize: 10.5 }}
              value={layout}
              onChange={(e) => onUpdate(obj.id, { diagramKind: e.target.value })}
            >
              <option value="process">Process bar</option>
              <option value="pyramid">Pyramid</option>
              <option value="cycle">Cycle</option>
            </select>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => setSteps([...steps, `Step ${steps.length + 1}`])}
            >
              + Step
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => steps.length > 1 && setSteps(steps.slice(0, -1))}
              disabled={steps.length <= 1}
            >
              - Step
            </button>
          </div>
        )}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: layout === 'pyramid' ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: 4,
          }}
        >
          {steps.map((step, i) => (
            <div
              key={i}
              style={{
                flex: layout === 'pyramid' ? undefined : 1,
                width: layout === 'pyramid' ? `${45 + ((i + 1) / steps.length) * 55}%` : undefined,
                padding: '8px 6px',
                background: i === 0 ? '#1a5fbd' : 'var(--bg-surface-2)',
                border: '1px solid var(--border-strong)',
                borderRadius: layout === 'cycle' ? 999 : 4,
                textAlign: 'center',
              }}
            >
              <input
                type="text"
                className="matrix-cell-title"
                style={{ textAlign: 'center', color: i === 0 ? '#ffffff' : undefined }}
                value={step}
                readOnly={readOnly}
                onChange={(e) => setSteps(steps.map((s, idx) => (idx === i ? e.target.value : s)))}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (obj.type === 'flowchart') {
    const steps = obj.rows?.[0] || ['Step one', 'Step two', 'Step three'];
    const setSteps = (next: string[]) => onUpdate(obj.id, { rows: [next] });
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!readOnly && (
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => setSteps([...steps, `Step ${steps.length + 1}`])}
            >
              + Step
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => steps.length > 1 && setSteps(steps.slice(0, -1))}
              disabled={steps.length <= 1}
            >
              - Step
            </button>
          </div>
        )}
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: '8px 6px',
            overflowX: 'auto',
          }}
        >
          {steps.map((s, i) => (
            <React.Fragment key={i}>
              <div
                style={{
                  flex: '1 1 110px',
                  minWidth: 96,
                  minHeight: 68,
                  padding: '8px 10px',
                  background: '#dbeafe',
                  border: '1.5px solid #60a5fa',
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <input
                  type="text"
                  className="matrix-cell-title"
                  style={{ color: '#0f172a', textAlign: 'center', fontSize: 11.5 }}
                  value={s}
                  readOnly={readOnly}
                  onChange={(e) => setSteps(steps.map((x, idx) => (idx === i ? e.target.value : x)))}
                />
              </div>
              {i < steps.length - 1 && (
                <svg width="20" height="14" viewBox="0 0 20 14" style={{ flexShrink: 0 }}>
                  <line x1="0" y1="7" x2="14" y2="7" stroke="#94a3b8" strokeWidth="1.6" />
                  <polygon points="13,3 20,7 13,11" fill="#94a3b8" />
                </svg>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  if (obj.type === 'hierarchy') {
    const mode = obj.diagramKind || 'org';
    const root = obj.rows?.[0]?.[0] || (mode === 'mindmap' ? 'Central Topic' : 'Organization');
    const branches = obj.rows?.[1] || ['Branch A', 'Branch B', 'Branch C'];
    const updateAll = (nextRoot: string, nextBranches: string[]) =>
      onUpdate(obj.id, { rows: [[nextRoot], nextBranches] });

    const n = branches.length;

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!readOnly && (
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <select
              className="dash-select"
              style={{ padding: '2px 6px', fontSize: 10.5 }}
              value={mode}
              onChange={(e) => onUpdate(obj.id, { diagramKind: e.target.value })}
            >
              <option value="org">Org chart</option>
              <option value="mindmap">Mind map</option>
            </select>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => updateAll(root, [...branches, `Branch ${n + 1}`])}
            >
              + Node
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => n > 1 && updateAll(root, branches.slice(0, -1))}
              disabled={n <= 1}
            >
              - Node
            </button>
          </div>
        )}

        {mode === 'mindmap' ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              position: 'relative',
              minHeight: 150,
              padding: '6px 8px',
            }}
          >
            <div
              style={{
                zIndex: 2,
                padding: '8px 12px',
                background: '#1a5fbd',
                border: '1.5px solid #74afff',
                borderRadius: 999,
                flexShrink: 0,
              }}
            >
              <input
                type="text"
                className="matrix-cell-title"
                style={{ color: '#ffffff', textAlign: 'center', width: 96 }}
                value={root}
                readOnly={readOnly}
                onChange={(e) => updateAll(e.target.value, branches)}
              />
            </div>

            <svg
              viewBox="0 0 80 160"
              preserveAspectRatio="none"
              style={{ width: 64, height: '100%', flexShrink: 0, overflow: 'visible' }}
            >
              {branches.map((_, i) => {
                const y = n === 1 ? 80 : 18 + (i * 124) / (n - 1);
                return (
                  <path
                    key={i}
                    d={`M 0 80 C 38 80, 42 ${y}, 80 ${y}`}
                    fill="none"
                    stroke="#74afff"
                    strokeWidth="2"
                  />
                );
              })}
            </svg>

            <div
              style={{
                zIndex: 2,
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 6,
                height: '100%',
              }}
            >
              {branches.map((b, i) => (
                <div
                  key={i}
                  style={{
                    padding: '5px 8px',
                    background: '#dbeafe',
                    border: '1.5px solid #60a5fa',
                    borderRadius: 6,
                  }}
                >
                  <input
                    type="text"
                    className="matrix-cell-title"
                    style={{ color: '#0f172a', textAlign: 'center' }}
                    value={b}
                    readOnly={readOnly}
                    onChange={(e) =>
                      updateAll(
                        root,
                        branches.map((x, idx) => (idx === i ? e.target.value : x))
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 140,
              padding: '4px 6px',
            }}
          >
            <div
              style={{
                zIndex: 2,
                padding: '6px 14px',
                background: '#1a5fbd',
                border: '1.5px solid #74afff',
                borderRadius: 5,
              }}
            >
              <input
                type="text"
                className="matrix-cell-title"
                style={{ color: '#ffffff', textAlign: 'center', width: 120 }}
                value={root}
                readOnly={readOnly}
                onChange={(e) => updateAll(e.target.value, branches)}
              />
            </div>

            <svg
              viewBox="0 0 300 44"
              preserveAspectRatio="none"
              style={{ width: '100%', height: 34, display: 'block' }}
            >
              <line x1="150" y1="0" x2="150" y2="22" stroke="#74afff" strokeWidth="2" />
              {n > 1 && (
                <line
                  x1={150 / n}
                  y1="22"
                  x2={300 - 150 / n}
                  y2="22"
                  stroke="#74afff"
                  strokeWidth="2"
                />
              )}
              {branches.map((_, i) => {
                const x = n === 1 ? 150 : (300 / n) * i + 150 / n;
                return <line key={i} x1={x} y1="22" x2={x} y2="44" stroke="#74afff" strokeWidth="2" />;
              })}
            </svg>

            <div
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
                gap: 6,
              }}
            >
              {branches.map((b, i) => (
                <div
                  key={i}
                  style={{
                    padding: '6px 6px',
                    background: '#dbeafe',
                    border: '1.5px solid #60a5fa',
                    borderRadius: 5,
                  }}
                >
                  <input
                    type="text"
                    className="matrix-cell-title"
                    style={{ color: '#0f172a', textAlign: 'center' }}
                    value={b}
                    readOnly={readOnly}
                    onChange={(e) =>
                      updateAll(
                        root,
                        branches.map((x, idx) => (idx === i ? e.target.value : x))
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (obj.type === 'fishbone') {
    const effect = obj.rows?.[0]?.[0] || 'Effect';
    const causes = obj.rows?.[1] || ['People', 'Process', 'Tools', 'Environment'];
    const updateFish = (nextEffect: string, nextCauses: string[]) =>
      onUpdate(obj.id, { rows: [[nextEffect], nextCauses] });

    const topCauses = causes.filter((_, i) => i % 2 === 0);
    const bottomCauses = causes.filter((_, i) => i % 2 === 1);

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!readOnly && (
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => updateFish(effect, [...causes, `Cause ${causes.length + 1}`])}
            >
              + Cause
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => causes.length > 2 && updateFish(effect, causes.slice(0, -1))}
              disabled={causes.length <= 2}
            >
              - Cause
            </button>
          </div>
        )}
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 0,
            minHeight: 150,
            padding: '4px 6px',
          }}
        >
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.max(1, topCauses.length)}, 1fr)`,
                gap: 8,
              }}
            >
              {topCauses.map((c, idx) => {
                const origIdx = idx * 2;
                return (
                  <div
                    key={origIdx}
                    style={{
                      padding: '4px 6px',
                      background: 'var(--bg-surface-2)',
                      border: '1px solid #74afff',
                      borderRadius: 4,
                    }}
                  >
                    <input
                      type="text"
                      className="matrix-cell-title"
                      style={{ textAlign: 'center' }}
                      value={c}
                      readOnly={readOnly}
                      onChange={(e) =>
                        updateFish(
                          effect,
                          causes.map((x, i) => (i === origIdx ? e.target.value : x))
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>

            <svg
              viewBox="0 0 320 64"
              preserveAspectRatio="none"
              style={{ width: '100%', height: 64, display: 'block' }}
            >
              <line x1="8" y1="32" x2="310" y2="32" stroke="#74afff" strokeWidth="2.5" />
              <polygon points="308,26 320,32 308,38" fill="#74afff" />
              {topCauses.map((_, idx) => {
                const xTop = (300 / Math.max(1, topCauses.length)) * (idx + 0.5);
                return (
                  <line
                    key={`t-${idx}`}
                    x1={xTop}
                    y1="0"
                    x2={xTop + 22}
                    y2="32"
                    stroke="#74afff"
                    strokeWidth="1.8"
                  />
                );
              })}
              {bottomCauses.map((_, idx) => {
                const xBot = (300 / Math.max(1, bottomCauses.length)) * (idx + 0.5);
                return (
                  <line
                    key={`b-${idx}`}
                    x1={xBot}
                    y1="64"
                    x2={xBot + 22}
                    y2="32"
                    stroke="#74afff"
                    strokeWidth="1.8"
                  />
                );
              })}
            </svg>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.max(1, bottomCauses.length)}, 1fr)`,
                gap: 8,
              }}
            >
              {bottomCauses.map((c, idx) => {
                const origIdx = idx * 2 + 1;
                return (
                  <div
                    key={origIdx}
                    style={{
                      padding: '4px 6px',
                      background: 'var(--bg-surface-2)',
                      border: '1px solid #74afff',
                      borderRadius: 4,
                    }}
                  >
                    <input
                      type="text"
                      className="matrix-cell-title"
                      style={{ textAlign: 'center' }}
                      value={c}
                      readOnly={readOnly}
                      onChange={(e) =>
                        updateFish(
                          effect,
                          causes.map((x, i) => (i === origIdx ? e.target.value : x))
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div
            style={{
              padding: '12px 10px',
              background: '#1a5fbd',
              border: '1.5px solid #74afff',
              borderRadius: 6,
              flexShrink: 0,
            }}
          >
            <input
              type="text"
              className="matrix-cell-title"
              style={{ color: '#ffffff', width: 84, textAlign: 'center' }}
              value={effect}
              readOnly={readOnly}
              onChange={(e) => updateFish(e.target.value, causes)}
            />
          </div>
        </div>
      </div>
    );
  }

  if (obj.type === 'erd') {
    const rows =
      obj.rows && obj.rows.length > 0
        ? obj.rows
        : [
            ['id', 'uuid', 'PK'],
            ['title', 'text', ''],
            ['board_id', 'uuid', 'FK'],
          ];
    const updateCell = (ri: number, ci: number, val: string) =>
      onUpdate(obj.id, {
        rows: rows.map((r, i) => (i === ri ? r.map((c, j) => (j === ci ? val : c)) : r)),
      });

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!readOnly && (
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => onUpdate(obj.id, { rows: [...rows, ['field', 'text', '']] })}
            >
              + Column
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => rows.length > 1 && onUpdate(obj.id, { rows: rows.slice(0, -1) })}
              disabled={rows.length <= 1}
            >
              - Column
            </button>
          </div>
        )}
        <table className="mini-table">
          <thead>
            <tr>
              <th>Column</th>
              <th>Type</th>
              <th>Key</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  <input
                    type="text"
                    className="table-cell-input"
                    value={r[0] || ''}
                    readOnly={readOnly}
                    onChange={(e) => updateCell(i, 0, e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className="table-cell-input"
                    value={r[1] || ''}
                    readOnly={readOnly}
                    onChange={(e) => updateCell(i, 1, e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className="table-cell-input"
                    value={r[2] || ''}
                    readOnly={readOnly}
                    onChange={(e) => updateCell(i, 2, e.target.value)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (obj.type === 'venn') {
    const sets = obj.rows?.[0] || ['Set A', 'Overlap', 'Set B'];
    const setSets = (next: string[]) => onUpdate(obj.id, { rows: [next] });
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div style={{ flex: 1, position: 'relative' }}>
          <svg viewBox="0 0 300 150" style={{ width: '100%', height: '100%', display: 'block' }}>
            <circle cx="110" cy="75" r="58" fill="#74afff" fillOpacity="0.32" stroke="#74afff" strokeWidth="2" />
            <circle cx="190" cy="75" r="58" fill="#ffce47" fillOpacity="0.32" stroke="#ffce47" strokeWidth="2" />
            <text x="84" y="79" textAnchor="middle" fill="#eef2f7" fontSize="11" fontWeight="600">
              {sets[0]}
            </text>
            <text x="150" y="79" textAnchor="middle" fill="#eef2f7" fontSize="10" fontWeight="700">
              {sets[1]}
            </text>
            <text x="216" y="79" textAnchor="middle" fill="#eef2f7" fontSize="11" fontWeight="600">
              {sets[2]}
            </text>
          </svg>
        </div>
        {!readOnly && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
            {sets.map((s, i) => (
              <input
                key={i}
                type="text"
                className="board-title-input"
                style={{ fontSize: 10.5, padding: '3px 5px' }}
                value={s}
                onChange={(e) => setSets(sets.map((x, idx) => (idx === i ? e.target.value : x)))}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (obj.type === 'timeline') {
    const items = obj.rows || [
      ['Q1', 'Kickoff'],
      ['Q2', 'Beta'],
      ['Q3', 'Launch'],
    ];
    const updateItem = (i: number, ci: number, val: string) =>
      onUpdate(obj.id, {
        rows: items.map((row, idx) => (idx === i ? row.map((c, j) => (j === ci ? val : c)) : row)),
      });

    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!readOnly && (
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => onUpdate(obj.id, { rows: [...items, [`M${items.length + 1}`, 'Milestone']] })}
            >
              + Milestone
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => items.length > 1 && onUpdate(obj.id, { rows: items.slice(0, -1) })}
              disabled={items.length <= 1}
            >
              - Milestone
            </button>
          </div>
        )}
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-around',
            position: 'relative',
            gap: 8,
          }}
        >
          <div style={{ position: 'absolute', left: 16, right: 16, top: '50%', height: 2, background: '#74afff' }} />
          {items.map((it, i) => (
            <div
              key={i}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                background: 'var(--bg-surface)',
                padding: '4px 6px',
                borderRadius: 4,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <input
                type="text"
                className="matrix-cell-title"
                style={{ width: 64, textAlign: 'center', color: '#74afff' }}
                value={it[0]}
                readOnly={readOnly}
                onChange={(e) => updateItem(i, 0, e.target.value)}
              />
              <input
                type="text"
                className="table-cell-input"
                style={{ width: 72, textAlign: 'center' }}
                value={it[1]}
                readOnly={readOnly}
                onChange={(e) => updateItem(i, 1, e.target.value)}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // sequence (Flow & sequence from text)
  const raw = obj.text || 'Client -> App: Open board\nApp -> Storage: Load JSON\nStorage -> App: Board data';
  const lines = raw.split('\n').filter((l) => l.trim());
  const parsed = lines.map((l) => {
    const m = l.match(/^\s*([^->]+?)\s*-+>>?\s*([^:]+?)\s*:\s*(.*)$/);
    return m
      ? { from: m[1].trim(), to: m[2].trim(), msg: m[3].trim() }
      : { from: 'A', to: 'B', msg: l.trim() };
  });
  const actors = Array.from(new Set(parsed.flatMap((p) => [p.from, p.to])));

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!readOnly && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="icon-btn-sm" onClick={() => setEditingSeq((v) => !v)}>
            {editingSeq ? 'Render diagram' : 'Edit text'}
          </button>
        </div>
      )}
      {editingSeq ? (
        <textarea
          value={raw}
          readOnly={readOnly}
          onChange={(e) => onUpdate(obj.id, { text: e.target.value })}
          style={{
            flex: 1,
            width: '100%',
            padding: 6,
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 4,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            resize: 'none',
            outline: 'none',
          }}
        />
      ) : (
        <svg viewBox="0 0 320 150" style={{ width: '100%', height: '100%', display: 'block' }}>
          {actors.map((a, i) => {
            const x = 40 + (actors.length > 1 ? (i * 240) / (actors.length - 1) : 120);
            return (
              <g key={a}>
                <rect x={x - 32} y={6} width="64" height="22" rx="3" fill="#1a5fbd" />
                <text x={x} y={20} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="600">
                  {a}
                </text>
                <line x1={x} y1={28} x2={x} y2={142} stroke="#2c384e" strokeDasharray="3 3" />
              </g>
            );
          })}
          {parsed.slice(0, 4).map((p, idx) => {
            const i1 = actors.indexOf(p.from);
            const i2 = actors.indexOf(p.to);
            const x1 = 40 + (actors.length > 1 ? (i1 * 240) / (actors.length - 1) : 120);
            const x2 = 40 + (actors.length > 1 ? (i2 * 240) / (actors.length - 1) : 120);
            const y = 50 + idx * 24;
            return (
              <g key={idx}>
                <line x1={x1} y1={y} x2={x2} y2={y} stroke="#74afff" strokeWidth="1.5" />
                <text x={(x1 + x2) / 2} y={y - 4} textAnchor="middle" fill="#cbd5e1" fontSize="9">
                  {p.msg}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};

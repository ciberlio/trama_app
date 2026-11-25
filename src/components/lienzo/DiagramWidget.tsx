import React, { useState } from 'react';
import { t } from '../../i18n/es';
import type { FlowchartArrowDir, LienzoObject } from '../../types/lienzo';
import { toggleFlowchartArrowAt } from '../../utils/lienzoEnhancements';

interface DiagramWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}

export const DiagramWidget: React.FC<DiagramWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const [editingSeq, setEditingSeq] = useState(false);

  if (obj.type === 'smartart') {
    const layout = obj.diagramKind || 'process';
    const steps = obj.rows?.[0] || ['Descubrir', 'Diseñar', 'Construir', 'Lanzar'];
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
              <option value="process">{t('lienzo.diagram.smartart.process')}</option>
              <option value="pyramid">{t('lienzo.diagram.smartart.pyramid')}</option>
              <option value="cycle">{t('lienzo.diagram.smartart.cycle')}</option>
            </select>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => setSteps([...steps, t('lienzo.diagram.stepDefault', { n: steps.length + 1 })])}
            >
              {t('lienzo.diagram.addStep')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => steps.length > 1 && setSteps(steps.slice(0, -1))}
              disabled={steps.length <= 1}
            >
              {t('lienzo.diagram.removeStep')}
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
                background: i === 0 ? '#ee7c2b' : 'var(--bg-surface-2)',
                border: `1px solid ${i === 0 ? '#d96b1f' : 'var(--border-strong)'}`,
                borderRadius: layout === 'cycle' ? 999 : 6,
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
    const steps = obj.rows?.[0] || ['Paso uno', 'Paso dos', 'Paso tres'];
    const arrowDirs = obj.flowchartArrowDirs;
    const setSteps = (next: string[]) => {
      const nextDirs: FlowchartArrowDir[] | undefined = arrowDirs
        ? Array.from({ length: Math.max(0, next.length - 1) }, (_, idx) => arrowDirs[idx] ?? 'right')
        : undefined;
      onUpdate(obj.id, nextDirs ? { rows: [next], flowchartArrowDirs: nextDirs } : { rows: [next] });
    };
    const handleToggleArrow = (idx: number) => {
      if (readOnly) return;
      onUpdate(obj.id, {
        flowchartArrowDirs: toggleFlowchartArrowAt(arrowDirs, steps.length, idx),
      });
    };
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
              onClick={() => setSteps([...steps, t('lienzo.diagram.stepDefault', { n: steps.length + 1 })])}
            >
              {t('lienzo.diagram.addStep')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => steps.length > 1 && setSteps(steps.slice(0, -1))}
              disabled={steps.length <= 1}
            >
              {t('lienzo.diagram.removeStep')}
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
          {steps.map((s, i) => {
            const dir: FlowchartArrowDir = arrowDirs?.[i] ?? 'right';
            return (
              <React.Fragment key={i}>
                <div
                  style={{
                    flex: '1 1 110px',
                    minWidth: 96,
                    minHeight: 68,
                    padding: '8px 10px',
                    background: '#f8efe0',
                    border: '1.5px solid #3b7a9e',
                    borderRadius: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <input
                    type="text"
                    className="matrix-cell-title"
                    style={{ color: '#463f39', textAlign: 'center', fontSize: 11.5 }}
                    value={s}
                    readOnly={readOnly}
                    onChange={(e) => setSteps(steps.map((x, idx) => (idx === i ? e.target.value : x)))}
                  />
                </div>
                {i < steps.length - 1 && (
                  <button
                    type="button"
                    disabled={readOnly}
                    className="flowchart-arrow-btn"
                    title={t('lienzo.diagram.toggleArrowDir')}
                    aria-label={t('lienzo.diagram.toggleArrowDir')}
                    onClick={() => handleToggleArrow(i)}
                  >
                    <svg width="24" height="16" viewBox="0 0 24 16" style={{ display: 'block' }}>
                      <line
                        x1={dir === 'left' || dir === 'both' ? 7 : 2}
                        y1="8"
                        x2={dir === 'right' || dir === 'both' ? 17 : 22}
                        y2="8"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                      {(dir === 'right' || dir === 'both') && (
                        <polygon points="16,4 23,8 16,12" fill="currentColor" />
                      )}
                      {(dir === 'left' || dir === 'both') && (
                        <polygon points="8,4 1,8 8,12" fill="currentColor" />
                      )}
                    </svg>
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  if (obj.type === 'hierarchy') {
    const mode = obj.diagramKind || 'org';
    const root = obj.rows?.[0]?.[0] || (mode === 'mindmap' ? 'Tema central' : 'Organización');
    const branches = obj.rows?.[1] || ['Rama A', 'Rama B', 'Rama C'];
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
              <option value="org">{t('lienzo.diagram.hierarchy.org')}</option>
              <option value="mindmap">{t('lienzo.diagram.hierarchy.mindmap')}</option>
            </select>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => updateAll(root, [...branches, t('lienzo.diagram.branchDefault', { n: n + 1 })])}
            >
              {t('lienzo.diagram.addNode')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => n > 1 && updateAll(root, branches.slice(0, -1))}
              disabled={n <= 1}
            >
              {t('lienzo.diagram.removeNode')}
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
                background: '#ee7c2b',
                border: '1.5px solid #d96b1f',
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
                    stroke="#3b7a9e"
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
                    background: '#f8efe0',
                    border: '1.5px solid #3b7a9e',
                    borderRadius: 6,
                  }}
                >
                  <input
                    type="text"
                    className="matrix-cell-title"
                    style={{ color: '#463f39', textAlign: 'center' }}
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
                background: '#ee7c2b',
                border: '1.5px solid #d96b1f',
                borderRadius: 6,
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
              <line x1="150" y1="0" x2="150" y2="22" stroke="#3b7a9e" strokeWidth="2" />
              {n > 1 && (
                <line
                  x1={150 / n}
                  y1="22"
                  x2={300 - 150 / n}
                  y2="22"
                  stroke="#3b7a9e"
                  strokeWidth="2"
                />
              )}
              {branches.map((_, i) => {
                const x = n === 1 ? 150 : (300 / n) * i + 150 / n;
                return <line key={i} x1={x} y1="22" x2={x} y2="44" stroke="#3b7a9e" strokeWidth="2" />;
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
                    background: '#f8efe0',
                    border: '1.5px solid #3b7a9e',
                    borderRadius: 6,
                  }}
                >
                  <input
                    type="text"
                    className="matrix-cell-title"
                    style={{ color: '#463f39', textAlign: 'center' }}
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
    const effect = obj.rows?.[0]?.[0] || 'Efecto';
    const causes = obj.rows?.[1] || ['Personas', 'Procesos', 'Herramientas', 'Entorno'];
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
              onClick={() =>
                updateFish(effect, [...causes, t('lienzo.diagram.causeDefault', { n: causes.length + 1 })])
              }
            >
              {t('lienzo.diagram.addCause')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => causes.length > 2 && updateFish(effect, causes.slice(0, -1))}
              disabled={causes.length <= 2}
            >
              {t('lienzo.diagram.removeCause')}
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
                      border: '1px solid #3b7a9e',
                      borderRadius: 5,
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
              <line x1="8" y1="32" x2="310" y2="32" stroke="#3b7a9e" strokeWidth="2.5" />
              <polygon points="308,26 320,32 308,38" fill="#3b7a9e" />
              {topCauses.map((_, idx) => {
                const xTop = (300 / Math.max(1, topCauses.length)) * (idx + 0.5);
                return (
                  <line
                    key={`t-${idx}`}
                    x1={xTop}
                    y1="0"
                    x2={xTop + 22}
                    y2="32"
                    stroke="#3b7a9e"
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
                    stroke="#3b7a9e"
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
                      border: '1px solid #3b7a9e',
                      borderRadius: 5,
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
              background: '#ee7c2b',
              border: '1.5px solid #d96b1f',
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
            ['titulo', 'text', ''],
            ['hilo_id', 'uuid', 'FK'],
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
              onClick={() => onUpdate(obj.id, { rows: [...rows, ['campo', 'text', '']] })}
            >
              {t('lienzo.diagram.addCol')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => rows.length > 1 && onUpdate(obj.id, { rows: rows.slice(0, -1) })}
              disabled={rows.length <= 1}
            >
              {t('lienzo.diagram.removeCol')}
            </button>
          </div>
        )}
        <table className="mini-table">
          <thead>
            <tr>
              <th>{t('lienzo.diagram.erd.col')}</th>
              <th>{t('lienzo.diagram.erd.type')}</th>
              <th>{t('lienzo.diagram.erd.key')}</th>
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
    const sets = obj.rows?.[0] || ['Conjunto A', 'Intersección', 'Conjunto B'];
    const setSets = (next: string[]) => onUpdate(obj.id, { rows: [next] });
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div style={{ flex: 1, position: 'relative' }}>
          <svg viewBox="0 0 300 150" style={{ width: '100%', height: '100%', display: 'block' }}>
            <circle cx="110" cy="75" r="58" fill="#2a9d8f" fillOpacity="0.26" stroke="#2a9d8f" strokeWidth="2" />
            <circle cx="190" cy="75" r="58" fill="#ee7c2b" fillOpacity="0.26" stroke="#ee7c2b" strokeWidth="2" />
            <text x="84" y="79" textAnchor="middle" fill="#463f39" fontSize="11" fontWeight="600">
              {sets[0]}
            </text>
            <text x="150" y="79" textAnchor="middle" fill="#463f39" fontSize="10" fontWeight="700">
              {sets[1]}
            </text>
            <text x="216" y="79" textAnchor="middle" fill="#463f39" fontSize="11" fontWeight="600">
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
      ['T1', 'Inicio'],
      ['T2', 'Beta'],
      ['T3', 'Lanzamiento'],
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
              onClick={() =>
                onUpdate(obj.id, {
                  rows: [...items, [`H${items.length + 1}`, t('lienzo.diagram.milestoneDefault')]],
                })
              }
            >
              {t('lienzo.diagram.addMilestone')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() => items.length > 1 && onUpdate(obj.id, { rows: items.slice(0, -1) })}
              disabled={items.length <= 1}
            >
              {t('lienzo.diagram.removeMilestone')}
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
          <div style={{ position: 'absolute', left: 16, right: 16, top: '50%', height: 2, background: '#ee7c2b' }} />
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
                borderRadius: 6,
                border: '1px solid var(--border-strong)',
              }}
            >
              <input
                type="text"
                className="matrix-cell-title"
                style={{ width: 64, textAlign: 'center', color: '#ee7c2b' }}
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

  // sequence (Flujo y secuencia desde texto)
  const raw =
    obj.text ||
    'Cliente -> App: Abrir lienzo\nApp -> Almacén: Cargar JSON\nAlmacén -> App: Datos listos';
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
            {editingSeq ? t('lienzo.diagram.renderDiagram') : t('lienzo.diagram.editText')}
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
            borderRadius: 6,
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
                <rect x={x - 34} y={6} width="68" height="22" rx="4" fill="#3b7a9e" />
                <text x={x} y={20} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="600">
                  {a}
                </text>
                <line x1={x} y1={28} x2={x} y2={142} stroke="#cfae82" strokeDasharray="3 3" />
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
                <line x1={x1} y1={y} x2={x2} y2={y} stroke="#ee7c2b" strokeWidth="1.6" />
                <text x={(x1 + x2) / 2} y={y - 4} textAnchor="middle" fill="#463f39" fontSize="9">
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

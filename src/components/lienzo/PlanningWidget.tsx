import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GanttTask, KanbanColumn, LienzoObject } from '../../types/lienzo';
import { newId } from '../../utils/ids';
import { evaluateMathExpression } from '../../utils/mathEval';
import { useRegisterFlush } from './flushRegistry';

interface PlanningWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}

function downloadText(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const GanttSubWidget: React.FC<PlanningWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const tasks: GanttTask[] =
    obj.ganttTasks && obj.ganttTasks.length > 0
      ? obj.ganttTasks
      : [
          { id: 'g1', name: 'Discovery', start: 0, duration: 3, progress: 100, color: '#3b82f6' },
          { id: 'g2', name: 'Design', start: 2, duration: 3, progress: 65, color: '#8b5cf6' },
          { id: 'g3', name: 'Build', start: 4, duration: 4, progress: 35, color: '#10b981' },
        ];
  const [editMode, setEditMode] = useState(false);

  const setTasks = (next: GanttTask[]) => onUpdate(obj.id, { ganttTasks: next });

  const exportGanttCsv = () => {
    const csv = [
      'name,start_week,duration_weeks,progress_pct',
      ...tasks.map((t) => `${JSON.stringify(t.name)},${t.start + 1},${t.duration},${t.progress ?? 0}`),
    ].join('\n');
    downloadText(`${(obj.title || 'gantt').toLowerCase().replace(/\s+/g, '-')}.csv`, csv, 'text/csv');
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {!readOnly && (
            <>
              <button
                type="button"
                className="icon-btn-sm"
                onClick={() =>
                  setTasks([
                    ...tasks,
                    {
                      id: newId('gt'),
                      name: `Task ${tasks.length + 1}`,
                      start: Math.min(7, tasks.length),
                      duration: 2,
                      progress: 0,
                      color: '#3b82f6',
                    },
                  ])
                }
              >
                + Task
              </button>
              <button type="button" className="icon-btn-sm" onClick={() => setEditMode((v) => !v)}>
                {editMode ? 'Timeline' : 'Edit schedule'}
              </button>
            </>
          )}
        </div>
        <button type="button" className="icon-btn-sm" onClick={exportGanttCsv}>
          CSV
        </button>
      </div>

      {editMode ? (
        <div style={{ flex: 1, overflow: 'auto' }}>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Start</th>
                <th>Len</th>
                <th>%</th>
                <th>Color</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <input
                      type="text"
                      className="table-cell-input"
                      value={t.name}
                      onChange={(e) => setTasks(tasks.map((x) => (x.id === t.id ? { ...x, name: e.target.value } : x)))}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={9}
                      className="table-cell-input"
                      style={{ width: 38 }}
                      value={t.start}
                      onChange={(e) =>
                        setTasks(
                          tasks.map((x) =>
                            x.id === t.id ? { ...x, start: Math.max(0, Math.min(9, Number(e.target.value) || 0)) } : x
                          )
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      className="table-cell-input"
                      style={{ width: 38 }}
                      value={t.duration}
                      onChange={(e) =>
                        setTasks(
                          tasks.map((x) =>
                            x.id === t.id ? { ...x, duration: Math.max(1, Math.min(10, Number(e.target.value) || 1)) } : x
                          )
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="table-cell-input"
                      style={{ width: 42 }}
                      value={t.progress ?? 0}
                      onChange={(e) =>
                        setTasks(
                          tasks.map((x) =>
                            x.id === t.id ? { ...x, progress: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } : x
                          )
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="color"
                      className="rt-color"
                      value={t.color || '#3b82f6'}
                      onChange={(e) => setTasks(tasks.map((x) => (x.id === t.id ? { ...x, color: e.target.value } : x)))}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="icon-btn-sm danger"
                      onClick={() => setTasks(tasks.filter((x) => x.id !== t.id))}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ flex: 1, overflow: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 8, marginBottom: 4, fontSize: 9.5, color: 'var(--text-muted)' }}>
            <span>Task</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', textAlign: 'center' }}>
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i}>W{i + 1}</span>
              ))}
            </div>
          </div>
          {tasks.map((t) => (
            <div key={t.id} className="gantt-row" style={{ gridTemplateColumns: '100px 1fr' }}>
              <input
                type="text"
                className="table-cell-input"
                value={t.name}
                readOnly={readOnly}
                onChange={(e) => setTasks(tasks.map((x) => (x.id === t.id ? { ...x, name: e.target.value } : x)))}
              />
              <div className="gantt-track" style={{ height: 20 }}>
                <div
                  className="gantt-bar"
                  style={{
                    left: `${(t.start / 10) * 100}%`,
                    width: `${Math.max(10, Math.min(100 - t.start * 10, (t.duration / 10) * 100))}%`,
                    background: t.color || '#1a5fbd',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${t.progress ?? 0}%`,
                      background: 'rgba(255,255,255,0.28)',
                    }}
                  />
                  <span style={{ position: 'absolute', left: 5, fontSize: 9.5, color: '#fff', fontWeight: 600 }}>
                    {t.progress ?? 0}%
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const CalendarSubWidget: React.FC<PlanningWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventColor, setEventColor] = useState('#74afff');

  const events = obj.calendarEvents || [];
  const monthName = new Date(year, month, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtDate = (d: number) => `${year}-${pad(month + 1)}-${pad(d)}`;

  const addEvent = () => {
    if (!selectedDate || !eventTitle.trim() || readOnly) return;
    onUpdate(obj.id, {
      calendarEvents: [
        ...events,
        { id: newId('ev'), date: selectedDate, title: eventTitle.trim(), color: eventColor },
      ],
    });
    setEventTitle('');
  };

  const deleteEvent = (id: string) => {
    if (readOnly) return;
    onUpdate(obj.id, { calendarEvents: events.filter((e) => e.id !== id) });
  };

  const exportIcs = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TRAMA Local//Calendar//ES',
      ...events.flatMap((ev) => [
        'BEGIN:VEVENT',
        `UID:${ev.id}@trama.local`,
        `DTSTART;VALUE=DATE:${ev.date.replace(/-/g, '')}`,
        `SUMMARY:${ev.title}`,
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
    ];
    downloadText(`${(obj.title || 'calendar').toLowerCase().replace(/\s+/g, '-')}.ics`, lines.join('\r\n'), 'text/calendar');
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={() => {
              if (month === 0) {
                setMonth(11);
                setYear((y) => y - 1);
              } else setMonth((m) => m - 1);
            }}
          >
            ‹
          </button>
          <strong style={{ fontSize: 11.5, minWidth: 72, textAlign: 'center' }}>{monthName}</strong>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={() => {
              if (month === 11) {
                setMonth(0);
                setYear((y) => y + 1);
              } else setMonth((m) => m + 1);
            }}
          >
            ›
          </button>
        </div>
        <button type="button" className="icon-btn-sm" onClick={exportIcs}>
          .ics
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3, flex: 1, overflow: 'auto' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <div key={i} style={{ textAlign: 'center', fontWeight: 600, fontSize: 10, color: 'var(--text-muted)' }}>
            {d}
          </div>
        ))}
        {Array.from({ length: firstDay }, (_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const dateStr = fmtDate(day);
          const dayEvents = events.filter((e) => e.date === dateStr);
          const isSel = selectedDate === dateStr;
          return (
            <div
              key={day}
              onClick={() => setSelectedDate(dateStr)}
              style={{
                padding: 3,
                minHeight: 34,
                border: `1px solid ${isSel ? '#74afff' : 'var(--border-subtle)'}`,
                borderRadius: 3,
                cursor: 'pointer',
                background: isSel ? 'rgba(116, 175, 255, 0.12)' : 'transparent',
              }}
            >
              <div style={{ fontSize: 9.5, color: 'var(--text-secondary)' }}>{day}</div>
              {dayEvents.map((ev) => (
                <div
                  key={ev.id}
                  title={ev.title}
                  style={{
                    marginTop: 2,
                    padding: '1px 3px',
                    borderRadius: 2,
                    fontSize: 9,
                    background: ev.color || '#74afff',
                    color: '#0b0e14',
                    fontWeight: 600,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 2,
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.title}</span>
                  {!readOnly && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteEvent(ev.id);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      ×
                    </span>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {selectedDate && !readOnly && (
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            type="text"
            className="board-title-input"
            style={{ fontSize: 11, padding: '3px 6px' }}
            placeholder={`Event on ${selectedDate}...`}
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addEvent()}
          />
          <input type="color" className="rt-color" value={eventColor} onChange={(e) => setEventColor(e.target.value)} />
          <button type="button" className="icon-btn-sm" onClick={addEvent}>
            Add
          </button>
        </div>
      )}
    </div>
  );
};

const KanbanSubWidget: React.FC<PlanningWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const cols: KanbanColumn[] =
    obj.kanbanColumns && obj.kanbanColumns.length > 0
      ? obj.kanbanColumns
      : [
          { id: 'c1', title: 'To Do', cards: [{ id: 'k1', text: 'Define scope', tag: 'High' }] },
          { id: 'c2', title: 'Doing', cards: [{ id: 'k2', text: 'Build UI', tag: 'Med' }] },
          { id: 'c3', title: 'Done', cards: [] },
        ];
  const [dragCard, setDragCard] = useState<{ colId: string; cardId: string } | null>(null);

  const setCols = (next: KanbanColumn[]) => onUpdate(obj.id, { kanbanColumns: next });

  const moveCard = (fromColId: string, toColId: string, cardId: string) => {
    if (fromColId === toColId || readOnly) return;
    const srcCol = cols.find((c) => c.id === fromColId);
    const card = srcCol?.cards.find((c) => c.id === cardId);
    if (!card) return;
    setCols(
      cols.map((c) => {
        if (c.id === fromColId) return { ...c, cards: c.cards.filter((x) => x.id !== cardId) };
        if (c.id === toColId) return { ...c, cards: [...c.cards, card] };
        return c;
      })
    );
  };

  const exportKanbanCsv = () => {
    const rows = ['column,card,tag'];
    cols.forEach((c) =>
      c.cards.forEach((k) =>
        rows.push(`${JSON.stringify(c.title)},${JSON.stringify(k.text)},${JSON.stringify(k.tag || '')}`)
      )
    );
    downloadText(`${(obj.title || 'kanban').toLowerCase().replace(/\s+/g, '-')}.csv`, rows.join('\n'), 'text/csv');
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
        {!readOnly ? (
          <button
            type="button"
            className="icon-btn-sm"
            onClick={() => setCols([...cols, { id: newId('kc'), title: `Col ${cols.length + 1}`, cards: [] }])}
          >
            + Column
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="icon-btn-sm" onClick={exportKanbanCsv}>
          CSV
        </button>
      </div>

      <div className="mini-kanban" style={{ flex: 1, overflowX: 'auto' }}>
        {cols.map((col, ci) => (
          <div
            key={col.id}
            className="mini-kanban-col"
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragCard) {
                moveCard(dragCard.colId, col.id, dragCard.cardId);
                setDragCard(null);
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
              <input
                type="text"
                className="matrix-cell-title"
                value={col.title}
                readOnly={readOnly}
                onChange={(e) => setCols(cols.map((c) => (c.id === col.id ? { ...c, title: e.target.value } : c)))}
              />
              {!readOnly && cols.length > 1 && (
                <button
                  type="button"
                  className="icon-btn-sm danger"
                  style={{ padding: '1px 4px' }}
                  onClick={() => setCols(cols.filter((c) => c.id !== col.id))}
                >
                  ×
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1, overflowY: 'auto' }}>
              {col.cards.map((card) => (
                <div
                  key={card.id}
                  className="mini-kanban-card"
                  draggable={!readOnly}
                  onDragStart={() => setDragCard({ colId: col.id, cardId: card.id })}
                >
                  <input
                    type="text"
                    className="table-cell-input"
                    value={card.text}
                    readOnly={readOnly}
                    onChange={(e) =>
                      setCols(
                        cols.map((c) =>
                          c.id === col.id
                            ? { ...c, cards: c.cards.map((k) => (k.id === card.id ? { ...k, text: e.target.value } : k)) }
                            : c
                        )
                      )
                    }
                  />
                  {!readOnly && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      <div style={{ display: 'flex', gap: 3 }}>
                        {ci > 0 && (
                          <button
                            type="button"
                            className="icon-btn-sm"
                            style={{ padding: '1px 4px' }}
                            title="Move left"
                            onClick={() => moveCard(col.id, cols[ci - 1].id, card.id)}
                          >
                            ←
                          </button>
                        )}
                        {ci < cols.length - 1 && (
                          <button
                            type="button"
                            className="icon-btn-sm"
                            style={{ padding: '1px 4px' }}
                            title="Move right"
                            onClick={() => moveCard(col.id, cols[ci + 1].id, card.id)}
                          >
                            →
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        className="icon-btn-sm danger"
                        style={{ padding: '1px 4px' }}
                        onClick={() =>
                          setCols(
                            cols.map((c) =>
                              c.id === col.id ? { ...c, cards: c.cards.filter((k) => k.id !== card.id) } : c
                            )
                          )
                        }
                      >
                        ×
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {!readOnly && (
              <button
                type="button"
                className="icon-btn-sm"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() =>
                  setCols(
                    cols.map((c) =>
                      c.id === col.id
                        ? { ...c, cards: [...c.cards, { id: newId('kk'), text: 'New card' }] }
                        : c
                    )
                  )
                }
              >
                + Card
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

const HubSubWidget: React.FC<PlanningWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const view = obj.hubView || 'table';
  const records =
    obj.hubRecords && obj.hubRecords.length > 0
      ? obj.hubRecords
      : [
          { id: 'r1', name: 'Kick-off & scope', status: 'Done', owner: 'Alex', priority: 'High' },
          { id: 'r2', name: 'Design system', status: 'In progress', owner: 'Sam', priority: 'High' },
          { id: 'r3', name: 'Core build', status: 'Not started', owner: 'Jordan', priority: 'Medium' },
        ];
  const setRecords = (next: typeof records) => onUpdate(obj.id, { hubRecords: next });

  const statuses = ['Not started', 'In progress', 'Blocked', 'Done'];
  const doneCount = records.filter((r) => r.status === 'Done').length;
  const highCount = records.filter((r) => r.priority === 'High').length;

  const exportHubCsv = () => {
    const csv = [
      'name,status,owner,priority',
      ...records.map(
        (r) =>
          `${JSON.stringify(r.name)},${JSON.stringify(r.status)},${JSON.stringify(r.owner)},${JSON.stringify(r.priority)}`
      ),
    ].join('\n');
    downloadText(`${(obj.title || 'hub').toLowerCase().replace(/\s+/g, '-')}.csv`, csv, 'text/csv');
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 3 }}>
          {(['table', 'board', 'timeline', 'dashboard'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className="icon-btn-sm"
              style={
                view === v
                  ? {
                      background: 'var(--action-primary-bg)',
                      color: 'var(--action-primary-text)',
                      borderColor: 'var(--action-primary-bg)',
                    }
                  : undefined
              }
              onClick={() => onUpdate(obj.id, { hubView: v })}
            >
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {!readOnly && (
            <button
              type="button"
              className="icon-btn-sm"
              onClick={() =>
                setRecords([
                  ...records,
                  {
                    id: newId('hr'),
                    name: `Item ${records.length + 1}`,
                    status: 'Not started',
                    owner: 'Local',
                    priority: 'Medium',
                  },
                ])
              }
            >
              + Record
            </button>
          )}
          <button type="button" className="icon-btn-sm" onClick={exportHubCsv}>
            CSV
          </button>
        </div>
      </div>

      {view === 'table' && (
        <div style={{ flex: 1, overflow: 'auto' }}>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Owner</th>
                <th>Priority</th>
                {!readOnly && <th />}
              </tr>
            </thead>
            <tbody>
              {records.map((rec) => (
                <tr key={rec.id}>
                  <td>
                    <input
                      type="text"
                      className="table-cell-input"
                      value={rec.name}
                      readOnly={readOnly}
                      onChange={(e) => setRecords(records.map((x) => (x.id === rec.id ? { ...x, name: e.target.value } : x)))}
                    />
                  </td>
                  <td>
                    <select
                      className="dash-select"
                      style={{ padding: '1px 4px', fontSize: 10.5 }}
                      value={rec.status}
                      disabled={readOnly}
                      onChange={(e) => setRecords(records.map((x) => (x.id === rec.id ? { ...x, status: e.target.value } : x)))}
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      className="table-cell-input"
                      value={rec.owner}
                      readOnly={readOnly}
                      onChange={(e) => setRecords(records.map((x) => (x.id === rec.id ? { ...x, owner: e.target.value } : x)))}
                    />
                  </td>
                  <td>
                    <select
                      className="dash-select"
                      style={{ padding: '1px 4px', fontSize: 10.5 }}
                      value={rec.priority}
                      disabled={readOnly}
                      onChange={(e) => setRecords(records.map((x) => (x.id === rec.id ? { ...x, priority: e.target.value } : x)))}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </td>
                  {!readOnly && (
                    <td>
                      <button
                        type="button"
                        className="icon-btn-sm danger"
                        onClick={() => setRecords(records.filter((x) => x.id !== rec.id))}
                      >
                        ×
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === 'board' && (
        <div className="mini-kanban" style={{ flex: 1, overflowX: 'auto' }}>
          {statuses.map((st) => (
            <div key={st} className="mini-kanban-col">
              <div style={{ fontWeight: 600, fontSize: 10.5 }}>{st}</div>
              {records
                .filter((r) => r.status === st)
                .map((r) => (
                  <div key={r.id} className="mini-kanban-card">
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                      {r.owner} · {r.priority}
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      )}

      {view === 'timeline' && (
        <div style={{ flex: 1, overflow: 'auto' }}>
          {records.map((r, i) => (
            <div key={r.id} className="gantt-row">
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
              <div className="gantt-track">
                <div
                  className="gantt-bar"
                  style={{
                    left: `${(i * 15) % 65}%`,
                    width: '30%',
                    background:
                      r.status === 'Done' ? '#10b981' : r.status === 'Blocked' ? '#ef4444' : '#3b82f6',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'dashboard' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, padding: 6 }}>
          <div style={{ padding: 10, background: 'var(--bg-surface-2)', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>TOTAL RECORDS</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{records.length}</div>
          </div>
          <div style={{ padding: 10, background: 'var(--bg-surface-2)', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>COMPLETED</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#4ade80' }}>
              {records.length ? Math.round((doneCount / records.length) * 100) : 0}%
            </div>
          </div>
          <div style={{ padding: 10, background: 'var(--bg-surface-2)', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>HIGH PRIORITY</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#ff8a65' }}>{highCount}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const EquationSubWidget: React.FC<PlanningWidgetProps> = ({ obj, readOnly, onUpdate }) => {
  const mode = obj.equationMode || 'graph';
  const committedExpr = obj.text ?? 'sin(x) * 3';
  const [draft, setDraft] = useState(committedExpr);
  const draftRef = useRef(draft);
  const committedRef = useRef(committedExpr);
  draftRef.current = draft;
  committedRef.current = committedExpr;

  useEffect(() => {
    setDraft(committedExpr);
  }, [committedExpr]);

  const flush = () => {
    if (draftRef.current !== committedRef.current) {
      committedRef.current = draftRef.current;
      onUpdate(obj.id, { text: draftRef.current });
    }
  };

  useRegisterFlush(flush);

  const calcResult = useMemo(() => evaluateMathExpression(draft, { x: 0 }), [draft]);

  const graphPoints = useMemo(() => {
    if (mode !== 'graph') return '';
    const pts: string[] = [];
    for (let i = 0; i <= 80; i++) {
      const x = -10 + (i / 80) * 20;
      const y = evaluateMathExpression(draft, { x });
      if (y === null || Math.abs(y) > 20) continue;
      const sx = 20 + ((x + 10) / 20) * 280;
      const sy = 80 - (y / 10) * 65;
      pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [draft, mode]);

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <button
          type="button"
          className="icon-btn-sm"
          style={mode === 'calc' ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)' } : undefined}
          onClick={() => onUpdate(obj.id, { equationMode: 'calc' })}
        >
          Calculate
        </button>
        <button
          type="button"
          className="icon-btn-sm"
          style={mode === 'graph' ? { background: 'var(--action-primary-bg)', color: 'var(--action-primary-text)' } : undefined}
          onClick={() => onUpdate(obj.id, { equationMode: 'graph' })}
        >
          Graph f(x)
        </button>
      </div>

      <input
        type="text"
        className="board-title-input"
        style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
        value={draft}
        readOnly={readOnly}
        placeholder="e.g. sin(x) * 3 or (12 + 8) * 2"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={flush}
        onKeyDown={(e) => {
          if (e.key === 'Enter') flush();
        }}
      />

      {mode === 'calc' ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-mono)',
            fontSize: 20,
            fontWeight: 700,
            color: '#74afff',
            background: 'var(--bg-input)',
            borderRadius: 4,
          }}
        >
          {calcResult !== null ? `= ${Number(calcResult.toFixed(4))}` : 'Enter valid math expression'}
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 110, background: 'var(--bg-input)', borderRadius: 4, padding: 4 }}>
          <svg viewBox="0 0 320 160" style={{ width: '100%', height: '100%', display: 'block' }}>
            <line x1="20" y1="80" x2="300" y2="80" stroke="#334155" strokeWidth="1" />
            <line x1="160" y1="10" x2="160" y2="150" stroke="#334155" strokeWidth="1" />
            {graphPoints && <polyline fill="none" stroke="#74afff" strokeWidth="2.2" points={graphPoints} />}
            <text x="292" y="75" fill="#64748b" fontSize="9">
              x
            </text>
            <text x="166" y="18" fill="#64748b" fontSize="9">
              y
            </text>
          </svg>
        </div>
      )}
    </div>
  );
};

export const PlanningWidget: React.FC<PlanningWidgetProps> = (props) => {
  switch (props.obj.type) {
    case 'gantt':
      return <GanttSubWidget {...props} />;
    case 'calendar':
      return <CalendarSubWidget {...props} />;
    case 'kanban':
      return <KanbanSubWidget {...props} />;
    case 'hub':
      return <HubSubWidget {...props} />;
    default:
      return <EquationSubWidget {...props} />;
  }
};

import { useEffect, useState } from 'react';
import type { WeaveCardNode } from '../data/store';
import { newId } from '../utils/ids';
import { evaluateMathExpression } from '../utils/mathEval';
import { Icon } from './Icon';

interface WidgetCardProps {
  node: WeaveCardNode;
  onUpdateNode: (patch: Partial<WeaveCardNode>) => void;
  onResetWidget?: () => void;
  onSelect?: () => void;
  isSelected?: boolean;
}

export function CanvasWidgetCard({
  node,
  onUpdateNode,
  onResetWidget,
  onSelect,
  isSelected,
}: WidgetCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [showConsole, setShowConsole] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [logs, setLogs] = useState<string[]>([`[widget] ${node.title} listo`]);

  const appendLog = (msg: string) => {
    setLogs((prev) => [...prev.slice(-8), `[${new Date().toLocaleTimeString('es')}] ${msg}`]);
  };

  const handleSave = () => {
    setSavedNotice(true);
    appendLog('Estado del widget guardado');
    setMenuOpen(false);
    setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleReload = () => {
    setReloadNonce((n) => n + 1);
    appendLog('Widget recargado');
    setMenuOpen(false);
  };

  const handleReset = () => {
    setReloadNonce((n) => n + 1);
    onResetWidget?.();
    appendLog('Datos del widget reiniciados');
    setMenuOpen(false);
  };

  const cardShell = fullscreen
    ? 'fixed inset-4 z-50 flex flex-col rounded-[20px] bg-card border border-border shadow-2xl overflow-hidden'
    : `relative flex flex-col rounded-[20px] bg-card border shadow-[0_6px_24px_0_rgba(180,110,40,0.18)] overflow-visible transition-shadow ${
        isSelected ? 'border-primary ring-2 ring-primary/30' : 'border-border'
      }`;

  return (
    <div
      className={cardShell}
      style={fullscreen ? undefined : { width: node.width ?? 235 }}
      onClick={onSelect}
    >
      {/* Cabecera de tarjeta widget */}
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border/70 bg-[rgba(244,232,208,0.6)] rounded-t-[20px]">
        <Icon
          name={
            node.widgetKind === 'pomodoro'
              ? 'timer'
              : node.widgetKind === 'calendar'
                ? 'calendar_month'
                : node.widgetKind === 'calculator'
                  ? 'calculate'
                  : 'checklist'
          }
          className="w-4 h-4 text-primary shrink-0"
        />
        <h3 className="node-card-title text-[12px] font-bold text-[#000000] truncate">{node.title}</h3>
        {pinned && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/15 text-primary font-semibold">
            Fijado
          </span>
        )}
        <div
          className="ml-auto flex items-center gap-0.5 relative"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Vista previa del widget"
            title="Vista previa del widget"
            onClick={(e) => {
              e.stopPropagation();
              setShowCode(false);
            }}
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
              !showCode
                ? 'bg-[rgba(238,124,43,0.1)] text-[#ee7c2b]'
                : 'text-muted-foreground hover:text-foreground hover:bg-black/5'
            }`}
          >
            <Icon name="visibility" className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Inspeccionar configuración"
            title="Inspeccionar configuración"
            onClick={(e) => {
              e.stopPropagation();
              setShowCode(true);
            }}
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
              showCode
                ? 'bg-[rgba(238,124,43,0.1)] text-[#ee7c2b]'
                : 'text-muted-foreground hover:text-foreground hover:bg-black/5'
            }`}
          >
            <Icon name="code" className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Opciones del widget"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title="Opciones del widget"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="w-6 h-6 rounded-md flex items-center justify-center bg-[rgba(250,244,235,0.7)] text-muted-foreground hover:text-foreground hover:bg-black/5"
          >
            <Icon name="more_horiz" className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            title={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            onClick={(e) => {
              e.stopPropagation();
              setFullscreen((v) => !v);
            }}
            className="w-6 h-6 rounded-md flex items-center justify-center bg-[rgba(250,244,235,0.7)] text-muted-foreground hover:text-foreground hover:bg-black/5"
          >
            <Icon name={fullscreen ? 'close_fullscreen' : 'open_in_full'} className="w-3.5 h-3.5" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-7 z-50 w-48 rounded-xl bg-card border border-border shadow-xl py-1 text-[12px] text-foreground"
            >
              <button
                type="button"
                onClick={handleSave}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-primary/10 text-left"
              >
                <Icon name="save" className="w-3.5 h-3.5" />
                <span>{savedNotice ? 'Guardado' : 'Guardar cambios'}</span>
              </button>
              <button
                type="button"
                onClick={handleReload}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-primary/10 text-left"
              >
                <Icon name="refresh" className="w-3.5 h-3.5" />
                <span>Recargar widget</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinned((v) => !v);
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-primary/10 text-left"
              >
                <Icon name="open_in_browser" className="w-3.5 h-3.5" />
                <span>{pinned ? 'Desfijar widget' : 'Fijar widget'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConsole((v) => !v);
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-primary/10 text-left"
              >
                <Icon name="terminal" className="w-3.5 h-3.5" />
                <span>{showConsole ? 'Ocultar consola' : 'Mostrar consola'}</span>
              </button>
              <div className="my-1 border-t border-border/70" />
              <button
                type="button"
                onClick={handleReset}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-red-500/10 text-red-700 text-left"
              >
                <Icon name="restart_alt" className="w-3.5 h-3.5" />
                <span>Reiniciar datos</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Cuerpo */}
      <div className="p-3 text-foreground flex-1 overflow-auto" key={reloadNonce}>
        {showCode ? (
          <pre className="text-[11px] leading-relaxed bg-[#f4e8d0]/70 rounded-xl p-2.5 overflow-x-auto text-foreground">
            {JSON.stringify(
              {
                widget: node.widgetKind,
                title: node.title,
                status: node.status,
                dueDate: node.dueDate,
              },
              null,
              2
            )}
          </pre>
        ) : node.widgetKind === 'pomodoro' ? (
          <PomodoroBody onEvent={appendLog} />
        ) : node.widgetKind === 'calendar' ? (
          <MiniCalendarBody onEvent={appendLog} />
        ) : node.widgetKind === 'calculator' ? (
          <CalculatorBody onEvent={appendLog} />
        ) : (
          <ChecklistBody
            items={node.checklist ?? []}
            onChange={(items) => onUpdateNode({ checklist: items })}
            onEvent={appendLog}
          />
        )}

        {showConsole && (
          <div className="mt-2.5 rounded-xl bg-[#29170a] text-[#faf4eb] p-2 text-[10px] font-mono space-y-0.5 max-h-24 overflow-y-auto">
            {logs.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PomodoroBody({ onEvent }: { onEvent: (msg: string) => void }) {
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          setRunning(false);
          onEvent(mode === 'focus' ? 'Sesión de enfoque completada' : 'Descanso completado');
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, mode, onEvent]);

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="flex items-center gap-1 bg-muted/80 rounded-full p-0.5 text-[11px]">
        <button
          type="button"
          onClick={() => {
            setMode('focus');
            setRunning(false);
            setSeconds(25 * 60);
          }}
          className={`px-2.5 py-0.5 rounded-full font-medium transition-colors ${
            mode === 'focus' ? 'bg-primary text-white' : 'text-muted-foreground'
          }`}
        >
          Enfoque 25m
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('break');
            setRunning(false);
            setSeconds(5 * 60);
          }}
          className={`px-2.5 py-0.5 rounded-full font-medium transition-colors ${
            mode === 'break' ? 'bg-primary text-white' : 'text-muted-foreground'
          }`}
        >
          Pausa 5m
        </button>
      </div>

      <div className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
        {mins}:{secs}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setRunning((r) => !r);
            onEvent(running ? 'Temporizador pausado' : 'Temporizador iniciado');
          }}
          className="px-3.5 py-1 rounded-full bg-primary text-white text-[12px] font-semibold hover:opacity-90"
        >
          {running ? 'Pausar' : 'Iniciar'}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setSeconds(mode === 'focus' ? 25 * 60 : 5 * 60);
            onEvent('Temporizador reiniciado');
          }}
          className="px-2.5 py-1 rounded-full bg-muted text-foreground text-[12px] font-medium hover:bg-accent"
        >
          Reiniciar
        </button>
      </div>
    </div>
  );
}

function MiniCalendarBody({ onEvent }: { onEvent: (msg: string) => void }) {
  const now = new Date();
  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthName = now.toLocaleString('es', { month: 'long' });
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div>
      <div className="flex items-center justify-between mb-2 text-[12px] font-bold">
        <span className="capitalize">
          {monthName} {year}
        </span>
        <span className="text-[11px] font-medium text-primary">Día {selectedDay}</span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground mb-1">
        {['D', 'L', 'M', 'X', 'J', 'V', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
        {cells.map((day, idx) =>
          day === null ? (
            <span key={idx} />
          ) : (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSelectedDay(day);
                onEvent(`Seleccionado ${day} de ${monthName}`);
              }}
              className={`h-6 w-6 mx-auto rounded-full flex items-center justify-center font-medium transition-colors ${
                day === selectedDay
                  ? 'bg-primary text-white font-bold'
                  : day === now.getDate()
                    ? 'bg-primary/15 text-primary font-bold'
                    : 'hover:bg-muted text-foreground'
              }`}
            >
              {day}
            </button>
          )
        )}
      </div>
    </div>
  );
}

function CalculatorBody({ onEvent }: { onEvent: (msg: string) => void }) {
  const [expr, setExpr] = useState('0');

  const press = (val: string) => {
    if (val === 'C') {
      setExpr('0');
      return;
    }
    if (val === '=') {
      const res = evaluateMathExpression(expr);
      if (res !== null) {
        const formatted = String(Math.round(res * 10000) / 10000);
        setExpr(formatted);
        onEvent(`${expr} = ${formatted}`);
      } else {
        setExpr('Error');
      }
      return;
    }
    setExpr((prev) => (prev === '0' || prev === 'Error' ? val : prev + val));
  };

  const keys = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '=', '+'];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 bg-[#f4e8d0] rounded-xl px-2.5 py-1.5">
        <span className="text-right w-full font-mono text-[15px] font-bold truncate">{expr}</span>
        <button
          type="button"
          onClick={() => press('C')}
          className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-black/5 hover:bg-black/10"
        >
          C
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className={`h-7 rounded-lg text-[12px] font-semibold transition-colors ${
              ['/', '*', '-', '+', '='].includes(k)
                ? 'bg-primary/15 text-primary hover:bg-primary/25'
                : 'bg-muted/80 hover:bg-accent text-foreground'
            }`}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}

function ChecklistBody({
  items,
  onChange,
  onEvent,
}: {
  items: { id: string; text: string; done: boolean }[];
  onChange: (items: { id: string; text: string; done: boolean }[]) => void;
  onEvent: (msg: string) => void;
}) {
  const [draft, setDraft] = useState('');

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...items, { id: newId('chk'), text, done: false }]);
    setDraft('');
    onEvent(`Agregado "${text}"`);
  };

  return (
    <div className="space-y-2 text-[12px]">
      <div className="space-y-1 max-h-32 overflow-y-auto">
        {items.map((item) => (
          <label
            key={item.id}
            className="flex items-start gap-2 cursor-pointer rounded-lg px-1.5 py-1 hover:bg-muted/60"
          >
            <input
              type="checkbox"
              checked={item.done}
              onChange={() =>
                onChange(items.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)))
              }
              className="mt-0.5 accent-[#ee7c2b]"
            />
            <span className={item.done ? 'line-through text-muted-foreground' : 'text-foreground'}>
              {item.text}
            </span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add();
          }}
          placeholder="Agregar ítem..."
          className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-background border border-border text-[11px] outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={add}
          className="h-7 px-2 rounded-lg bg-primary text-white text-[11px] font-semibold"
        >
          Agregar
        </button>
      </div>
    </div>
  );
}

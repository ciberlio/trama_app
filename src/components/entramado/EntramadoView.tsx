import React, { useMemo, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { formatRelativeTime, type WeaveFolder, type WeaveSpace } from '../../data/store';
import { useCanvasViewport } from '../../hooks/useCanvasViewport';
import { t } from '../../i18n/es';
import type { EntramadoConnection, EntramadoPosition, EntramadoState } from '../../types/lienzo';
import { newId } from '../../utils/ids';

export interface EntramadoViewProps {
  weaves: WeaveSpace[];
  folders: WeaveFolder[];
  entramado: EntramadoState;
  onUpdateEntramado: (updater: (prev: EntramadoState) => EntramadoState) => void;
  onOpenHilo: (hiloId: string) => void;
  onRestoreHilo: (hiloId: string) => void;
  onNewHilo: () => void;
}

const NODE_W = 264;
const NODE_H = 138;
const FRAME_PAD_X = 28;
const FRAME_PAD_TOP = 50;
const FRAME_PAD_BOTTOM = 26;
const UNFILED_KEY = '__unfiled__';

function computeDefaultPositions(
  activeWeaves: WeaveSpace[],
  folders: WeaveFolder[]
): Record<string, EntramadoPosition> {
  const result: Record<string, EntramadoPosition> = {};
  const folderOrder: { key: string; items: WeaveSpace[] }[] = [];

  for (const folder of folders) {
    const items = activeWeaves.filter((w) => w.folderId === folder.id);
    if (items.length > 0) {
      folderOrder.push({ key: folder.id, items });
    }
  }
  const unfiled = activeWeaves.filter(
    (w) => !w.folderId || !folders.some((f) => f.id === w.folderId)
  );
  if (unfiled.length > 0) {
    folderOrder.push({ key: UNFILED_KEY, items: unfiled });
  }

  let cursorX = 80;
  const startY = 90;

  for (const group of folderOrder) {
    const cols = group.items.length > 3 ? 2 : 1;
    group.items.forEach((w, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      result[w.id] = {
        x: cursorX + col * (NODE_W + 32),
        y: startY + row * (NODE_H + 28),
      };
    });
    const groupWidth = cols * NODE_W + (cols - 1) * 32;
    cursorX += groupWidth + 110;
  }

  return result;
}

export function EntramadoView({
  weaves,
  folders,
  entramado,
  onUpdateEntramado,
  onOpenHilo,
  onRestoreHilo,
  onNewHilo,
}: EntramadoViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeWeaves = useMemo(() => weaves.filter((w) => !w.trashed), [weaves]);
  const trashedById = useMemo(() => {
    const map = new Map<string, WeaveSpace>();
    for (const w of weaves) {
      if (w.trashed) map.set(w.id, w);
    }
    return map;
  }, [weaves]);

  const {
    viewport,
    isPanning,
    handleBackgroundPointerDown,
    handleBackgroundPointerMove,
    handleBackgroundPointerUp,
    handleWheel,
    zoomBy,
    fitToBounds,
  } = useCanvasViewport({
    initialViewport: entramado.viewport,
    onCommit: (nextVp) => {
      onUpdateEntramado((prev) => ({ ...prev, viewport: nextVp }));
    },
  });

  // Posiciones resueltas (guardadas + fallback automático para Hilos nuevos)
  const defaultPositions = useMemo(
    () => computeDefaultPositions(activeWeaves, folders),
    [activeWeaves, folders]
  );

  // Estado transitorio de arrastre de nodo (commit solo en pointerUp)
  const [dragging, setDragging] = useState<{
    hiloId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    dx: number;
    dy: number;
  } | null>(null);

  // Modo "Conectar Hilos"
  const [connectMode, setConnectMode] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [pendingEdge, setPendingEdge] = useState<{ fromId: string; toId: string } | null>(null);
  const [edgeLabelInput, setEdgeLabelInput] = useState('');

  const resolvedPositions = useMemo(() => {
    const map: Record<string, EntramadoPosition> = {};
    for (const w of activeWeaves) {
      const base = entramado.positions[w.id] ?? defaultPositions[w.id] ?? { x: 80, y: 90 };
      if (dragging && dragging.hiloId === w.id) {
        map[w.id] = {
          x: Math.round(base.x + dragging.dx),
          y: Math.round(base.y + dragging.dy),
        };
      } else {
        map[w.id] = base;
      }
    }
    return map;
  }, [activeWeaves, entramado.positions, defaultPositions, dragging]);

  // Marcos dinámicos por carpeta
  const folderFrames = useMemo(() => {
    const groups = new Map<
      string,
      { id: string; name: string; color: string; items: WeaveSpace[] }
    >();

    for (const folder of folders) {
      const items = activeWeaves.filter((w) => w.folderId === folder.id);
      if (items.length > 0) {
        groups.set(folder.id, {
          id: folder.id,
          name: folder.name,
          color: folder.color,
          items,
        });
      }
    }

    const unfiled = activeWeaves.filter(
      (w) => !w.folderId || !folders.some((f) => f.id === w.folderId)
    );
    if (unfiled.length > 0) {
      groups.set(UNFILED_KEY, {
        id: UNFILED_KEY,
        name: t('entramado.unfiled'),
        color: '#8f7868',
        items: unfiled,
      });
    }

    return Array.from(groups.values()).map((grp) => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const w of grp.items) {
        const pos = resolvedPositions[w.id];
        if (!pos) continue;
        if (pos.x < minX) minX = pos.x;
        if (pos.y < minY) minY = pos.y;
        if (pos.x + NODE_W > maxX) maxX = pos.x + NODE_W;
        if (pos.y + NODE_H > maxY) maxY = pos.y + NODE_H;
      }
      return {
        ...grp,
        x: minX - FRAME_PAD_X,
        y: minY - FRAME_PAD_TOP,
        width: maxX - minX + FRAME_PAD_X * 2,
        height: maxY - minY + FRAME_PAD_TOP + FRAME_PAD_BOTTOM,
      };
    });
  }, [activeWeaves, folders, resolvedPositions]);

  // Conexiones activas vs referencias a Hilos en papelera
  const activeIdSet = useMemo(() => new Set(activeWeaves.map((w) => w.id)), [activeWeaves]);

  const activeConnections = useMemo(
    () =>
      entramado.connections.filter(
        (c) => activeIdSet.has(c.fromHiloId) && activeIdSet.has(c.toHiloId)
      ),
    [entramado.connections, activeIdSet]
  );

  const trashedReferencedHilos = useMemo(() => {
    const ids = new Set<string>();
    for (const c of entramado.connections) {
      if (trashedById.has(c.fromHiloId)) ids.add(c.fromHiloId);
      if (trashedById.has(c.toHiloId)) ids.add(c.toHiloId);
    }
    return Array.from(ids)
      .map((id) => trashedById.get(id))
      .filter((w): w is WeaveSpace => Boolean(w));
  }, [entramado.connections, trashedById]);

  const handleFitView = (customPositions?: Record<string, EntramadoPosition>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const width = rect?.width || 960;
    const height = rect?.height || 540;
    const posSource = customPositions ?? resolvedPositions;
    const entries = Object.values(posSource);
    if (entries.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of entries) {
      if (p.x - FRAME_PAD_X < minX) minX = p.x - FRAME_PAD_X;
      if (p.y - FRAME_PAD_TOP < minY) minY = p.y - FRAME_PAD_TOP;
      if (p.x + NODE_W + FRAME_PAD_X > maxX) maxX = p.x + NODE_W + FRAME_PAD_X;
      if (p.y + NODE_H + FRAME_PAD_BOTTOM > maxY) maxY = p.y + NODE_H + FRAME_PAD_BOTTOM;
    }
    fitToBounds({ minX, minY, maxX, maxY }, width, height, 48);
  };

  const handleAutoOrganize = () => {
    const nextPositions = computeDefaultPositions(activeWeaves, folders);
    onUpdateEntramado((prev) => ({
      ...prev,
      positions: nextPositions,
    }));
    handleFitView(nextPositions);
  };

  const handleNodePointerDown = (e: React.PointerEvent<HTMLDivElement>, hilo: WeaveSpace) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    if (connectMode) {
      if (!connectFromId) {
        setConnectFromId(hilo.id);
      } else if (connectFromId === hilo.id) {
        setConnectFromId(null);
      } else {
        setPendingEdge({ fromId: connectFromId, toId: hilo.id });
        setEdgeLabelInput('');
      }
      return;
    }

    const pos = resolvedPositions[hilo.id] ?? { x: 80, y: 90 };
    setDragging({
      hiloId: hilo.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      dx: 0,
      dy: 0,
    });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
  };

  const handleNodePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragging.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = (e.clientX - dragging.startClientX) / viewport.zoom;
    const dy = (e.clientY - dragging.startClientY) / viewport.zoom;
    setDragging((cur) => (cur ? { ...cur, dx, dy } : null));
  };

  const handleNodePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragging.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const finalX = Math.round(dragging.origX + dragging.dx);
    const finalY = Math.round(dragging.origY + dragging.dy);
    const moved = Math.abs(dragging.dx) > 2 || Math.abs(dragging.dy) > 2;
    const targetId = dragging.hiloId;
    setDragging(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    if (moved) {
      onUpdateEntramado((prev) => ({
        ...prev,
        positions: {
          ...prev.positions,
          [targetId]: { x: finalX, y: finalY },
        },
      }));
    }
  };

  const handleConfirmConnection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEdge) return;
    const newConn: EntramadoConnection = {
      id: newId('econn'),
      fromHiloId: pendingEdge.fromId,
      toHiloId: pendingEdge.toId,
      label: edgeLabelInput.trim() || undefined,
    };
    onUpdateEntramado((prev) => ({
      ...prev,
      connections: [...prev.connections, newConn],
    }));
    setPendingEdge(null);
    setConnectFromId(null);
    setEdgeLabelInput('');
  };

  const handleDeleteConnection = (connId: string) => {
    onUpdateEntramado((prev) => ({
      ...prev,
      connections: prev.connections.filter((c) => c.id !== connId),
    }));
  };

  const connectFromTitle = connectFromId
    ? activeWeaves.find((w) => w.id === connectFromId)?.title ?? ''
    : '';

  return (
    <section className="rounded-2xl hub-glass p-4 md:p-5 space-y-3">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2a9d8f]/15 text-[#1d786d] text-[10px] font-bold uppercase tracking-wider">
              <Icon name="hub" className="w-3.5 h-3.5" />
              <span>{t('hub.entramado.badge')}</span>
            </span>
            <span className="text-[11px] font-semibold text-muted-foreground">
              {t('hub.entramado.summary', {
                hilos: activeWeaves.length,
                folders: folders.length,
              })}
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground mt-0.5">{t('hub.entramado.title')}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setConnectMode((v) => {
                if (v) {
                  setConnectFromId(null);
                  setPendingEdge(null);
                }
                return !v;
              });
            }}
            className={`px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              connectMode
                ? 'bg-[#2a9d8f] border-[#2a9d8f] text-white shadow-sm'
                : 'bg-card border-border text-foreground hover:border-[#2a9d8f]/60'
            }`}
          >
            <Icon name="link" className="w-3.5 h-3.5" />
            <span>{t('entramado.connectMode')}</span>
          </button>

          <button
            type="button"
            onClick={handleAutoOrganize}
            disabled={activeWeaves.length === 0}
            className="px-3 py-1.5 rounded-full bg-card border border-border text-foreground hover:border-primary/60 text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Icon name="auto_awesome_mosaic" className="w-3.5 h-3.5 text-primary" />
            <span>{t('entramado.autoLayout')}</span>
          </button>

          <div className="flex items-center rounded-full bg-card border border-border p-0.5">
            <button
              type="button"
              onClick={() =>
                zoomBy(0.85, containerRef.current?.getBoundingClientRect())
              }
              aria-label="Alejar"
              className="w-7 h-7 rounded-full hover:bg-muted flex items-center justify-center text-foreground text-sm font-bold"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => handleFitView()}
              title={t('entramado.fitView')}
              className="px-2 text-[11px] font-bold text-muted-foreground hover:text-foreground"
            >
              {Math.round(viewport.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() =>
                zoomBy(1.18, containerRef.current?.getBoundingClientRect())
              }
              aria-label="Acercar"
              className="w-7 h-7 rounded-full hover:bg-muted flex items-center justify-center text-foreground text-sm font-bold"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={onNewHilo}
            className="px-3.5 py-1.5 rounded-full bg-primary text-white text-[12px] font-semibold inline-flex items-center gap-1 hover:opacity-90"
          >
            <Icon name="add" className="w-4 h-4" />
            <span>{t('hub.newHilo')}</span>
          </button>
        </div>
      </div>

      {/* Contextual connect banner */}
      {connectMode && !pendingEdge && (
        <div className="rounded-xl bg-[#2a9d8f]/12 border border-[#2a9d8f]/35 px-3.5 py-2 flex items-center justify-between gap-3 text-[12px] text-[#1d786d] font-medium">
          <span>
            {connectFromId
              ? t('entramado.connectTargetHint', { title: connectFromTitle })
              : t('entramado.connectHint')}
          </span>
          <button
            type="button"
            onClick={() => {
              setConnectMode(false);
              setConnectFromId(null);
            }}
            className="text-[11px] font-bold underline"
          >
            {t('common.cancel')}
          </button>
        </div>
      )}

      {/* Pending edge label form */}
      {pendingEdge && (
        <form
          onSubmit={handleConfirmConnection}
          className="rounded-xl bg-[#fffaf2] border border-[#2a9d8f] px-3.5 py-2.5 flex flex-wrap items-center gap-2 shadow-sm"
        >
          <span className="text-[12px] font-bold text-[#2f2419]">
            {activeWeaves.find((w) => w.id === pendingEdge.fromId)?.title} →{' '}
            {activeWeaves.find((w) => w.id === pendingEdge.toId)?.title}
          </span>
          <input
            type="text"
            autoFocus
            value={edgeLabelInput}
            onChange={(e) => setEdgeLabelInput(e.target.value)}
            placeholder={t('entramado.connectLabelPlaceholder')}
            className="flex-1 min-w-[200px] h-8 px-3 rounded-lg bg-white border border-[#e2cfb0] text-[12px] outline-none focus:border-[#2a9d8f]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-[#2a9d8f] text-white text-[12px] font-semibold"
          >
            {t('entramado.connectConfirm')}
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingEdge(null);
              setConnectFromId(null);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#f4e8d0] text-[#2f2419] text-[12px] font-semibold"
          >
            {t('common.cancel')}
          </button>
        </form>
      )}

      {/* Trashed referenced Hilos notice ("En papelera · Restaurar") */}
      {trashedReferencedHilos.length > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-300/80 px-3.5 py-2 flex flex-wrap items-center gap-2 text-[12px] text-amber-950">
          <span className="font-semibold">Conexiones con Hilos en papelera:</span>
          {trashedReferencedHilos.map((tw) => (
            <button
              key={tw.id}
              type="button"
              onClick={() => onRestoreHilo(tw.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-amber-400 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
            >
              <span>{tw.title}</span>
              <span className="text-amber-700">· {t('entramado.trashedRef')}</span>
            </button>
          ))}
        </div>
      )}

      {/* Interactive Panoramic Canvas */}
      {activeWeaves.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center space-y-3 bg-card/60">
          <Icon name="hub" className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="text-[14px] font-semibold text-foreground">{t('entramado.empty')}</p>
          <button
            type="button"
            onClick={onNewHilo}
            className="px-4 py-2 rounded-full bg-primary text-white text-[12px] font-semibold"
          >
            {t('hub.newHilo')}
          </button>
        </div>
      ) : (
        <div
          ref={containerRef}
          onPointerDown={handleBackgroundPointerDown}
          onPointerMove={handleBackgroundPointerMove}
          onPointerUp={handleBackgroundPointerUp}
          onWheel={handleWheel}
          className={`relative h-[64vh] min-h-[480px] rounded-2xl border border-[#e2cfb0] bg-[#f2e1c1] canvas-grid-dots overflow-hidden select-none touch-none ${
            isPanning ? 'cursor-grabbing' : connectMode ? 'cursor-crosshair' : 'cursor-grab'
          }`}
        >
          {/* World transform layer */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              transformOrigin: '0 0',
            }}
          >
            {/* 1. Folder Frames */}
            {folderFrames.map((frame) => (
              <div
                key={frame.id}
                style={{
                  position: 'absolute',
                  left: frame.x,
                  top: frame.y,
                  width: frame.width,
                  height: frame.height,
                  borderColor: `${frame.color}66`,
                  backgroundColor: `${frame.color}14`,
                }}
                className="rounded-3xl border-2 border-dashed pointer-events-none"
              >
                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-[#2f2419]">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: frame.color }}
                    />
                    <span>{frame.name}</span>
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#fffaf2]/90 text-[#7a6855] border border-[#e2cfb0]">
                    {frame.items.length}
                  </span>
                </div>
              </div>
            ))}

            {/* 2. SVG Connections Layer */}
            <svg
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 1,
                height: 1,
                overflow: 'visible',
                pointerEvents: 'none',
              }}
            >
              <defs>
                <marker
                  id="entramado-arrow"
                  markerWidth="10"
                  markerHeight="8"
                  refX="8"
                  refY="4"
                  orient="auto"
                >
                  <polygon points="0 0, 10 4, 0 8" fill="#2a9d8f" />
                </marker>
              </defs>
              {activeConnections.map((conn) => {
                const from = resolvedPositions[conn.fromHiloId];
                const to = resolvedPositions[conn.toHiloId];
                if (!from || !to) return null;
                const x1 = from.x + NODE_W / 2;
                const y1 = from.y + NODE_H / 2;
                const x2 = to.x + NODE_W / 2;
                const y2 = to.y + NODE_H / 2;
                const dx = x2 - x1;
                const c1x = x1 + dx * 0.45;
                const c2x = x2 - dx * 0.45;
                const d = `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
                return (
                  <path
                    key={conn.id}
                    d={d}
                    fill="none"
                    stroke="#2a9d8f"
                    strokeWidth={2.4}
                    strokeOpacity={0.8}
                    markerEnd="url(#entramado-arrow)"
                  />
                );
              })}
            </svg>

            {/* 2b. Interactive Connection Labels & Delete Pills */}
            {activeConnections.map((conn) => {
              const from = resolvedPositions[conn.fromHiloId];
              const to = resolvedPositions[conn.toHiloId];
              if (!from || !to) return null;
              const mx = (from.x + to.x + NODE_W) / 2;
              const my = (from.y + to.y + NODE_H) / 2;
              return (
                <div
                  key={`lbl-${conn.id}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    left: mx,
                    top: my,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className="z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fffaf2] border border-[#2a9d8f]/60 shadow-sm text-[10px] font-bold text-[#1d786d]"
                >
                  <span>{conn.label || 'Relación'}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteConnection(conn.id)}
                    title={t('entramado.deleteConnection')}
                    className="w-4 h-4 rounded-full hover:bg-red-500/15 hover:text-red-700 flex items-center justify-center"
                  >
                    ×
                  </button>
                </div>
              );
            })}

            {/* 3. Live Hilo Nodes */}
            {activeWeaves.map((hilo) => {
              const pos = resolvedPositions[hilo.id] ?? { x: 80, y: 90 };
              const folder = folders.find((f) => f.id === hilo.folderId);
              const totalCards = hilo.nodes.length;
              const doneCards = hilo.nodes.filter((n) => n.status === 'Done').length;
              const pct = totalCards > 0 ? Math.round((doneCards / totalCards) * 100) : 0;
              const lienzoObjs = hilo.lienzo?.objects.length ?? 0;
              const isSource = connectFromId === hilo.id;
              const isDraggingThis = dragging?.hiloId === hilo.id;

              return (
                <div
                  key={hilo.id}
                  onPointerDown={(e) => handleNodePointerDown(e, hilo)}
                  onPointerMove={handleNodePointerMove}
                  onPointerUp={handleNodePointerUp}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!connectMode) onOpenHilo(hilo.id);
                  }}
                  style={{
                    position: 'absolute',
                    left: pos.x,
                    top: pos.y,
                    width: NODE_W,
                    height: NODE_H,
                  }}
                  className={`rounded-2xl bg-[#fffaf2] border p-3.5 flex flex-col justify-between transition-shadow ${
                    isSource
                      ? 'border-[#2a9d8f] ring-4 ring-[#2a9d8f]/25 shadow-lg'
                      : isDraggingThis
                        ? 'border-[#ee7c2b] shadow-2xl z-30 cursor-grabbing'
                        : 'border-[#e2cfb0] shadow-md hover:border-[#ee7c2b]/70 hover:shadow-lg cursor-grab z-20'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7a6855] truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: folder?.color ?? '#8f7868' }}
                        />
                        <span className="truncate">{folder?.name ?? t('entramado.unfiled')}</span>
                      </span>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => onOpenHilo(hilo.id)}
                        title={t('entramado.openHint')}
                        className="px-2 py-0.5 rounded-full bg-[#ee7c2b]/12 text-[#c45b12] hover:bg-[#ee7c2b]/22 text-[10px] font-bold shrink-0"
                      >
                        Abrir →
                      </button>
                    </div>
                    <h3 className="font-bold text-[14px] text-[#2f2419] truncate">
                      {hilo.title}
                    </h3>
                  </div>

                  {/* Live progress bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[#7a6855]">
                      <span>
                        {t('entramado.cardsCount', { count: totalCards })} ·{' '}
                        {t('entramado.lienzoCount', { count: lienzoObjs })}
                      </span>
                      <span className="text-[#2a9d8f] font-bold">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#e9d9bc] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2a9d8f] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#8f7868]">
                      <span>{formatRelativeTime(hilo.updatedAt)}</span>
                      <span>{t('entramado.openHint')}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom hint pill */}
          <div className="pointer-events-none absolute bottom-3 left-3 px-3 py-1 rounded-full bg-[#fffaf2]/90 border border-[#e2cfb0] text-[11px] font-medium text-[#7a6855] shadow-sm">
            Arrastra el fondo para desplazarte · Rueda para zoom · Doble clic en un Hilo para abrirlo
          </div>
        </div>
      )}
    </section>
  );
}

export default EntramadoView;

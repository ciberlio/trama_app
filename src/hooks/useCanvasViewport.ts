import { useCallback, useEffect, useRef, useState } from 'react';
import type { LienzoViewport } from '../types/lienzo';

export interface UseCanvasViewportOptions {
  initialViewport: LienzoViewport;
  minZoom?: number;
  maxZoom?: number;
  onCommit?: (viewport: LienzoViewport) => void;
}

export interface CanvasBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Hook ligero de pan y zoom para vistas panorámicas (Entramado).
 * Mantiene el estado transitorio en memoria local durante arrastre/rueda y solo
 * invoca `onCommit` al soltar el puntero o al estabilizarse la rueda (0 escrituras en pointermove).
 */
export function useCanvasViewport({
  initialViewport,
  minZoom = 0.25,
  maxZoom = 2.4,
  onCommit,
}: UseCanvasViewportOptions) {
  const [viewport, setViewport] = useState<LienzoViewport>(() => ({ ...initialViewport }));
  const viewportRef = useRef<LienzoViewport>(viewport);
  viewportRef.current = viewport;

  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const wheelCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
    };
  }, []);

  const clampZoom = useCallback(
    (z: number) => Math.max(minZoom, Math.min(maxZoom, Number(z.toFixed(3)))),
    [minZoom, maxZoom]
  );

  const commit = useCallback(
    (next: LienzoViewport) => {
      viewportRef.current = next;
      setViewport(next);
      onCommit?.(next);
    },
    [onCommit]
  );

  const scheduleCommit = useCallback(
    (next: LienzoViewport) => {
      viewportRef.current = next;
      setViewport(next);
      if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
      wheelCommitTimerRef.current = setTimeout(() => {
        onCommit?.(viewportRef.current);
      }, 180);
    },
    [onCommit]
  );

  const handleBackgroundPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    panOriginRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: viewportRef.current.x,
      startY: viewportRef.current.y,
    };
    setIsPanning(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar si el navegador no soporta captura en este nodo
    }
  }, []);

  const handleBackgroundPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const origin = panOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.startClientX;
    const dy = e.clientY - origin.startClientY;
    const next: LienzoViewport = {
      x: Math.round(origin.startX + dx),
      y: Math.round(origin.startY + dy),
      zoom: viewportRef.current.zoom,
    };
    viewportRef.current = next;
    setViewport(next);
  }, []);

  const handleBackgroundPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const origin = panOriginRef.current;
      if (!origin || origin.pointerId !== e.pointerId) return;
      panOriginRef.current = null;
      setIsPanning(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignorar
      }
      onCommit?.(viewportRef.current);
    },
    [onCommit]
  );

  const applyWheelEvent = useCallback(
    (e: WheelEvent | React.WheelEvent<HTMLElement>, targetEl: HTMLElement) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = targetEl.getBoundingClientRect();
      const vp = viewportRef.current;

      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        const nextZoom = clampZoom(vp.zoom * factor);
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const worldX = (mx - vp.x) / vp.zoom;
        const worldY = (my - vp.y) / vp.zoom;
        scheduleCommit({
          x: Math.round(mx - worldX * nextZoom),
          y: Math.round(my - worldY * nextZoom),
          zoom: nextZoom,
        });
      } else {
        scheduleCommit({
          x: Math.round(vp.x - e.deltaX),
          y: Math.round(vp.y - e.deltaY),
          zoom: vp.zoom,
        });
      }
    },
    [clampZoom, scheduleCommit]
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLElement>) => {
      applyWheelEvent(e, e.currentTarget);
    },
    [applyWheelEvent]
  );

  const handleNativeWheel = useCallback(
    (e: WheelEvent, targetEl: HTMLElement) => {
      applyWheelEvent(e, targetEl);
    },
    [applyWheelEvent]
  );

  const zoomBy = useCallback(
    (factor: number, containerSize?: { width: number; height: number }) => {
      const vp = viewportRef.current;
      const nextZoom = clampZoom(vp.zoom * factor);
      const cx = (containerSize?.width ?? 900) / 2;
      const cy = (containerSize?.height ?? 560) / 2;
      const worldX = (cx - vp.x) / vp.zoom;
      const worldY = (cy - vp.y) / vp.zoom;
      commit({
        x: Math.round(cx - worldX * nextZoom),
        y: Math.round(cy - worldY * nextZoom),
        zoom: nextZoom,
      });
    },
    [clampZoom, commit]
  );

  const resetViewport = useCallback(
    (next?: LienzoViewport) => {
      // O4-M2.1: cancelar timer pendiente de 180 ms y pan activo al cambiar de Proyecto
      if (wheelCommitTimerRef.current) {
        clearTimeout(wheelCommitTimerRef.current);
        wheelCommitTimerRef.current = null;
      }
      panOriginRef.current = null;
      setIsPanning(false);
      if (next) {
        viewportRef.current = { ...next };
        setViewport({ ...next });
      } else {
        commit({ x: 40, y: 40, zoom: 1 });
      }
    },
    [commit]
  );

  const fitToBounds = useCallback(
    (bounds: CanvasBounds, containerWidth: number, containerHeight: number, padding = 64) => {
      const contentW = Math.max(120, bounds.maxX - bounds.minX);
      const contentH = Math.max(120, bounds.maxY - bounds.minY);
      const availW = Math.max(200, containerWidth - padding * 2);
      const availH = Math.max(200, containerHeight - padding * 2);
      const nextZoom = clampZoom(Math.min(availW / contentW, availH / contentH, 1.15));
      const nextX = Math.round(
        (containerWidth - contentW * nextZoom) / 2 - bounds.minX * nextZoom
      );
      const nextY = Math.round(
        (containerHeight - contentH * nextZoom) / 2 - bounds.minY * nextZoom
      );
      commit({ x: nextX, y: nextY, zoom: nextZoom });
    },
    [clampZoom, commit]
  );

  return {
    viewport,
    isPanning,
    handleBackgroundPointerDown,
    handleBackgroundPointerMove,
    handleBackgroundPointerUp,
    handleWheel,
    handleNativeWheel,
    zoomBy,
    resetViewport,
    fitToBounds,
    setViewportCommitted: commit,
  };
}

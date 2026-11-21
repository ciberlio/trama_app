import React, { createContext, useContext, useEffect, useRef } from 'react';

export type FlushFn = () => void;

export interface FlushRegistryContextValue {
  register: (fn: FlushFn) => () => void;
}

export const FlushRegistryContext = createContext<FlushRegistryContextValue | null>(null);

/**
 * Registra un `flush()` de un editor local del Lienzo (Regla H3):
 * - Se invoca automáticamente al desmontar el editor (p. ej. al cambiar de Lienzo a Vistas).
 * - Se invoca mediante `flushAll()` en `pagehide` / `visibilitychange` antes del debounce del StorageAdapter.
 * - Se invoca antes de ejecutar Undo/Redo para asegurar que el borrador activo quede confirmado.
 */
export function useRegisterFlush(flush: FlushFn): void {
  const registry = useContext(FlushRegistryContext);
  const flushRef = useRef<FlushFn>(flush);
  flushRef.current = flush;

  useEffect(() => {
    const stableFlush = () => {
      flushRef.current();
    };
    const unregister = registry?.register(stableFlush);
    return () => {
      unregister?.();
      flushRef.current();
    };
  }, [registry]);
}

export const FlushRegistryProvider: React.FC<{
  value: FlushRegistryContextValue;
  children: React.ReactNode;
}> = ({ value, children }) =>
  React.createElement(FlushRegistryContext.Provider, { value }, children);

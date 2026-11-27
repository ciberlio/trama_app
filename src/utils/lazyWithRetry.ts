import React, { type ComponentType, type LazyExoticComponent } from 'react';

export interface LazyWithRetryOptions {
  retries?: number;
  retryDelayMs?: number;
}

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : error && typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message ?? '')
          : '';

  const lower = message.toLowerCase();
  return (
    lower.includes('chunkloaderror') ||
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('loading css chunk') ||
    lower.includes('error loading dynamically imported module')
  );
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function importWithRetry<M>(
  factory: () => Promise<M>,
  options: LazyWithRetryOptions = {}
): Promise<M> {
  const retries = options.retries ?? 1;
  const retryDelayMs = options.retryDelayMs ?? 250;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await factory();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await delay(retryDelayMs);
      }
    }
  }
  throw lastError;
}

export interface RetriableLazy<T extends ComponentType<any>> {
  /** Devuelve la instancia React.lazy asociada al nonce (incrementarlo recrea la carga). */
  getComponent: (retryNonce?: number) => LazyExoticComponent<T>;
  /** Instancia inicial (nonce 0). */
  Component: LazyExoticComponent<T>;
  /** Limpia el caché interno de instancias lazy. */
  reset: () => void;
}

/**
 * Envoltorio sobre React.lazy que permite recrear la promesa de importación en cada reintento
 * (superando el cacheo interno de promesas rechazadas de React.lazy, A3/M11).
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  options?: LazyWithRetryOptions
): RetriableLazy<T> {
  const cache = new Map<number, LazyExoticComponent<T>>();

  const getComponent = (retryNonce = 0): LazyExoticComponent<T> => {
    let comp = cache.get(retryNonce);
    if (!comp) {
      comp = React.lazy(() => importWithRetry(factory, options));
      cache.set(retryNonce, comp);
    }
    return comp;
  };

  const reset = () => {
    cache.clear();
  };

  return {
    getComponent,
    Component: getComponent(0),
    reset,
  };
}

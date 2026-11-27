import { describe, expect, it, vi } from 'vitest';
import { importWithRetry, isChunkLoadError, lazyWithRetry } from '../lazyWithRetry';

describe('lazyWithRetry (A3 / M11)', () => {
  it('detecta errores conocidos de carga de chunks en navegadores', () => {
    expect(
      isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/SpacePage.js'))
    ).toBe(true);
    expect(isChunkLoadError(new Error('ChunkLoadError: Loading chunk 12 failed'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('reintenta una vez ante fallo transitorio y resuelve si el segundo intento tiene éxito', async () => {
    let calls = 0;
    const factory = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('Failed to fetch dynamically imported module');
      }
      return { default: () => null };
    });

    const mod = await importWithRetry(factory, { retries: 1, retryDelayMs: 0 });
    expect(factory).toHaveBeenCalledTimes(2);
    expect(typeof mod.default).toBe('function');
  });

  it('propaga el error si agota todos los reintentos', async () => {
    const factory = vi.fn(async () => {
      throw new Error('Failed to fetch dynamically imported module');
    });

    await expect(importWithRetry(factory, { retries: 1, retryDelayMs: 0 })).rejects.toThrow(
      /dynamically imported module/i
    );
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('crea instancias React.lazy distintas por retryNonce y permite resetear caché', () => {
    const factory = vi.fn(async () => ({ default: () => null }));
    const retriable = lazyWithRetry(factory, { retries: 0 });

    const first = retriable.getComponent(0);
    const sameFirst = retriable.getComponent(0);
    const second = retriable.getComponent(1);

    expect(first).toBe(sameFirst);
    expect(second).not.toBe(first);

    retriable.reset();
    const afterReset = retriable.getComponent(0);
    expect(afterReset).not.toBe(first);
  });
});

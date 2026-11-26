// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorageAdapter, WORKSPACE_STORAGE_KEY } from '../../data/storageAdapter';
import {
  createInitialWorkspaceState,
  loadWorkspaceSafe,
  migrateWorkspace,
  migrateWorkspaceWithReport,
} from '../../data/store';
import {
  assertPlainWorkspaceObject,
  clearCorruptSnapshot,
  CORRUPT_BACKUP_KEY,
  exitQuarantine,
  shouldRunMediaGc,
} from '../emergencyBackup';
import {
  attachGlobalErrorListeners,
  createGlobalErrorGuard,
  DEFAULT_GLOBAL_ERROR_COOLDOWN_MS,
  shouldIgnoreGlobalError,
} from '../globalErrorGuard';

describe('storeResilience — C1 / C2 / A6 / A7 / M3 / M8 / N1–N4', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('C1: JSON truncado entra en modo corrupción, guarda copia en clave fija y no toca la clave original', () => {
    const truncated = '{"schemaVersion":1,"weaves":[{"id":"wv-1","title":"Demo"';
    localStorage.setItem(WORKSPACE_STORAGE_KEY, truncated);

    const res = loadWorkspaceSafe();
    expect(res.corruptedRaw).toBe(truncated);
    expect(res.quarantinedKey).toBe(CORRUPT_BACKUP_KEY);
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe(truncated);
    expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBe(truncated);
    expect(res.state.weaves.length).toBeGreaterThan(0);
  });

  it('C1: raw como string o array se detecta como corrupto y entra en cuarentena', () => {
    for (const badRaw of ['"solo un string"', '[1, 2, 3]', '12345', 'null']) {
      localStorage.clear();
      localStorage.setItem(WORKSPACE_STORAGE_KEY, badRaw);

      const res = loadWorkspaceSafe();
      expect(res.corruptedRaw).toBe(badRaw);
      expect(res.quarantinedKey).toBe(CORRUPT_BACKUP_KEY);
      expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBe(badRaw);
    }
  });

  it('N1 / StrictMode idempotencia: llamar loadWorkspaceSafe() dos veces deja una sola copia en trama_workspace_v1_corrupt', () => {
    const broken = '{"schemaVersion":1,"weaves":[';
    localStorage.setItem(WORKSPACE_STORAGE_KEY, broken);

    const first = loadWorkspaceSafe();
    const second = loadWorkspaceSafe();

    expect(first.corruptedRaw).toBe(broken);
    expect(second.corruptedRaw).toBe(broken);
    expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBe(broken);

    const corruptKeys = Object.keys(localStorage).filter((k) =>
      k.startsWith(CORRUPT_BACKUP_KEY)
    );
    expect(corruptKeys).toEqual([CORRUPT_BACKUP_KEY]);
  });

  it('M8: weaves con elementos inválidos (null, primitivo, sin id) los descarta, conserva los válidos y guarda copia de seguridad', () => {
    const valid = createInitialWorkspaceState();
    const mixed = {
      ...valid,
      weaves: [valid.weaves[0], null, 'roto', { title: 'sin id' }, 42],
    };
    const raw = JSON.stringify(mixed);
    localStorage.setItem(WORKSPACE_STORAGE_KEY, raw);

    const report = migrateWorkspaceWithReport(mixed);
    expect(report.droppedWeavesCount).toBe(4);
    expect(report.state.weaves).toHaveLength(1);
    expect(report.state.weaves[0].id).toBe(valid.weaves[0].id);

    const safe = loadWorkspaceSafe();
    expect(safe.corruptedRaw).toBeNull();
    expect(safe.droppedWeavesCount).toBe(4);
    expect(safe.quarantinedKey).toBe(CORRUPT_BACKUP_KEY);
    expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBe(raw);
  });

  it('C2 / N1: shouldRunMediaGc devuelve false si corrupted o paused es true', () => {
    expect(shouldRunMediaGc({ corrupted: true, paused: false })).toBe(false);
    expect(shouldRunMediaGc({ corrupted: false, paused: true })).toBe(false);
    expect(shouldRunMediaGc({ corrupted: true, paused: true })).toBe(false);
    expect(shouldRunMediaGc({ corrupted: false, paused: false })).toBe(true);
  });

  it('A6 / N1 / N3: exitQuarantine con adapter real reanuda escrituras, persiste migrated inmediatamente y limpia la copia de cuarentena', () => {
    const broken = '{"schemaVersion":1,"weaves":[broken';
    localStorage.setItem(WORKSPACE_STORAGE_KEY, broken);
    loadWorkspaceSafe();
    expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBe(broken);

    const adapter = createStorageAdapter({ storageKey: WORKSPACE_STORAGE_KEY });
    adapter.pauseWrites();
    expect(adapter.isPaused()).toBe(true);

    // Mientras está en pausa, cualquier guardado se ignora y no pisa lo original
    adapter.saveDebounced(() => '{"shouldNotWrite":true}');
    expect(adapter.flush()).toBe(false);
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe(broken);

    // Orden estricto N3: validar -> migrar -> exitQuarantine serializando `migrated`
    const importedRaw = {
      ...createInitialWorkspaceState(),
      quickDraft: 'Respaldo restaurado con éxito',
    };
    const validated = assertPlainWorkspaceObject(importedRaw);
    const migrated = migrateWorkspace(validated);

    const flushed = exitQuarantine({
      adapter,
      serialize: () => JSON.stringify(migrated),
      clearCorrupt: clearCorruptSnapshot,
    });

    expect(flushed).toBe(true);
    expect(adapter.isPaused()).toBe(false);
    // Inmediatamente después del paso 3 (antes de cualquier re-render), localStorage ya tiene `migrated`
    const persisted = JSON.parse(localStorage.getItem(WORKSPACE_STORAGE_KEY) || '{}');
    expect(persisted.quickDraft).toBe('Respaldo restaurado con éxito');
    // Y la copia de cuarentena se eliminó
    expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBeNull();
  });

  it('M3 / M9: assertPlainWorkspaceObject rechaza valores no-objeto con error en español', () => {
    for (const invalid of [null, undefined, 'texto', 123, true, []]) {
      expect(() => assertPlainWorkspaceObject(invalid)).toThrow(/estructura válida/i);
    }
    const ok = { schemaVersion: 1 };
    expect(assertPlainWorkspaceObject(ok)).toBe(ok);
  });

  it('M5 / N4: globalErrorGuard filtra ruido conocido, permite errores desde consola y deduplica 4 s con timers falsos', () => {
    expect(
      shouldIgnoreGlobalError({ message: 'ResizeObserver loop completed with undelivered notifications.' })
    ).toBe(true);
    expect(shouldIgnoreGlobalError({ message: 'The operation was aborted.', name: 'AbortError' })).toBe(true);
    expect(shouldIgnoreGlobalError({ message: 'AbortError: signal aborted' })).toBe(true);
    expect(shouldIgnoreGlobalError({ message: 'Script error.' })).toBe(true);
    expect(
      shouldIgnoreGlobalError({
        message: 'Extension failure',
        filename: 'chrome-extension://abcdef/content.js',
      })
    ).toBe(true);
    expect(
      shouldIgnoreGlobalError({
        message: 'Firefox addon failure',
        filename: 'moz-extension://1234/script.js',
      })
    ).toBe(true);

    // Error lanzado desde la consola (sin filename de la app) DEBE pasar
    expect(shouldIgnoreGlobalError({ message: 'test', name: 'Error' })).toBe(false);

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T20:00:00Z'));

    const guard = createGlobalErrorGuard(DEFAULT_GLOBAL_ERROR_COOLDOWN_MS);
    expect(guard.shouldNotify({ message: 'test', name: 'Error' })).toBe(true);
    // Repetido dentro de 4 s -> bloqueado
    vi.advanceTimersByTime(3999);
    expect(guard.shouldNotify({ message: 'test', name: 'Error' })).toBe(false);
    // Pasados los 4 s -> vuelve a notificar
    vi.advanceTimersByTime(1);
    expect(guard.shouldNotify({ message: 'test', name: 'Error' })).toBe(true);
  });

  it('M5 / N4: attachGlobalErrorListeners notifica un unhandledrejection desde consola sin exigir filename', () => {
    vi.useFakeTimers();
    const notified: string[] = [];
    const detach = attachGlobalErrorListeners((cand) => notified.push(cand.message));

    const fakeEvent = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(fakeEvent, 'reason', { value: new Error('test') });
    window.dispatchEvent(fakeEvent);

    expect(notified).toEqual(['test']);
    detach();
  });
});

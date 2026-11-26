// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_STORAGE_KEY } from '../../data/storageAdapter';
import {
  buildEmergencyBackupFilename,
  clearCorruptSnapshot,
  CORRUPT_BACKUP_KEY,
  downloadRawEmergencyBackup,
  hasCorruptSnapshot,
  quarantineCorruptSnapshot,
  readCorruptSnapshot,
  readRawWorkspaceSnapshot,
} from '../emergencyBackup';

describe('emergencyBackup (M1 / A4 / A7 / N2)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lee null cuando localStorage está vacío y tolera errores de acceso', () => {
    expect(readRawWorkspaceSnapshot()).toBeNull();
    expect(hasCorruptSnapshot()).toBe(false);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(readRawWorkspaceSnapshot()).toBeNull();
    expect(readCorruptSnapshot()).toBeNull();
    expect(hasCorruptSnapshot()).toBe(false);
  });

  it('lee texto crudo incluso si el JSON está truncado o corrupto', () => {
    const truncated = '{"schemaVersion":1,"weaves":[{"id":"wv-1"';
    localStorage.setItem(WORKSPACE_STORAGE_KEY, truncated);
    expect(readRawWorkspaceSnapshot()).toBe(truncated);
  });

  it('guarda cuarentena en clave fija sin duplicar ni reescribir en llamadas repetidas (A7)', () => {
    const broken = '{"weaves": [broken';
    const setSpy = vi.spyOn(Storage.prototype, 'setItem');

    const first = quarantineCorruptSnapshot(broken);
    expect(first.quarantinedKey).toBe(CORRUPT_BACKUP_KEY);
    expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBe(broken);
    expect(setSpy).toHaveBeenCalledTimes(1);

    // Segunda llamada idéntica (simula F5 / StrictMode): no vuelve a escribir
    const second = quarantineCorruptSnapshot(broken);
    expect(second.quarantinedKey).toBe(CORRUPT_BACKUP_KEY);
    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(1);
  });

  it('tolera QuotaExceededError al poner en cuarentena (best-effort sin lanzar)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    });

    const res = quarantineCorruptSnapshot('{"broken":true');
    expect(res.quarantinedKey).toBeNull();
  });

  it('clearCorruptSnapshot elimina la clave y no lanza cuando no existe (N2)', () => {
    expect(() => clearCorruptSnapshot()).not.toThrow();
    expect(hasCorruptSnapshot()).toBe(false);

    quarantineCorruptSnapshot('{broken');
    expect(hasCorruptSnapshot()).toBe(true);

    expect(clearCorruptSnapshot()).toBe(true);
    expect(localStorage.getItem(CORRUPT_BACKUP_KEY)).toBeNull();
    expect(hasCorruptSnapshot()).toBe(false);

    // Volver a llamarlo sin clave no lanza error
    expect(() => clearCorruptSnapshot()).not.toThrow();
  });

  it('genera nombre de archivo con timestamp legible y descarga el crudo sin parsear', () => {
    const fixedDate = new Date(2026, 10, 26, 19, 5, 9);
    expect(buildEmergencyBackupFilename(fixedDate)).toBe(
      'trama-respaldo-emergencia-20261126-190509.json'
    );

    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    const ok = downloadRawEmergencyBackup('{not-valid-json', 'emergencia.json');
    expect(ok).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });
});

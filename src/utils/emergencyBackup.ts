import { WORKSPACE_STORAGE_KEY, type StorageAdapter } from '../data/storageAdapter';

export const CORRUPT_BACKUP_KEY = 'trama_workspace_v1_corrupt';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function buildEmergencyBackupFilename(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = pad2(now.getMonth() + 1);
  const dd = pad2(now.getDate());
  const hh = pad2(now.getHours());
  const min = pad2(now.getMinutes());
  const ss = pad2(now.getSeconds());
  return `trama-respaldo-emergencia-${yyyy}${mm}${dd}-${hh}${min}${ss}.json`;
}

export function readRawWorkspaceSnapshot(
  storageKey: string = WORKSPACE_STORAGE_KEY
): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

export function readCorruptSnapshot(
  corruptKey: string = CORRUPT_BACKUP_KEY
): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(corruptKey);
  } catch {
    return null;
  }
}

export function hasCorruptSnapshot(
  corruptKey: string = CORRUPT_BACKUP_KEY
): boolean {
  return readCorruptSnapshot(corruptKey) !== null;
}

/**
 * Guarda una copia en cuarentena bajo clave fija (best-effort, sin duplicar en F5 ni StrictMode).
 * Si el storage está lleno (QuotaExceededError) o inaccesible, devuelve `{ quarantinedKey: null }` sin lanzar.
 */
export function quarantineCorruptSnapshot(
  raw: string,
  corruptKey: string = CORRUPT_BACKUP_KEY
): { quarantinedKey: string | null } {
  try {
    if (typeof localStorage === 'undefined') return { quarantinedKey: null };
    const existing = localStorage.getItem(corruptKey);
    if (existing === raw) {
      return { quarantinedKey: corruptKey };
    }
    localStorage.setItem(corruptKey, raw);
    return { quarantinedKey: corruptKey };
  } catch {
    return { quarantinedKey: null };
  }
}

/**
 * Elimina la copia de cuarentena si existe. Nunca lanza aunque la clave no esté presente.
 */
export function clearCorruptSnapshot(
  corruptKey: string = CORRUPT_BACKUP_KEY
): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.removeItem(corruptKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Descarga el contenido crudo sin parsear (funciona incluso con JSON truncado o corrupto).
 */
export function downloadRawEmergencyBackup(
  raw: string,
  filename: string = buildEmergencyBackupFilename()
): boolean {
  try {
    if (
      typeof document === 'undefined' ||
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      return false;
    }
    const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Valida que la entrada para reemplazar el workspace sea un objeto plano (M3).
 */
export function assertPlainWorkspaceObject(raw: unknown): Record<string, unknown> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(
      'El archivo importado no tiene una estructura válida de espacio de trabajo TRAMA.'
    );
  }
  return raw as Record<string, unknown>;
}

/**
 * Regla C2 / N1: nunca ejecutar GC de IndexedDB mientras el workspace esté en modo corrupción
 * o con las escrituras pausadas.
 */
export function shouldRunMediaGc(opts: {
  corrupted: boolean;
  paused: boolean;
}): boolean {
  return !opts.corrupted && !opts.paused;
}

/**
 * Regla A6 / N1 / N3: sale del modo cuarentena en orden estricto para garantizar persistencia
 * inmediata antes de cualquier re-render y limpiar la copia de cuarentena.
 */
export function exitQuarantine(opts: {
  adapter: Pick<StorageAdapter, 'resumeWrites' | 'saveDebounced' | 'flush'>;
  serialize: () => string;
  clearCorrupt: () => unknown;
}): boolean {
  opts.adapter.resumeWrites();
  opts.adapter.saveDebounced(opts.serialize);
  const flushed = opts.adapter.flush();
  opts.clearCorrupt();
  return flushed;
}

export const WORKSPACE_STORAGE_KEY = 'trama_workspace_v1';
export const DEFAULT_SAVE_DEBOUNCE_MS = 300;

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

export interface StorageAdapterOptions {
  storageKey?: string;
  debounceMs?: number;
  onQuotaExceeded?: (error: unknown) => void;
  onExternalChange?: () => void;
}

export interface StorageAdapter {
  loadRaw: () => string | null;
  saveDebounced: (serialize: () => string) => void;
  flush: () => boolean;
  pauseWrites: () => void;
  resumeWrites: () => void;
  isPaused: () => boolean;
  registerBeforeFlush: (hook: () => void) => () => void;
  attachWindowListeners: () => () => void;
  dispose: () => void;
}

export function createStorageAdapter(options: StorageAdapterOptions = {}): StorageAdapter {
  const storageKey = options.storageKey ?? WORKSPACE_STORAGE_KEY;
  const debounceMs = options.debounceMs ?? DEFAULT_SAVE_DEBOUNCE_MS;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingSerialize: (() => string) | null = null;
  let paused = false;
  const beforeFlushHooks = new Set<() => void>();

  const hasLocalStorage = () => {
    try {
      return typeof localStorage !== 'undefined';
    } catch {
      return false;
    }
  };

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const writeNow = (serialize: () => string): boolean => {
    if (paused || !hasLocalStorage()) return false;
    try {
      localStorage.setItem(storageKey, serialize());
      return true;
    } catch (err) {
      if (isQuotaExceededError(err)) {
        options.onQuotaExceeded?.(err);
      }
      return false;
    }
  };

  const flush = (): boolean => {
    clearTimer();
    if (paused || !pendingSerialize) return false;
    const fn = pendingSerialize;
    pendingSerialize = null;
    return writeNow(fn);
  };

  const runBeforeFlushAndFlush = () => {
    if (paused) return;
    for (const hook of beforeFlushHooks) {
      try {
        hook();
      } catch {
        // Ignore individual hook errors so flush still proceeds
      }
    }
    flush();
  };

  const saveDebounced = (serialize: () => string) => {
    if (paused) return;
    pendingSerialize = serialize;
    clearTimer();
    timer = setTimeout(() => {
      flush();
    }, debounceMs);
  };

  const pauseWrites = () => {
    paused = true;
    pendingSerialize = null;
    clearTimer();
  };

  const resumeWrites = () => {
    paused = false;
  };

  const isPaused = () => paused;

  const registerBeforeFlush = (hook: () => void) => {
    beforeFlushHooks.add(hook);
    return () => {
      beforeFlushHooks.delete(hook);
    };
  };

  const attachWindowListeners = () => {
    if (typeof window === 'undefined') return () => {};

    const onPageHide = () => {
      runBeforeFlushAndFlush();
    };

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        runBeforeFlushAndFlush();
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) {
        pauseWrites();
        options.onExternalChange?.();
      }
    };

    window.addEventListener('pagehide', onPageHide);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('pagehide', onPageHide);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      window.removeEventListener('storage', onStorage);
    };
  };

  const loadRaw = (): string | null => {
    if (!hasLocalStorage()) return null;
    try {
      return localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  };

  const dispose = () => {
    clearTimer();
    pendingSerialize = null;
    beforeFlushHooks.clear();
  };

  return {
    loadRaw,
    saveDebounced,
    flush,
    pauseWrites,
    resumeWrites,
    isPaused,
    registerBeforeFlush,
    attachWindowListeners,
    dispose,
  };
}

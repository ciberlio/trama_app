export const DEFAULT_GLOBAL_ERROR_COOLDOWN_MS = 4000;

export interface GlobalErrorCandidate {
  message: string;
  name?: string;
  filename?: string;
}

export function extractErrorCandidate(
  input: unknown,
  filename?: string
): GlobalErrorCandidate {
  if (input instanceof Error) {
    return {
      message: input.message || input.name || 'Error desconocido',
      name: input.name,
      filename,
    };
  }
  if (input && typeof input === 'object') {
    const rec = input as { message?: unknown; name?: unknown; filename?: unknown };
    const msg =
      typeof rec.message === 'string' && rec.message.trim()
        ? rec.message
        : typeof rec.name === 'string' && rec.name.trim()
          ? rec.name
          : 'Error desconocido';
    return {
      message: msg,
      name: typeof rec.name === 'string' ? rec.name : undefined,
      filename: filename ?? (typeof rec.filename === 'string' ? rec.filename : undefined),
    };
  }
  if (typeof input === 'string' && input.trim()) {
    return { message: input, filename };
  }
  return { message: 'Error desconocido', filename };
}

/**
 * Regla M5 / N4: filtra únicamente ruido conocido del navegador y extensiones.
 * No exige que el error provenga de un archivo de la app (errores desde consola sí pasan).
 */
export function shouldIgnoreGlobalError(candidate: GlobalErrorCandidate): boolean {
  const filename = (candidate.filename ?? '').trim().toLowerCase();
  if (
    filename.startsWith('chrome-extension://') ||
    filename.startsWith('moz-extension://')
  ) {
    return true;
  }

  const name = (candidate.name ?? '').trim();
  if (name === 'AbortError') {
    return true;
  }

  const message = (candidate.message ?? '').trim();
  if (!message) return false;

  const lower = message.toLowerCase();
  if (lower.includes('resizeobserver loop')) return true;
  if (lower.includes('aborterror')) return true;
  if (message === 'Script error.' || message === 'Script error') return true;

  return false;
}

export interface GlobalErrorGuard {
  shouldNotify: (candidate: GlobalErrorCandidate, now?: number) => boolean;
  reset: () => void;
}

export function createGlobalErrorGuard(
  cooldownMs: number = DEFAULT_GLOBAL_ERROR_COOLDOWN_MS
): GlobalErrorGuard {
  const lastNotifiedByKey = new Map<string, number>();

  const shouldNotify = (
    candidate: GlobalErrorCandidate,
    now: number = Date.now()
  ): boolean => {
    if (shouldIgnoreGlobalError(candidate)) return false;

    const key = `${(candidate.name ?? '').trim()}::${candidate.message.trim().toLowerCase()}`;
    const prev = lastNotifiedByKey.get(key);
    if (prev !== undefined && now - prev < cooldownMs) {
      return false;
    }

    lastNotifiedByKey.set(key, now);
    return true;
  };

  const reset = () => {
    lastNotifiedByKey.clear();
  };

  return { shouldNotify, reset };
}

export function attachGlobalErrorListeners(
  onNotify: (candidate: GlobalErrorCandidate) => void,
  options?: {
    cooldownMs?: number;
    target?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  }
): () => void {
  const target = options?.target ?? (typeof window !== 'undefined' ? window : null);
  if (!target) return () => {};

  const guard = createGlobalErrorGuard(options?.cooldownMs);

  const handleError = (event: Event) => {
    const errEvent = event as ErrorEvent;
    const candidate = extractErrorCandidate(
      errEvent.error ?? errEvent.message,
      errEvent.filename
    );
    if (guard.shouldNotify(candidate)) {
      onNotify(candidate);
    }
  };

  const handleRejection = (event: Event) => {
    const rejEvent = event as PromiseRejectionEvent;
    const candidate = extractErrorCandidate(rejEvent.reason);
    if (guard.shouldNotify(candidate)) {
      onNotify(candidate);
    }
  };

  target.addEventListener('error', handleError);
  target.addEventListener('unhandledrejection', handleRejection);

  return () => {
    target.removeEventListener('error', handleError);
    target.removeEventListener('unhandledrejection', handleRejection);
    guard.reset();
  };
}

/**
 * Valida una URL externa para su uso seguro en atributos `href` (M4 / A5).
 * Permite únicamente los protocolos `http:` y `https:`; rechaza `javascript:`, `data:`,
 * `media://`, rutas relativas o cadenas malformadas.
 */
export function toSafeExternalHref(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

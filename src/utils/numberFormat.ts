/**
 * Utilidades puras de formateo y parseo numérico `es-AR` para el Lienzo y Nudos (`O-A1` / `R2-O1`).
 * - Enteros limpios sin decimales innecesarios (`2400000 -> "2.400.000"`).
 * - Hasta 4 decimales significativos preservados (`0.21 -> "0,21"`, `0.245 -> "0,245"`).
 * - Normaliza `-0` a `0`.
 */

const ES_AR_NUMBER_FORMATTER = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 4,
});

export function formatEsArNumber(value: number | string | null | undefined): string {
  if (value === '' || value === null || value === undefined) return '';
  const num = typeof value === 'number' ? value : parseEsArNumericInput(String(value));
  if (num === null || num === '' || !Number.isFinite(num)) {
    return String(value);
  }
  const normalized = Math.abs(num) < 1e-9 ? 0 : num;
  return ES_AR_NUMBER_FORMATTER.format(normalized);
}

/**
 * Parsea texto numérico en formato hispano (`2.400.000`, `1.250,5`, `0,245`) o estándar (`2400000`, `0.245`).
 * - Devuelve `''` si la cadena está vacía (permite limpiar celdas interactivas).
 * - Devuelve `null` si el texto no es un número válido.
 */
export function parseEsArNumericInput(raw: string): number | '' | null {
  let cleaned = raw.trim();
  if (!cleaned) return '';

  cleaned = cleaned
    .replace(/\$ARS/gi, '')
    .replace(/\bARS\b/gi, '')
    .replace(/\bUSD\b/gi, '')
    .replace(/\bEUR\b/gi, '')
    .replace(/[€$%]/g, '')
    .replace(/\s+/g, '')
    .trim();

  if (!cleaned) return null;

  let sign = '';
  if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('-')) {
    sign = '-';
    cleaned = cleaned.slice(1);
  }
  if (!cleaned) return null;

  if (!/^[\d.,]+$/.test(cleaned)) return null;

  const dotCount = (cleaned.match(/\./g) ?? []).length;
  const commaCount = (cleaned.match(/,/g) ?? []).length;

  let normalized: string;
  if (dotCount > 0 && commaCount > 0) {
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (dotCount > 1) {
    normalized = cleaned.replace(/\./g, '');
  } else if (commaCount > 1) {
    normalized = cleaned.replace(/,/g, '');
  } else if (commaCount === 1) {
    normalized = cleaned.replace(',', '.');
  } else if (dotCount === 1) {
    // Un solo punto con parte entera >= 1 y exactamente 3 dígitos después -> miles (ej. 1.234, 38.200)
    if (/^[1-9]\d{0,2}\.\d{3}$/.test(cleaned)) {
      normalized = cleaned.replace('.', '');
    } else {
      normalized = cleaned;
    }
  } else {
    normalized = cleaned;
  }

  const parsed = Number(`${sign}${normalized}`);
  if (!Number.isFinite(parsed)) return null;
  return Math.abs(parsed) < 1e-9 ? 0 : parsed;
}

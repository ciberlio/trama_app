import type { LienzoObject } from '../types/lienzo';

/**
 * Paleta oficial Desert Dune para gráficos SVG y widgets del Lienzo.
 */
export const DESERT_DUNE_CHART_COLORS = [
  '#ee7c2b', // Terracota principal
  '#2a9d8f', // Turquesa oasis
  '#3b7a9e', // Azul desierto
  '#d9a441', // Ocre arena
  '#c46d5e', // Arcilla cálida
  '#726a95', // Ciruela suave
] as const;

export const DESERT_DUNE_SWATCHES = [
  '#f6d57a',
  '#f2a679',
  '#8ec5c8',
  '#a3c9a8',
  '#c6b1d6',
  '#e6a8b8',
  '#ee7c2b',
  '#3b7a9e',
  '#2a9d8f',
] as const;

/**
 * Tabla determinista para remapear colores heredados del tema oscuro de BoardOS
 * hacia tonos legibles y armónicos de Desert Dune.
 */
const DARK_TO_DESERT_MAP: Record<string, string> = {
  // Fondos oscuros -> superficies cálidas Desert Dune
  '#080b10': '#f2e1c1',
  '#0b0e14': '#fffaf2',
  '#0e131c': '#fffdf8',
  '#0f172a': '#fffaf2',
  '#111620': '#fffaf2',
  '#14161a': '#463f39',
  '#151c28': '#f4e8d0',
  '#1a2232': '#f4e8d0',
  '#1b2434': '#ecdac0',
  '#1e2636': '#e2cfb0',
  '#1e293b': '#f4e8d0',

  // Bordes y grises fríos -> arenas y tierras cálidas
  '#263044': '#e2cfb0',
  '#2c384e': '#d8c09c',
  '#334155': '#cfae82',
  '#475569': '#8a7768',
  '#64748b': '#756357',
  '#94a3b8': '#756357',

  // Textos claros sobre oscuro -> tintas cálidas sobre claro
  '#cbd5e1': '#5c4f44',
  '#eef2f7': '#463f39',
  '#f8fafc': '#463f39',

  // Acentos neón oscuros -> acentos Desert Dune
  '#1a5fbd': '#ee7c2b',
  '#154c99': '#d96b1f',
  '#2563eb': '#3b7a9e',
  '#3b82f6': '#3b7a9e',
  '#60a5fa': '#3b7a9e',
  '#74afff': '#3b7a9e',
  '#93c5fd': '#3b7a9e',
  '#38bdf8': '#3b8ea5',
  '#dbeafe': '#f8efe0',

  // Acentos cálidos / secundarios
  '#ffce47': '#f6d57a',
  '#ff8a65': '#e87a4e',
  '#4ade80': '#2a9d8f',
  '#10b981': '#2a9d8f',
  '#16a34a': '#2a9d8f',
  '#a78bfa': '#726a95',
  '#8b5cf6': '#726a95',
  '#7c3aed': '#2a9d8f',
  '#f472b6': '#c28cae',
};

function normalizeHex(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return null;
}

/**
 * Remapea de forma determinista un color hexadecimal del tema oscuro de BoardOS
 * a su equivalente en la paleta Desert Dune. Si el color no está en la tabla,
 * se devuelve sin modificar.
 */
export function remapDarkColor(hex?: string): string | undefined {
  if (!hex) return hex;
  const norm = normalizeHex(hex);
  if (!norm) return hex;
  return DARK_TO_DESERT_MAP[norm] ?? hex;
}

/**
 * Remapea un color garantizando string no-vacío (con fallback Desert Dune).
 */
export function remapDarkColorOr(hex: string | undefined, fallback: string): string {
  return remapDarkColor(hex) || fallback;
}

/**
 * Remapea los colores conocidos de un LienzoObject (útil para plantillas e importaciones).
 */
export function remapLienzoObjectColors(obj: LienzoObject): LienzoObject {
  return {
    ...obj,
    color: remapDarkColor(obj.color),
    textColor: remapDarkColor(obj.textColor),
    borderColor: remapDarkColor(obj.borderColor),
    ganttTasks: obj.ganttTasks?.map((task) => ({
      ...task,
      color: remapDarkColor(task.color),
    })),
    calendarEvents: obj.calendarEvents?.map((ev) => ({
      ...ev,
      color: remapDarkColor(ev.color),
    })),
  };
}

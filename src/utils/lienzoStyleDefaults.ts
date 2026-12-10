import type { LienzoObject } from '../types/lienzo';
import { remapDarkColor } from './paletteRemap';

export interface ResolvedDefaultBorder {
  color?: string;
  width?: number;
}

export interface WidgetTintColors {
  surfaceBg?: string;
  headBg?: string;
  headBorder?: string;
}

/** Muestras rápidas oficiales Desert Dune para el selector de color de Borde. */
export const DESERT_DUNE_BORDER_SWATCHES = [
  '#ee7c2b', // Naranja TRAMA (Hilo vivo)
  '#2a9d8f', // Turquesa oasis (Nudos / Marco)
  '#3b7a9e', // Azul desierto
  '#cfae82', // Arena cálida (neutro)
  '#d9a441', // Ocre arena
  '#c46d5e', // Arcilla cálida
  '#726a95', // Ciruela suave
  '#463f39', // Tinta tierra
] as const;

const NEUTRAL_SURFACE_HEXES = new Set([
  '#fffaf2',
  '#ffffff',
  '#fffdf8',
  '#f4e8d0',
  '#f9f1e2',
]);

function parseHexRgb(hex: string): [number, number, number] | null {
  const norm = hex.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(norm)) {
    return [
      parseInt(norm.slice(1, 3), 16),
      parseInt(norm.slice(3, 5), 16),
      parseInt(norm.slice(5, 7), 16),
    ];
  }
  if (/^#[0-9a-f]{3}$/.test(norm)) {
    return [
      parseInt(norm[1] + norm[1], 16),
      parseInt(norm[2] + norm[2], 16),
      parseInt(norm[3] + norm[3], 16),
    ];
  }
  return null;
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Mezcla determinista en espacio RGB entre un color acento y una superficie base opaca.
 * Evita transparencias que dejen ver los puntos del lienzo detrás de tablas o gráficos.
 */
export function blendHexWithSurface(
  accentHex: string,
  surfaceHex: string,
  accentRatio: number
): string | undefined {
  const accent = parseHexRgb(accentHex);
  const surface = parseHexRgb(surfaceHex);
  if (!accent || !surface) return undefined;
  const r = Math.max(0, Math.min(1, accentRatio));
  const inv = 1 - r;
  const red = accent[0] * r + surface[0] * inv;
  const green = accent[1] * r + surface[1] * inv;
  const blue = accent[2] * r + surface[2] * inv;
  return `#${toHexByte(red)}${toHexByte(green)}${toHexByte(blue)}`;
}

/**
 * Resuelve el borde semántico por defecto según capa y origen de datos (D1, D2, O5-M1):
 * - Receptores Nudo (`nudo-table`, `nudo-rollup`, `nudo-alerts`): Turquesa `#2a9d8f`, `3 px`
 * - `chart`: Turquesa `#2a9d8f` `3 px` si recibe cables Nudo entrantes (`hasIncomingNudoData`);
 *   Naranja `#ee7c2b` `3 px` si está vinculado a 1 Hilo (`chartBinding.mode !== 'manual'`);
 *   neutro si es manual.
 * - Bloques vivos operativos (`hilo-view`, `hilo-card`): Naranja `#ee7c2b`, `3 px`
 * - `hilo-ref`: Naranja `#ee7c2b`, `2 px` (jerarquía suave)
 * - `frame`: Turquesa `#2a9d8f`, `2 px`
 * - Objetos libres del Lienzo: `{}` (hereda CSS neutro)
 */
export function resolveDefaultObjectBorder(
  obj: Pick<LienzoObject, 'type' | 'chartBinding'>,
  hasIncomingNudoData: boolean
): ResolvedDefaultBorder {
  switch (obj.type) {
    case 'nudo-table':
    case 'nudo-rollup':
    case 'nudo-alerts':
      return { color: '#2a9d8f', width: 3 };
    case 'chart':
      if (hasIncomingNudoData) {
        return { color: '#2a9d8f', width: 3 };
      }
      if (obj.chartBinding && obj.chartBinding.mode !== 'manual') {
        return { color: '#ee7c2b', width: 3 };
      }
      return {};
    case 'hilo-view':
    case 'hilo-card':
      return { color: '#ee7c2b', width: 3 };
    case 'hilo-ref':
      return { color: '#ee7c2b', width: 2 };
    case 'frame':
      return { color: '#2a9d8f', width: 2 };
    default:
      return {};
  }
}

/**
 * Color de relleno base por tipo de objeto para el picker «Colores» (O5-M2).
 */
export function resolveDefaultObjectFillColor(obj: Pick<LienzoObject, 'type'>): string {
  switch (obj.type) {
    case 'sticky':
      return '#f6d57a';
    case 'shape':
      return '#f4e8d0';
    case 'drawing':
      return '#ee7c2b';
    default:
      return '#fffaf2';
  }
}

/**
 * Calcula tintes opacos suaves para tarjetas widget (encabezado 22 %, borde de encabezado 35 %,
 * superficie 6 % sobre `#fffaf2`), ignorando colores neutros base ya persistidos (D6).
 */
export function computeWidgetTintColors(rawColor?: string): WidgetTintColors {
  const mapped = remapDarkColor(rawColor);
  if (!mapped) return {};
  const norm = mapped.trim().toLowerCase();
  if (NEUTRAL_SURFACE_HEXES.has(norm)) return {};
  const headBg = blendHexWithSurface(norm, '#fffaf2', 0.22);
  const headBorder = blendHexWithSurface(norm, '#fffaf2', 0.35);
  const surfaceBg = blendHexWithSurface(norm, '#fffaf2', 0.06);
  if (!headBg || !surfaceBg) return {};
  return { surfaceBg, headBg, headBorder };
}

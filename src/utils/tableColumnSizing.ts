export type TableColumnKind =
  | 'title'
  | 'source'
  | 'status'
  | 'priority'
  | 'due'
  | 'label'
  | 'checkbox'
  | 'number'
  | 'date'
  | 'select'
  | 'multiselect'
  | 'url'
  | 'text';

export interface TableColumnSizeSpec {
  key: string;
  header: string;
  kind: TableColumnKind;
  sampleValues: string[];
  /** True solo para la columna elástica principal (`Tarjeta` / `Título`, O5b-A2). */
  isTitle?: boolean;
}

export interface TableColumnLayoutResult {
  widthsByKey: Record<string, number>;
  titleWidthPx: number;
  totalWidthPx: number;
}

const MAX_SAMPLE_ROWS = 60;

function clamp(val: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(max, val)));
}

/**
 * Calcula el ancho compacto en `px` de una columna de tabla según su tipo y contenido real
 * (encabezado + valores muestreados, calibrado a 10.5–11 px con padding de celda).
 */
export function computeAutoColumnWidthPx(spec: {
  header: string;
  kind: TableColumnKind;
  sampleValues: string[];
}): number {
  const headerChars = spec.header.trim().length;
  let valueChars = 0;
  const limit = Math.min(spec.sampleValues.length, MAX_SAMPLE_ROWS);
  for (let i = 0; i < limit; i += 1) {
    const len = spec.sampleValues[i].trim().length;
    if (len > valueChars) valueChars = len;
  }

  switch (spec.kind) {
    case 'checkbox':
      return clamp(Math.max(headerChars * 6.8 + 16, 48), 52, 92);
    case 'number':
      return clamp(Math.max(headerChars * 6.8 + 16, valueChars * 7.2 + 20), 62, 126);
    case 'select':
      return clamp(Math.max(headerChars * 6.8 + 18, valueChars * 6.8 + 30), 68, 152);
    case 'date':
    case 'due':
      return 112;
    case 'status':
      return 104;
    case 'priority':
      return 84;
    case 'source':
      return 106;
    case 'label':
      return clamp(Math.max(headerChars * 6.8 + 16, valueChars * 6.8 + 20), 76, 132);
    case 'url':
      return clamp(Math.max(headerChars * 6.8 + 16, valueChars * 6.4 + 28), 118, 176);
    case 'multiselect':
      return clamp(Math.max(headerChars * 6.8 + 16, valueChars * 6.6 + 22), 96, 168);
    case 'title':
      return clamp(Math.max(132, headerChars * 6.8 + 18, valueChars * 6.8 + 20), 132, 240);
    case 'text':
    default:
      return clamp(Math.max(headerChars * 6.8 + 16, valueChars * 6.6 + 18), 72, 184);
  }
}

/**
 * Calcula el contrato de anchos fijos + columna elástica única (`O5b-A2`):
 * `totalWidthPx = titleWidthPx + sum(fixedColWidthsPx)`.
 */
export function computeTableColumnLayout(
  columns: TableColumnSizeSpec[]
): TableColumnLayoutResult {
  const widthsByKey: Record<string, number> = {};
  let titleWidthPx = 0;
  let fixedSum = 0;

  for (const col of columns) {
    const w = computeAutoColumnWidthPx(col);
    widthsByKey[col.key] = w;
    if (col.isTitle || col.kind === 'title') {
      titleWidthPx += w;
    } else {
      fixedSum += w;
    }
  }

  return {
    widthsByKey,
    titleWidthPx,
    totalWidthPx: titleWidthPx + fixedSum,
  };
}

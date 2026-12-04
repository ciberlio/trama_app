import type {
  CardLabelDef,
  CardProperty,
  CardPropertyType,
  WeaveCardNode,
  WeaveEdge,
} from '../data/store';
import { newId } from './ids';

export interface PropertyTypeOption {
  type: CardPropertyType;
  label: string;
  badge: string;
  group: 'type' | 'system';
}

export const PROPERTY_TYPE_OPTIONS: PropertyTypeOption[] = [
  { type: 'text', label: 'Texto', badge: 'Aa', group: 'type' },
  { type: 'number', label: 'Número', badge: '#', group: 'type' },
  { type: 'select', label: 'Opciones', badge: '≡', group: 'type' },
  { type: 'multiselect', label: 'Selección múltiple', badge: '☷', group: 'type' },
  { type: 'date', label: 'Fecha', badge: '📅', group: 'type' },
  { type: 'checkbox', label: 'Casilla', badge: '☑', group: 'type' },
  { type: 'user', label: 'Usuario', badge: '👤', group: 'type' },
  { type: 'url', label: 'URL', badge: '🔗', group: 'type' },
  { type: 'relation', label: 'Relación', badge: '⇄', group: 'type' },
  { type: 'created_time', label: 'Fecha de creación', badge: '🕒', group: 'system' },
  { type: 'card_id', label: 'ID de tarjeta', badge: '#', group: 'system' },
  { type: 'media_type', label: 'Tipo de archivo', badge: '🖼', group: 'system' },
  { type: 'sub_cards', label: 'Subtarjetas', badge: '↳', group: 'system' },
  { type: 'connections', label: 'Conexiones', badge: '☍', group: 'system' },
];

export const SYSTEM_PROPERTY_TYPES = new Set<CardPropertyType>([
  'created_time',
  'card_id',
  'media_type',
  'sub_cards',
  'connections',
]);

export interface TablePropertyColDef {
  /** Col id usado en tableColOrder/tableHiddenCols: `prop:${name}` */
  id: string;
  name: string;
  type: CardPropertyType;
  options?: string[];
  isSystem: boolean;
}

export function isSystemPropertyType(type: CardPropertyType): boolean {
  return SYSTEM_PROPERTY_TYPES.has(type);
}

export function createDefaultProperty(
  name: string,
  type: CardPropertyType,
  todayIso: string = new Date().toISOString().slice(0, 10),
  options?: string[]
): CardProperty {
  const trimmed =
    name.trim() || PROPERTY_TYPE_OPTIONS.find((opt) => opt.type === type)?.label || 'Propiedad';

  if (isSystemPropertyType(type)) {
    return {
      id: newId('prop'),
      name: trimmed,
      type,
    };
  }

  const normalizedOptions =
    options && options.length > 0
      ? Array.from(new Set(options.map((o) => o.trim()).filter(Boolean)))
      : [];

  return {
    id: newId('prop'),
    name: trimmed,
    type,
    value:
      type === 'checkbox'
        ? false
        : type === 'multiselect'
          ? []
          : type === 'number'
            ? 0
            : type === 'date'
              ? todayIso
              : '',
    options:
      type === 'select' || type === 'multiselect'
        ? normalizedOptions.length > 0
          ? normalizedOptions
          : ['Opción 1', 'Opción 2', 'Opción 3']
        : undefined,
  };
}

/**
 * Recolecta las columnas de propiedades particulares disponibles para la vista Tabla:
 * 1) Propiedades presentes en tarjetas (`nodes[].properties`)
 * 2) Propiedades predeterminadas configuradas en etiquetas (`labels[].defaultProperties`)
 * 3) Columnas creadas desde el menú Columnas de la Tabla (`extraDefs`)
 */
export function collectTablePropertyColumns(
  nodes: WeaveCardNode[],
  labels: CardLabelDef[],
  extraDefs: TablePropertyColDef[] = []
): TablePropertyColDef[] {
  const byKey = new Map<string, TablePropertyColDef>();

  const register = (name: string, type: CardPropertyType, options?: string[]) => {
    const clean = name.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        id: `prop:${clean}`,
        name: clean,
        type,
        options: options ? Array.from(new Set(options.filter(Boolean))) : undefined,
        isSystem: isSystemPropertyType(type),
      });
      return;
    }
    if (options && options.length > 0) {
      existing.options = Array.from(
        new Set([...(existing.options ?? []), ...options.filter(Boolean)])
      );
    }
  };

  for (const node of nodes) {
    for (const prop of node.properties ?? []) {
      register(prop.name, prop.type, prop.options);
    }
  }

  for (const label of labels) {
    for (const defProp of label.defaultProperties ?? []) {
      register(defProp.name, defProp.type, defProp.options);
    }
  }

  for (const extra of extraDefs) {
    register(extra.name, extra.type, extra.options);
  }

  return Array.from(byKey.values());
}

/**
 * Encuentra una propiedad por nombre (case-insensitive) en una tarjeta.
 */
export function findCardProperty(
  node: WeaveCardNode,
  propName: string
): CardProperty | undefined {
  const target = propName.trim().toLowerCase();
  return (node.properties ?? []).find((p) => p.name.trim().toLowerCase() === target);
}

/**
 * Actualiza o inserta el valor de una propiedad particular en una tarjeta (inmutable).
 */
export function upsertCardPropertyValue(
  node: WeaveCardNode,
  colDef: TablePropertyColDef,
  nextValue: string | number | boolean | string[],
  extraOptions?: string[]
): CardProperty[] {
  const existing = node.properties ?? [];
  const target = colDef.name.trim().toLowerCase();
  const idx = existing.findIndex((p) => p.name.trim().toLowerCase() === target);

  if (idx >= 0) {
    return existing.map((p, i) => {
      if (i !== idx) return p;
      const mergedOptions =
        extraOptions && extraOptions.length > 0
          ? Array.from(new Set([...(p.options ?? colDef.options ?? []), ...extraOptions]))
          : p.options ?? colDef.options;
      return {
        ...p,
        value: nextValue,
        ...(mergedOptions ? { options: mergedOptions } : {}),
      };
    });
  }

  const created: CardProperty = {
    id: newId('prop'),
    name: colDef.name,
    type: colDef.type,
    value: nextValue,
    ...(colDef.options || extraOptions
      ? {
          options: Array.from(
            new Set([...(colDef.options ?? []), ...(extraOptions ?? [])])
          ),
        }
      : {}),
  };

  return [...existing, created];
}

/**
 * Calcula el texto visible de una propiedad de sistema (solo lectura).
 */
export function computeSystemPropertyDisplay(
  node: WeaveCardNode,
  edges: WeaveEdge[],
  type: CardPropertyType
): string {
  switch (type) {
    case 'created_time':
      return node.createdAt
        ? new Date(node.createdAt).toLocaleDateString('es-ES', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : '—';
    case 'card_id':
      return node.id.slice(0, 8);
    case 'media_type': {
      if (node.media?.kind) {
        const map: Record<string, string> = {
          image: 'Imagen',
          video: 'Video',
          pdf: 'PDF',
          model3d: 'Modelo 3D',
          embed: 'Embebido',
        };
        return map[node.media.kind] ?? node.media.kind;
      }
      return node.imageUrl ? 'Imagen' : '—';
    }
    case 'sub_cards': {
      const children = edges.filter(
        (e) => e.source === node.id && (e.kind ?? 'arrow') === 'branch'
      ).length;
      const checks = node.checklist?.length ?? 0;
      if (children > 0) return `${children} subtarjeta${children === 1 ? '' : 's'}`;
      if (checks > 0) {
        const done = node.checklist!.filter((c) => c.done).length;
        return `${done}/${checks} ítems`;
      }
      return '0';
    }
    case 'connections': {
      const count = edges.filter((e) => e.source === node.id || e.target === node.id).length;
      return String(count);
    }
    default:
      return '—';
  }
}

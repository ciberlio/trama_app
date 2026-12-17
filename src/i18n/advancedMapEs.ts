/**
 * Diccionario lazy en español para Crear Mapa Avanzado y Tarjeta Viva Enriquecida (Bloque II / A-4).
 * Importado únicamente por utilidades/componentes lazy del Lienzo para proteger `index-*.js < 500 kB`.
 */
export const ADVANCED_MAP_ES = {
  // Entrada en Mapa vivo
  'amap.convert.btn': 'Mapa avanzado',
  'amap.convert.btnTitle': 'Convertir este Mapa vivo en tarjetas vivas editables y conectadas dentro de un Marco',
  'amap.convert.cmdLabel': 'Convertir en Mapa avanzado',

  // Marco y sincronización
  'amap.frame.badge': 'Mapa avanzado',
  'amap.frame.syncBtn': 'Sincronizar',
  'amap.frame.syncTitle': 'Agregar al Marco las tarjetas y conexiones nuevas del Hilo origen (solo aditivo)',
  'amap.frame.syncCmdLabel': 'Sincronizar Mapa avanzado',

  // Toasts
  'amap.toast.converted': 'Mapa avanzado creado ({cards} tarjetas, {edges} conexiones).',
  'amap.toast.convertedSingle': 'Mapa avanzado creado (1 tarjeta).',
  'amap.toast.synced': 'Mapa avanzado actualizado (+{cards} tarjetas, +{edges} conexiones).',
  'amap.toast.syncedCardsOnly': 'Mapa avanzado actualizado (+{cards} tarjetas).',
  'amap.toast.syncedEdgesOnly': 'Mapa avanzado actualizado (+{edges} conexiones).',
  'amap.toast.upToDate': 'El Mapa avanzado ya está al día.',
  'amap.toast.sourceTrashed': 'El Hilo origen «{title}» está en la Papelera; restauralo para sincronizar.',
  'amap.toast.sourceMissing': 'El Hilo origen ya no existe; no se puede sincronizar.',
  'amap.toast.emptySelection': 'No hay tarjetas para convertir con los filtros actuales.',

  // Modal de confirmación (> 25 tarjetas o Nudos previos)
  'amap.modal.title': 'Convertir en Mapa avanzado',
  'amap.modal.subtitle': 'Se reemplazarán el bloque «Mapa vivo» por un Marco con tarjetas vivas conectadas (reversible con Ctrl+Z).',
  'amap.modal.summary': 'Se crearán {cards} tarjetas vivas y {edges} conexiones desde «{hilo}».',
  'amap.modal.largeWarn': 'Este mapa tiene {cards} tarjetas. Podés filtrar por etiqueta o estado antes de convertir para mantener el Lienzo ágil.',
  'amap.modal.nudosWarn': 'Este bloque tiene {count} Nudo(s) conectado(s). Al reemplazar el bloque, esos Nudos se desconectarán (podés reconectarlos luego a las tarjetas o revertir con Ctrl+Z).',
  'amap.modal.filterLabels': 'Filtrar por etiqueta (opcional)',
  'amap.modal.filterStatuses': 'Filtrar por estado (opcional)',
  'amap.modal.allLabels': 'Todas',
  'amap.modal.noMatches': 'Ninguna tarjeta coincide con estos filtros.',
  'amap.modal.confirm': 'Convertir ({count} tarjetas)',
  'amap.modal.cancel': 'Cancelar',

  // Tarjeta viva enriquecida (LiveHiloCardBody)
  'amap.card.tabSummary': 'Resumen',
  'amap.card.tabProps': 'Propiedades',
  'amap.card.tabPropsCount': 'Propiedades ({count})',
  'amap.card.checklistBadge': '{done}/{total}',
  'amap.card.noNotes': 'Sin notas registradas.',
  'amap.card.notesPlaceholder': 'Escribí notas de la tarjeta…',
  'amap.card.noProps': 'Esta tarjeta no tiene propiedades ni checklist.',
  'amap.card.checklistTitle': 'Checklist',
  'amap.card.addChecklistPlaceholder': 'Agregar ítem…',
  'amap.card.addChecklistBtn': 'Agregar',
  'amap.card.openHilo': 'Abrir Hilo',
  'amap.card.missingCard': 'La tarjeta vinculada fue eliminada.',
  'amap.card.trashedHilo': 'Hilo origen en Papelera.',
  'amap.card.missingHilo': 'Hilo origen eliminado.',
  'amap.card.unassigned': 'Seleccioná una tarjeta desde Propiedades.',
  'amap.card.linkLabel': 'Enlace',
  'amap.card.mediaLinkLabel': 'Adjunto',

  // Panel de propiedades del Marco Mapa Avanzado
  'amap.props.sectionTitle': 'Mapa avanzado',
  'amap.props.sourceHilo': 'Hilo origen',
  'amap.props.currentHilo': 'Este Hilo',
  'amap.props.filtersLabel': 'Filtros aplicados',
  'amap.props.noFilters': 'Sin filtros (todas las tarjetas)',
  'amap.props.syncNow': 'Sincronizar tarjetas nuevas',
  'amap.props.syncHint': 'Agrega debajo solo las tarjetas y conexiones nuevas sin modificar ni borrar lo existente.',
} as const;

export type AdvancedMapTranslationKey = keyof typeof ADVANCED_MAP_ES;

export function tam(
  key: AdvancedMapTranslationKey,
  params?: Record<string, string | number>
): string {
  let text: string = ADVANCED_MAP_ES[key];
  if (!params) return text;
  for (const [k, v] of Object.entries(params)) {
    text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return text;
}

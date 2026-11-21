import type { NodePriority, NodeStatus, ViewLens } from '../data/store';

export const STATUS_LABELS_ES: Record<NodeStatus, string> = {
  Backlog: 'Pendiente',
  'In Progress': 'En progreso',
  Done: 'Completado',
};

export const PRIORITY_LABELS_ES: Record<NodePriority, string> = {
  Low: 'Baja',
  Medium: 'Media',
  High: 'Alta',
};

export const VIEW_LABELS_ES: Record<ViewLens | 'lienzo', string> = {
  mindmap: 'Mapa',
  doc: 'Documento',
  table: 'Tabla',
  kanban: 'Tablero',
  gantt: 'Gantt',
  calendar: 'Calendario',
  gallery: 'Galería',
  deck: 'Deck',
  slide: 'Presentación',
  lienzo: 'Lienzo',
};

export const ES = {
  // Identidad
  'brand.name': 'TRAMA',
  'brand.hub': 'Hub',
  'brand.tagline': 'Espacio visual conectado en dos escalas: Vistas operativas y Lienzo espacial infinito.',
  'brand.footerNote': 'TRAMA · Trabajo visual local-first en Desert Dune.',

  // Navegación principal
  'nav.cover': 'Inicio',
  'nav.pillars': 'Cómo funciona',
  'nav.openHub': 'Abrir Hub de TRAMA',
  'nav.openDemoHilo': 'Abrir Hilo de ejemplo',
  'nav.views': 'Explorar',
  'nav.workspaceHub': 'Hub de TRAMA',
  'nav.sampleHilo': 'Hilo de ejemplo',
  'nav.toggleMenu': 'Abrir menú de navegación',

  // Banners globales (P3 y Cuota)
  'banner.externalChange':
    'TRAMA se modificó en otra pestaña. Las escrituras de esta pestaña se pausaron para evitar sobrescribir datos.',
  'banner.reload': 'Recargar',
  'banner.quotaExceeded':
    'El almacenamiento local está lleno. Exporta un respaldo o elimina Hilos o archivos para liberar espacio.',
  'banner.dismiss': 'Entendido',

  // Portada interactiva (/)
  'landing.eyebrow': '— TRAMA —',
  'landing.headlinePrefix': 'Conecta',
  'landing.headlineSuffix': 'en un solo espacio.',
  'landing.subtitle': 'Vistas operativas sincronizadas + Lienzo espacial infinito. Todo local, rápido y en español.',
  'landing.phrase.0': 'mapas de ideas',
  'landing.phrase.1': 'tableros vivos',
  'landing.phrase.2': 'lienzos infinitos',
  'landing.phrase.3': 'planificación visual',
  'landing.resetCanvas': 'Reiniciar lienzo',
  'landing.pillarsTitle': 'Dos escalas, cero fricción',
  'landing.pillarsSubtitle': 'Cada Hilo une una base de tarjetas sincronizadas con un espacio macro libre para diagramar y visualizar.',
  'landing.pillar.vistas.title': 'Hilos y Vistas sincronizadas',
  'landing.pillar.vistas.desc':
    'Edita tus tarjetas en Mapa, Documento, Tabla, Tablero, Gantt, Calendario o Galería, más Deck y Presentación en Más vistas.',
  'landing.pillar.lienzo.title': 'Lienzo espacial infinito',
  'landing.pillar.lienzo.desc':
    'Agrega notas, formas, 10 gráficos SVG, diagramas, procesos, embebidos y bloques vivos conectados a las tarjetas del Hilo.',
  'landing.pillar.entramado.title': 'Entramado y Carpetas',
  'landing.pillar.entramado.desc':
    'Organiza todos tus Hilos por Carpetas y visualiza sus relaciones globales desde el Entramado en el Hub.',
  'landing.pillar.bolsillo.title': 'Bolsillo y 102 Plantillas',
  'landing.pillar.bolsillo.desc':
    'Guarda tarjetas o bloques en tu Bolsillo para reutilizarlos entre Hilos y arranca proyectos desde 102 plantillas.',
  'landing.ctaTitle': 'Tu espacio local listo para trabajar',
  'landing.ctaSubtitle': 'Todos tus Hilos, Carpetas y archivos permanecen en tu navegador sin registros ni suscripciones.',

  // Hub — Pestañas y barra superior
  'hub.tab.dashboard': 'Panel',
  'hub.tab.hilos': 'Hilos',
  'hub.tab.entramado': 'Entramado',
  'hub.tab.bolsillo': 'Bolsillo ({count})',
  'hub.tab.plantillas': 'Plantillas',
  'hub.tab.papelera': 'Papelera ({count})',
  'hub.searchPlaceholder': 'Buscar Hilos y tarjetas...',
  'hub.newHilo': 'Nuevo Hilo',
  'hub.starredOnly': 'Solo destacados',
  'hub.entramado.title': 'Entramado global de Hilos',
  'hub.entramado.subtitle':
    'Aquí visualizarás tus Carpetas como marcos, arrastrarás Hilos y trazarás conexiones entre proyectos.',
  'hub.entramado.badge': 'Activación completa en Etapa 4',
  'hub.entramado.summary': '{hilos} Hilos activos en {folders} Carpetas.',
  'hub.plantillas.title': 'Catálogo de 102 Plantillas',
  'hub.plantillas.subtitle':
    'Crea un Hilo nuevo convirtiendo bloques en tarjetas vivas o inserta estructuras directamente en un Lienzo.',
  'hub.plantillas.badge': 'Activación completa en Etapa 3c',
  'hub.plantillas.createBlank': 'Crear Hilo en blanco',

  // Espacio de Hilo (SpacePage)
  'space.notFound': 'Hilo no encontrado',
  'space.backToHub': 'Volver al Hub',
  'space.collapseSidebar': 'Contraer barra lateral',
  'space.openSidebar': 'Abrir barra lateral',
  'space.newHilo': 'Nuevo Hilo',
  'space.untitledHilo': 'Hilo sin título',
  'space.searchHilos': 'Buscar Hilos...',
  'space.overview': 'Panel',
  'space.filterStarred': 'Filtrar Hilos destacados',
  'space.openTrash': 'Abrir Papelera en el Hub',
  'space.assets': 'Recursos',
  'space.pocket': 'Bolsillo',
  'space.openPocket': 'Abrir Bolsillo',
  'space.emptyPocket': 'Vacío...',
  'space.dropToCanvas': 'Haz clic para insertar en el Hilo',
  'space.folders': 'Carpetas',
  'space.starred': 'Destacados',
  'space.recent': 'Recientes',
  'space.hiloTitle': 'Título del Hilo',
  'space.switchHilo': 'Cambiar de Hilo',
  'space.unfiled': 'Sin carpeta',
  'space.toggleStar': 'Marcar o quitar destacado',
  'space.options': 'Opciones del Hilo',
  'space.importExport': 'Importar y exportar',
  'space.importFiles': 'Importar archivos...',
  'space.export': 'Exportar',
  'space.savedFromCanvas': 'Guardado desde el Hilo',
  'space.defaultCategory': 'Tarjeta',
  'space.importedLabel': 'Importado {index}',

  // Comunes para Vistas y Widgets (Etapa 1c+)
  'common.moreViews': 'Más vistas',
  'common.cancel': 'Cancelar',
  'common.save': 'Guardar',
  'common.delete': 'Eliminar',
  'common.duplicate': 'Duplicar',
  'common.close': 'Cerrar',
  'common.search': 'Buscar...',
  'common.all': 'Todos',
  'common.none': 'Ninguno',
} as const;

export type TranslationKey = keyof typeof ES;

export function t(
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  let text: string = ES[key];
  if (params) {
    for (const [paramKey, val] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(val));
    }
  }
  return text;
}

export function getStatusLabel(status: NodeStatus): string {
  return STATUS_LABELS_ES[status] ?? status;
}

export function getPriorityLabel(priority: NodePriority): string {
  return PRIORITY_LABELS_ES[priority] ?? priority;
}

export function getViewLabel(view: ViewLens | 'lienzo'): string {
  return VIEW_LABELS_ES[view] ?? view;
}

const rtfEs =
  typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function'
    ? new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
    : null;

export function formatRelativeTimeEs(ts: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Ahora mismo';
  if (mins < 60) return rtfEs ? rtfEs.format(-mins, 'minute') : `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return rtfEs ? rtfEs.format(-hrs, 'hour') : `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return rtfEs ? rtfEs.format(-days, 'day') : `hace ${days} d`;
}

export function formatDateEs(
  date: Date | number,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  try {
    return new Intl.DateTimeFormat('es', options).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

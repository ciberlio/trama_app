/**
 * Diccionario lazy en español para Tarjeta Web Expandible, Google Drive/Workspace y Vista Rápida (Bloque I / A-4).
 * Importado únicamente por los componentes/utilidades lazy para proteger el límite `index-*.js < 500 kB`.
 */
export const WEB_EMBED_ES = {
  // Proveedores
  'web.provider.google-drive-file': 'Google Drive',
  'web.provider.google-drive-folder': 'Carpeta Drive',
  'web.provider.google-docs': 'Google Docs',
  'web.provider.google-sheets': 'Google Sheets',
  'web.provider.google-slides': 'Google Slides',
  'web.provider.google-maps': 'Google Maps',
  'web.provider.figma': 'Figma',
  'web.provider.youtube': 'YouTube',
  'web.provider.vimeo': 'Vimeo',
  'web.provider.miro': 'Miro',
  'web.provider.pdf': 'PDF',
  'web.provider.web': 'Web',

  // Controles de tarjeta webpage
  'web.card.expand': 'Expandir',
  'web.card.collapse': 'Plegar',
  'web.card.focus': 'Modo Foco',
  'web.card.focusTitle': 'Abrir en Modo Foco (Shift + Espacio)',
  'web.card.editUrl': 'Editar URL',
  'web.card.openExternal': 'Abrir en pestaña nueva',
  'web.card.reload': 'Recargar',
  'web.card.copyUrl': 'Copiar URL',
  'web.card.copiedUrl': 'URL copiada',
  'web.card.save': 'Guardar',
  'web.card.cancel': 'Cancelar',
  'web.card.clearUrl': 'Borrar enlace',
  'web.card.urlPlaceholder': 'Pegá un enlace (Google Drive, Docs, Sheets, Maps, Figma, PDF o web)…',
  'web.card.emptyHint': 'Pegá una URL externa para previsualizarla o guardarla como marcador.',
  'web.card.invalidUrl': 'Ingresá una URL http:// o https:// válida.',
  'web.card.bookmarkBadge': 'Solo marcador',
  'web.card.bookmarkHint': 'Modo marcador activo: no carga contenido incrustado.',
  'web.card.collapsedHint': 'Vista plegada (0 RAM). Expandí o abrí Modo Foco para ver.',

  // Escudo interactivo (M-2)
  'web.shield.clickToInteract': 'Clic para interactuar',
  'web.shield.release': 'Soltar',
  'web.shield.releaseHint': 'Clic afuera o «Soltar» para volver al Lienzo',

  // Modos Workspace / Drive
  'web.mode.preview': 'Vista previa',
  'web.mode.edit': 'Edición mínima',
  'web.mode.editHint': 'Requiere sesión de Google con permisos de edición.',
  'web.drive.grid': 'Grilla',
  'web.drive.list': 'Lista',

  // Avisos de seguridad / compatibilidad
  'web.warn.sameOrigin': 'Por seguridad, no se puede incrustar una dirección del mismo origen de TRAMA.',
  'web.warn.likelyBlocked': 'Este sitio suele bloquear la vista incrustada. Podés abrirlo afuera (↗) o usar «Solo marcador».',
  'web.warn.mapsShortLink': 'Los enlaces cortos de Maps pueden bloquear la vista incrustada; abrí afuera (↗) o pegá la URL completa.',
  'web.warn.drivePublicHint': 'Si no carga, verificá los permisos de acceso en Google Drive o abrí afuera (↗).',

  // Modal Foco y Vista rápida
  'web.modal.close': 'Cerrar',
  'web.modal.closeTitle': 'Cerrar (Esc)',
  'web.modal.quickPreviewTitle': 'Vista rápida',
  'web.modal.readOnlyBadge': 'Solo lectura',
  'web.quickPreview.btnTitle': 'Vista rápida',
  'web.quickPreview.btnAria': 'Abrir vista rápida de {title}',

  // Panel de propiedades
  'web.props.sectionTitle': 'Tarjeta Web y Drive',
  'web.props.bookmarkToggle': 'Solo marcador (compacta)',
  'web.props.bookmarkDesc': 'Mantiene la tarjeta fija como enlace compacto sin cargar vista incrustada.',
  'web.props.folderViewLabel': 'Vista de carpeta Drive',
  'web.props.expandBtn': 'Expandir tarjeta',
  'web.props.collapseBtn': 'Plegar tarjeta',
  'web.props.focusBtn': 'Abrir en Modo Foco',
} as const;

export type WebEmbedTranslationKey = keyof typeof WEB_EMBED_ES;

export function tw(
  key: WebEmbedTranslationKey,
  params?: Record<string, string | number>
): string {
  let text: string = WEB_EMBED_ES[key];
  if (!params) return text;
  for (const [k, v] of Object.entries(params)) {
    text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return text;
}

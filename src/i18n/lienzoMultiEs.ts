/**
 * Diccionario lazy exclusivo de multiselección en el Lienzo (Ola 3 — O4-M3).
 * Vive en el chunk lazy del Lienzo (0 bytes en `index-*.js`).
 */
export const LIENZO_MULTI_ES = {
  'multi.title': 'Selección múltiple',
  'multi.count': '{count} objetos',
  'multi.lockedNotice': '{count} bloqueado(s) no se moverán ni editarán',
  'multi.allLockedNotice': 'Todos los objetos seleccionados están bloqueados',
  'multi.section.align': 'Alinear',
  'multi.section.distribute': 'Distribuir',
  'multi.section.color': 'Color en lote',
  'multi.section.actions': 'Acciones en grupo',
  'multi.align.left': 'Izquierda',
  'multi.align.centerH': 'Centro H',
  'multi.align.right': 'Derecha',
  'multi.align.top': 'Arriba',
  'multi.align.centerV': 'Centro V',
  'multi.align.bottom': 'Abajo',
  'multi.dist.horizontal': 'Horizontal',
  'multi.dist.vertical': 'Vertical',
  'multi.dist.hint': 'Requiere al menos 3 objetos desbloqueados',
  'multi.action.lockAll': 'Bloquear todos',
  'multi.action.unlockAll': 'Desbloquear todos',
  'multi.action.duplicate': 'Duplicar grupo',
  'multi.action.duplicateWithConns': 'Incluye {count} conexión(es) interna(s)',
  'multi.action.delete': 'Eliminar selección',
  'multi.action.close': 'Cerrar selección',
  'multi.cmd.align': 'Alinear {count} objetos',
  'multi.cmd.distribute': 'Distribuir {count} objetos',
  'multi.cmd.color': 'Cambiar color de {count} objetos',
  'multi.cmd.lock': 'Bloquear {count} objetos',
  'multi.cmd.unlock': 'Desbloquear {count} objetos',
  'multi.cmd.duplicate': 'Duplicar {count} objetos',
  'multi.cmd.delete': 'Eliminar {count} objetos',
  'multi.toast.selectedAll': '{count} objeto(s) seleccionados',
  'multi.toast.allLocked': 'Los objetos seleccionados están bloqueados',
  'multi.hint.marquee': 'Arrastra para seleccionar · Espacio+arrastrar para desplazar',
} as const;

export type LienzoMultiKey = keyof typeof LIENZO_MULTI_ES;

export function tm(
  key: LienzoMultiKey,
  params?: Record<string, string | number>
): string {
  let text: string = LIENZO_MULTI_ES[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}

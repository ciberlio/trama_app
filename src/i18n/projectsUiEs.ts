/**
 * Diccionario lazy exclusivo de Proyectos y acotamiento de Hilos (Ola 4 — O4-M3).
 * Importado únicamente por chunks lazy (ProjectManageModal, PatronesGallery,
 * EntramadoView, SpacePage, PropertiesPanel) para mantener `index-*.js < 500 kB`.
 */
export const PROJECTS_UI_ES = {
  // Modal gestionar Proyectos
  'proj.modal.createTitle': 'Nuevo proyecto',
  'proj.modal.editTitle': 'Editar proyecto',
  'proj.modal.deleteTitle': 'Eliminar proyecto',
  'proj.modal.nameLabel': 'Nombre del proyecto',
  'proj.modal.namePlaceholder': 'Ej. Obra Casa Norte, Estudio 2026...',
  'proj.modal.descLabel': 'Descripción (opcional)',
  'proj.modal.descPlaceholder': 'Objetivo, cliente o alcance general del proyecto...',
  'proj.modal.colorLabel': 'Color identificatorio',
  'proj.modal.foldersLabel': 'Carpetas incluidas en este proyecto',
  'proj.modal.foldersEmpty': 'Aún no hay carpetas disponibles para asignar.',
  'proj.modal.otherProjTag': 'En {project}',
  'proj.modal.createBtn': 'Crear proyecto',
  'proj.modal.saveBtn': 'Guardar cambios',
  'proj.modal.cancelBtn': 'Cancelar',
  'proj.modal.deleteTrigger': 'Eliminar proyecto...',
  'proj.modal.deleteWarn':
    'El proyecto «{name}» contiene {folders} carpeta(s) y {hilos} Hilo(s) activo(s). Elige qué hacer con su contenido:',
  'proj.modal.deleteEmpty': 'Este proyecto no tiene carpetas ni Hilos asignados.',
  'proj.modal.deleteModeUnassign': 'Dejar Carpetas e Hilos en «Sin proyecto»',
  'proj.modal.deleteModeUnassignHint':
    'Ningún Hilo se borra: todo sigue disponible bajo «Sin proyecto».',
  'proj.modal.deleteModeTrash': 'Enviar sus Hilos a la Papelera',
  'proj.modal.deleteModeTrashHint':
    'Los Hilos pasan a Papelera (restaurables) y las Carpetas quedan desvinculadas.',
  'proj.modal.confirmDelete': 'Confirmar eliminación',

  // Patrones -> Destino en Proyectos
  'proj.pattern.destTitle': 'Destino en Proyectos',
  'proj.pattern.modeNew': 'Crear Proyecto nuevo',
  'proj.pattern.modeExisting': 'Agregar a Proyecto existente',
  'proj.pattern.modeNone': 'Sin proyecto (solo Carpeta)',
  'proj.pattern.newNamePlaceholder': 'Nombre del nuevo proyecto...',
  'proj.pattern.selectExisting': 'Elegir proyecto...',
  'proj.pattern.noProjects': 'Aún no tienes proyectos creados',

  // Acotamiento de Hilos (SpacePage + PropertiesPanel)
  'proj.scope.showOthers': 'Mostrar otros proyectos ({count})',
  'proj.scope.showOthersAll': 'Mostrar otros proyectos y carpetas ({count})',
  'proj.scope.hideOthers': 'Ocultar otros proyectos',
  'proj.scope.toggleLabel': 'Mostrar otros proyectos',
  'proj.scope.thisHilo': 'Este Hilo',
  'proj.scope.sidebarProject': 'Proyecto',
  'proj.scope.sidebarAll': 'Todos',
  'proj.scope.unassigned': 'Sin proyecto',
  'proj.scope.thisProjectGroup': 'Carpetas de este proyecto',
  'proj.scope.otherProjectsGroup': 'Otras carpetas',
  'proj.scope.directGroup': 'Directos · {project}',
  'proj.scope.externalBadge': 'Otro proyecto',

  // Entramado filtrado por Proyecto
  'proj.entramado.allBadge': 'Todos los proyectos',
  'proj.entramado.unassignedBadge': 'Sin proyecto',
  'proj.entramado.directFrame': 'Directos · {project}',
} as const;

export type ProjectsUiKey = keyof typeof PROJECTS_UI_ES;

export function tp(
  key: ProjectsUiKey,
  params?: Record<string, string | number>
): string {
  let text: string = PROJECTS_UI_ES[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}

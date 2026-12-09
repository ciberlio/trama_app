import type { WeaveFolder, WeaveProject, WeaveSpace } from '../data/store';

export const PROJECT_FILTER_ALL = 'all' as const;
export const PROJECT_FILTER_UNASSIGNED = '__unassigned__' as const;
export const UNFILED_FRAME_PREFIX = '__unfiled__';

export type HubProjectFilter =
  | typeof PROJECT_FILTER_ALL
  | typeof PROJECT_FILTER_UNASSIGNED
  | string;

/**
 * Clave de marco en Entramado para Hilos sin carpeta (O4-C1.3 / R2-O4-1):
 * - `'__unfiled__'` para Hilos sueltos sin Proyecto (100% retrocompatible v1)
 * - `'__unfiled__:<projectId>'` para Hilos directos de cada Proyecto
 */
export function getUnfiledFrameKey(projectId: string | null | undefined): string {
  return projectId ? `${UNFILED_FRAME_PREFIX}:${projectId}` : UNFILED_FRAME_PREFIX;
}

export function extractProjectIdFromUnfiledFrameKey(frameKey: string): string | null {
  if (!frameKey.startsWith(`${UNFILED_FRAME_PREFIX}:`)) return null;
  const pid = frameKey.slice(UNFILED_FRAME_PREFIX.length + 1).trim();
  return pid || null;
}

/**
 * Regla única de herencia de pertenencia (D4.2):
 * - Si el Hilo pertenece a una Carpeta válida, hereda `folder.projectId ?? null`.
 * - Si está sin Carpeta, usa su propio `hilo.projectId ?? null`.
 */
export function resolveHiloProjectId(
  hilo: Pick<WeaveSpace, 'folderId' | 'projectId'>,
  folders: WeaveFolder[] | Map<string, WeaveFolder>
): string | null {
  if (hilo.folderId) {
    const folder =
      folders instanceof Map
        ? folders.get(hilo.folderId)
        : folders.find((f) => f.id === hilo.folderId);
    if (folder) {
      return folder.projectId ?? null;
    }
  }
  return hilo.projectId ?? null;
}

export function matchesProjectFilter(
  projectId: string | null | undefined,
  filter: HubProjectFilter
): boolean {
  if (filter === PROJECT_FILTER_ALL) return true;
  if (filter === PROJECT_FILTER_UNASSIGNED) return !projectId;
  return projectId === filter;
}

export interface ScopedWeaveGroup {
  key: string;
  label: string;
  color?: string;
  weaves: WeaveSpace[];
}

export type WeaveScopeKind = 'project' | 'folder-only' | 'unassigned';

export interface PartitionedWeavesScope {
  scopeKind: WeaveScopeKind;
  currentProject: WeaveProject | null;
  currentFolder: WeaveFolder | null;
  /** Grupos dentro del ámbito primario del Hilo actual (siempre visibles por defecto). */
  primaryGroups: ScopedWeaveGroup[];
  /** Grupos fuera del ámbito primario (visibles con toggle «Mostrar otros proyectos»). */
  otherGroups: ScopedWeaveGroup[];
  primaryCount: number;
  otherCount: number;
}

export interface PartitionWeavesOptions {
  includeCurrent?: boolean;
}

/**
 * Particiona los Hilos activos según el ámbito del Hilo actual (D4.7, D4.8, O4-M4.1):
 * 1. Carpeta C dentro de Proyecto P -> Misma carpeta C + demás Carpetas/directos de P.
 * 2. Carpeta C sin Proyecto -> Exclusivamente Carpeta C (toggle muestra resto).
 * 3. Hilo directo en Proyecto P -> Directos de P + Carpetas de P.
 * 4. Hilo suelto (Sin carpeta y Sin proyecto) -> Demás Hilos «Sin proyecto».
 */
export function partitionWeavesByScope(
  currentHilo: WeaveSpace,
  allWeaves: WeaveSpace[],
  folders: WeaveFolder[],
  projects: WeaveProject[],
  options: PartitionWeavesOptions = {}
): PartitionedWeavesScope {
  const includeCurrent = Boolean(options.includeCurrent);
  const foldersById = new Map(folders.map((f) => [f.id, f]));
  const projectsById = new Map(projects.map((p) => [p.id, p]));

  const currentFolder = currentHilo.folderId ? foldersById.get(currentHilo.folderId) ?? null : null;
  const currentProjectId = resolveHiloProjectId(currentHilo, foldersById);
  const currentProject = currentProjectId ? projectsById.get(currentProjectId) ?? null : null;

  const scopeKind: WeaveScopeKind = currentProject
    ? 'project'
    : currentFolder
      ? 'folder-only'
      : 'unassigned';

  const candidates = allWeaves.filter(
    (w) => !w.trashed && (includeCurrent || w.id !== currentHilo.id)
  );

  const primaryGroups: ScopedWeaveGroup[] = [];
  const otherGroups: ScopedWeaveGroup[] = [];

  const pushGroup = (
    target: ScopedWeaveGroup[],
    key: string,
    label: string,
    weaves: WeaveSpace[],
    color?: string
  ) => {
    if (weaves.length > 0) {
      target.push({ key, label, weaves, ...(color ? { color } : {}) });
    }
  };

  if (scopeKind === 'project' && currentProject) {
    // 1. Misma carpeta primero (si el Hilo actual tiene carpeta)
    if (currentFolder) {
      pushGroup(
        primaryGroups,
        `folder:${currentFolder.id}`,
        `Misma carpeta · ${currentFolder.name}`,
        candidates.filter((w) => w.folderId === currentFolder.id),
        currentFolder.color
      );
    }

    // 2. Otras carpetas del mismo Proyecto
    for (const folder of folders) {
      if (folder.projectId !== currentProject.id) continue;
      if (currentFolder && folder.id === currentFolder.id) continue;
      pushGroup(
        primaryGroups,
        `folder:${folder.id}`,
        folder.name,
        candidates.filter((w) => w.folderId === folder.id),
        folder.color
      );
    }

    // 3. Hilos directos del mismo Proyecto (sin carpeta)
    const directInProject = candidates.filter(
      (w) => (!w.folderId || !foldersById.has(w.folderId)) && w.projectId === currentProject.id
    );
    if (currentFolder) {
      pushGroup(
        primaryGroups,
        `project-direct:${currentProject.id}`,
        `Directos en ${currentProject.name}`,
        directInProject,
        currentProject.color
      );
    } else if (directInProject.length > 0) {
      // Si el Hilo actual es directo del Proyecto, los directos van primero
      primaryGroups.unshift({
        key: `project-direct:${currentProject.id}`,
        label: `Directos en ${currentProject.name}`,
        color: currentProject.color,
        weaves: directInProject,
      });
    }

    // Otros Proyectos + Sin proyecto
    for (const proj of projects) {
      if (proj.id === currentProject.id) continue;
      const inProj = candidates.filter((w) => resolveHiloProjectId(w, foldersById) === proj.id);
      pushGroup(otherGroups, `project:${proj.id}`, proj.name, inProj, proj.color);
    }
    const unassigned = candidates.filter((w) => resolveHiloProjectId(w, foldersById) === null);
    pushGroup(otherGroups, 'unassigned', 'Sin proyecto', unassigned);
  } else if (scopeKind === 'folder-only' && currentFolder) {
    // O4-M4.1: Carpeta sin Proyecto -> ámbito primario = exclusivamente esa Carpeta
    pushGroup(
      primaryGroups,
      `folder:${currentFolder.id}`,
      `Misma carpeta · ${currentFolder.name}`,
      candidates.filter((w) => w.folderId === currentFolder.id),
      currentFolder.color
    );

    // Resto del workspace bajo el toggle
    for (const proj of projects) {
      const inProj = candidates.filter((w) => resolveHiloProjectId(w, foldersById) === proj.id);
      pushGroup(otherGroups, `project:${proj.id}`, proj.name, inProj, proj.color);
    }
    for (const folder of folders) {
      if (folder.projectId || folder.id === currentFolder.id) continue;
      pushGroup(
        otherGroups,
        `folder:${folder.id}`,
        `Carpeta · ${folder.name}`,
        candidates.filter((w) => w.folderId === folder.id),
        folder.color
      );
    }
    const looseUnassigned = candidates.filter(
      (w) => (!w.folderId || !foldersById.has(w.folderId)) && !w.projectId
    );
    pushGroup(otherGroups, 'unassigned-loose', 'Sin carpeta ni proyecto', looseUnassigned);
  } else {
    // D4.8: Hilo suelto (Sin carpeta y Sin proyecto) -> demás Hilos «Sin proyecto»
    const looseUnassigned = candidates.filter(
      (w) => (!w.folderId || !foldersById.has(w.folderId)) && !w.projectId
    );
    pushGroup(primaryGroups, 'unassigned-loose', 'Sin carpeta (Sin proyecto)', looseUnassigned);

    for (const folder of folders) {
      if (folder.projectId) continue;
      pushGroup(
        primaryGroups,
        `folder:${folder.id}`,
        folder.name,
        candidates.filter((w) => w.folderId === folder.id),
        folder.color
      );
    }

    for (const proj of projects) {
      const inProj = candidates.filter((w) => resolveHiloProjectId(w, foldersById) === proj.id);
      pushGroup(otherGroups, `project:${proj.id}`, proj.name, inProj, proj.color);
    }
  }

  return {
    scopeKind,
    currentProject,
    currentFolder,
    primaryGroups,
    otherGroups,
    primaryCount: primaryGroups.reduce((sum, g) => sum + g.weaves.length, 0),
    otherCount: otherGroups.reduce((sum, g) => sum + g.weaves.length, 0),
  };
}

/**
 * Selecciona un Hilo candidato priorizando:
 * 1. Misma Carpeta -> 2. Mismo Proyecto -> 3. Mismo ámbito Sin proyecto -> 4. Resto del workspace.
 */
export function pickFallbackHiloInScope(
  currentHilo: WeaveSpace,
  allWeaves: WeaveSpace[],
  folders: WeaveFolder[],
  predicate: (w: WeaveSpace) => boolean = () => true
): WeaveSpace | null {
  const foldersById = new Map(folders.map((f) => [f.id, f]));
  const currentProjectId = resolveHiloProjectId(currentHilo, foldersById);

  const activeOthers = allWeaves.filter(
    (w) => !w.trashed && w.id !== currentHilo.id && predicate(w)
  );
  if (activeOthers.length === 0) return null;

  if (currentHilo.folderId) {
    const sameFolder = activeOthers.find((w) => w.folderId === currentHilo.folderId);
    if (sameFolder) return sameFolder;
  }

  if (currentProjectId) {
    const sameProject = activeOthers.find(
      (w) => resolveHiloProjectId(w, foldersById) === currentProjectId
    );
    if (sameProject) return sameProject;
  } else {
    const sameUnassigned = activeOthers.find(
      (w) => resolveHiloProjectId(w, foldersById) === null
    );
    if (sameUnassigned) return sameUnassigned;
  }

  return activeOthers[0];
}

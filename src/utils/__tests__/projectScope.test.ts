import { describe, expect, it } from 'vitest';
import {
  createInitialWorkspaceState,
  migrateWorkspace,
  type WeaveFolder,
  type WeaveProject,
  type WeaveSpace,
  type WorkspaceState,
} from '../../data/store';
import {
  applyPatternToWorkspaceOp,
  createProjectOp,
  deleteFolderOp,
  deleteProjectOp,
  duplicateHiloOp,
  moveFolderToProjectOp,
  moveHiloToProjectOp,
  revertPatternApplyOp,
} from '../../data/workspaceOps';
import { createEmptyLienzoState } from '../../types/lienzo';
import type { InstantiatedPatternPayload } from '../../types/patterns';
import { computeDefaultEntramadoPositions, computeEntramadoFreeOrigin } from '../entramadoLayout';
import {
  getUnfiledFrameKey,
  matchesProjectFilter,
  partitionWeavesByScope,
  pickFallbackHiloInScope,
  PROJECT_FILTER_ALL,
  PROJECT_FILTER_UNASSIGNED,
  resolveHiloProjectId,
} from '../projectScope';

function makeWeave(partial: Partial<WeaveSpace> & { id: string; title: string }): WeaveSpace {
  return {
    description: '',
    folderId: null,
    starred: false,
    trashed: false,
    updatedAt: 1000,
    lastView: 'mindmap',
    lastMode: 'vistas',
    nodes: [],
    edges: [],
    strokes: [],
    lienzo: createEmptyLienzoState(),
    ...partial,
  };
}

describe('projectScope & Proyectos ops (Ola 4)', () => {
  const projA: WeaveProject = {
    id: 'prj-a',
    name: 'Obra Casa Norte',
    color: '#ee7c2b',
    createdAt: 1,
    updatedAt: 1,
  };
  const projB: WeaveProject = {
    id: 'prj-b',
    name: 'Estudio Interno',
    color: '#2a9d8f',
    createdAt: 2,
    updatedAt: 2,
  };
  const fldA1: WeaveFolder = { id: 'fld-a1', name: 'Obra', color: '#ee7c2b', projectId: 'prj-a' };
  const fldA2: WeaveFolder = { id: 'fld-a2', name: 'Legales', color: '#3b7a9e', projectId: 'prj-a' };
  const fldB1: WeaveFolder = { id: 'fld-b1', name: 'Admin', color: '#2a9d8f', projectId: 'prj-b' };
  const fldLoose: WeaveFolder = { id: 'fld-loose', name: 'Ideas Sueltas', color: '#8f7868' };

  const wA1 = makeWeave({ id: 'w-a1', title: 'Presupuesto', folderId: 'fld-a1' });
  const wA1b = makeWeave({ id: 'w-a1b', title: 'Cronograma', folderId: 'fld-a1' });
  const wA2 = makeWeave({ id: 'w-a2', title: 'Permisos', folderId: 'fld-a2' });
  const wADirect = makeWeave({ id: 'w-a-dir', title: 'Panel General A', folderId: null, projectId: 'prj-a' });
  const wB1 = makeWeave({ id: 'w-b1', title: 'Gastos B', folderId: 'fld-b1' });
  const wLooseFld = makeWeave({ id: 'w-lf', title: 'Boceto', folderId: 'fld-loose' });
  const wLooseFld2 = makeWeave({ id: 'w-lf2', title: 'Boceto 2', folderId: 'fld-loose' });
  const wFree1 = makeWeave({ id: 'w-free1', title: 'Nota suelta 1', folderId: null });
  const wFree2 = makeWeave({ id: 'w-free2', title: 'Nota suelta 2', folderId: null });

  const allFolders = [fldA1, fldA2, fldB1, fldLoose];
  const allProjects = [projA, projB];
  const allWeaves = [wA1, wA1b, wA2, wADirect, wB1, wLooseFld, wLooseFld2, wFree1, wFree2];

  it('D4.2: resolveHiloProjectId hereda desde Carpeta y usa projectId directo solo cuando folderId es null', () => {
    expect(resolveHiloProjectId(wA1, allFolders)).toBe('prj-a');
    expect(resolveHiloProjectId(wADirect, allFolders)).toBe('prj-a');
    expect(resolveHiloProjectId(wLooseFld, allFolders)).toBeNull();
    expect(resolveHiloProjectId(wFree1, allFolders)).toBeNull();

    expect(matchesProjectFilter('prj-a', PROJECT_FILTER_ALL)).toBe(true);
    expect(matchesProjectFilter('prj-a', 'prj-a')).toBe(true);
    expect(matchesProjectFilter('prj-a', 'prj-b')).toBe(false);
    expect(matchesProjectFilter(null, PROJECT_FILTER_UNASSIGNED)).toBe(true);
    expect(matchesProjectFilter('prj-a', PROJECT_FILTER_UNASSIGNED)).toBe(false);
  });

  it('O4-M4.1 + D4.7/D4.8: partitionWeavesByScope resuelve correctamente los 4 casos de ámbito', () => {
    // Caso 1: Carpeta dentro de Proyecto P -> misma carpeta + demás carpetas/directos de P
    const s1 = partitionWeavesByScope(wA1, allWeaves, allFolders, allProjects);
    expect(s1.scopeKind).toBe('project');
    expect(s1.primaryGroups.flatMap((g) => g.weaves.map((w) => w.id))).toEqual([
      'w-a1b',
      'w-a2',
      'w-a-dir',
    ]);
    expect(s1.otherGroups.flatMap((g) => g.weaves.map((w) => w.id))).toContain('w-b1');
    expect(s1.otherGroups.flatMap((g) => g.weaves.map((w) => w.id))).toContain('w-free1');

    // Caso 2 (O4-M4.1): Carpeta sin Proyecto -> ámbito primario EXCLUSIVAMENTE esa Carpeta
    const s2 = partitionWeavesByScope(wLooseFld, allWeaves, allFolders, allProjects);
    expect(s2.scopeKind).toBe('folder-only');
    expect(s2.primaryGroups.flatMap((g) => g.weaves.map((w) => w.id))).toEqual(['w-lf2']);
    expect(s2.otherGroups.flatMap((g) => g.weaves.map((w) => w.id))).toContain('w-free1');

    // Caso 3: Hilo directo en Proyecto P -> directos de P + carpetas de P
    const s3 = partitionWeavesByScope(wADirect, allWeaves, allFolders, allProjects);
    expect(s3.scopeKind).toBe('project');
    expect(s3.primaryGroups.flatMap((g) => g.weaves.map((w) => w.id))).toEqual([
      'w-a1',
      'w-a1b',
      'w-a2',
    ]);

    // Caso 4 (D4.8): Hilo suelto -> demás Hilos Sin proyecto
    const s4 = partitionWeavesByScope(wFree1, allWeaves, allFolders, allProjects);
    expect(s4.scopeKind).toBe('unassigned');
    expect(s4.primaryGroups.flatMap((g) => g.weaves.map((w) => w.id))).toEqual([
      'w-free2',
      'w-lf',
      'w-lf2',
    ]);
    expect(s4.otherGroups.flatMap((g) => g.weaves.map((w) => w.id))).toContain('w-a1');
  });

  it('O4-A1.1 + D4.2: deleteFolderOp preserva projectId en los Hilos huérfanos y duplicateHiloOp conserva projectId directo', () => {
    const base: WorkspaceState = {
      ...createInitialWorkspaceState(),
      projects: [projA],
      folders: [fldA1],
      weaves: [wA1, wADirect],
    };

    const afterDelFolder = deleteFolderOp(base, 'fld-a1');
    const orphan = afterDelFolder.weaves.find((w) => w.id === 'w-a1');
    expect(orphan?.folderId).toBeNull();
    expect(orphan?.projectId).toBe('prj-a');

    const dup = duplicateHiloOp(base, 'w-a-dir');
    expect(dup.duplicated?.projectId).toBe('prj-a');
    expect(dup.duplicated?.folderId).toBeNull();
  });

  it('D4.2 + O4-C1: deleteProjectOp soporta modo unassign y modo trash-hilos limpiando viewports y marco __unfiled__:prj', () => {
    const unfiledKey = getUnfiledFrameKey('prj-a');
    const base: WorkspaceState = {
      ...createInitialWorkspaceState(),
      projects: [projA, projB],
      folders: [fldA1, fldB1],
      weaves: [wA1, wADirect, wB1],
      entramado: {
        ...createInitialWorkspaceState().entramado,
        projectViewports: {
          'prj-a': { x: 120, y: 80, zoom: 0.9 },
          'prj-b': { x: 40, y: 50, zoom: 1.1 },
        },
        folderFrames: {
          [unfiledKey]: { x: 10, y: 10, width: 300, height: 200 },
        },
        comments: [
          {
            id: 'c1',
            x: 20,
            y: 20,
            text: 'Nota marco directo',
            createdAt: 1,
            anchor: { kind: 'folder', targetId: unfiledKey },
          },
        ],
      },
    };

    // Modo unassign: no borra Hilos ni Carpetas, pasan a Sin proyecto
    const unassigned = deleteProjectOp(base, 'prj-a', 'unassign');
    expect(unassigned.projects?.map((p) => p.id)).toEqual(['prj-b']);
    expect(unassigned.folders.find((f) => f.id === 'fld-a1')?.projectId).toBeNull();
    expect(unassigned.weaves.find((w) => w.id === 'w-a1')?.trashed).toBe(false);
    expect(unassigned.weaves.find((w) => w.id === 'w-a-dir')?.projectId).toBeUndefined();
    expect(unassigned.entramado.projectViewports?.['prj-a']).toBeUndefined();
    expect(unassigned.entramado.projectViewports?.['prj-b']).toBeDefined();
    expect(unassigned.entramado.folderFrames?.[unfiledKey]).toBeUndefined();
    expect(unassigned.entramado.comments).toHaveLength(0);

    // Modo trash-hilos: manda a papelera los Hilos del proyecto y desvincula su carpeta
    const trashed = deleteProjectOp(base, 'prj-a', 'trash-hilos');
    expect(trashed.weaves.find((w) => w.id === 'w-a1')?.trashed).toBe(true);
    expect(trashed.weaves.find((w) => w.id === 'w-a-dir')?.trashed).toBe(true);
    expect(trashed.weaves.find((w) => w.id === 'w-b1')?.trashed).toBe(false);
    expect(trashed.folders.find((f) => f.id === 'fld-a1')?.projectId).toBeNull();
  });

  it('D4.6: applyPatternToWorkspaceOp crea Proyecto atómicamente y revertPatternApplyOp revierte Proyecto + Carpeta + Hilos', () => {
    const base = createProjectOp(createInitialWorkspaceState(), projB);
    const newProj: WeaveProject = {
      id: 'prj-pat',
      name: 'Proyecto desde Patrón',
      color: '#ee7c2b',
      createdAt: 10,
      updatedAt: 10,
    };
    const payload: InstantiatedPatternPayload = {
      patternTitle: 'Obra Residencial',
      createProject: newProj,
      folder: { id: 'fld-pat', name: 'Obra', color: '#ee7c2b' },
      weaves: [makeWeave({ id: 'w-pat-1', title: 'Panel Ejecutivo' })],
      executiveHiloId: 'w-pat-1',
      entramadoPositions: { 'w-pat-1': { x: 500, y: 90 } },
      entramadoConnections: [],
      entramadoPortals: [],
    };

    const { state: applied, receipt } = applyPatternToWorkspaceOp(base, payload, 2000);
    expect(receipt.createdProjectId).toBe('prj-pat');
    expect(applied.projects?.some((p) => p.id === 'prj-pat')).toBe(true);
    expect(applied.folders.find((f) => f.id === 'fld-pat')?.projectId).toBe('prj-pat');

    const reverted = revertPatternApplyOp(applied, receipt);
    expect(reverted.projects?.map((p) => p.id)).toEqual(['prj-b']);
    expect(reverted.folders.some((f) => f.id === 'fld-pat')).toBe(false);
    expect(reverted.weaves.some((w) => w.id === 'w-pat-1')).toBe(false);
  });

  it('R2-O4-1 + O4-C1.3: separa Hilos sin carpeta de distintos Proyectos en computeDefaultEntramadoPositions y computeEntramadoFreeOrigin', () => {
    const wDirB = makeWeave({ id: 'w-b-dir', title: 'Directo B', folderId: null, projectId: 'prj-b' });
    const positions = computeDefaultEntramadoPositions([wADirect, wDirB, wFree1], []);
    // Cada grupo sin carpeta se separa al menos 110 px horizontalmente entre sus bordes
    expect(positions['w-b-dir'].x - (positions['w-a-dir'].x + 264)).toBeGreaterThanOrEqual(110);
    expect(positions['w-free1'].x - (positions['w-b-dir'].x + 264)).toBeGreaterThanOrEqual(110);

    const freeOrigin = computeEntramadoFreeOrigin(
      [wADirect],
      [],
      {
        ...createInitialWorkspaceState().entramado,
        folderFrames: {
          [getUnfiledFrameKey('prj-a')]: { x: 80, y: 40, width: 1200, height: 400 },
        },
      },
      160,
      [projA]
    );
    expect(freeOrigin.x).toBeGreaterThan(1280);
  });

  it('migrateWorkspace sanitiza projectId huérfanos, mantiene schemaVersion = 1 y pickFallbackHiloInScope respeta prioridad', () => {
    const raw = {
      ...createInitialWorkspaceState(),
      projects: [projA],
      folders: [fldA1, { id: 'fld-bad', name: 'Bad', color: '#000', projectId: 'prj-inexistente' }],
      weaves: [
        { ...wA1, projectId: 'prj-inexistente' }, // redundante por tener carpeta válida
        { ...wFree1, projectId: 'prj-inexistente' },
      ],
    };
    const migrated = migrateWorkspace(raw);
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.folders.find((f) => f.id === 'fld-bad')?.projectId).toBeNull();
    expect(migrated.weaves.find((w) => w.id === 'w-a1')?.projectId).toBeUndefined();
    expect(migrated.weaves.find((w) => w.id === 'w-free1')?.projectId).toBeUndefined();

    // moveFolderToProjectOp + moveHiloToProjectOp
    const movedFld = moveFolderToProjectOp(migrated, 'fld-bad', 'prj-a');
    expect(movedFld.folders.find((f) => f.id === 'fld-bad')?.projectId).toBe('prj-a');
    const movedHilo = moveHiloToProjectOp(movedFld, 'w-free1', 'prj-a');
    expect(movedHilo.weaves.find((w) => w.id === 'w-free1')?.projectId).toBe('prj-a');

    // pickFallbackHiloInScope prioriza misma carpeta -> mismo proyecto
    const picked = pickFallbackHiloInScope(wA1, allWeaves, allFolders);
    expect(picked?.id).toBe('w-a1b');
  });
});

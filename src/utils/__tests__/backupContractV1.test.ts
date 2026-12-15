import { describe, expect, it } from 'vitest';
import type { WorkspaceState } from '../../data/store';
import { detectJsonImportKind, rehydrateTramaBackup } from '../exporters';
import { parseHiloImportFile, shiftImportedComments } from '../hiloImporters';
import backupFixture from './__fixtures__/backup-v1.0.0.json';
import backupV11Fixture from './__fixtures__/backup-v1.1.0.json';
import hiloFixture from './__fixtures__/hilo-completo-v1.0.0.json';

describe('backupContractV1 — Fixture congelado v1.0.0 (M4 / M13)', () => {
  it('detecta, importa y migra el respaldo congelado v1.0.0 preservando conteos y referencias estructurales', async () => {
    const parsed: unknown = JSON.parse(JSON.stringify(backupFixture));

    // Mismo camino de parseo puro que BackupImportModal
    expect(detectJsonImportKind(parsed)).toBe('trama');

    const restored = await rehydrateTramaBackup(parsed);
    const expected = (parsed as { workspace: WorkspaceState }).workspace;

    // Verificar esquema y conteos estructurales (independiente de IDs remapeados)
    expect(restored.schemaVersion).toBe(1);
    expect(restored.folders).toHaveLength(expected.folders.length);
    expect(restored.weaves).toHaveLength(expected.weaves.length);
    expect(restored.pocket).toHaveLength(expected.pocket.length);
    expect(restored.tasks).toHaveLength(expected.tasks.length);
    expect(restored.habits).toHaveLength(expected.habits.length);
    expect(restored.cardLabels.length).toBeGreaterThan(0);

    // Integridad referencial interna del Hilo principal
    const primary = restored.weaves[0];
    const expectedPrimary = expected.weaves[0];
    expect(primary.nodes).toHaveLength(expectedPrimary.nodes.length);
    expect(primary.edges).toHaveLength(expectedPrimary.edges.length);
    expect(primary.comments ?? []).toHaveLength(expectedPrimary.comments?.length ?? 0);
    expect(primary.comments?.[0]?.replies).toHaveLength(1);
    const cardIds = new Set(primary.nodes.map((n) => n.id));
    expect(cardIds.has(primary.comments?.[0]?.anchor?.targetId ?? '')).toBe(true);

    // Integridad del Lienzo (objetos, bloque Mapa vivo, conectores y comentarios anclados)
    const lienzo = primary.lienzo!;
    expect(lienzo.objects).toHaveLength(expectedPrimary.lienzo!.objects.length);
    expect(lienzo.connectors).toHaveLength(expectedPrimary.lienzo!.connectors.length);
    expect(lienzo.comments).toHaveLength(expectedPrimary.lienzo!.comments.length);
    const objIds = new Set(lienzo.objects.map((o) => o.id));
    for (const conn of lienzo.connectors) {
      expect(objIds.has(conn.fromId)).toBe(true);
      expect(objIds.has(conn.toId)).toBe(true);
    }
    const anchoredLienzoComment = lienzo.comments.find((c) => c.anchor?.kind === 'object');
    expect(anchoredLienzoComment).toBeDefined();
    expect(objIds.has(anchoredLienzoComment!.anchor!.targetId)).toBe(true);
    expect(
      lienzo.objects.some((o) => o.type === 'hilo-view' && o.viewKind === 'mindmap')
    ).toBe(true);

    // Integridad del Entramado (conexiones, portales y comentarios con pines)
    const weaveIds = new Set(restored.weaves.map((w) => w.id));
    const restoredPortals = restored.entramado.portals ?? [];
    const expectedPortals = expected.entramado.portals ?? [];
    const restoredEntComments = restored.entramado.comments ?? [];
    const expectedEntComments = expected.entramado.comments ?? [];

    expect(restored.entramado.connections).toHaveLength(expected.entramado.connections.length);
    expect(restoredPortals).toHaveLength(expectedPortals.length);
    expect(restoredEntComments).toHaveLength(expectedEntComments.length);
    for (const portal of restoredPortals) {
      expect(weaveIds.has(portal.hiloId)).toBe(true);
    }
    const portalIds = new Set(restoredPortals.map((p) => p.id));
    const anchoredEntComment = restoredEntComments.find((c) => c.anchor?.kind === 'portal');
    expect(anchoredEntComment).toBeDefined();
    expect(portalIds.has(anchoredEntComment!.anchor!.targetId)).toBe(true);
    expect(anchoredEntComment!.replies).toHaveLength(1);
  });

  it('O3: importa el fixture congelado hilo-completo-v1.0.0.json conservando tarjetas, edges, comentarios y Lienzo con IDs remapeados', () => {
    const raw = JSON.stringify(hiloFixture);
    const res = parseHiloImportFile('hilo-completo-v1.0.0.json', raw);
    expect(res.kind).toBe('cards-graph');
    if (res.kind !== 'cards-graph') return;

    const expected = hiloFixture.hilo;
    expect(res.title).toBe(expected.title);
    expect(res.nodes).toHaveLength(expected.nodes.length);
    expect(res.edges).toHaveLength(expected.edges.length);
    expect(res.comments).toHaveLength(expected.comments.length);
    expect(res.nodes[0].checklist).toHaveLength(2);
    expect(res.edges[0].label).toBe('habilita');

    // IDs remapeados + referencias íntegras en edges y comentarios de Hilo
    const nodeIds = new Set(res.nodes.map((n) => n.id));
    expect(res.nodes[0].id).not.toBe(expected.nodes[0].id);
    for (const edge of res.edges) {
      expect(nodeIds.has(edge.source)).toBe(true);
      expect(nodeIds.has(edge.target)).toBe(true);
    }
    const anchoredCardComment = res.comments!.find((c) => c.anchor?.kind === 'card');
    expect(anchoredCardComment).toBeDefined();
    expect(nodeIds.has(anchoredCardComment!.anchor!.targetId)).toBe(true);
    expect(anchoredCardComment!.replies).toHaveLength(1);

    // Desplazamiento de pines de comentarios en importación aditiva
    const shifted = shiftImportedComments(res.comments!, 300, 50);
    expect(shifted[1].x).toBe(res.comments![1].x + 300);
    expect(shifted[1].y).toBe(res.comments![1].y + 50);

    // Integridad del Lienzo (objetos, conectores y comentarios anclados a objeto)
    expect(res.lienzo).toBeDefined();
    const objIds = new Set(res.lienzo!.objects.map((o) => o.id));
    expect(res.lienzo!.objects).toHaveLength(expected.lienzo.objects.length);
    expect(res.lienzo!.connectors).toHaveLength(expected.lienzo.connectors.length);
    expect(res.lienzo!.comments).toHaveLength(expected.lienzo.comments.length);
    for (const conn of res.lienzo!.connectors) {
      expect(objIds.has(conn.fromId)).toBe(true);
      expect(objIds.has(conn.toId)).toBe(true);
    }
    const anchoredObjComment = res.lienzo!.comments.find((c) => c.anchor?.kind === 'object');
    expect(anchoredObjComment).toBeDefined();
    expect(objIds.has(anchoredObjComment!.anchor!.targetId)).toBe(true);
  });

  it('O4: round-trip de respaldo .json con Proyectos, projectId y projectViewports mantiene schemaVersion = 1', async () => {
    const parsed: unknown = JSON.parse(JSON.stringify(backupFixture));
    const base = await rehydrateTramaBackup(parsed);
    const withProjects: WorkspaceState = {
      ...base,
      projects: [
        {
          id: 'prj-demo',
          name: 'Obra Demo',
          color: '#ee7c2b',
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
      folders: base.folders.map((f, idx) => (idx === 0 ? { ...f, projectId: 'prj-demo' } : f)),
      entramado: {
        ...base.entramado,
        projectViewports: {
          'prj-demo': { x: 140, y: 60, zoom: 0.85 },
        },
      },
    };
    const backup = {
      format: 'trama-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      includesMedia: false,
      workspace: withProjects,
    };
    const rehydrated = await rehydrateTramaBackup(backup);
    expect(rehydrated.schemaVersion).toBe(1);
    expect(rehydrated.projects).toHaveLength(1);
    expect(rehydrated.projects?.[0]?.name).toBe('Obra Demo');
    expect(rehydrated.folders[0]?.projectId).toBe('prj-demo');
    expect(rehydrated.entramado.projectViewports?.['prj-demo']).toEqual({
      x: 140,
      y: 60,
      zoom: 0.85,
    });
  });

  it('O5-C: round-trip de labelT en conectores de Lienzo y Entramado mantiene schemaVersion = 1', async () => {
    const parsed: unknown = JSON.parse(JSON.stringify(backupFixture));
    const base = await rehydrateTramaBackup(parsed);
    const withLabelT: WorkspaceState = {
      ...base,
      weaves: base.weaves.map((w, idx) =>
        idx === 0 && w.lienzo
          ? {
              ...w,
              lienzo: {
                ...w.lienzo,
                connectors: w.lienzo.connectors.map((c, ci) =>
                  ci === 0 ? { ...c, labelT: 0.27 } : c
                ),
              },
            }
          : w
      ),
      entramado: {
        ...base.entramado,
        connections: base.entramado.connections.map((c, ci) =>
          ci === 0 ? { ...c, labelT: 0.74 } : c
        ),
      },
    };
    const backup = {
      format: 'trama-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      includesMedia: false,
      workspace: withLabelT,
    };
    const rehydrated = await rehydrateTramaBackup(backup);
    expect(rehydrated.schemaVersion).toBe(1);
    expect(rehydrated.weaves[0].lienzo?.connectors[0]?.labelT).toBeCloseTo(0.27, 4);
    expect(rehydrated.entramado.connections[0]?.labelT).toBeCloseTo(0.74, 4);
  });

  it('C-2: importa el fixture congelado backup-v1.1.0.json conservando Proyectos, Patrones propios, Nudos, columnAliases, spaces y labelT', async () => {
    const parsed: unknown = JSON.parse(JSON.stringify(backupV11Fixture));
    expect(detectJsonImportKind(parsed)).toBe('trama');

    const restored = await rehydrateTramaBackup(parsed);
    expect(restored.schemaVersion).toBe(1);
    expect(restored.projects).toHaveLength(1);
    expect(restored.projects?.[0]?.id).toBe('prj-v11-obra');
    expect(restored.folders[0]?.projectId).toBe('prj-v11-obra');
    expect(restored.entramado.projectViewports?.['prj-v11-obra']).toEqual({
      x: 40,
      y: 20,
      zoom: 0.9,
    });
    expect(restored.entramado.connections[0]?.labelT).toBeCloseTo(0.54, 4);

    // Patrones propios + Espacios dentro del Patrón
    expect(restored.customPatterns).toHaveLength(1);
    expect(restored.customPatterns?.[0]?.hilos[0]?.lienzo?.spaces).toHaveLength(1);

    // Panel Ejecutivo con Marco + Espacio + Nudos con columnAliases y labelT
    const panel = restored.weaves.find((w) => w.id === 'wv-v11-panel')!;
    expect(panel.lienzo?.spaces).toHaveLength(1);
    expect(panel.lienzo?.spaces?.[0]?.name).toBe('Panel de trabajo');
    const dataConn = panel.lienzo?.connectors.find((c) => c.id === 'cn-v11-1')!;
    expect(dataConn.kind).toBe('nudo');
    expect(dataConn.labelT).toBeCloseTo(0.52, 4);
    expect(dataConn.nudo?.mode).toBe('data');
    expect(dataConn.nudo?.columnAliases).toEqual({
      'N° Ref': 'Código',
      'Etapa / Rubro': 'Etapa',
    });

    // Etiquetas aisladas por Hilo
    const consultas = restored.weaves.find((w) => w.id === 'wv-v11-consultas')!;
    expect(consultas.cardLabels).toHaveLength(1);
    expect(consultas.edges).toHaveLength(1);
  });
});

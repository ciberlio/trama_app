import { describe, expect, it } from 'vitest';
import { createInitialWorkspaceState, type WeaveSpace } from '../../data/store';
import { createEmptyLienzoState } from '../../types/lienzo';
import {
  detectJsonImportKind,
  exportHiloToCsv,
  exportHiloToIcs,
  exportHiloToMarkdown,
  exportHiloToMermaidFlowchart,
  exportHiloToOpml,
  exportHiloToSvg,
  parseBoardOsJsonToHilo,
  parseMindWeaverFileToCards,
  parseMindWeaverStorageJson,
  rehydrateTramaBackup,
} from '../exporters';

describe('exporters & importers (Etapa 4)', () => {
  it('rehydrates TRAMA backup media entries with fresh media:// IDs across weaves and pocket', async () => {
    const base = createInitialWorkspaceState();
    const oldUri = 'media://med_old_123';
    base.weaves[0].lienzo = {
      ...createEmptyLienzoState(),
      objects: [
        {
          id: 'obj-img',
          type: 'image',
          x: 10,
          y: 10,
          width: 200,
          height: 140,
          url: oldUri,
        },
      ],
    };
    base.pocket.push({
      id: 'pkt-1',
      title: 'Foto local',
      note: 'Adjunto',
      category: 'Imagen',
      url: oldUri,
      itemType: 'lienzo-object',
      lienzoObject: {
        id: 'obj-img',
        type: 'image',
        x: 0,
        y: 0,
        width: 200,
        height: 140,
        url: oldUri,
      },
    });

    const backup = {
      format: 'trama-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      includesMedia: true,
      workspace: base,
      media: {
        [oldUri]: {
          mimeType: 'text/plain',
          dataUrl: 'data:text/plain;base64,SG9sYQ==',
        },
      },
    };

    expect(detectJsonImportKind(backup)).toBe('trama');

    let counter = 0;
    const fakeSave = async (blob: Blob) => {
      counter += 1;
      const id = `med_fresh_${counter}`;
      return { id, uri: `media://${id}`, size: blob.size, mimeType: blob.type };
    };

    const restored = await rehydrateTramaBackup(backup, fakeSave);
    expect(counter).toBe(1);
    expect(restored.weaves[0].lienzo?.objects[0].url).toBe('media://med_fresh_1');
    const pkt = restored.pocket.find((p) => p.id === 'pkt-1')!;
    expect(pkt.url).toBe('media://med_fresh_1');
    expect(pkt.lienzoObject?.url).toBe('media://med_fresh_1');
  });

  it('detects and imports BoardOS JSON with paletteRemap and fresh IDs', () => {
    const boardOsRaw = {
      title: 'Arquitectura Q4',
      objects: [
        { id: 'old-1', type: 'shape', x: 10, y: 20, width: 180, height: 80, text: 'Inicio', color: '#1e293b' },
        { id: 'old-2', type: 'sticky', x: 250, y: 20, width: 180, height: 120, text: 'Meta', color: '#0f172a' },
      ],
      connectors: [{ id: 'c-old', fromId: 'old-1', toId: 'old-2' }],
    };

    expect(detectJsonImportKind(boardOsRaw)).toBe('boardos');

    const imported = parseBoardOsJsonToHilo(boardOsRaw);
    expect(imported.title).toBe('Arquitectura Q4');
    expect(imported.lienzo.objects).toHaveLength(2);
    expect(imported.lienzo.objects[0].id).not.toBe('old-1');
    expect(imported.lienzo.objects[0].color).not.toBe('#1e293b');
    expect(imported.lienzo.connectors[0].fromId).toBe(imported.lienzo.objects[0].id);
    expect(imported.lienzo.connectors[0].toId).toBe(imported.lienzo.objects[1].id);
  });

  it('parses Mind Weaver .csv/.opml/.md files with fidelity notices and full mw_workspace_v1 JSON', () => {
    const csvRes = parseMindWeaverFileToCards(
      'tareas.csv',
      'Title,Notes,Status,Priority,Start,Due\n"Hito A","Detalle",Done,High,2026-05-01,2026-05-10'
    );
    expect(csvRes.nodes).toHaveLength(1);
    expect(csvRes.nodes[0].title).toBe('Hito A');
    expect(csvRes.nodes[0].status).toBe('Done');
    expect(csvRes.nodes[0].priority).toBe('High');
    expect(csvRes.fidelityNotice).toMatch(/CSV/i);

    const opmlRes = parseMindWeaverFileToCards(
      'mapa.opml',
      '<opml><body><outline text="Idea 1" _note="Nota 1"/><outline text="Idea 2"/></body></opml>'
    );
    expect(opmlRes.nodes.map((n) => n.title)).toEqual(['Idea 1', 'Idea 2']);
    expect(opmlRes.fidelityNotice).toMatch(/OPML/i);

    const mwRaw = JSON.stringify({
      version: 1,
      folders: [{ id: 'f1', name: 'Proyecto', color: '#ee7c2b' }],
      weaves: [
        {
          id: 'w1',
          title: 'Hilo MW',
          description: '',
          folderId: 'f1',
          starred: false,
          trashed: false,
          updatedAt: Date.now(),
          lastView: 'mindmap',
          nodes: [
            {
              id: 'n1',
              title: 'Nodo original',
              notes: 'Con posición',
              x: 420,
              y: 310,
              width: 240,
              color: '#f4e8d0',
              status: 'In Progress',
              priority: 'High',
              startDate: '2026-05-01',
              dueDate: '2026-05-09',
              tags: ['mw'],
              kind: 'card',
            },
          ],
          edges: [],
        },
      ],
      tasks: [],
      habits: [],
      quickDraft: '',
      pocket: [],
    });
    const migrated = parseMindWeaverStorageJson(mwRaw);
    expect(migrated.weaves[0].nodes[0].x).toBe(420);
    expect(migrated.weaves[0].nodes[0].y).toBe(310);
  });

  it('exports Hilo cleanly to Markdown, CSV, OPML, Mermaid, ICS, and SVG', () => {
    const weave: WeaveSpace = {
      id: 'w-exp',
      title: 'Plan de Lanzamiento',
      description: 'Resumen',
      folderId: null,
      starred: false,
      trashed: false,
      updatedAt: Date.now(),
      lastView: 'mindmap',
      lastMode: 'vistas',
      nodes: [
        {
          id: 'n1',
          title: 'Definir alcance',
          notes: 'Nota de prueba',
          x: 100,
          y: 120,
          width: 240,
          color: '#f4e8d0',
          status: 'In Progress',
          priority: 'High',
          startDate: '2026-06-01',
          dueDate: '2026-06-05',
          tags: ['core'],
          kind: 'card',
        },
      ],
      edges: [],
      strokes: [],
      lienzo: createEmptyLienzoState(),
    };

    expect(exportHiloToMarkdown(weave)).toContain('# Plan de Lanzamiento');
    expect(exportHiloToCsv(weave)).toContain('"Definir alcance"');
    expect(exportHiloToOpml(weave)).toContain('<outline text="Definir alcance"');
    expect(exportHiloToMermaidFlowchart(weave)).toContain('flowchart LR');
    expect(exportHiloToIcs(weave)).toContain('BEGIN:VEVENT');
    expect(exportHiloToIcs(weave)).toContain('DTEND;VALUE=DATE:20260605');
    expect(exportHiloToSvg(weave).svg).toContain('<svg');
  });

  it('preserves entramado portals and ConnectorStyle properties across TRAMA backup round-trip (Etapa 5e)', async () => {
    const base = createInitialWorkspaceState();
    const hiloId = base.weaves[0].id;
    const cardId = base.weaves[0].nodes[0].id;
    base.weaves[0].comments = [
      {
        id: 'wcmt-1',
        x: 150,
        y: 90,
        text: 'Comentario en tarjeta del Hilo',
        createdAt: 1700000000100,
        anchor: { kind: 'card', targetId: cardId, offsetX: 16, offsetY: 14 },
        replies: [{ id: 'wr-1', text: 'Verificado', createdAt: 1700000000200 }],
      },
    ];
    base.weaves[0].lienzo = {
      ...createEmptyLienzoState(),
      connectors: [
        {
          id: 'lc-1',
          fromId: 'a',
          toId: 'b',
          label: 'Flujo crítico',
          kind: 'arrow',
          anchor: 'edge',
          curve: 'elbow',
          strokeStyle: 'dashed',
          strokeWidth: 4,
          endCap: 'diamond',
          color: '#ee7c2b',
        },
      ],
    };
    base.entramado = {
      positions: { [hiloId]: { x: 120, y: 140 } },
      portals: [
        {
          id: 'portal-1',
          hiloId,
          mode: 'lienzo',
          x: 420,
          y: 160,
          width: 540,
          height: 360,
        },
        {
          id: 'portal-2',
          hiloId,
          mode: 'mindmap',
          x: 980,
          y: 160,
          width: 500,
          height: 320,
        },
      ],
      connections: [
        {
          id: 'ec-1',
          fromHiloId: hiloId,
          toHiloId: 'portal-1',
          label: 'Vista expandida',
          kind: 'branch',
          anchor: 'center',
          curve: 'curved',
          strokeStyle: 'dotted',
          strokeWidth: 3,
          endCap: 'circle',
          color: '#2a9d8f',
        },
      ],
      comments: [
        {
          id: 'ecmt-1',
          x: 200,
          y: 180,
          text: 'Revisar dependencia entre portales',
          createdAt: 1700000000000,
          resolved: false,
          anchor: { kind: 'portal', targetId: 'portal-1', offsetX: 30, offsetY: 20 },
          replies: [{ id: 'r-1', text: 'Alineado en sprint 2', createdAt: 1700000050000 }],
        },
      ],
      viewport: { x: 10, y: 20, zoom: 0.9 },
    };

    const backup = {
      format: 'trama-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      includesMedia: false,
      workspace: base,
    };

    const restored = await rehydrateTramaBackup(backup);
    expect(restored.entramado.portals).toHaveLength(2);
    expect(restored.entramado.portals?.[0]).toMatchObject({
      id: 'portal-1',
      hiloId,
      mode: 'lienzo',
      width: 540,
      height: 360,
    });
    expect(restored.entramado.portals?.[1].mode).toBe('mindmap');
    expect(restored.entramado.connections[0]).toMatchObject({
      id: 'ec-1',
      fromHiloId: hiloId,
      toHiloId: 'portal-1',
      kind: 'branch',
      strokeStyle: 'dotted',
      endCap: 'circle',
      strokeWidth: 3,
    });
    expect(restored.entramado.comments).toHaveLength(1);
    expect(restored.entramado.comments?.[0]).toMatchObject({
      id: 'ecmt-1',
      text: 'Revisar dependencia entre portales',
      anchor: { kind: 'portal', targetId: 'portal-1', offsetX: 30, offsetY: 20 },
    });
    expect(restored.entramado.comments?.[0].replies).toHaveLength(1);
    expect(restored.weaves[0].comments).toHaveLength(1);
    expect(restored.weaves[0].comments?.[0]).toMatchObject({
      id: 'wcmt-1',
      text: 'Comentario en tarjeta del Hilo',
      anchor: { kind: 'card', targetId: cardId, offsetX: 16, offsetY: 14 },
    });
    expect(restored.weaves[0].comments?.[0].replies).toHaveLength(1);
    expect(restored.weaves[0].lienzo?.connectors[0]).toMatchObject({
      id: 'lc-1',
      curve: 'elbow',
      strokeStyle: 'dashed',
      endCap: 'diamond',
      strokeWidth: 4,
    });
  });
});

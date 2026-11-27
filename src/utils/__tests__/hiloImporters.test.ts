// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createInitialWorkspaceState } from '../../data/store';
import {
  exportHiloToCsv,
  exportHiloToOpml,
  parseMindWeaverStorageJson,
} from '../exporters';
import {
  exportHiloCompleteJson,
  isLikelyBinaryContent,
  parseHiloImportFile,
  positionImportedNodesInFreeSpace,
} from '../hiloImporters';

describe('hiloImporters — Importación/Exportación fiel con relaciones y propiedades (U-6 / A-1)', () => {
  it('rechaza archivos binarios (.png / bytes nulos) sin crear tarjetas basura', () => {
    expect(isLikelyBinaryContent('\u0089PNG\r\n\u001a\nIHDR', 'captura.png')).toBe(true);
    const res = parseHiloImportFile('captura.png', '\u0089PNG\r\n\u001a\nIHDR\u0000\u0000');
    expect(res.kind).toBe('error');
  });

  it('parsea Mermaid flowchart (.mmd) reconstruyendo tarjetas limpias y conexiones (edges)', () => {
    const mmd = [
      'flowchart LR',
      '  l_1["Especificación de arquitectura"]',
      '  l_2["Sincronización entre Vistas y Lienzo"]',
      '  l_3["Lista de verificación de lanzamiento"]',
      '  w_1["Pomodoro"]',
      '  l_1 --> l_2',
      '  l_2 -->|aprueba| l_3',
    ].join('\n');

    const res = parseHiloImportFile('hoja-de-ruta-q2-flujo.mmd', mmd);
    expect(res.kind).toBe('cards-graph');
    if (res.kind !== 'cards-graph') return;

    expect(res.nodes).toHaveLength(4);
    expect(res.nodes.map((n) => n.title)).toEqual([
      'Especificación de arquitectura',
      'Sincronización entre Vistas y Lienzo',
      'Lista de verificación de lanzamiento',
      'Pomodoro',
    ]);
    expect(res.edges).toHaveLength(2);
    expect(res.edges[0].source).toBe(res.nodes[0].id);
    expect(res.edges[0].target).toBe(res.nodes[1].id);
    expect(res.edges[1].label).toBe('aprueba');
    // Layout por niveles: nivel 1 más a la derecha que nivel 0
    expect(res.nodes[1].x).toBeGreaterThan(res.nodes[0].x);
    expect(res.nodes[2].x).toBeGreaterThan(res.nodes[1].x);
  });

  it('parsea Mermaid mindmap (.mmd) reconstruyendo jerarquía padre -> hijo', () => {
    const mmd = ['mindmap', '  root((Lanzamiento))', '    Arquitectura', '      Persistencia', '    Calidad'].join(
      '\n'
    );
    const res = parseHiloImportFile('mapa.mmd', mmd);
    expect(res.kind).toBe('cards-graph');
    if (res.kind !== 'cards-graph') return;

    expect(res.nodes).toHaveLength(4);
    expect(res.edges).toHaveLength(3);
  });

  it('parsea CSV con comas entrecomilladas conservando estado, prioridad, fechas, tags y round-trip de edges', () => {
    const csv = [
      'Título,Notas,Estado,Prioridad,Inicio,Vencimiento,Etiqueta,Tags',
      '"Especificación de arquitectura","Definir el modelo de datos y la persistencia local.","Completado","Alta","2026-11-20","2026-11-25","","especificacion"',
      '"Lista de verificación","Revisar diseño adaptable, exportación de respaldos y plantillas.","En progreso","Media","2026-11-29","2026-12-05","QA","calidad;lanzamiento"',
    ].join('\n');

    const res = parseHiloImportFile('hoja-de-ruta-q2.csv', csv);
    expect(res.kind).toBe('cards-graph');
    if (res.kind !== 'cards-graph') return;

    expect(res.nodes).toHaveLength(2);
    expect(res.nodes[0].status).toBe('Done');
    expect(res.nodes[0].priority).toBe('High');
    expect(res.nodes[0].startDate).toBe('2026-11-20');
    expect(res.nodes[1].notes).toBe(
      'Revisar diseño adaptable, exportación de respaldos y plantillas.'
    );
    expect(res.nodes[1].status).toBe('In Progress');
    expect(res.nodes[1].tags).toEqual(['calidad', 'lanzamiento']);

    // Round-trip con exportHiloToCsv preservando conexiones (ID + ConectadoCon)
    const base = createInitialWorkspaceState();
    const exportedCsv = exportHiloToCsv(base.weaves[0]);
    const reimported = parseHiloImportFile('roundtrip.csv', exportedCsv);
    expect(reimported.kind).toBe('cards-graph');
    if (reimported.kind !== 'cards-graph') return;
    expect(reimported.nodes).toHaveLength(base.weaves[0].nodes.length);
    expect(reimported.edges).toHaveLength(base.weaves[0].edges.length);
  });

  it('exporta e importa OPML conservando notas, metadatos y jerarquía de relaciones (edges)', () => {
    const base = createInitialWorkspaceState();
    const weave = base.weaves[0];
    const opml = exportHiloToOpml(weave);
    const res = parseHiloImportFile('hoja.opml', opml);

    expect(res.kind).toBe('cards-graph');
    if (res.kind !== 'cards-graph') return;
    expect(res.nodes).toHaveLength(weave.nodes.length);
    expect(res.edges.length).toBeGreaterThan(0);
    expect(res.nodes[0].notes).toBe(weave.nodes[0].notes);
  });

  it('exporta e importa Hilo completo (.json) con 100% de fidelidad y remapeo de IDs', () => {
    const base = createInitialWorkspaceState();
    const source = base.weaves[0];
    const jsonText = exportHiloCompleteJson(source);
    const res = parseHiloImportFile('mi-hilo.json', jsonText);

    expect(res.kind).toBe('cards-graph');
    if (res.kind !== 'cards-graph') return;
    expect(res.nodes).toHaveLength(source.nodes.length);
    expect(res.edges).toHaveLength(source.edges.length);
    // Los IDs fueron remapeados para evitar colisiones
    expect(res.nodes[0].id).not.toBe(source.nodes[0].id);
    const ids = new Set(res.nodes.map((n) => n.id));
    for (const edge of res.edges) {
      expect(ids.has(edge.source)).toBe(true);
      expect(ids.has(edge.target)).toBe(true);
    }
  });

  it('detecta Lienzo JSON standalone y redirige respaldos completos de TRAMA al Hub', () => {
    const lienzoRes = parseHiloImportFile(
      'hilo-sin-t-tulo.json',
      JSON.stringify({
        title: 'Tablero demo',
        lienzo: { objects: [{ id: 'o1', type: 'sticky', x: 10, y: 10, width: 200, height: 120 }], connectors: [] },
      })
    );
    expect(lienzoRes.kind).toBe('lienzo-only');

    const backupRes = parseHiloImportFile(
      'trama-respaldo.json',
      JSON.stringify({ format: 'trama-backup', version: 1, workspace: createInitialWorkspaceState() })
    );
    expect(backupRes.kind).toBe('full-backup-redirect');
  });

  it('posiciona tarjetas importadas en zona libre a la derecha sin superponer las existentes (Opción A)', () => {
    const base = createInitialWorkspaceState();
    const existing = base.weaves[0].nodes;
    const maxExistingRight = Math.max(...existing.map((n) => n.x + (n.width || 240)));

    const shifted = positionImportedNodesInFreeSpace(existing, [
      { ...existing[0], id: 'new-1', x: 100, y: 100 },
      { ...existing[0], id: 'new-2', x: 350, y: 200 },
    ]);
    expect(shifted[0].x).toBeGreaterThanOrEqual(maxExistingRight + 100);
    expect(shifted[1].x - shifted[0].x).toBe(250);
    expect(shifted[1].y - shifted[0].y).toBe(100);
  });

  it('A-1: parseMindWeaverStorageJson arroja mensaje claro en español ante JSON roto', () => {
    expect(() => parseMindWeaverStorageJson('{json invalido')).toThrow(
      /no es un JSON válido/i
    );
  });
});

import { describe, expect, it } from 'vitest';
import { migrateWorkspaceWithReport } from '../../data/store';
import type { LienzoObject } from '../../types/lienzo';
import {
  WEB_COLLAPSED_EMPTY_HEIGHT,
  WEB_COLLAPSED_HEIGHT,
  WEB_COLLAPSED_MAX_WIDTH,
  WEB_COLLAPSED_MIN_WIDTH,
  normalizeExternalWebUrl,
  projectWebpageObjectBounds,
  resolveWebEmbed,
} from '../webEmbedResolver';

describe('webEmbedResolver — proveedores y seguridad M-1', () => {
  it('resuelve Google Drive archivos en todas sus variantes hacia /preview', () => {
    const urls = [
      'https://drive.google.com/file/d/1AbCdEfGh_99/view?usp=sharing',
      'https://drive.google.com/file/u/1/d/1AbCdEfGh_99/view',
      'https://drive.google.com/open?id=1AbCdEfGh_99',
      'https://drive.google.com/uc?id=1AbCdEfGh_99&export=download',
    ];
    for (const raw of urls) {
      const res = resolveWebEmbed(raw);
      expect(res?.provider).toBe('google-drive-file');
      expect(res?.embedUrl).toBe('https://drive.google.com/file/d/1AbCdEfGh_99/preview');
      expect(res?.blockedSameOrigin).toBe(false);
    }
  });

  it('resuelve carpetas de Google Drive con vista grilla por defecto y toggle lista', () => {
    const raw = 'https://drive.google.com/drive/u/0/folders/1FolderXYZ_01?usp=drive_link';
    const grid = resolveWebEmbed(raw);
    expect(grid?.provider).toBe('google-drive-folder');
    expect(grid?.supportsFolderView).toBe(true);
    expect(grid?.embedUrl).toBe('https://drive.google.com/embeddedfolderview?id=1FolderXYZ_01#grid');

    const list = resolveWebEmbed(raw, { driveFolderView: 'list' });
    expect(list?.embedUrl).toBe('https://drive.google.com/embeddedfolderview?id=1FolderXYZ_01#list');
  });

  it('resuelve Google Docs y Google Sheets con preview/edit y preservación de gid (?gid= y #gid=)', () => {
    const docUrl = 'https://docs.google.com/document/u/0/d/DocID_123/edit';
    expect(resolveWebEmbed(docUrl)?.embedUrl).toBe(
      'https://docs.google.com/document/d/DocID_123/preview'
    );
    expect(resolveWebEmbed(docUrl, { mode: 'edit' })?.embedUrl).toBe(
      'https://docs.google.com/document/d/DocID_123/edit?rm=minimal'
    );
    expect(resolveWebEmbed(docUrl)?.supportsEditMode).toBe(true);

    const sheetHash = 'https://docs.google.com/spreadsheets/d/SheetID_45/edit#gid=987654';
    expect(resolveWebEmbed(sheetHash)?.embedUrl).toBe(
      'https://docs.google.com/spreadsheets/d/SheetID_45/preview#gid=987654'
    );
    expect(resolveWebEmbed(sheetHash, { mode: 'edit' })?.embedUrl).toBe(
      'https://docs.google.com/spreadsheets/d/SheetID_45/edit?rm=minimal&gid=987654#gid=987654'
    );

    const sheetQuery = 'https://docs.google.com/spreadsheets/u/2/d/SheetID_45/edit?gid=321';
    expect(resolveWebEmbed(sheetQuery)?.embedUrl).toBe(
      'https://docs.google.com/spreadsheets/d/SheetID_45/preview#gid=321'
    );
    expect(resolveWebEmbed(sheetQuery, { mode: 'edit' })?.embedUrl).toBe(
      'https://docs.google.com/spreadsheets/d/SheetID_45/edit?rm=minimal&gid=321#gid=321'
    );
  });

  it('resuelve Google Slides, Figma, YouTube, Vimeo, Miro y PDF directo', () => {
    expect(
      resolveWebEmbed('https://docs.google.com/presentation/d/Slide_77/edit')?.embedUrl
    ).toBe('https://docs.google.com/presentation/d/Slide_77/embed?start=false&loop=false');

    const figma = resolveWebEmbed('https://www.figma.com/design/abc123/Proyecto-TRAMA');
    expect(figma?.provider).toBe('figma');
    expect(figma?.embedUrl).toContain('https://www.figma.com/embed?embed_host=share&url=');

    expect(resolveWebEmbed('https://youtu.be/dQw4w9WgXcQ')?.embedUrl).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    );
    expect(resolveWebEmbed('https://www.youtube.com/shorts/AbCdEf12345')?.embedUrl).toBe(
      'https://www.youtube.com/embed/AbCdEf12345'
    );

    expect(resolveWebEmbed('https://vimeo.com/76979871')?.embedUrl).toBe(
      'https://player.vimeo.com/video/76979871'
    );

    expect(resolveWebEmbed('https://miro.com/app/board/uXjV12345=/?share=1')?.provider).toBe('miro');
    expect(resolveWebEmbed('https://miro.com/app/board/uXjV12345=/')?.embedUrl).toContain(
      'https://miro.com/app/live-embed/'
    );

    const pdf = resolveWebEmbed('https://ejemplo.org/planos/planta-baja.PDF');
    expect(pdf?.provider).toBe('pdf');
    expect(pdf?.embedUrl).toBe('https://ejemplo.org/planos/planta-baja.PDF');
  });

  it('resuelve Google Maps regional, zoom sufijo z, lugar sin doble encoding y excluye maps.app.goo.gl', () => {
    const regional = resolveWebEmbed(
      'https://www.google.com.ar/maps/@-34.603722,-58.381592,17z'
    );
    expect(regional?.provider).toBe('google-maps');
    expect(regional?.embedUrl).toBe(
      'https://maps.google.com/maps?q=-34.603722,-58.381592&z=17&output=embed'
    );

    // Ignora sufijos en metros (650m) en lugar de tomar 650 como zoom
    const meters = resolveWebEmbed(
      'https://www.google.com/maps/@-34.603722,-58.381592,650m/data=!3m1!1e3'
    );
    expect(meters?.provider).toBe('google-maps');
    expect(meters?.embedUrl).toBe(
      'https://maps.google.com/maps?q=-34.603722,-58.381592&z=15&output=embed'
    );

    // Decodifica antes de volver a codificar para evitar %2520
    const place = resolveWebEmbed(
      'https://www.google.es/maps/place/Obelisco%20de%20Buenos%20Aires/'
    );
    expect(place?.provider).toBe('google-maps');
    expect(place?.embedUrl).toBe(
      'https://maps.google.com/maps?q=Obelisco%20de%20Buenos%20Aires&output=embed'
    );
    expect(place?.embedUrl).not.toContain('%2520');

    // Enlace corto cae en 'web' con aviso
    const shortLink = resolveWebEmbed('https://maps.app.goo.gl/xyz123');
    expect(shortLink?.provider).toBe('web');
    expect(shortLink?.likelyBlocksIframe).toBe(true);
  });

  it('rechaza esquemas peligrosos, acepta host:puerto y bloquea mismo origen (M-1)', () => {
    expect(normalizeExternalWebUrl('file:///C:/Windows/win.ini')).toBeNull();
    expect(normalizeExternalWebUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeExternalWebUrl('data:text/html,<h1>x</h1>')).toBeNull();
    expect(normalizeExternalWebUrl('vbscript:msgbox(1)')).toBeNull();
    expect(normalizeExternalWebUrl('media://blob-123')).toBeNull();
    expect(normalizeExternalWebUrl('//evil.com/path')).toBeNull();
    expect(normalizeExternalWebUrl('palabras sueltas')).toBeNull();
    expect(normalizeExternalWebUrl('solo')).toBeNull();

    expect(normalizeExternalWebUrl('localhost:8080/tablero')).toBe(
      'https://localhost:8080/tablero'
    );
    expect(normalizeExternalWebUrl('docs.google.com/document/d/abc/view')).toBe(
      'https://docs.google.com/document/d/abc/view'
    );

    const sameOrigin = resolveWebEmbed('http://localhost:5175/hub', {
      currentOrigin: 'http://localhost:5175',
    });
    expect(sameOrigin?.blockedSameOrigin).toBe(true);
  });
});

describe('projectWebpageObjectBounds (C-1 / C-2 / M-2 / bookmarkOnly)', () => {
  const baseWebObj: LienzoObject = {
    id: 'obj-web-1',
    type: 'webpage',
    x: 100,
    y: 120,
    width: 620,
    height: 460,
    url: 'https://docs.google.com/document/d/abc/preview',
  };

  it('devuelve objetos no-webpage sin modificar por referencia', () => {
    const sticky: LienzoObject = {
      id: 'obj-s1',
      type: 'sticky',
      x: 0,
      y: 0,
      width: 220,
      height: 160,
    };
    expect(projectWebpageObjectBounds(sticky, false)).toBe(sticky);
  });

  it('proyecta bounds colapsados con URL (132 px) y sin URL o editando (156 px) sin mutar el tamaño expandido', () => {
    const collapsed = projectWebpageObjectBounds(baseWebObj, false);
    expect(collapsed.width).toBe(WEB_COLLAPSED_MAX_WIDTH);
    expect(collapsed.height).toBe(WEB_COLLAPSED_HEIGHT);
    expect(baseWebObj.width).toBe(620);
    expect(baseWebObj.height).toBe(460);

    const narrow = projectWebpageObjectBounds({ ...baseWebObj, width: 180 }, false);
    expect(narrow.width).toBe(WEB_COLLAPSED_MIN_WIDTH);

    const empty = projectWebpageObjectBounds({ ...baseWebObj, url: '' }, false);
    expect(empty.height).toBe(WEB_COLLAPSED_EMPTY_HEIGHT);

    const editing = projectWebpageObjectBounds(baseWebObj, false, { editingUrl: true });
    expect(editing.height).toBe(WEB_COLLAPSED_EMPTY_HEIGHT);

    const expanded = projectWebpageObjectBounds(baseWebObj, true);
    expect(expanded).toBe(baseWebObj);
  });

  it('fuerza bounds colapsados cuando webBookmarkOnly es true incluso si isExpanded es true', () => {
    const bookmarkObj: LienzoObject = { ...baseWebObj, webBookmarkOnly: true };
    const projected = projectWebpageObjectBounds(bookmarkObj, true);
    expect(projected.width).toBe(WEB_COLLAPSED_MAX_WIDTH);
    expect(projected.height).toBe(WEB_COLLAPSED_HEIGHT);
  });
});

describe('store.ts — saneamiento defensivo inline de los 5 campos opcionales', () => {
  it('conserva campos válidos y elimina valores corruptos sin descartar el objeto', () => {
    const rawWorkspace = {
      schemaVersion: 1,
      folders: [],
      weaves: [
        {
          id: 'hilo-1',
          title: 'Prueba saneamiento',
          description: '',
          folderId: null,
          starred: false,
          trashed: false,
          updatedAt: 1000,
          lastView: 'mindmap',
          nodes: [],
          edges: [],
          strokes: [],
          lienzo: {
            objects: [
              {
                id: 'web-ok',
                type: 'webpage',
                x: 10,
                y: 20,
                width: 560,
                height: 420,
                webBookmarkOnly: true,
                webDriveFolderView: 'list',
              },
              {
                id: 'web-bad',
                type: 'webpage',
                x: 10,
                y: 20,
                width: 560,
                height: 420,
                webBookmarkOnly: 'yes',
                webDriveFolderView: 'masonry',
                advancedMapFrame: false,
                advancedMapFrameId: '   ',
                advancedMapFilterStatuses: ['Invalid', 'Done', 'Done'],
              },
              {
                id: 'frame-ok',
                type: 'frame',
                x: 0,
                y: 0,
                width: 800,
                height: 500,
                advancedMapFrame: true,
                advancedMapFrameId: 'parent-1',
                advancedMapFilterStatuses: ['Backlog', 'In Progress'],
              },
              {
                id: 'frame-empty-statuses',
                type: 'frame',
                x: 0,
                y: 0,
                width: 400,
                height: 300,
                advancedMapFilterStatuses: [],
              },
            ],
            connectors: [],
            comments: [],
            spaces: [],
            spaceMode: 'off',
            viewport: { x: 0, y: 0, zoom: 1 },
          },
        },
      ],
      tasks: [],
      habits: [],
      quickDraft: '',
      pocket: [],
      cardLabels: [],
      hiddenViews: [],
      deckPanels: [],
      entramado: { positions: {}, connections: [], viewport: { x: 0, y: 0, zoom: 1 } },
    };

    const { state } = migrateWorkspaceWithReport(rawWorkspace);
    const objs = state.weaves[0].lienzo!.objects;
    expect(objs).toHaveLength(4);

    const webOk = objs.find((o) => o.id === 'web-ok')!;
    expect(webOk.webBookmarkOnly).toBe(true);
    expect(webOk.webDriveFolderView).toBe('list');

    const webBad = objs.find((o) => o.id === 'web-bad')!;
    expect(webBad.webBookmarkOnly).toBeUndefined();
    expect(webBad.webDriveFolderView).toBeUndefined();
    expect(webBad.advancedMapFrame).toBeUndefined();
    expect(webBad.advancedMapFrameId).toBeUndefined();
    expect(webBad.advancedMapFilterStatuses).toEqual(['Done']);

    const frameOk = objs.find((o) => o.id === 'frame-ok')!;
    expect(frameOk.advancedMapFrame).toBe(true);
    expect(frameOk.advancedMapFrameId).toBe('parent-1');
    expect(frameOk.advancedMapFilterStatuses).toEqual(['Backlog', 'In Progress']);

    const frameEmpty = objs.find((o) => o.id === 'frame-empty-statuses')!;
    expect(frameEmpty.advancedMapFilterStatuses).toBeUndefined();
  });
});

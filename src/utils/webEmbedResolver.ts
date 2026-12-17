import { tw } from '../i18n/webEmbedEs';
import type { LienzoObject } from '../types/lienzo';
import { toSafeExternalHref } from './urlSafety';

export const WEB_COLLAPSED_MIN_WIDTH = 260;
export const WEB_COLLAPSED_MAX_WIDTH = 360;
export const WEB_COLLAPSED_HEIGHT = 132;
export const WEB_COLLAPSED_EMPTY_HEIGHT = 156;
export const WEB_DEFAULT_EXPANDED_WIDTH = 560;
export const WEB_DEFAULT_EXPANDED_HEIGHT = 420;

export type WebEmbedProvider =
  | 'google-drive-file'
  | 'google-drive-folder'
  | 'google-docs'
  | 'google-sheets'
  | 'google-slides'
  | 'google-maps'
  | 'figma'
  | 'youtube'
  | 'vimeo'
  | 'miro'
  | 'pdf'
  | 'web';

export type WebEmbedMode = 'preview' | 'edit';
export type DriveFolderViewMode = 'grid' | 'list';

export interface ResolveWebEmbedOptions {
  mode?: WebEmbedMode;
  driveFolderView?: DriveFolderViewMode;
  /** Override opcional para tests unitarios (default: window.location.origin). */
  currentOrigin?: string;
}

export interface ResolvedWebEmbed {
  provider: WebEmbedProvider;
  providerLabel: string;
  badgeColor: string;
  originalUrl: string;
  embedUrl: string;
  hostname: string;
  supportsEditMode: boolean;
  supportsFolderView: boolean;
  blockedSameOrigin: boolean;
  likelyBlocksIframe: boolean;
  hint?: string;
}

const PROVIDER_COLORS: Record<WebEmbedProvider, string> = {
  'google-drive-file': '#2a9d8f',
  'google-drive-folder': '#2a9d8f',
  'google-docs': '#3b7a9e',
  'google-sheets': '#2a9d8f',
  'google-slides': '#d9a441',
  'google-maps': '#c46d5e',
  figma: '#726a95',
  youtube: '#c46d5e',
  vimeo: '#3b7a9e',
  miro: '#d9a441',
  pdf: '#ee7c2b',
  web: '#756357',
};

const LIKELY_BLOCKED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'github.com',
  'x.com',
  'twitter.com',
  'linkedin.com',
  'www.linkedin.com',
  'instagram.com',
  'www.instagram.com',
  'facebook.com',
  'www.facebook.com',
  'notion.so',
  'www.notion.so',
]);

/**
 * Normaliza y valida una URL externa `http`/`https` (M-1).
 * - Solo antepone `https://` cuando el string NO comienza con un esquema `[a-zA-Z][a-zA-Z0-9+.-]*:`,
 *   permitiendo `host:puerto` (ej. `localhost:8080`) y rechazando `file:///`, `javascript:`,
 *   `data:`, `vbscript:`, `media://`, etc.
 * - Siempre valida a través de `toSafeExternalHref()`.
 */
export function normalizeExternalWebUrl(rawUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('//') || /\s/.test(trimmed)) return null;

  let candidate: string;
  if (/^https?:\/\//i.test(trimmed)) {
    candidate = trimmed;
  } else if (/^[a-zA-Z0-9.-]+:\d+(?:$|[/?#])/.test(trimmed)) {
    candidate = `https://${trimmed}`;
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    // Esquema explícito distinto de http/https (file:, javascript:, data:, vbscript:, media:, ftp:, etc.)
    return null;
  } else {
    candidate = `https://${trimmed}`;
  }

  const safe = toSafeExternalHref(candidate);
  if (!safe) return null;

  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'localhost' && !host.includes('.') && !host.startsWith('[')) {
      return null;
    }
    return safe;
  } catch {
    return null;
  }
}

export function isSameOriginWebUrl(url: string, currentOrigin?: string): boolean {
  const origin =
    currentOrigin !== undefined
      ? currentOrigin
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  if (!url || !origin) return false;
  try {
    const parsed = new URL(url);
    return parsed.origin === origin;
  } catch {
    return false;
  }
}

function getProviderLabel(provider: WebEmbedProvider): string {
  return tw(`web.provider.${provider}`);
}

function extractSheetGid(parsed: URL): string | null {
  const fromQuery = parsed.searchParams.get('gid');
  if (fromQuery && /^\d+$/.test(fromQuery)) return fromQuery;
  const fromHash = parsed.hash.match(/gid=(\d+)/);
  if (fromHash?.[1]) return fromHash[1];
  return null;
}

function safeDecodeMapsPlace(rawSegment: string): string {
  const withSpaces = rawSegment.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(withSpaces);
  } catch {
    return withSpaces;
  }
}

function resolveProviderEmbed(
  originalUrl: string,
  parsed: URL,
  mode: WebEmbedMode,
  driveFolderView: DriveFolderViewMode
): {
  provider: WebEmbedProvider;
  embedUrl: string;
  supportsEditMode: boolean;
  supportsFolderView: boolean;
  likelyBlocksIframe: boolean;
  hint?: string;
} {
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // 1. Google Docs
  if (host === 'docs.google.com') {
    const docMatch = path.match(/^\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
    if (docMatch) {
      const id = docMatch[1];
      const embedUrl =
        mode === 'edit'
          ? `https://docs.google.com/document/d/${id}/edit?rm=minimal`
          : `https://docs.google.com/document/d/${id}/preview`;
      return {
        provider: 'google-docs',
        embedUrl,
        supportsEditMode: true,
        supportsFolderView: false,
        likelyBlocksIframe: false,
        hint: mode === 'edit' ? tw('web.mode.editHint') : tw('web.warn.drivePublicHint'),
      };
    }

    // 2. Google Sheets (M-1: soporta ?gid= y #gid=)
    const sheetMatch = path.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
    if (sheetMatch) {
      const id = sheetMatch[1];
      const gid = extractSheetGid(parsed);
      const embedUrl =
        mode === 'edit'
          ? `https://docs.google.com/spreadsheets/d/${id}/edit?rm=minimal${gid ? `&gid=${gid}#gid=${gid}` : ''}`
          : `https://docs.google.com/spreadsheets/d/${id}/preview${gid ? `#gid=${gid}` : ''}`;
      return {
        provider: 'google-sheets',
        embedUrl,
        supportsEditMode: true,
        supportsFolderView: false,
        likelyBlocksIframe: false,
        hint: mode === 'edit' ? tw('web.mode.editHint') : tw('web.warn.drivePublicHint'),
      };
    }

    // 3. Google Slides
    const slideMatch = path.match(/^\/presentation\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
    if (slideMatch) {
      const id = slideMatch[1];
      return {
        provider: 'google-slides',
        embedUrl: `https://docs.google.com/presentation/d/${id}/embed?start=false&loop=false`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
        hint: tw('web.warn.drivePublicHint'),
      };
    }
  }

  // 4 & 5. Google Drive (archivos y carpetas)
  if (host === 'drive.google.com') {
    const folderMatch = path.match(/^\/drive\/(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]+)/);
    if (folderMatch) {
      const id = folderMatch[1];
      return {
        provider: 'google-drive-folder',
        embedUrl: `https://drive.google.com/embeddedfolderview?id=${id}#${driveFolderView}`,
        supportsEditMode: false,
        supportsFolderView: true,
        likelyBlocksIframe: false,
        hint: tw('web.warn.drivePublicHint'),
      };
    }
    if (/^\/embeddedfolderview\/?$/i.test(path)) {
      const id = parsed.searchParams.get('id');
      if (id && /^[A-Za-z0-9_-]+$/.test(id)) {
        return {
          provider: 'google-drive-folder',
          embedUrl: `https://drive.google.com/embeddedfolderview?id=${id}#${driveFolderView}`,
          supportsEditMode: false,
          supportsFolderView: true,
          likelyBlocksIframe: false,
          hint: tw('web.warn.drivePublicHint'),
        };
      }
    }

    const fileMatch = path.match(/^\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
    if (fileMatch) {
      return {
        provider: 'google-drive-file',
        embedUrl: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
        hint: tw('web.warn.drivePublicHint'),
      };
    }
    if (/^\/(?:open|uc)\/?$/i.test(path)) {
      const id = parsed.searchParams.get('id');
      if (id && /^[A-Za-z0-9_-]+$/.test(id)) {
        return {
          provider: 'google-drive-file',
          embedUrl: `https://drive.google.com/file/d/${id}/preview`,
          supportsEditMode: false,
          supportsFolderView: false,
          likelyBlocksIframe: false,
          hint: tw('web.warn.drivePublicHint'),
        };
      }
    }
  }

  // 6. Google Maps (M-1: dominios regionales, zoom sufijo `z`, decodificación única de place/)
  if (
    /^(?:www\.|maps\.)?google\.[a-z.]+$/i.test(host) &&
    (path.startsWith('/maps') || host.startsWith('maps.google.'))
  ) {
    if (path.startsWith('/maps/embed')) {
      return {
        provider: 'google-maps',
        embedUrl: originalUrl,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }

    const fullPathAndHash = `${path}${parsed.search}${parsed.hash}`;
    // Estricto: solo zoom numérico con sufijo `z` (ignora distancias en metros como `650m`)
    const coordZoomMatch = fullPathAndHash.match(
      /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z(?:[/?#,]|$)/
    );
    if (coordZoomMatch) {
      const lat = coordZoomMatch[1];
      const lng = coordZoomMatch[2];
      const z = Math.max(1, Math.min(21, Math.round(Number(coordZoomMatch[3]))));
      return {
        provider: 'google-maps',
        embedUrl: `https://maps.google.com/maps?q=${lat},${lng}&z=${z}&output=embed`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }

    const placeMatch = path.match(/\/maps\/place\/([^/?#]+)/);
    if (placeMatch?.[1]) {
      const decodedPlace = safeDecodeMapsPlace(placeMatch[1]);
      return {
        provider: 'google-maps',
        embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(decodedPlace)}&output=embed`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }

    const qParam = parsed.searchParams.get('q');
    if (qParam) {
      return {
        provider: 'google-maps',
        embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(qParam)}&output=embed`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }

    const coordNoZoomMatch = fullPathAndHash.match(
      /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:[,/?#]|$)/
    );
    if (coordNoZoomMatch) {
      const lat = coordNoZoomMatch[1];
      const lng = coordNoZoomMatch[2];
      return {
        provider: 'google-maps',
        embedUrl: `https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }

    return {
      provider: 'google-maps',
      embedUrl: originalUrl,
      supportsEditMode: false,
      supportsFolderView: false,
      likelyBlocksIframe: true,
      hint: tw('web.warn.likelyBlocked'),
    };
  }

  // 7. Figma
  if (host === 'figma.com' || host === 'www.figma.com') {
    if (path.startsWith('/embed')) {
      return {
        provider: 'figma',
        embedUrl: originalUrl,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }
    if (/^\/(file|design|proto|board|slides)\//.test(path)) {
      return {
        provider: 'figma',
        embedUrl: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(originalUrl)}`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }
  }

  // 8. YouTube
  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      const m = path.match(/^\/([A-Za-z0-9_-]{6,})/);
      if (m) videoId = m[1];
    } else if (path === '/watch') {
      const v = parsed.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{6,}$/.test(v)) videoId = v;
    } else {
      const m = path.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{6,})/);
      if (m) videoId = m[1];
    }
    if (videoId) {
      return {
        provider: 'youtube',
        embedUrl: `https://www.youtube.com/embed/${videoId}`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }
  }

  // 9. Vimeo
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const m = path.match(/^\/(?:video\/)?(\d+)/);
    if (m) {
      return {
        provider: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${m[1]}`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }
  }

  // 10. Miro
  if (host === 'miro.com' || host === 'www.miro.com') {
    if (path.startsWith('/app/live-embed/')) {
      return {
        provider: 'miro',
        embedUrl: originalUrl,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }
    const m = path.match(/^\/app\/board\/([^/?#]+)/);
    if (m?.[1]) {
      return {
        provider: 'miro',
        embedUrl: `https://miro.com/app/live-embed/${encodeURIComponent(m[1])}/?embedMode=view_only_without_ui`,
        supportsEditMode: false,
        supportsFolderView: false,
        likelyBlocksIframe: false,
      };
    }
  }

  // 11. PDF directo por URL
  if (/\.pdf$/i.test(path)) {
    return {
      provider: 'pdf',
      embedUrl: originalUrl,
      supportsEditMode: false,
      supportsFolderView: false,
      likelyBlocksIframe: false,
    };
  }

  // 12. Web estándar externa
  const isMapsShort = host === 'maps.app.goo.gl';
  const likelyBlocksIframe = LIKELY_BLOCKED_HOSTS.has(host);
  return {
    provider: 'web',
    embedUrl: originalUrl,
    supportsEditMode: false,
    supportsFolderView: false,
    likelyBlocksIframe,
    ...(isMapsShort
      ? { hint: tw('web.warn.mapsShortLink') }
      : likelyBlocksIframe
        ? { hint: tw('web.warn.likelyBlocked') }
        : {}),
  };
}

/**
 * Resuelve cualquier URL externa hacia su proveedor, URL embebible segura y capacidades.
 * Retorna `null` si la URL está vacía o no supera la validación `http`/`https` (`M-1`).
 */
export function resolveWebEmbed(
  rawUrl?: string,
  options?: ResolveWebEmbedOptions
): ResolvedWebEmbed | null {
  const originalUrl = normalizeExternalWebUrl(rawUrl);
  if (!originalUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(originalUrl);
  } catch {
    return null;
  }

  const mode: WebEmbedMode = options?.mode === 'edit' ? 'edit' : 'preview';
  const driveFolderView: DriveFolderViewMode =
    options?.driveFolderView === 'list' ? 'list' : 'grid';

  const resolved = resolveProviderEmbed(originalUrl, parsed, mode, driveFolderView);
  const blockedSameOrigin =
    isSameOriginWebUrl(originalUrl, options?.currentOrigin) ||
    isSameOriginWebUrl(resolved.embedUrl, options?.currentOrigin);

  return {
    provider: resolved.provider,
    providerLabel: getProviderLabel(resolved.provider),
    badgeColor: PROVIDER_COLORS[resolved.provider],
    originalUrl,
    embedUrl: resolved.embedUrl,
    hostname: parsed.hostname.replace(/^www\./i, ''),
    supportsEditMode: resolved.supportsEditMode,
    supportsFolderView: resolved.supportsFolderView,
    blockedSameOrigin,
    likelyBlocksIframe: resolved.likelyBlocksIframe,
    ...(blockedSameOrigin
      ? { hint: tw('web.warn.sameOrigin') }
      : resolved.hint
        ? { hint: resolved.hint }
        : {}),
  };
}

/**
 * Proyecta las dimensiones visuales efectivas de una tarjeta `webpage` sin mutar el tamaño
 * expandido persistido (`C-1` / `C-2` / `M-2`).
 * Cuando `obj.webBookmarkOnly === true`, fuerza siempre bounds colapsados.
 */
export function projectWebpageObjectBounds(
  obj: LienzoObject,
  isExpanded: boolean,
  options?: { editingUrl?: boolean }
): LienzoObject {
  if (obj.type !== 'webpage') return obj;
  const effectivelyExpanded = isExpanded && !obj.webBookmarkOnly;
  if (effectivelyExpanded) return obj;

  const baseWidth = Number.isFinite(obj.width) && obj.width > 0 ? obj.width : WEB_COLLAPSED_MAX_WIDTH;
  const collapsedWidth = Math.max(
    WEB_COLLAPSED_MIN_WIDTH,
    Math.min(WEB_COLLAPSED_MAX_WIDTH, Math.round(baseWidth))
  );
  const hasUrl = Boolean(obj.url && obj.url.trim().length > 0);
  const collapsedHeight =
    !hasUrl || options?.editingUrl ? WEB_COLLAPSED_EMPTY_HEIGHT : WEB_COLLAPSED_HEIGHT;

  if (obj.width === collapsedWidth && obj.height === collapsedHeight) {
    return obj;
  }
  return {
    ...obj,
    width: collapsedWidth,
    height: collapsedHeight,
  };
}

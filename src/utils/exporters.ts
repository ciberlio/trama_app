import {
  getMediaRecord,
  isMediaUri,
  listMediaRecords,
  saveMediaBlob,
} from '../data/mediaStore';
import {
  collectReferencedMediaUris,
  migrateWorkspace,
  type WeaveCardNode,
  type WeaveSpace,
  type WorkspaceState,
} from '../data/store';
import { getPriorityLabel, getStatusLabel } from '../i18n/es';
import {
  createEmptyLienzoState,
  type HiloLienzoState,
  type LienzoConnector,
  type LienzoObject,
} from '../types/lienzo';
import { newId, remapIds } from './ids';
import { remapLienzoObjectColors } from './paletteRemap';

export const MEDIA_SIZE_WARN_BYTES = 50 * 1024 * 1024; // 50 MB (M5)

export interface BackupMediaStats {
  totalCount: number;
  videoCount: number;
  totalBytes: number;
  nonVideoBytes: number;
  videoBytes: number;
}

export interface EmbeddedMediaEntry {
  mimeType: string;
  dataUrl: string;
}

export interface TramaBackupPayload {
  format: 'trama-backup';
  version: 1;
  exportedAt: string;
  includesMedia: boolean;
  excludedVideos?: boolean;
  workspace: WorkspaceState;
  media?: Record<string, EmbeddedMediaEntry>;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function slugifyFilename(title: string, fallback = 'hilo'): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeCsvCell(val: string): string {
  return `"${String(val).replace(/"/g, '""')}"`;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(reader.error ?? new Error('Failed to encode media blob'));
      reader.readAsDataURL(blob);
    });
  }
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(bin);
  return `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([], { type: fallbackMime });
  }
  const meta = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;]+)/i.exec(meta);
  const mime = mimeMatch?.[1] || fallbackMime;
  const isBase64 = /;base64/i.test(meta);

  if (!isBase64) {
    return new Blob([decodeURIComponent(body)], { type: mime });
  }

  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

// ============================================================================
// 1. RESPALDO UNIFICADO TRAMA (.json) + MULTIMEDIA (P2 / M5)
// ============================================================================

export async function estimateBackupMediaStats(
  state: WorkspaceState
): Promise<BackupMediaStats> {
  const referenced = collectReferencedMediaUris(state);
  if (referenced.size === 0) {
    return {
      totalCount: 0,
      videoCount: 0,
      totalBytes: 0,
      nonVideoBytes: 0,
      videoBytes: 0,
    };
  }

  try {
    const records = await listMediaRecords();
    let totalCount = 0;
    let videoCount = 0;
    let totalBytes = 0;
    let nonVideoBytes = 0;
    let videoBytes = 0;

    for (const rec of records) {
      if (!referenced.has(rec.uri)) continue;
      totalCount += 1;
      totalBytes += rec.size;
      if (rec.mimeType.startsWith('video/')) {
        videoCount += 1;
        videoBytes += rec.size;
      } else {
        nonVideoBytes += rec.size;
      }
    }

    return { totalCount, videoCount, totalBytes, nonVideoBytes, videoBytes };
  } catch {
    return {
      totalCount: 0,
      videoCount: 0,
      totalBytes: 0,
      nonVideoBytes: 0,
      videoBytes: 0,
    };
  }
}

export async function buildTramaBackupPayload(
  state: WorkspaceState,
  options: { includeMedia: boolean; excludeVideos?: boolean }
): Promise<TramaBackupPayload> {
  const media: Record<string, EmbeddedMediaEntry> = {};

  if (options.includeMedia) {
    const referenced = collectReferencedMediaUris(state);
    for (const uri of referenced) {
      try {
        const rec = await getMediaRecord(uri);
        if (!rec) continue;
        if (options.excludeVideos && rec.mimeType.startsWith('video/')) continue;
        const dataUrl = await blobToDataUrl(rec.blob);
        media[uri] = { mimeType: rec.mimeType, dataUrl };
      } catch {
        // Ignorar blobs faltantes o inaccesibles
      }
    }
  }

  return {
    format: 'trama-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    includesMedia: options.includeMedia,
    excludedVideos: options.includeMedia ? Boolean(options.excludeVideos) : undefined,
    workspace: state,
    ...(Object.keys(media).length > 0 ? { media } : {}),
  };
}

function rewriteMediaUrisInWorkspace(
  state: WorkspaceState,
  uriMap: Map<string, string>
): WorkspaceState {
  if (uriMap.size === 0) return state;
  const swap = (u: string | undefined): string | undefined => {
    if (!u || !isMediaUri(u)) return u;
    return uriMap.get(u) ?? u;
  };

  return {
    ...state,
    weaves: state.weaves.map((w) => ({
      ...w,
      nodes: w.nodes.map((n) =>
        n.media?.url
          ? { ...n, media: { ...n.media, url: swap(n.media.url) ?? n.media.url } }
          : n
      ),
      lienzo: w.lienzo
        ? {
            ...w.lienzo,
            objects: w.lienzo.objects.map((o) =>
              o.url ? { ...o, url: swap(o.url) } : o
            ),
          }
        : w.lienzo,
    })),
    pocket: state.pocket.map((item) => ({
      ...item,
      url: swap(item.url),
      lienzoObject: item.lienzoObject?.url
        ? { ...item.lienzoObject, url: swap(item.lienzoObject.url) }
        : item.lienzoObject,
      card: item.card?.media?.url
        ? {
            ...item.card,
            media: {
              ...item.card.media,
              url: swap(item.card.media.url) ?? item.card.media.url,
            },
          }
        : item.card,
    })),
    ...(state.customPatterns
      ? {
          customPatterns: state.customPatterns.map((pat) => ({
            ...pat,
            hilos: pat.hilos.map((h) => ({
              ...h,
              nodes: h.nodes.map((n) =>
                n.media?.url
                  ? { ...n, media: { ...n.media, url: swap(n.media.url) ?? n.media.url } }
                  : n
              ),
              lienzo: h.lienzo
                ? {
                    ...h.lienzo,
                    objects: h.lienzo.objects.map((o) =>
                      o.url ? { ...o, url: swap(o.url) } : o
                    ),
                  }
                : h.lienzo,
            })),
          })),
        }
      : {}),
  };
}

export async function rehydrateTramaBackup(
  raw: unknown,
  saveBlobImpl: typeof saveMediaBlob = saveMediaBlob
): Promise<WorkspaceState> {
  const obj = raw as Record<string, unknown>;
  const rawWorkspace =
    obj && typeof obj === 'object' && obj.format === 'trama-backup' && obj.workspace
      ? obj.workspace
      : raw;

  const migrated = migrateWorkspace(rawWorkspace);

  const rawMedia =
    obj && typeof obj === 'object' && obj.media && typeof obj.media === 'object'
      ? (obj.media as Record<string, EmbeddedMediaEntry>)
      : null;

  if (!rawMedia) return migrated;

  const uriMap = new Map<string, string>();
  for (const [oldUri, entry] of Object.entries(rawMedia)) {
    if (!isMediaUri(oldUri) || !entry || typeof entry.dataUrl !== 'string') continue;
    try {
      const blob = dataUrlToBlob(entry.dataUrl, entry.mimeType);
      const saved = await saveBlobImpl(blob);
      uriMap.set(oldUri, saved.uri);
    } catch {
      // Continuar con el resto si IndexedDB no está disponible
    }
  }

  return rewriteMediaUrisInWorkspace(migrated, uriMap);
}

// ============================================================================
// 2. IMPORTADORES EXPLÍCITOS EN EL HUB (P4: TRAMA / BoardOS / Mind Weaver)
// ============================================================================

export type DetectedJsonImportKind = 'trama' | 'trama-patron' | 'boardos' | 'unknown';

export function detectJsonImportKind(raw: unknown): DetectedJsonImportKind {
  if (!raw || typeof raw !== 'object') return 'unknown';
  const obj = raw as Record<string, unknown>;
  if (obj.format === 'trama-backup' && obj.workspace) return 'trama';
  if (obj.format === 'trama-patron' && obj.pattern && typeof obj.pattern === 'object') {
    return 'trama-patron';
  }
  if (Array.isArray(obj.weaves)) return 'trama';

  const nestedBoard =
    obj.board && typeof obj.board === 'object'
      ? (obj.board as Record<string, unknown>)
      : null;
  if (Array.isArray(obj.objects) || (nestedBoard && Array.isArray(nestedBoard.objects))) {
    return 'boardos';
  }
  return 'unknown';
}

export function parseBoardOsJsonToHilo(
  raw: unknown,
  fallbackTitle = 'Tablero importado'
): { title: string; lienzo: HiloLienzoState } {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const src =
    obj.board && typeof obj.board === 'object'
      ? (obj.board as Record<string, unknown>)
      : obj;

  const rawTitle =
    typeof src.title === 'string' && src.title.trim()
      ? src.title.trim()
      : typeof src.name === 'string' && src.name.trim()
        ? src.name.trim()
        : fallbackTitle;

  const rawObjects = Array.isArray(src.objects) ? (src.objects as LienzoObject[]) : [];
  const rawConnectors = Array.isArray(src.connectors)
    ? (src.connectors as LienzoConnector[])
    : [];

  const paletteObjects = rawObjects.map((o) => remapLienzoObjectColors(o));
  const { objects, connectors } = remapIds(paletteObjects, rawConnectors);

  return {
    title: rawTitle,
    lienzo: {
      ...createEmptyLienzoState(),
      objects,
      connectors,
    },
  };
}

export interface MindWeaverFileImportResult {
  title: string;
  nodes: WeaveCardNode[];
  fidelityNotice: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseMindWeaverFileToCards(
  filename: string,
  content: string,
  now: number = Date.now()
): MindWeaverFileImportResult {
  const ext = filename.split('.').pop()?.toLowerCase() ?? 'md';
  const baseName = filename.replace(/\.[^.]+$/, '') || 'Hilo importado';
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const nodes: WeaveCardNode[] = [];

  const mkCard = (title: string, notes: string, idx: number, extra?: Partial<WeaveCardNode>): WeaveCardNode => ({
    id: newId('imp'),
    title: title.slice(0, 120) || `Elemento ${idx + 1}`,
    notes: notes.slice(0, 600),
    x: 140 + (idx % 4) * 270,
    y: 120 + Math.floor(idx / 4) * 175,
    width: 240,
    color: '#f4e8d0',
    status: 'Backlog',
    priority: 'Medium',
    startDate: todayIso,
    dueDate: todayIso,
    tags: ['importado'],
    kind: 'card',
    createdAt: now,
    updatedAt: now,
    ...extra,
  });

  if (ext === 'csv') {
    const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    lines.slice(1).forEach((line, idx) => {
      const cols = parseCsvLine(line);
      if (!cols[0]) return;
      const rawStatus = cols[2]?.toLowerCase();
      const status =
        rawStatus === 'done' || rawStatus === 'completado'
          ? 'Done'
          : rawStatus === 'in progress' || rawStatus === 'en progreso'
            ? 'In Progress'
            : 'Backlog';
      const rawPrio = cols[3]?.toLowerCase();
      const priority =
        rawPrio === 'high' || rawPrio === 'alta'
          ? 'High'
          : rawPrio === 'low' || rawPrio === 'baja'
            ? 'Low'
            : 'Medium';
      nodes.push(
        mkCard(cols[0], cols[1] ?? '', idx, {
          status,
          priority,
          startDate: cols[4] && /^\d{4}-\d{2}-\d{2}$/.test(cols[4]) ? cols[4] : todayIso,
          dueDate: cols[5] && /^\d{4}-\d{2}-\d{2}$/.test(cols[5]) ? cols[5] : todayIso,
        })
      );
    });
    return {
      title: baseName,
      nodes,
      fidelityNotice:
        'Importado desde CSV: no conserva posiciones espaciales ni enlaces entre tarjetas.',
    };
  }

  if (ext === 'opml' || ext === 'xml') {
    const regex = /<outline\b[^>]*\btext="([^"]+)"(?:[^>]*\b_note="([^"]*)")?/gi;
    let m: RegExpExecArray | null;
    let idx = 0;
    while ((m = regex.exec(content)) !== null) {
      const title = m[1]
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
      const note = (m[2] ?? '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
      if (title.trim()) {
        nodes.push(mkCard(title.trim(), note.trim(), idx));
        idx += 1;
      }
    }
    return {
      title: baseName,
      nodes,
      fidelityNotice:
        'Importado desde OPML: los nodos se importan planos sin jerarquía anidada.',
    };
  }

  // Markdown / texto
  const lines = content.split(/\r?\n/);
  let docTitle = baseName;
  let currentTitle: string | null = null;
  let currentNotes: string[] = [];

  const flushCurrent = () => {
    if (currentTitle) {
      nodes.push(mkCard(currentTitle, currentNotes.join('\n').trim(), nodes.length));
    }
    currentTitle = null;
    currentNotes = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('# ') && nodes.length === 0 && !currentTitle) {
      docTitle = line.slice(2).trim() || baseName;
    } else if (/^#{2,6}\s+/.test(line)) {
      flushCurrent();
      currentTitle = line.replace(/^#{2,6}\s+/, '').trim();
    } else if (!currentTitle && /^[-*]\s+/.test(line)) {
      nodes.push(mkCard(line.replace(/^[-*]\s+/, '').trim(), '', nodes.length));
    } else if (currentTitle) {
      currentNotes.push(line);
    } else {
      nodes.push(mkCard(line, '', nodes.length));
    }
  }
  flushCurrent();

  return {
    title: docTitle,
    nodes,
    fidelityNotice:
      'Importado desde Markdown: las tarjetas se disponen en cuadrícula automática.',
  };
}

export function parseMindWeaverStorageJson(jsonText: string): WorkspaceState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch {
    throw new Error('El texto pegado no es un JSON válido. Verifica que copiaste el contenido completo.');
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as Record<string, unknown>).weaves)) {
    throw new Error('El texto pegado no corresponde a un espacio de trabajo compatible para migración.');
  }
  return migrateWorkspace(parsed);
}

// ============================================================================
// 3. EXPORTADORES POR HILO (.md, .csv, .opml, .mmd, .ics, .svg, .png)
//    Sin pseudo-exportaciones .docx/.pptx (D10 / Etapa 4)
// ============================================================================

export function exportHiloToMarkdown(weave: WeaveSpace): string {
  const lines: string[] = [`# ${weave.title}`, ''];
  if (weave.description) {
    lines.push(weave.description, '');
  }
  for (const n of weave.nodes) {
    lines.push(`## ${n.title}`);
    lines.push(
      `- Estado: ${getStatusLabel(n.status)} | Prioridad: ${getPriorityLabel(n.priority)} | Inicio: ${n.startDate} | Vencimiento: ${n.dueDate}`
    );
    if (n.label) lines.push(`- Etiqueta: ${n.label}`);
    if (n.tags.length > 0) lines.push(`- Tags: ${n.tags.join(', ')}`);
    if (n.notes) lines.push('', n.notes);
    if (n.checklist && n.checklist.length > 0) {
      lines.push('');
      for (const chk of n.checklist) {
        lines.push(`- [${chk.done ? 'x' : ' '}] ${chk.text}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function exportHiloToCsv(weave: WeaveSpace): string {
  const header = 'Título,Notas,Estado,Prioridad,Inicio,Vencimiento,Etiqueta,Tags,ID,ConectadoCon';
  const outgoing = new Map<string, string[]>();
  for (const edge of weave.edges) {
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge.target);
    outgoing.set(edge.source, list);
  }
  const rows = weave.nodes.map((n) =>
    [
      n.title,
      n.notes,
      getStatusLabel(n.status),
      getPriorityLabel(n.priority),
      n.startDate,
      n.dueDate,
      n.label ?? '',
      n.tags.join(';'),
      n.id,
      (outgoing.get(n.id) ?? []).join(';'),
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [header, ...rows].join('\n');
}

export function exportHiloToOpml(weave: WeaveSpace): string {
  const nodeById = new Map(weave.nodes.map((n) => [n.id, n]));
  const childrenMap = new Map<string, string[]>();
  const hasParent = new Set<string>();

  for (const edge of weave.edges) {
    if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    const list = childrenMap.get(edge.source) ?? [];
    if (!list.includes(edge.target)) {
      list.push(edge.target);
      childrenMap.set(edge.source, list);
    }
    hasParent.add(edge.target);
  }

  const visited = new Set<string>();
  const renderNode = (id: string, depth: number): string => {
    if (visited.has(id)) return '';
    const node = nodeById.get(id);
    if (!node) return '';
    visited.add(id);

    const indent = '  '.repeat(depth);
    const attrs = [
      `text="${escapeXml(node.title)}"`,
      `_note="${escapeXml(node.notes)}"`,
      `_status="${escapeXml(getStatusLabel(node.status))}"`,
      `_priority="${escapeXml(getPriorityLabel(node.priority))}"`,
      node.startDate ? `_start="${escapeXml(node.startDate)}"` : '',
      node.dueDate ? `_due="${escapeXml(node.dueDate)}"` : '',
      node.label ? `_label="${escapeXml(node.label)}"` : '',
      node.tags.length > 0 ? `_tags="${escapeXml(node.tags.join(';'))}"` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const kids = (childrenMap.get(id) ?? [])
      .map((kidId) => renderNode(kidId, depth + 1))
      .filter(Boolean);

    if (kids.length === 0) {
      return `${indent}<outline ${attrs}/>`;
    }
    return `${indent}<outline ${attrs}>\n${kids.join('\n')}\n${indent}</outline>`;
  };

  const roots = weave.nodes.filter((n) => !hasParent.has(n.id));
  const lines: string[] = [];
  for (const r of roots) {
    const out = renderNode(r.id, 2);
    if (out) lines.push(out);
  }
  for (const n of weave.nodes) {
    if (!visited.has(n.id)) {
      const out = renderNode(n.id, 2);
      if (out) lines.push(out);
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>${escapeXml(weave.title)}</title></head>\n  <body>\n${lines.join('\n')}\n  </body>\n</opml>`;
}

export function exportHiloToMermaidMindmap(weave: WeaveSpace): string {
  const safeRoot = weave.title.replace(/[()[\]]/g, '');
  return [
    'mindmap',
    `  root((${safeRoot}))`,
    ...weave.nodes.map((n) => `    ${n.title.replace(/[()[\]]/g, '')}`),
  ].join('\n');
}

export function exportHiloToMermaidFlowchart(weave: WeaveSpace): string {
  const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');
  return [
    'flowchart LR',
    ...weave.nodes.map(
      (n) => `  ${safeId(n.id)}["${n.title.replace(/"/g, "'")}"]`
    ),
    ...weave.edges.map((ed) => {
      const label = ed.label ? `|${ed.label.replace(/\|/g, '/')}|` : '';
      return `  ${safeId(ed.source)} -->${label} ${safeId(ed.target)}`;
    }),
  ].join('\n');
}

function toIcsDate(isoDate: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  return isoDate.replace(/-/g, '');
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function exportHiloToIcs(weave: WeaveSpace): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const events: string[] = [];

  for (const n of weave.nodes) {
    const due = toIcsDate(n.dueDate) ?? toIcsDate(n.startDate);
    if (!due) continue;
    const start = toIcsDate(n.startDate) ?? due;
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:${n.id}@trama.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${start}`,
        `DTEND;VALUE=DATE:${due}`,
        `SUMMARY:${escapeIcsText(n.title)}`,
        `DESCRIPTION:${escapeIcsText(`${getStatusLabel(n.status)} · ${getPriorityLabel(n.priority)}${n.notes ? `\n${n.notes}` : ''}`)}`,
        'END:VEVENT',
      ].join('\r\n')
    );
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TRAMA//Calendario Local//ES',
    `X-WR-CALNAME:${escapeIcsText(weave.title)}`,
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}

export function exportHiloToSvg(weave: WeaveSpace): {
  svg: string;
  width: number;
  height: number;
} {
  const pad = 60;
  const nodeW = 240;
  const nodeH = 96;

  if (weave.nodes.length === 0) {
    return {
      width: 800,
      height: 400,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400" viewBox="0 0 800 400"><rect width="800" height="400" fill="#f2e1c1"/><text x="400" y="200" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="bold" fill="#2f2419">${escapeXml(weave.title)}</text></svg>`,
    };
  }

  const minX = Math.min(...weave.nodes.map((n) => n.x));
  const minY = Math.min(...weave.nodes.map((n) => n.y));
  const maxX = Math.max(...weave.nodes.map((n) => n.x + (n.width ?? nodeW)));
  const maxY = Math.max(...weave.nodes.map((n) => n.y + nodeH));

  const width = Math.max(800, Math.round(maxX - minX + pad * 2));
  const height = Math.max(500, Math.round(maxY - minY + pad * 2));
  const ox = pad - minX;
  const oy = pad - minY;

  const nodeMap = new Map(weave.nodes.map((n) => [n.id, n]));
  const edgePaths = weave.edges
    .map((ed) => {
      const a = nodeMap.get(ed.source);
      const b = nodeMap.get(ed.target);
      if (!a || !b) return '';
      const x1 = Math.round(a.x + ox + (a.width ?? nodeW) / 2);
      const y1 = Math.round(a.y + oy + nodeH / 2);
      const x2 = Math.round(b.x + ox + (b.width ?? nodeW) / 2);
      const y2 = Math.round(b.y + oy + nodeH / 2);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#c99e6d" stroke-width="2"/>`;
    })
    .join('');

  const cardRects = weave.nodes
    .map((n) => {
      const x = Math.round(n.x + ox);
      const y = Math.round(n.y + oy);
      const w = Math.round(n.width ?? nodeW);
      const fill = n.color || '#fffaf2';
      return `<g><rect x="${x}" y="${y}" width="${w}" height="${nodeH}" rx="14" fill="${escapeXml(fill)}" stroke="#d6c3a5" stroke-width="1.5"/><text x="${x + 14}" y="${y + 30}" font-family="sans-serif" font-size="13" font-weight="700" fill="#2f2419">${escapeXml(n.title.slice(0, 32))}</text><text x="${x + 14}" y="${y + 52}" font-family="sans-serif" font-size="11" fill="#7a6855">${escapeXml(getStatusLabel(n.status))} · ${escapeXml(getPriorityLabel(n.priority))}</text><text x="${x + 14}" y="${y + 74}" font-family="sans-serif" font-size="10" fill="#8f7868">${escapeXml(n.notes.slice(0, 36))}</text></g>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#f2e1c1"/>${edgePaths}${cardRects}</svg>`;
  return { svg, width, height };
}

export function exportSvgStringToPng(
  svgString: string,
  filename: string,
  width: number,
  height: number
): void {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f2e1c1';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

export function exportSvgElementToSvg(svgEl: SVGSVGElement, filename: string): void {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const serialized = new XMLSerializer().serializeToString(clone);
  downloadTextFile(filename, serialized, 'image/svg+xml;charset=utf-8');
}

export function exportSvgElementToPng(svgEl: SVGSVGElement, filename: string): void {
  const rect = svgEl.getBoundingClientRect();
  const w = Math.max(300, Math.round(rect.width || 600));
  const h = Math.max(200, Math.round(rect.height || 400));
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  const serialized = new XMLSerializer().serializeToString(clone);
  exportSvgStringToPng(serialized, filename, w * 2, h * 2);
}

import {
  cloneCardLabels,
  type CardLabelDef,
  type HiloViewMode,
  type NodePriority,
  type NodeStatus,
  type ViewLens,
  type WeaveCardNode,
  type WeaveEdge,
  type WeaveSpace,
  type WeaveStroke,
} from '../data/store';
import {
  createEmptyLienzoState,
  type HiloLienzoState,
  type LienzoObject,
  type WorkspaceComment,
} from '../types/lienzo';
import { newId, remapIds } from './ids';
import { remapLienzoObjectColors } from './paletteRemap';

export interface TramaHiloExportPayload {
  format: 'trama-hilo';
  version: 1;
  exportedAt: string;
  hilo: {
    title: string;
    description: string;
    lastView?: ViewLens;
    lastMode?: HiloViewMode;
    nodes: WeaveCardNode[];
    edges: WeaveEdge[];
    strokes: WeaveStroke[];
    comments?: WorkspaceComment[];
    cardLabels?: CardLabelDef[];
    lienzo: HiloLienzoState;
  };
}

export type HiloImportResult =
  | {
      kind: 'cards-graph';
      title: string;
      description?: string;
      nodes: WeaveCardNode[];
      edges: WeaveEdge[];
      strokes?: WeaveStroke[];
      comments?: WorkspaceComment[];
      cardLabels?: CardLabelDef[];
      lienzo?: HiloLienzoState;
      preserveLayout?: boolean;
      fidelityNotice: string;
    }
  | {
      kind: 'lienzo-only';
      title: string;
      lienzo: HiloLienzoState;
      fidelityNotice: string;
    }
  | {
      kind: 'full-backup-redirect';
      message: string;
    }
  | {
      kind: 'error';
      message: string;
    };

const BINARY_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'ico',
  'svgz',
  'pdf',
  'zip',
  'gz',
  'tar',
  '7z',
  'rar',
  'mp3',
  'wav',
  'ogg',
  'mp4',
  'mov',
  'webm',
  'avi',
  'exe',
  'dll',
  'woff',
  'woff2',
  'ttf',
  'otf',
  'bin',
]);

export function isLikelyBinaryContent(text: string, filename = ''): boolean {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (ext && BINARY_EXTENSIONS.has(ext)) return true;

  if (
    text.startsWith('\u0089PNG') ||
    text.startsWith('\uFFFD' + 'PNG') ||
    text.startsWith('%PDF-') ||
    text.startsWith('PK\u0003\u0004') ||
    text.startsWith('GIF87a') ||
    text.startsWith('GIF89a')
  ) {
    return true;
  }

  const sampleLen = Math.min(text.length, 1024);
  if (sampleLen === 0) return false;

  let suspicious = 0;
  for (let i = 0; i < sampleLen; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0) return true;
    if (code === 0xfffd) {
      suspicious += 1;
      continue;
    }
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
      suspicious += 1;
    }
  }
  return suspicious / sampleLen > 0.08;
}

export function exportHiloCompleteJson(weave: WeaveSpace): string {
  const rawLienzo = weave.lienzo ?? createEmptyLienzoState();
  // R2-M2: limpiar sourceHiloId auto-referencial (=== weave.id) para portabilidad de bloques vivos y Nudos
  const portableLienzo: HiloLienzoState = {
    ...rawLienzo,
    objects: rawLienzo.objects.map((obj) => {
      let next = obj;
      if (obj.sourceHiloId === weave.id) {
        next = { ...next, sourceHiloId: undefined };
      }
      if (obj.chartBinding?.sourceHiloId === weave.id) {
        next = {
          ...next,
          chartBinding: { ...obj.chartBinding, sourceHiloId: undefined },
        };
      }
      return next;
    }),
  };

  const payload: TramaHiloExportPayload = {
    format: 'trama-hilo',
    version: 1,
    exportedAt: new Date().toISOString(),
    hilo: {
      title: weave.title,
      description: weave.description,
      lastView: weave.lastView,
      lastMode: weave.lastMode,
      nodes: weave.nodes,
      edges: weave.edges,
      strokes: weave.strokes,
      comments: weave.comments ?? [],
      ...(weave.cardLabels && weave.cardLabels.length > 0
        ? { cardLabels: cloneCardLabels(weave.cardLabels) }
        : {}),
      lienzo: portableLienzo,
    },
  };
  return JSON.stringify(payload, null, 2);
}

function parseStatusValue(raw: string | undefined): NodeStatus {
  const norm = (raw ?? '').trim().toLowerCase();
  if (norm === 'done' || norm === 'completado' || norm === 'hecho') return 'Done';
  if (norm === 'in progress' || norm === 'en progreso' || norm === 'en curso') {
    return 'In Progress';
  }
  return 'Backlog';
}

function parsePriorityValue(raw: string | undefined): NodePriority {
  const norm = (raw ?? '').trim().toLowerCase();
  if (norm === 'high' || norm === 'alta') return 'High';
  if (norm === 'low' || norm === 'baja') return 'Low';
  return 'Medium';
}

function parseIsoDateOrFallback(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : fallback;
}

function parseCsvLineQuoted(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function makeImportedCard(
  title: string,
  notes: string,
  idx: number,
  now: number,
  extra?: Partial<WeaveCardNode>
): WeaveCardNode {
  const todayIso = new Date(now).toISOString().slice(0, 10);
  return {
    id: newId('imp'),
    title: title.trim().slice(0, 140) || `Elemento ${idx + 1}`,
    notes: notes.trim().slice(0, 1200),
    x: 140 + (idx % 4) * 280,
    y: 120 + Math.floor(idx / 4) * 185,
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
  };
}

/**
 * Ordena un grafo de nodos por niveles topológicos (BFS desde raíces) para evitar superposiciones.
 */
function layoutGraphByLevels(nodes: WeaveCardNode[], edges: WeaveEdge[]): WeaveCardNode[] {
  if (nodes.length === 0) return nodes;
  if (edges.length === 0) {
    return nodes.map((n, idx) => ({
      ...n,
      x: 140 + (idx % 4) * 280,
      y: 120 + Math.floor(idx / 4) * 185,
    }));
  }

  const incoming = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    incoming.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (!adj.has(e.source) || !incoming.has(e.target)) continue;
    adj.get(e.source)!.push(e.target);
    incoming.set(e.target, (incoming.get(e.target) ?? 0) + 1);
  }

  const levelOf = new Map<string, number>();
  const queue: string[] = [];
  for (const n of nodes) {
    if ((incoming.get(n.id) ?? 0) === 0) {
      levelOf.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (queue.length === 0) {
    levelOf.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curLevel = levelOf.get(cur) ?? 0;
    for (const next of adj.get(cur) ?? []) {
      if (!levelOf.has(next)) {
        levelOf.set(next, curLevel + 1);
        queue.push(next);
      }
    }
  }

  // Nodos desconectados o en ciclos
  let maxLevel = 0;
  for (const lv of levelOf.values()) {
    if (lv > maxLevel) maxLevel = lv;
  }
  for (const n of nodes) {
    if (!levelOf.has(n.id)) {
      levelOf.set(n.id, 0);
    }
  }

  const rowsByLevel = new Map<number, number>();
  return nodes.map((n) => {
    const lv = levelOf.get(n.id) ?? 0;
    const row = rowsByLevel.get(lv) ?? 0;
    rowsByLevel.set(lv, row + 1);
    return {
      ...n,
      x: 140 + lv * 310,
      y: 120 + row * 190,
    };
  });
}

function cleanMermaidLabel(raw: string): string {
  let s = raw.trim();
  const pairs: [string, string][] = [
    ['((', '))'],
    ['([', '])'],
    ['[[', ']]'],
    ['{{', '}}'],
    ['[', ']'],
    ['(', ')'],
    ['{', '}'],
  ];
  for (const [open, close] of pairs) {
    if (s.startsWith(open) && s.endsWith(close) && s.length > open.length + close.length) {
      s = s.slice(open.length, -close.length).trim();
      break;
    }
  }
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function parseMermaidToken(token: string): { key: string; label?: string } | null {
  const trimmed = token.trim().replace(/;$/, '').trim();
  if (!trimmed) return null;
  const match = /^([A-Za-z0-9_.-]+)\s*(\(\(.*\)\)|\(\[.*\]\)|\[\[.*\]\]|\{\{.*\}\}|\[.*\]|\(.*\)|\{.*\})$/.exec(
    trimmed
  );
  if (match) {
    return { key: match[1], label: cleanMermaidLabel(match[2]) };
  }
  if (/^[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return { key: trimmed };
  }
  return null;
}

function parseMermaid(
  baseName: string,
  content: string,
  now: number
): HiloImportResult {
  const rawLines = content.split(/\r?\n/);
  const firstMeaningful = rawLines.find((l) => l.trim().length > 0 && !l.trim().startsWith('%%'))?.trim() ?? '';

  // 1) Mermaid mindmap (jerarquía por indentación)
  if (/^mindmap\b/i.test(firstMeaningful)) {
    const nodes: WeaveCardNode[] = [];
    const edges: WeaveEdge[] = [];
    const stack: { indent: number; id: string }[] = [];

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed || /^mindmap\b/i.test(trimmed) || trimmed.startsWith('%%')) continue;
      const indent = rawLine.replace(/\t/g, '  ').search(/\S/);
      let label = trimmed;
      if (/^root\s*[\(\[\{]/.test(label)) {
        label = cleanMermaidLabel(label.replace(/^root\s*/, ''));
      } else {
        label = cleanMermaidLabel(label);
      }
      if (!label) continue;

      const card = makeImportedCard(label, '', nodes.length, now);
      nodes.push(card);

      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }
      if (stack.length > 0) {
        edges.push({
          id: newId('edge'),
          source: stack[stack.length - 1].id,
          target: card.id,
        });
      }
      stack.push({ indent, id: card.id });
    }

    if (nodes.length === 0) {
      return {
        kind: 'error',
        message: 'No se encontraron nodos válidos en el mapa Mermaid (.mmd).',
      };
    }

    return {
      kind: 'cards-graph',
      title: nodes[0]?.title || baseName,
      nodes: layoutGraphByLevels(nodes, edges),
      edges,
      preserveLayout: true,
      fidelityNotice: `Diagrama Mermaid importado (${nodes.length} tarjetas y ${edges.length} conexiones).`,
    };
  }

  // 2) Mermaid flowchart / graph
  const nodeByKey = new Map<string, WeaveCardNode>();
  const orderedNodes: WeaveCardNode[] = [];
  const edges: WeaveEdge[] = [];
  const edgeDedup = new Set<string>();

  const ensureNode = (key: string, label?: string): WeaveCardNode => {
    const existing = nodeByKey.get(key);
    if (existing) {
      if (label && existing.title === key) {
        existing.title = label;
      }
      return existing;
    }
    const created = makeImportedCard(label || key, '', orderedNodes.length, now);
    nodeByKey.set(key, created);
    orderedNodes.push(created);
    return created;
  };

  const edgeOpRegex = /(-->|-.->|==>|---|-\.-)\s*(?:\|([^|]+)\|)?/;

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (
      !line ||
      line.startsWith('%%') ||
      /^(flowchart|graph|subgraph|end|classDef|class|style|linkStyle|click)\b/i.test(line)
    ) {
      continue;
    }

    if (edgeOpRegex.test(line)) {
      // Soportar cadenas A --> B --> C y etiquetas A -->|texto| B
      const parts: { token: string; label?: string }[] = [];
      let remaining = line;
      while (remaining.length > 0) {
        const m = edgeOpRegex.exec(remaining);
        if (!m || m.index === undefined) {
          parts.push({ token: remaining.trim() });
          break;
        }
        const left = remaining.slice(0, m.index).trim();
        const edgeLabel = m[2]?.trim();
        parts.push({ token: left, label: edgeLabel });
        remaining = remaining.slice(m.index + m[0].length).trim();
      }

      for (let i = 0; i < parts.length - 1; i += 1) {
        const srcParsed = parseMermaidToken(parts[i].token);
        const tgtParsed = parseMermaidToken(parts[i + 1].token);
        if (!srcParsed || !tgtParsed) continue;
        const srcNode = ensureNode(srcParsed.key, srcParsed.label);
        const tgtNode = ensureNode(tgtParsed.key, tgtParsed.label);
        const dedupKey = `${srcNode.id}->${tgtNode.id}:${parts[i].label ?? ''}`;
        if (!edgeDedup.has(dedupKey)) {
          edgeDedup.add(dedupKey);
          edges.push({
            id: newId('edge'),
            source: srcNode.id,
            target: tgtNode.id,
            ...(parts[i].label ? { label: parts[i].label } : {}),
          });
        }
      }
      continue;
    }

    const solo = parseMermaidToken(line);
    if (solo) {
      ensureNode(solo.key, solo.label);
    }
  }

  if (orderedNodes.length === 0) {
    return {
      kind: 'error',
      message: 'No se encontraron tarjetas ni relaciones válidas en el archivo Mermaid (.mmd).',
    };
  }

  return {
    kind: 'cards-graph',
    title: baseName,
    nodes: layoutGraphByLevels(orderedNodes, edges),
    edges,
    preserveLayout: true,
    fidelityNotice: `Diagrama Mermaid importado (${orderedNodes.length} tarjetas y ${edges.length} conexiones).`,
  };
}

function unescapeXml(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseOpml(
  baseName: string,
  content: string,
  now: number
): HiloImportResult {
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const nodes: WeaveCardNode[] = [];
  const edges: WeaveEdge[] = [];
  let docTitle = baseName;

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const xml = parser.parseFromString(content, 'text/xml');
    const parseErr = xml.querySelector('parsererror');
    if (!parseErr) {
      const headTitle = xml.querySelector('head > title')?.textContent?.trim();
      if (headTitle) docTitle = headTitle;

      const walkOutline = (el: Element, parentCardId: string | null) => {
        const text = (el.getAttribute('text') ?? el.getAttribute('title') ?? '').trim();
        const note = (el.getAttribute('_note') ?? el.getAttribute('note') ?? '').trim();
        const statusAttr = el.getAttribute('_status') ?? undefined;
        const priorityAttr = el.getAttribute('_priority') ?? undefined;
        const startAttr = el.getAttribute('_start') ?? undefined;
        const dueAttr = el.getAttribute('_due') ?? undefined;
        const labelAttr = el.getAttribute('_label') ?? undefined;
        const tagsAttr = el.getAttribute('_tags') ?? '';

        let currentId = parentCardId;
        if (text) {
          const tags = tagsAttr
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean);
          const card = makeImportedCard(text, note, nodes.length, now, {
            status: parseStatusValue(statusAttr),
            priority: parsePriorityValue(priorityAttr),
            startDate: parseIsoDateOrFallback(startAttr, todayIso),
            dueDate: parseIsoDateOrFallback(dueAttr, todayIso),
            ...(labelAttr ? { label: labelAttr } : {}),
            tags: tags.length > 0 ? tags : ['importado'],
          });
          nodes.push(card);
          if (parentCardId) {
            edges.push({
              id: newId('edge'),
              source: parentCardId,
              target: card.id,
            });
          }
          currentId = card.id;
        }

        const children = Array.from(el.children).filter(
          (ch) => ch.tagName.toLowerCase() === 'outline'
        );
        for (const child of children) {
          walkOutline(child, currentId);
        }
      };

      const body = xml.querySelector('body');
      const topOutlines = body
        ? Array.from(body.children).filter((ch) => ch.tagName.toLowerCase() === 'outline')
        : Array.from(xml.querySelectorAll('outline'));
      for (const outline of topOutlines) {
        walkOutline(outline, null);
      }

      if (nodes.length > 0) {
        return {
          kind: 'cards-graph',
          title: docTitle,
          nodes: layoutGraphByLevels(nodes, edges),
          edges,
          preserveLayout: true,
          fidelityNotice: `Esquema OPML importado (${nodes.length} tarjetas y ${edges.length} relaciones jerárquicas).`,
        };
      }
    }
  }

  // Fallback regex si DOMParser no está disponible o el XML está parcialmente malformado
  const regex = /<outline\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    const attrs = m[1];
    const textMatch = /\btext="([^"]+)"/i.exec(attrs);
    const noteMatch = /\b_note="([^"]*)"/i.exec(attrs);
    const title = textMatch ? unescapeXml(textMatch[1]).trim() : '';
    const note = noteMatch ? unescapeXml(noteMatch[1]).trim() : '';
    if (title) {
      nodes.push(makeImportedCard(title, note, nodes.length, now));
    }
  }

  if (nodes.length === 0) {
    return {
      kind: 'error',
      message: 'No se encontraron elementos <outline> válidos en el archivo OPML.',
    };
  }

  return {
    kind: 'cards-graph',
    title: docTitle,
    nodes,
    edges,
    preserveLayout: true,
    fidelityNotice: `Esquema OPML importado (${nodes.length} tarjetas).`,
  };
}

function parseCsv(
  baseName: string,
  content: string,
  now: number
): HiloImportResult {
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { kind: 'error', message: 'El archivo CSV está vacío.' };
  }

  const headerCols = parseCsvLineQuoted(lines[0]).map((h) =>
    h
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
  );

  const hasKnownHeader = headerCols.some((h) =>
    ['titulo', 'title', 'notas', 'notes', 'estado', 'status', 'prioridad', 'priority'].includes(h)
  );

  const findCol = (aliases: string[], fallbackIdx: number): number => {
    if (!hasKnownHeader) return fallbackIdx;
    const found = headerCols.findIndex((h) => aliases.includes(h));
    return found >= 0 ? found : -1;
  };

  const titleCol = findCol(['titulo', 'title', 'nombre', 'name'], 0);
  const notesCol = findCol(['notas', 'notes', 'descripcion', 'description'], 1);
  const statusCol = findCol(['estado', 'status'], 2);
  const prioCol = findCol(['prioridad', 'priority'], 3);
  const startCol = findCol(['inicio', 'start', 'startdate', 'fecha inicio'], 4);
  const dueCol = findCol(['vencimiento', 'due', 'duedate', 'fin', 'fecha fin'], 5);
  const labelCol = findCol(['etiqueta', 'label'], 6);
  const tagsCol = findCol(['tags', 'etiquetas'], 7);
  const idCol = findCol(['id'], 8);
  const linksCol = findCol(['conectadocon', 'conexiones', 'edges', 'links'], 9);

  const dataLines = hasKnownHeader ? lines.slice(1) : lines;
  const nodes: WeaveCardNode[] = [];
  const rawIdToNewId = new Map<string, string>();
  const pendingLinks: { sourceId: string; rawTargets: string[] }[] = [];

  dataLines.forEach((line, idx) => {
    const cols = parseCsvLineQuoted(line);
    const title = titleCol >= 0 ? (cols[titleCol] ?? '') : cols[0] ?? '';
    if (!title.trim()) return;

    const notes = notesCol >= 0 ? (cols[notesCol] ?? '') : '';
    const status = parseStatusValue(statusCol >= 0 ? cols[statusCol] : undefined);
    const priority = parsePriorityValue(prioCol >= 0 ? cols[prioCol] : undefined);
    const startDate = parseIsoDateOrFallback(
      startCol >= 0 ? cols[startCol] : undefined,
      todayIso
    );
    const dueDate = parseIsoDateOrFallback(dueCol >= 0 ? cols[dueCol] : undefined, startDate);
    const label = labelCol >= 0 ? (cols[labelCol] ?? '').trim() : '';
    const rawTags = tagsCol >= 0 ? (cols[tagsCol] ?? '') : '';
    const tags = rawTags
      .split(/[;,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const card = makeImportedCard(title, notes, idx, now, {
      status,
      priority,
      startDate,
      dueDate,
      ...(label ? { label } : {}),
      tags: tags.length > 0 ? tags : ['importado'],
    });
    nodes.push(card);

    const rawId = idCol >= 0 ? (cols[idCol] ?? '').trim() : '';
    if (rawId) rawIdToNewId.set(rawId, card.id);

    const rawLinks = linksCol >= 0 ? (cols[linksCol] ?? '').trim() : '';
    if (rawLinks) {
      const targets = rawLinks
        .split(/[;|]/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (targets.length > 0) {
        pendingLinks.push({ sourceId: card.id, rawTargets: targets });
      }
    }
  });

  if (nodes.length === 0) {
    return {
      kind: 'error',
      message: 'No se encontraron filas con tarjetas válidas en el archivo CSV.',
    };
  }

  const edges: WeaveEdge[] = [];
  for (const item of pendingLinks) {
    for (const rawTarget of item.rawTargets) {
      const targetId = rawIdToNewId.get(rawTarget);
      if (targetId && targetId !== item.sourceId) {
        edges.push({ id: newId('edge'), source: item.sourceId, target: targetId });
      }
    }
  }

  return {
    kind: 'cards-graph',
    title: baseName,
    nodes: edges.length > 0 ? layoutGraphByLevels(nodes, edges) : nodes,
    edges,
    preserveLayout: true,
    fidelityNotice:
      edges.length > 0
        ? `CSV importado (${nodes.length} tarjetas, propiedades y ${edges.length} conexiones).`
        : `CSV importado (${nodes.length} tarjetas con estado, prioridad, fechas y etiquetas).`,
  };
}

function parseMarkdown(
  baseName: string,
  content: string,
  now: number
): HiloImportResult {
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const lines = content.split(/\r?\n/);
  let docTitle = baseName;

  interface DraftCard {
    title: string;
    headingLevel: number;
    notesLines: string[];
    checklist: { id: string; text: string; done: boolean }[];
    status?: NodeStatus;
    priority?: NodePriority;
    startDate?: string;
    dueDate?: string;
    label?: string;
    tags?: string[];
  }

  const drafts: DraftCard[] = [];
  let current: DraftCard | null = null;

  const flushCurrent = () => {
    if (current) {
      drafts.push(current);
      current = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('# ') && drafts.length === 0 && !current) {
      docTitle = line.slice(2).trim() || baseName;
      continue;
    }

    const headingMatch = /^(#{2,6})\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushCurrent();
      current = {
        title: headingMatch[2].trim(),
        headingLevel: headingMatch[1].length,
        notesLines: [],
        checklist: [],
      };
      continue;
    }

    if (!current) {
      if (/^[-*]\s+/.test(line)) {
        drafts.push({
          title: line.replace(/^[-*]\s+/, '').trim(),
          headingLevel: 2,
          notesLines: [],
          checklist: [],
        });
      }
      continue;
    }

    // Metadatos exportados por TRAMA
    const metaMatch = /^-\s*Estado:\s*([^|]+)(?:\|\s*Prioridad:\s*([^|]+))?(?:\|\s*Inicio:\s*([^|]+))?(?:\|\s*Vencimiento:\s*([^|]+))?/i.exec(
      line
    );
    if (metaMatch) {
      current.status = parseStatusValue(metaMatch[1]);
      if (metaMatch[2]) current.priority = parsePriorityValue(metaMatch[2]);
      if (metaMatch[3]) current.startDate = parseIsoDateOrFallback(metaMatch[3], todayIso);
      if (metaMatch[4]) current.dueDate = parseIsoDateOrFallback(metaMatch[4], todayIso);
      continue;
    }

    const labelMatch = /^-\s*Etiqueta:\s*(.+)$/i.exec(line);
    if (labelMatch) {
      current.label = labelMatch[1].trim();
      continue;
    }

    const tagsMatch = /^-\s*Tags:\s*(.+)$/i.exec(line);
    if (tagsMatch) {
      current.tags = tagsMatch[1]
        .split(/[,;]/)
        .map((t) => t.trim())
        .filter(Boolean);
      continue;
    }

    const chkMatch = /^-\s*\[([ xX])\]\s+(.+)$/.exec(line);
    if (chkMatch) {
      current.checklist.push({
        id: newId('chk'),
        done: chkMatch[1].toLowerCase() === 'x',
        text: chkMatch[2].trim(),
      });
      continue;
    }

    current.notesLines.push(line);
  }
  flushCurrent();

  if (drafts.length === 0) {
    // Fallback texto plano por líneas si no había encabezados ni bullets
    const plainLines = lines.map((l) => l.trim()).filter(Boolean);
    if (plainLines.length === 0) {
      return { kind: 'error', message: 'El archivo no contiene texto importable.' };
    }
    const plainNodes = plainLines.map((l, idx) => makeImportedCard(l, '', idx, now));
    return {
      kind: 'cards-graph',
      title: docTitle,
      nodes: plainNodes,
      edges: [],
      preserveLayout: true,
      fidelityNotice: `Texto importado (${plainNodes.length} tarjetas).`,
    };
  }

  const nodes: WeaveCardNode[] = [];
  const edges: WeaveEdge[] = [];
  const levelStack: { level: number; id: string }[] = [];

  drafts.forEach((d, idx) => {
    const card = makeImportedCard(d.title, d.notesLines.join('\n'), idx, now, {
      status: d.status ?? 'Backlog',
      priority: d.priority ?? 'Medium',
      startDate: d.startDate ?? todayIso,
      dueDate: d.dueDate ?? d.startDate ?? todayIso,
      ...(d.label ? { label: d.label } : {}),
      tags: d.tags && d.tags.length > 0 ? d.tags : ['importado'],
      ...(d.checklist.length > 0 ? { checklist: d.checklist } : {}),
    });
    nodes.push(card);

    while (levelStack.length > 0 && levelStack[levelStack.length - 1].level >= d.headingLevel) {
      levelStack.pop();
    }
    if (levelStack.length > 0) {
      edges.push({
        id: newId('edge'),
        source: levelStack[levelStack.length - 1].id,
        target: card.id,
      });
    }
    levelStack.push({ level: d.headingLevel, id: card.id });
  });

  return {
    kind: 'cards-graph',
    title: docTitle,
    nodes: edges.length > 0 ? layoutGraphByLevels(nodes, edges) : nodes,
    edges,
    preserveLayout: true,
    fidelityNotice:
      edges.length > 0
        ? `Markdown importado (${nodes.length} tarjetas, metadatos y ${edges.length} relaciones).`
        : `Markdown importado (${nodes.length} tarjetas con metadatos y checklists).`,
  };
}

function remapCardsAndEdges(
  rawNodes: WeaveCardNode[],
  rawEdges: WeaveEdge[],
  rawStrokes: WeaveStroke[] = [],
  rawComments: WorkspaceComment[] = [],
  originBlockMap?: Record<string, string>
): {
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  strokes: WeaveStroke[];
  comments: WorkspaceComment[];
  cardIdMap: Record<string, string>;
} {
  const cardIdMap: Record<string, string> = {};
  for (const n of rawNodes) {
    cardIdMap[n.id] = newId('imp');
  }
  const remapBlockId = (oldId?: string): string | undefined => {
    if (!oldId) return undefined;
    if (!originBlockMap) return oldId;
    if (!originBlockMap[oldId]) {
      originBlockMap[oldId] = newId('blk');
    }
    return originBlockMap[oldId];
  };
  const nodes: WeaveCardNode[] = rawNodes.map((n) => ({
    ...n,
    id: cardIdMap[n.id] ?? newId('imp'),
    originBlockId: remapBlockId(n.originBlockId),
    tags: Array.isArray(n.tags) ? [...n.tags] : [],
    media: n.media ? { ...n.media } : undefined,
    ...(n.properties
      ? {
          properties: n.properties.map((p) => ({
            ...p,
            id: newId('prop'),
            value: Array.isArray(p.value) ? [...p.value] : p.value,
            options: p.options ? [...p.options] : undefined,
          })),
        }
      : {}),
    ...(n.docTables
      ? {
          docTables: n.docTables.map((tb) => ({
            ...tb,
            id: newId('tbl'),
            headers: [...tb.headers],
            rows: tb.rows.map((r) => [...r]),
          })),
        }
      : {}),
    ...(n.checklist
      ? { checklist: n.checklist.map((c) => ({ ...c, id: newId('chk') })) }
      : {}),
  }));
  const validIds = new Set(nodes.map((n) => n.id));
  const edges: WeaveEdge[] = rawEdges
    .map((e) => ({
      ...e,
      id: newId('edge'),
      source: cardIdMap[e.source] ?? e.source,
      target: cardIdMap[e.target] ?? e.target,
    }))
    .filter((e) => validIds.has(e.source) && validIds.has(e.target));
  const strokes: WeaveStroke[] = rawStrokes.map((s) => ({
    ...s,
    id: newId('stk'),
    points: Array.isArray(s.points) ? s.points.map((pt) => ({ ...pt })) : [],
  }));
  const comments: WorkspaceComment[] = rawComments.map((c) => ({
    ...c,
    id: newId('cmt'),
    anchor:
      c.anchor && c.anchor.kind === 'card'
        ? { ...c.anchor, targetId: cardIdMap[c.anchor.targetId] ?? c.anchor.targetId }
        : c.anchor,
    replies: Array.isArray(c.replies)
      ? c.replies.map((r) => ({ ...r, id: newId('rep') }))
      : [],
  }));
  return { nodes, edges, strokes, comments, cardIdMap };
}

function remapLienzoStandalone(
  rawLienzo: Partial<HiloLienzoState>,
  options?: {
    originBlockMap?: Record<string, string>;
    cardIdMap?: Record<string, string>;
  }
): HiloLienzoState {
  const rawObjects = Array.isArray(rawLienzo.objects) ? rawLienzo.objects : [];
  const rawConnectors = Array.isArray(rawLienzo.connectors) ? rawLienzo.connectors : [];
  const rawComments = Array.isArray(rawLienzo.comments) ? rawLienzo.comments : [];
  const rawSpaces = Array.isArray(rawLienzo.spaces) ? rawLienzo.spaces : [];

  const remapped = remapIds(
    rawObjects.map((o) => remapLienzoObjectColors(o as LienzoObject)),
    rawConnectors
  );

  const originBlockMap = options?.originBlockMap;
  const cardIdMap = options?.cardIdMap;
  const remapBlockId = (oldId?: string): string | undefined => {
    if (!oldId) return undefined;
    if (!originBlockMap) return oldId;
    if (!originBlockMap[oldId]) {
      originBlockMap[oldId] = newId('blk');
    }
    return originBlockMap[oldId];
  };

  const finalObjects =
    originBlockMap || cardIdMap
      ? remapped.objects.map((o) => {
          const next = { ...o };
          if (next.originBlockId) {
            next.originBlockId = remapBlockId(next.originBlockId);
          }
          if (next.chartBinding?.originBlockId) {
            next.chartBinding = {
              ...next.chartBinding,
              originBlockId: remapBlockId(next.chartBinding.originBlockId),
            };
          }
          if (cardIdMap && next.type === 'hilo-card' && next.targetCardId && cardIdMap[next.targetCardId]) {
            next.targetCardId = cardIdMap[next.targetCardId];
          }
          return next;
        })
      : remapped.objects;

  return {
    ...createEmptyLienzoState(),
    objects: finalObjects,
    connectors: remapped.connectors,
    comments: rawComments.map((c) => ({
      ...c,
      id: newId('cmt'),
      anchor:
        c.anchor && c.anchor.kind === 'object'
          ? { ...c.anchor, targetId: remapped.idMap[c.anchor.targetId] ?? c.anchor.targetId }
          : c.anchor,
      replies: Array.isArray(c.replies)
        ? c.replies.map((r) => ({ ...r, id: newId('rep') }))
        : [],
    })),
    spaces: rawSpaces.map((sp) => ({ ...sp, id: newId('spc') })),
    spaceMode:
      rawLienzo.spaceMode === 'guided' || rawLienzo.spaceMode === 'assigned'
        ? rawLienzo.spaceMode
        : 'off',
  };
}

function parseJsonImport(
  baseName: string,
  content: string,
  now: number
): HiloImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return {
      kind: 'error',
      message: 'No se pudo leer el archivo JSON. Verifica que el formato sea válido.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      kind: 'error',
      message: 'El archivo JSON no contiene un objeto o lista de tarjetas válida.',
    };
  }

  const obj = parsed as Record<string, unknown>;

  // 1) Respaldo completo de TRAMA
  if (obj.format === 'trama-backup' && obj.workspace) {
    return {
      kind: 'full-backup-redirect',
      message:
        'Este archivo es un respaldo completo de TRAMA. Para restaurarlo, usa Hub → Respaldo / Importar.',
    };
  }

  // 1b) Patrón de Sistema de TRAMA (A2: redirección clara al Hub)
  if (obj.format === 'trama-patron') {
    return {
      kind: 'full-backup-redirect',
      message:
        'Este archivo es un Patrón de Sistema de TRAMA. Impórtalo desde Hub → Plantillas → Patrones de Sistema o desde Hub → Respaldo / Importar.',
    };
  }

  // 2) Hilo completo nativo de TRAMA (100% lossless con remapIds)
  if (obj.format === 'trama-hilo' && obj.hilo && typeof obj.hilo === 'object') {
    const rawHilo = obj.hilo as Partial<WeaveSpace>;
    const rawNodes = Array.isArray(rawHilo.nodes) ? rawHilo.nodes : [];
    const rawEdges = Array.isArray(rawHilo.edges) ? rawHilo.edges : [];
    const rawStrokes = Array.isArray(rawHilo.strokes) ? rawHilo.strokes : [];
    const rawComments = Array.isArray(rawHilo.comments) ? rawHilo.comments : [];
    const rawLienzo = rawHilo.lienzo ?? createEmptyLienzoState();
    const rawCardLabels =
      Array.isArray(rawHilo.cardLabels) && rawHilo.cardLabels.length > 0
        ? cloneCardLabels(rawHilo.cardLabels).map((lbl) => ({ ...lbl, id: newId('lbl') }))
        : undefined;

    const originBlockMap: Record<string, string> = {};
    const { nodes, edges, strokes, comments, cardIdMap } = remapCardsAndEdges(
      rawNodes,
      rawEdges,
      rawStrokes,
      rawComments,
      originBlockMap
    );
    const lienzo = remapLienzoStandalone(rawLienzo, { originBlockMap, cardIdMap });

    return {
      kind: 'cards-graph',
      title: typeof rawHilo.title === 'string' && rawHilo.title.trim() ? rawHilo.title : baseName,
      description: typeof rawHilo.description === 'string' ? rawHilo.description : undefined,
      nodes,
      edges,
      strokes,
      comments,
      ...(rawCardLabels ? { cardLabels: rawCardLabels } : {}),
      lienzo,
      preserveLayout: true,
      fidelityNotice: `Hilo completo importado (${nodes.length} tarjetas, ${edges.length} conexiones y ${lienzo.objects.length} objetos de Lienzo).`,
    };
  }

  // 3) JSON de Lienzo exportado (`{ title, hiloId, lienzo: { objects, connectors } }`) o tablero externo (`{ objects }` / `{ board: { objects } }`)
  const nestedLienzo =
    obj.lienzo && typeof obj.lienzo === 'object'
      ? (obj.lienzo as Partial<HiloLienzoState>)
      : null;
  const nestedBoard =
    obj.board && typeof obj.board === 'object'
      ? (obj.board as Partial<HiloLienzoState>)
      : null;

  if (nestedLienzo && Array.isArray(nestedLienzo.objects)) {
    const lienzo = remapLienzoStandalone(nestedLienzo);
    return {
      kind: 'lienzo-only',
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title : baseName,
      lienzo,
      fidelityNotice: `Lienzo importado (${lienzo.objects.length} objetos y ${lienzo.connectors.length} conectores).`,
    };
  }

  if (Array.isArray(obj.objects) || (nestedBoard && Array.isArray(nestedBoard.objects))) {
    const src = nestedBoard ?? (obj as Partial<HiloLienzoState>);
    const lienzo = remapLienzoStandalone(src);
    return {
      kind: 'lienzo-only',
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title : baseName,
      lienzo,
      fidelityNotice: `Tablero importado (${lienzo.objects.length} objetos y ${lienzo.connectors.length} conectores).`,
    };
  }

  // 4) Array de tarjetas o `{ nodes, edges }`
  const rawArr = Array.isArray(parsed) ? parsed : Array.isArray(obj.nodes) ? obj.nodes : null;
  if (rawArr) {
    const rawEdges = Array.isArray(obj.edges) ? (obj.edges as WeaveEdge[]) : [];
    const validNodes = rawArr
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) =>
        makeImportedCard(
          String(item.title ?? ''),
          String(item.notes ?? ''),
          idx,
          now,
          {
            id: typeof item.id === 'string' && item.id ? item.id : newId('imp'),
            x: typeof item.x === 'number' && Number.isFinite(item.x) ? item.x : 140 + (idx % 4) * 280,
            y:
              typeof item.y === 'number' && Number.isFinite(item.y)
                ? item.y
                : 120 + Math.floor(idx / 4) * 185,
            width: typeof item.width === 'number' && item.width > 80 ? item.width : 240,
            color: typeof item.color === 'string' && item.color ? item.color : '#f4e8d0',
            status: parseStatusValue(typeof item.status === 'string' ? item.status : undefined),
            priority: parsePriorityValue(
              typeof item.priority === 'string' ? item.priority : undefined
            ),
            tags: Array.isArray(item.tags)
              ? item.tags.map(String).filter(Boolean)
              : ['importado'],
          }
        )
      );

    if (validNodes.length === 0) {
      return { kind: 'error', message: 'El archivo JSON no contiene tarjetas válidas.' };
    }

    const { nodes: remappedNodes, edges: remappedEdges } = remapCardsAndEdges(validNodes, rawEdges);
    return {
      kind: 'cards-graph',
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title : baseName,
      nodes: remappedNodes,
      edges: remappedEdges,
      preserveLayout: true,
      fidelityNotice: `JSON importado (${remappedNodes.length} tarjetas y ${remappedEdges.length} conexiones).`,
    };
  }

  return {
    kind: 'error',
    message:
      'El archivo JSON no coincide con un Hilo completo ni con un tablero compatible.',
  };
}

export function parseHiloImportFile(
  filename: string,
  rawText: string,
  now: number = Date.now()
): HiloImportResult {
  if (isLikelyBinaryContent(rawText, filename)) {
    return {
      kind: 'error',
      message:
        'El archivo seleccionado es binario o no compatible. Usa .json, .md, .opml, .csv o .mmd.',
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      kind: 'error',
      message: 'El archivo seleccionado está vacío.',
    };
  }

  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const baseName = filename.replace(/\.[^.]+$/, '') || 'Hilo importado';

  if (ext === 'json') return parseJsonImport(baseName, trimmed, now);
  if (ext === 'mmd' || ext === 'mermaid') return parseMermaid(baseName, trimmed, now);
  if (ext === 'opml' || ext === 'xml') return parseOpml(baseName, trimmed, now);
  if (ext === 'csv') return parseCsv(baseName, trimmed, now);

  // Detectar si un .txt o .md contiene un diagrama Mermaid directo
  const firstLine = trimmed.split(/\r?\n/)[0]?.trim() ?? '';
  if (/^(flowchart|graph|mindmap)\b/i.test(firstLine)) {
    return parseMermaid(baseName, trimmed, now);
  }

  return parseMarkdown(baseName, trimmed, now);
}

/**
 * Desplaza las tarjetas importadas a una zona libre a la derecha de las tarjetas existentes
 * conservando su geometría relativa y relaciones espaciales (Opción A).
 */
export function computeImportFreeSpaceOffset(
  existingNodes: WeaveCardNode[],
  importedNodes: WeaveCardNode[]
): { dx: number; dy: number } {
  if (importedNodes.length === 0 || existingNodes.length === 0) {
    return { dx: 0, dy: 0 };
  }

  let maxRight = -Infinity;
  let minExistingY = Infinity;
  for (const n of existingNodes) {
    const right = n.x + (n.width || 240);
    if (right > maxRight) maxRight = right;
    if (n.y < minExistingY) minExistingY = n.y;
  }

  let minImpX = Infinity;
  let minImpY = Infinity;
  for (const n of importedNodes) {
    if (n.x < minImpX) minImpX = n.x;
    if (n.y < minImpY) minImpY = n.y;
  }

  return {
    dx: Math.round(maxRight + 100 - minImpX),
    dy: Math.round((Number.isFinite(minExistingY) ? minExistingY : 120) - minImpY),
  };
}

export function positionImportedNodesInFreeSpace(
  existingNodes: WeaveCardNode[],
  importedNodes: WeaveCardNode[]
): WeaveCardNode[] {
  if (importedNodes.length === 0) return [];
  if (existingNodes.length === 0) return importedNodes;
  const { dx, dy } = computeImportFreeSpaceOffset(existingNodes, importedNodes);
  return importedNodes.map((n) => ({
    ...n,
    x: n.x + dx,
    y: n.y + dy,
  }));
}

export function shiftImportedComments(
  comments: WorkspaceComment[],
  dx: number,
  dy: number
): WorkspaceComment[] {
  if (comments.length === 0 || (dx === 0 && dy === 0)) return comments;
  return comments.map((c) => ({
    ...c,
    x: c.x + dx,
    y: c.y + dy,
  }));
}

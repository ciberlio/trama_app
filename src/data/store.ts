import {
  createEmptyEntramadoState,
  createEmptyLienzoState,
  type EntramadoState,
  type HiloLienzoState,
  type LienzoObject,
  type WorkspaceComment,
} from '../types/lienzo';
import type {
  CustomPatternDefinition,
  CustomPatternHiloSnapshot,
} from '../types/patterns';
import { isMediaUri } from './mediaStore';
import { WORKSPACE_STORAGE_KEY } from './storageAdapter';
import { CORRUPT_BACKUP_KEY, quarantineCorruptSnapshot } from '../utils/emergencyBackup';

export const CURRENT_SCHEMA_VERSION = 1;
export const FALLBACK_QUOTA_KB = 5120;

export type NodeStatus = 'Backlog' | 'In Progress' | 'Done';
export type NodePriority = 'Low' | 'Medium' | 'High';
export type ViewLens = 'mindmap' | 'doc' | 'table' | 'kanban' | 'gantt' | 'calendar' | 'gallery' | 'deck' | 'slide';
export type DeckSubView = Exclude<ViewLens, 'deck'>;
export type HiloViewMode = 'vistas' | 'lienzo';
export type WidgetKind = 'pomodoro' | 'calendar' | 'calculator' | 'checklist';

export const NODE_COLORS = [
  '#f4e8d0',
  '#48a788',
  '#8a5a8b',
  '#e87a4e',
  '#417d9a',
  '#b86f6f',
  '#5d9b6f',
  '#c9a050',
  '#726a95',
  '#3b8ea5',
  '#9f7e69',
  '#8d9e6f',
  '#c46d5e',
  '#6b717e',
  '#c28cae',
  '#5a9367',
];

export type CardShape = 'rounded' | 'pill' | 'square' | 'circle';
export type CardFillStyle = 'solid' | 'soft' | 'none';
export type CardBorderStyle = 'solid' | 'dashed' | 'dotted' | 'none';
export type CardTextSize = 'S' | 'M' | 'L' | 'XL';
export type CardMediaKind = 'image' | 'video' | 'pdf' | 'model3d' | 'embed';

export interface CardMedia {
  kind: CardMediaKind;
  url: string;
  name?: string;
}

export type CardPropertyType =
  | 'text'
  | 'number'
  | 'select'
  | 'multiselect'
  | 'date'
  | 'checkbox'
  | 'user'
  | 'url'
  | 'relation'
  | 'created_time'
  | 'card_id'
  | 'media_type'
  | 'sub_cards'
  | 'connections';

export interface CardProperty {
  id: string;
  name: string;
  type: CardPropertyType;
  value?: string | number | boolean | string[];
  endDate?: string;
  options?: string[];
}

export interface CardLabelDef {
  id: string;
  name: string;
  color: string;
  defaultProperties?: { name: string; type: CardPropertyType; options?: string[] }[];
}

export function cloneCardLabels(labels: CardLabelDef[]): CardLabelDef[] {
  return labels.map((l) => ({
    ...l,
    defaultProperties: l.defaultProperties
      ? l.defaultProperties.map((p) => ({
          ...p,
          ...(p.options ? { options: [...p.options] } : {}),
        }))
      : undefined,
  }));
}

export const DEFAULT_CARD_LABELS: CardLabelDef[] = [
  { id: 'card', name: 'Tarjeta', color: '#8f7868' },
  { id: 'sistema', name: 'sistema', color: '#8b5cf6' },
  {
    id: 'componente',
    name: 'componente',
    color: '#3b82f6',
    defaultProperties: [{ name: 'Fecha', type: 'date' }],
  },
  { id: 'idea', name: 'idea', color: '#eab308' },
  { id: 'elemento', name: 'elemento', color: '#f97316' },
  { id: 'categoria', name: 'categoria', color: '#10b981' },
  {
    id: 'condicionantes',
    name: 'condicionantes',
    color: '#06b6d4',
    defaultProperties: [{ name: 'Condición', type: 'text' }],
  },
  { id: 'tareas-proyecto', name: 'tareas proyecto', color: '#8b5cf6' },
];

export interface DeckPanelItem {
  id: string;
  view: DeckSubView;
  width: number;
  height: number;
}

export const DEFAULT_DECK_PANELS: DeckPanelItem[] = [
  { id: 'deck-mindmap', view: 'mindmap', width: 380, height: 480 },
  { id: 'deck-doc', view: 'doc', width: 380, height: 480 },
  { id: 'deck-kanban', view: 'kanban', width: 380, height: 480 },
];

export interface DocTable {
  id: string;
  headers: string[];
  rows: string[][];
}

export interface WeaveCardNode {
  id: string;
  title: string;
  notes: string;
  x: number;
  y: number;
  width?: number;
  color: string;
  status: NodeStatus;
  priority: NodePriority;
  startDate: string;
  dueDate: string;
  startTime?: string;
  label?: string;
  tags: string[];
  kind: 'card' | 'widget' | 'checklist' | 'link';
  widgetKind?: WidgetKind;
  url?: string;
  imageUrl?: string;
  media?: CardMedia;
  pinned?: boolean;
  collapsed?: boolean;
  cardShape?: CardShape;
  fillStyle?: CardFillStyle;
  borderStyle?: CardBorderStyle;
  cardIcon?: string;
  hideIcon?: boolean;
  headerSize?: CardTextSize;
  bodySize?: CardTextSize;
  hideHeader?: boolean;
  hideBody?: boolean;
  createdAt?: number;
  updatedAt?: number;
  /** Campo invisible usado para vincular tarjetas extraídas de un bloque vivo hilo-view */
  originBlockId?: string;
  properties?: CardProperty[];
  docTables?: DocTable[];
  checklist?: { id: string; text: string; done: boolean }[];
}

export interface WeaveEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  kind?: 'arrow' | 'branch';
  anchor?: 'center' | 'edge';
  curve?: 'straight' | 'curved' | 'elbow';
  strokeStyle?: 'solid' | 'dashed' | 'dotted';
  strokeWidth?: number;
  endCap?: 'none' | 'arrow' | 'circle' | 'tbar' | 'diamond';
  color?: string;
}

export interface WeaveStroke {
  id: string;
  points: { x: number; y: number }[];
  color: string;
}

export interface WeaveProject {
  id: string;
  name: string;
  description?: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface WeaveSpace {
  id: string;
  title: string;
  description: string;
  folderId: string | null;
  /** Ola 4: Proyecto directo solo cuando `folderId === null`. Si tiene Carpeta, hereda `folder.projectId`. */
  projectId?: string | null;
  starred: boolean;
  trashed: boolean;
  updatedAt: number;
  lastView: ViewLens;
  lastMode?: HiloViewMode;
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  strokes: WeaveStroke[];
  comments?: WorkspaceComment[];
  cardLabels?: CardLabelDef[];
  lienzo?: HiloLienzoState;
}

export interface WeaveFolder {
  id: string;
  name: string;
  color: string;
  /** Ola 4: Proyecto padre opcional de la Carpeta. */
  projectId?: string | null;
}

export interface HubTask {
  id: string;
  text: string;
  done: boolean;
  due?: string;
}

export interface HubHabit {
  id: string;
  name: string;
  days: boolean[];
}

export interface PocketItem {
  id: string;
  title: string;
  category: string;
  note: string;
  url?: string;
  kind?: 'note' | 'image' | 'pdf' | 'file';
  itemType?: 'card' | 'lienzo-object' | 'note';
  card?: WeaveCardNode;
  lienzoObject?: LienzoObject;
  weaveId?: string;
  weaveTitle?: string;
  createdAt?: number;
}

export interface WorkspaceState {
  schemaVersion: number;
  projects?: WeaveProject[];
  folders: WeaveFolder[];
  weaves: WeaveSpace[];
  tasks: HubTask[];
  habits: HubHabit[];
  quickDraft: string;
  pocket: PocketItem[];
  cardLabels: CardLabelDef[];
  hiddenViews: ViewLens[];
  deckPanels: DeckPanelItem[];
  entramado: EntramadoState;
  customPatterns?: CustomPatternDefinition[];
}

const isoOffset = (days: number, baseDate: Date = new Date()): string => {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export function createHeroWeave(now: number = Date.now()): WeaveSpace {
  const baseDate = new Date(now);
  return {
    id: 'demo-welcome',
    title: 'Bienvenido a TRAMA',
    description: 'Espacio visual conectado: alterna entre Vistas sincronizadas, arrastra tarjetas, usa widgets o abre el Lienzo infinito.',
    folderId: 'fld-work',
    starred: true,
    trashed: false,
    updatedAt: now - 1000 * 60 * 12,
    lastView: 'mindmap',
    lastMode: 'vistas',
    lienzo: createEmptyLienzoState(),
    nodes: [
      {
        id: 'n-root',
        title: '🚀 Bienvenido a TRAMA — Tu espacio visual conectado',
        notes: 'Organiza ideas, referencias, tareas y diagramas en un solo Hilo. Cambia entre Mapa, Documento, Tabla, Tablero, Gantt, Calendario, Galería y Lienzo cuando quieras.',
        x: 350,
        y: 185,
        width: 290,
        color: '#f4e8d0',
        status: 'In Progress',
        priority: 'High',
        startDate: isoOffset(-2, baseDate),
        dueDate: isoOffset(3, baseDate),
        tags: ['espacio', 'nucleo'],
        kind: 'card',
      },
      {
        id: 'n-demo',
        title: 'Recorrido rápido de TRAMA',
        notes: 'Prueba arrastrar tarjetas, cambiar de Vista en la barra superior o probar los widgets interactivos.',
        x: 350,
        y: 25,
        width: 245,
        color: '#f4e8d0',
        status: 'In Progress',
        priority: 'Medium',
        startDate: isoOffset(0, baseDate),
        dueDate: isoOffset(4, baseDate),
        tags: ['demo'],
        kind: 'card',
      },
      {
        id: 'n-drop',
        title: '📥 Captura y guarda en tu Bolsillo',
        notes: 'Reúne enlaces, apuntes, listas de verificación y bloques de Lienzo para reutilizarlos entre cualquier Hilo.',
        x: 40,
        y: 300,
        width: 230,
        color: '#e87a4e',
        status: 'Done',
        priority: 'Medium',
        startDate: isoOffset(-5, baseDate),
        dueDate: isoOffset(-1, baseDate),
        tags: ['captura'],
        kind: 'card',
      },
      {
        id: 'n-lens',
        title: 'Una sola base, Vistas sincronizadas',
        notes: 'Cada tarjeta que editas en el Mapa se actualiza al instante en Documento, Tabla, Tablero, Gantt, Calendario, Galería y bloques vivos del Lienzo.',
        x: 350,
        y: 395,
        width: 250,
        color: '#48a788',
        status: 'In Progress',
        priority: 'High',
        startDate: isoOffset(-1, baseDate),
        dueDate: isoOffset(4, baseDate),
        tags: ['vistas', 'sincronizacion'],
        kind: 'card',
      },
      {
        id: 'n-start',
        title: 'Organiza todo desde el Hub',
        notes: 'Agrupa tus Hilos en Carpetas, visualiza sus relaciones en el Entramado y arranca desde 54 Plantillas curadas.',
        x: 700,
        y: 55,
        width: 240,
        color: '#417d9a',
        status: 'Backlog',
        priority: 'Medium',
        startDate: isoOffset(1, baseDate),
        dueDate: isoOffset(6, baseDate),
        tags: ['hub'],
        kind: 'card',
      },
      {
        id: 'w-calendar',
        title: 'Calendario',
        notes: 'Resumen mensual de entregas',
        x: 740,
        y: 225,
        width: 230,
        color: '#f4e8d0',
        status: 'Backlog',
        priority: 'Low',
        startDate: isoOffset(0, baseDate),
        dueDate: isoOffset(5, baseDate),
        tags: ['widget'],
        kind: 'widget',
        widgetKind: 'calendar',
      },
      {
        id: 'w-pomodoro',
        title: 'Pomodoro',
        notes: 'Bloque de enfoque de 25 minutos',
        x: 35,
        y: 75,
        width: 225,
        color: '#f4e8d0',
        status: 'In Progress',
        priority: 'Medium',
        startDate: isoOffset(0, baseDate),
        dueDate: isoOffset(0, baseDate),
        tags: ['widget'],
        kind: 'widget',
        widgetKind: 'pomodoro',
      },
      {
        id: 'w-calc',
        title: 'Calculadora',
        notes: 'Cálculos rápidos en el lienzo',
        x: 745,
        y: 460,
        width: 220,
        color: '#f4e8d0',
        status: 'Done',
        priority: 'Low',
        startDate: isoOffset(0, baseDate),
        dueDate: isoOffset(1, baseDate),
        tags: ['widget'],
        kind: 'widget',
        widgetKind: 'calculator',
      },
      {
        id: 'w-checklist',
        title: 'Lista de enfoque',
        notes: 'Acciones rápidas dentro de tu mapa',
        x: 35,
        y: 475,
        width: 235,
        color: '#f4e8d0',
        status: 'In Progress',
        priority: 'High',
        startDate: isoOffset(0, baseDate),
        dueDate: isoOffset(2, baseDate),
        tags: ['widget', 'tareas'],
        kind: 'widget',
        widgetKind: 'checklist',
        checklist: [
          { id: 'c1', text: 'Cambiar de Vista a Tablero o Tabla', done: true },
          { id: 'c2', text: 'Probar la herramienta de dibujo libre', done: false },
          { id: 'c3', text: 'Explorar el Hub y las Carpetas', done: false },
        ],
      },
    ],
    edges: [
      { id: 'e-0', source: 'n-root', target: 'n-demo', kind: 'branch', endCap: 'none' },
      { id: 'e-1', source: 'n-root', target: 'n-drop', kind: 'branch', endCap: 'none' },
      { id: 'e-2', source: 'n-root', target: 'n-lens', kind: 'branch', endCap: 'none' },
      { id: 'e-3', source: 'n-root', target: 'n-start', kind: 'branch', endCap: 'none' },
      { id: 'e-4', source: 'n-lens', target: 'w-checklist', kind: 'branch', endCap: 'none' },
    ],
    strokes: [],
  };
}

export function createInitialWorkspaceState(now: number = Date.now()): WorkspaceState {
  const baseDate = new Date(now);
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    folders: [
      { id: 'fld-work', name: 'Trabajo y Proyectos', color: '#ee7c2b' },
      { id: 'fld-study', name: 'Investigación y Estudio', color: '#48a788' },
      { id: 'fld-personal', name: 'Sistemas Personales', color: '#417d9a' },
    ],
    weaves: [
      createHeroWeave(now),
      {
        id: 'wv-launch',
        title: 'Hoja de Ruta Q2',
        description: 'Hitos, entregables y seguimiento de ciclos de trabajo en Tabla, Tablero y Gantt.',
        folderId: 'fld-work',
        starred: true,
        trashed: false,
        updatedAt: now - 1000 * 60 * 60 * 3,
        lastView: 'kanban',
        lastMode: 'vistas',
        lienzo: createEmptyLienzoState(),
        nodes: [
          {
            id: 'l-1',
            title: 'Especificación de arquitectura',
            notes: 'Definir el modelo de datos y la persistencia local.',
            x: 220,
            y: 160,
            color: '#48a788',
            status: 'Done',
            priority: 'High',
            startDate: isoOffset(-7, baseDate),
            dueDate: isoOffset(-2, baseDate),
            tags: ['especificacion'],
            kind: 'card',
          },
          {
            id: 'l-2',
            title: 'Sincronización entre Vistas y Lienzo',
            notes: 'Asegurar que los cambios en Tabla o Tablero se reflejen en el Mapa y los bloques vivos.',
            x: 520,
            y: 160,
            color: '#e87a4e',
            status: 'In Progress',
            priority: 'High',
            startDate: isoOffset(-2, baseDate),
            dueDate: isoOffset(4, baseDate),
            tags: ['interfaz'],
            kind: 'card',
          },
          {
            id: 'l-3',
            title: 'Lista de verificación de lanzamiento',
            notes: 'Revisar diseño adaptable, exportación de respaldos y flujos de plantillas.',
            x: 370,
            y: 350,
            color: '#417d9a',
            status: 'Backlog',
            priority: 'Medium',
            startDate: isoOffset(2, baseDate),
            dueDate: isoOffset(8, baseDate),
            tags: ['calidad'],
            kind: 'card',
          },
        ],
        edges: [
          { id: 'le-1', source: 'l-1', target: 'l-2', kind: 'branch', endCap: 'none' },
          { id: 'le-2', source: 'l-2', target: 'l-3', kind: 'branch', endCap: 'none' },
        ],
        strokes: [],
      },
      {
        id: 'wv-research',
        title: 'Notas de Arquitectura y Diseño',
        description: 'Biblioteca de referencia sobre memoria espacial, persistencia local y sistemas visuales.',
        folderId: 'fld-study',
        starred: false,
        trashed: false,
        updatedAt: now - 1000 * 60 * 60 * 26,
        lastView: 'doc',
        lastMode: 'vistas',
        lienzo: createEmptyLienzoState(),
        nodes: [
          {
            id: 'r-1',
            title: 'Memoria espacial y agrupamiento',
            notes: 'Agrupar conceptos visualmente mejora la recuperación frente a listas lineales.',
            x: 240,
            y: 180,
            color: '#8a5a8b',
            status: 'Done',
            priority: 'Medium',
            startDate: isoOffset(-4, baseDate),
            dueDate: isoOffset(0, baseDate),
            tags: ['cognicion'],
            kind: 'card',
          },
          {
            id: 'r-2',
            title: 'Persistencia local primero',
            notes: 'Usar almacenamiento determinista local para carga instantánea y privacidad.',
            x: 540,
            y: 220,
            color: '#c9a050',
            status: 'In Progress',
            priority: 'High',
            startDate: isoOffset(0, baseDate),
            dueDate: isoOffset(5, baseDate),
            tags: ['almacenamiento'],
            kind: 'card',
          },
        ],
        edges: [{ id: 're-1', source: 'r-1', target: 'r-2', kind: 'branch', endCap: 'none' }],
        strokes: [],
      },
      {
        id: 'wv-weekly',
        title: 'Enfoque Semanal y Rutinas',
        description: 'Planificación personal con bloques de trabajo profundo y lecturas pendientes.',
        folderId: 'fld-personal',
        starred: true,
        trashed: false,
        updatedAt: now - 1000 * 60 * 60 * 50,
        lastView: 'calendar',
        lastMode: 'vistas',
        lienzo: createEmptyLienzoState(),
        nodes: [
          {
            id: 'p-1',
            title: 'Bloque de trabajo profundo (90 min)',
            notes: 'Sesión matutina sin notificaciones y con temporizador Pomodoro activo.',
            x: 280,
            y: 190,
            color: '#5d9b6f',
            status: 'In Progress',
            priority: 'High',
            startDate: isoOffset(0, baseDate),
            dueDate: isoOffset(1, baseDate),
            tags: ['enfoque'],
            kind: 'card',
          },
          {
            id: 'p-2',
            title: 'Revisión de fin de semana',
            notes: 'Archivar tarjetas completadas, vaciar borrador rápido y elegir las 3 prioridades.',
            x: 560,
            y: 210,
            color: '#3b8ea5',
            status: 'Backlog',
            priority: 'Low',
            startDate: isoOffset(3, baseDate),
            dueDate: isoOffset(5, baseDate),
            tags: ['revision'],
            kind: 'card',
          },
        ],
        edges: [{ id: 'pe-1', source: 'p-1', target: 'p-2', kind: 'branch', endCap: 'none' }],
        strokes: [],
      },
    ],
    tasks: [
      { id: 't-1', text: 'Revisar hitos de la Hoja de Ruta Q2', done: false, due: isoOffset(0, baseDate) },
      { id: 't-2', text: 'Ordenar notas de lectura de Arquitectura', done: true, due: isoOffset(-1, baseDate) },
      { id: 't-3', text: 'Completar dos bloques Pomodoro de 25 min', done: false, due: isoOffset(1, baseDate) },
      { id: 't-4', text: 'Convertir ideas del Borrador rápido en un Hilo nuevo', done: false, due: isoOffset(2, baseDate) },
    ],
    habits: [
      { id: 'h-1', name: 'Planificación matutina (10 min)', days: [true, true, true, true, false, false, false] },
      { id: 'h-2', name: 'Bloque de trabajo profundo', days: [true, true, false, true, true, false, false] },
      { id: 'h-3', name: 'Cierre de pendientes al final del día', days: [true, false, true, true, false, false, false] },
    ],
    quickDraft:
      'Ideas para iniciar un proyecto\n- Mapear flujos clave en el Mapa o el Lienzo\n- Seguir entregables en Tablero y Gantt\n- Mantener visibles los hábitos diarios en el Hub',
    pocket: [
      {
        id: 'pk-1',
        title: 'Buenas prácticas en lienzos espaciales',
        category: 'Referencia de diseño',
        note: 'Mantén grupos de 5 a 7 tarjetas por región y conecta ramas con etiquetas claras.',
        itemType: 'note',
      },
      {
        id: 'pk-2',
        title: 'Ritmo Pomodoro 25/5',
        category: 'Productividad',
        note: 'Cuatro bloques de 25 minutos seguidos de una pausa de 15 minutos sostienen el foco.',
        itemType: 'note',
      },
      {
        id: 'pk-3',
        title: 'Trabajo en dos escalas (Vistas + Lienzo)',
        category: 'Flujo de trabajo',
        note: 'Estructura en Mapa y Tablero; diagramas, gráficos y visión panorámica en el Lienzo.',
        itemType: 'note',
      },
    ],
    cardLabels: cloneCardLabels(DEFAULT_CARD_LABELS),
    hiddenViews: [],
    deckPanels: DEFAULT_DECK_PANELS.map((p) => ({ ...p })),
    entramado: createEmptyEntramadoState(),
  };
}

export const INITIAL_HERO_WEAVE: WeaveSpace = createHeroWeave();
export const INITIAL_STATE: WorkspaceState = createInitialWorkspaceState();

function isPlainObject(raw: unknown): raw is Record<string, unknown> {
  return Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw);
}

function sanitizeLienzoObjectNudoConfigs(rawObj: unknown): unknown {
  if (!isPlainObject(rawObj)) return rawObj;
  let mutated = false;
  let next: Record<string, unknown> = rawObj;
  const ensureCopy = () => {
    if (!mutated) {
      next = { ...rawObj };
      mutated = true;
    }
  };
  for (const key of [
    'nudoTableConfig',
    'nudoRollupConfig',
    'nudoAlertsConfig',
    'chartNudoConfig',
  ] as const) {
    if (key in rawObj && rawObj[key] !== undefined && !isPlainObject(rawObj[key])) {
      ensureCopy();
      delete next[key];
    }
  }
  // Saneamiento defensivo inline (Bloque I + Bloque II, cero imports nuevos)
  if ('webBookmarkOnly' in rawObj && rawObj.webBookmarkOnly !== undefined && typeof rawObj.webBookmarkOnly !== 'boolean') {
    ensureCopy();
    delete next.webBookmarkOnly;
  }
  if (
    'webDriveFolderView' in rawObj &&
    rawObj.webDriveFolderView !== undefined &&
    rawObj.webDriveFolderView !== 'grid' &&
    rawObj.webDriveFolderView !== 'list'
  ) {
    ensureCopy();
    delete next.webDriveFolderView;
  }
  if ('advancedMapFrame' in rawObj && rawObj.advancedMapFrame !== undefined && rawObj.advancedMapFrame !== true) {
    ensureCopy();
    delete next.advancedMapFrame;
  }
  if (
    'advancedMapFrameId' in rawObj &&
    rawObj.advancedMapFrameId !== undefined &&
    (typeof rawObj.advancedMapFrameId !== 'string' || rawObj.advancedMapFrameId.trim().length === 0)
  ) {
    ensureCopy();
    delete next.advancedMapFrameId;
  }
  if ('advancedMapFilterStatuses' in rawObj && rawObj.advancedMapFilterStatuses !== undefined) {
    if (!Array.isArray(rawObj.advancedMapFilterStatuses)) {
      ensureCopy();
      delete next.advancedMapFilterStatuses;
    } else {
      const validStatuses: NodeStatus[] = [];
      const seenStatuses = new Set<NodeStatus>();
      for (const s of rawObj.advancedMapFilterStatuses) {
        if ((s === 'Backlog' || s === 'In Progress' || s === 'Done') && !seenStatuses.has(s)) {
          seenStatuses.add(s);
          validStatuses.push(s);
        }
      }
      if (validStatuses.length === 0) {
        ensureCopy();
        delete next.advancedMapFilterStatuses;
      } else if (validStatuses.length !== rawObj.advancedMapFilterStatuses.length) {
        ensureCopy();
        next.advancedMapFilterStatuses = validStatuses;
      }
    }
  }
  return next;
}

function sanitizeLabelT(
  raw: Record<string, unknown>,
  copy?: Record<string, unknown>
): Record<string, unknown> {
  if (!('labelT' in raw)) return copy ?? raw;
  const val = raw.labelT;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const clamped = Math.max(0.15, Math.min(0.85, val));
    if (clamped === val) return copy ?? raw;
    const next = copy ?? { ...raw };
    next.labelT = clamped;
    return next;
  }
  const next = copy ?? { ...raw };
  delete next.labelT;
  return next;
}

function sanitizeLienzoConnector(rawConn: unknown): unknown {
  if (!isPlainObject(rawConn)) return rawConn;
  let copy: Record<string, unknown> | undefined;
  if (rawConn.kind === 'nudo') {
    const nudo = rawConn.nudo;
    const valid = isPlainObject(nudo) && (nudo.mode === 'data' || nudo.mode === 'rule');
    if (!valid) {
      // Degradación defensiva B4: conector con kind:'nudo' sin config válida pasa a 'arrow'
      copy = { ...rawConn, kind: 'arrow' };
      delete copy.nudo;
    }
  }
  return sanitizeLabelT(rawConn, copy);
}

function normalizeLienzo(raw: unknown): HiloLienzoState {
  const empty = createEmptyLienzoState();
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Partial<HiloLienzoState>;
  const vp = obj.viewport && typeof obj.viewport === 'object' ? obj.viewport : empty.viewport;
  return {
    objects: Array.isArray(obj.objects)
      ? ((obj.objects as unknown[])
          .filter(
            (o): o is Record<string, unknown> =>
              isPlainObject(o) &&
              typeof o.id === 'string' &&
              o.id.trim().length > 0 &&
              typeof o.type === 'string'
          )
          .map(sanitizeLienzoObjectNudoConfigs) as HiloLienzoState['objects'])
      : [],
    connectors: Array.isArray(obj.connectors)
      ? ((obj.connectors as unknown[])
          .filter(
            (c): c is Record<string, unknown> =>
              isPlainObject(c) &&
              typeof c.id === 'string' &&
              c.id.trim().length > 0 &&
              typeof c.fromId === 'string' &&
              typeof c.toId === 'string'
          )
          .map(sanitizeLienzoConnector) as HiloLienzoState['connectors'])
      : [],
    comments: Array.isArray(obj.comments)
      ? ((obj.comments as unknown[]).filter(
          (c): c is Record<string, unknown> =>
            isPlainObject(c) && typeof c.id === 'string' && c.id.trim().length > 0
        ) as unknown as HiloLienzoState['comments'])
      : [],
    spaces: Array.isArray(obj.spaces)
      ? ((obj.spaces as unknown[])
          .filter(
            (s): s is Record<string, unknown> =>
              isPlainObject(s) &&
              typeof s.id === 'string' &&
              s.id.trim().length > 0 &&
              typeof s.x === 'number' &&
              Number.isFinite(s.x) &&
              typeof s.y === 'number' &&
              Number.isFinite(s.y) &&
              typeof s.width === 'number' &&
              Number.isFinite(s.width) &&
              s.width > 0 &&
              typeof s.height === 'number' &&
              Number.isFinite(s.height) &&
              s.height > 0
          )
          .map((s) => ({
            ...s,
            name: typeof s.name === 'string' && s.name.trim() ? s.name : 'Espacio',
            color: typeof s.color === 'string' && s.color.trim() ? s.color : '#2a9d8f',
          })) as HiloLienzoState['spaces'])
      : [],
    spaceMode: obj.spaceMode === 'guided' || obj.spaceMode === 'assigned' ? obj.spaceMode : 'off',
    viewport: {
      x: typeof vp.x === 'number' && Number.isFinite(vp.x) ? vp.x : 0,
      y: typeof vp.y === 'number' && Number.isFinite(vp.y) ? vp.y : 0,
      zoom: typeof vp.zoom === 'number' && Number.isFinite(vp.zoom) && vp.zoom > 0 ? vp.zoom : 1,
    },
  };
}

function normalizeProjects(raw: unknown): WeaveProject[] {
  if (!Array.isArray(raw)) return [];
  const valid: WeaveProject[] = [];
  const seen = new Set<string>();
  const now = Date.now();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const p = entry as Partial<WeaveProject>;
    if (typeof p.id !== 'string' || !p.id.trim() || seen.has(p.id)) continue;
    const id = p.id.trim();
    seen.add(id);
    valid.push({
      id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Proyecto sin nombre',
      ...(typeof p.description === 'string' && p.description.trim()
        ? { description: p.description.trim() }
        : {}),
      color: typeof p.color === 'string' && p.color.trim() ? p.color.trim() : '#ee7c2b',
      createdAt:
        typeof p.createdAt === 'number' && Number.isFinite(p.createdAt) ? p.createdAt : now,
      updatedAt:
        typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : now,
    });
  }
  return valid;
}

function normalizeEntramado(raw: unknown, validProjectIds?: Set<string>): EntramadoState {
  const empty = createEmptyEntramadoState();
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Partial<EntramadoState>;
  const vp = obj.viewport && typeof obj.viewport === 'object' ? obj.viewport : empty.viewport;
  const rawFolderFrames =
    obj.folderFrames && typeof obj.folderFrames === 'object' && !Array.isArray(obj.folderFrames)
      ? obj.folderFrames
      : {};
  const folderFrames: NonNullable<EntramadoState['folderFrames']> = {};
  for (const [k, rect] of Object.entries(rawFolderFrames)) {
    if (k.startsWith('__unfiled__:')) {
      const pid = k.slice('__unfiled__:'.length);
      if (validProjectIds && !validProjectIds.has(pid)) continue;
    }
    folderFrames[k] = rect;
  }

  let projectViewports: EntramadoState['projectViewports'];
  if (
    obj.projectViewports &&
    typeof obj.projectViewports === 'object' &&
    !Array.isArray(obj.projectViewports)
  ) {
    const cleaned: Record<string, { x: number; y: number; zoom: number }> = {};
    for (const [key, pvp] of Object.entries(obj.projectViewports)) {
      if (key !== '__unassigned__' && validProjectIds && !validProjectIds.has(key)) continue;
      if (!pvp || typeof pvp !== 'object') continue;
      if (
        typeof pvp.x === 'number' &&
        Number.isFinite(pvp.x) &&
        typeof pvp.y === 'number' &&
        Number.isFinite(pvp.y) &&
        typeof pvp.zoom === 'number' &&
        Number.isFinite(pvp.zoom) &&
        pvp.zoom > 0
      ) {
        cleaned[key] = { x: pvp.x, y: pvp.y, zoom: pvp.zoom };
      }
    }
    if (Object.keys(cleaned).length > 0) {
      projectViewports = cleaned;
    }
  }

  return {
    positions: obj.positions && typeof obj.positions === 'object' && !Array.isArray(obj.positions) ? obj.positions : {},
    connections: Array.isArray(obj.connections)
      ? ((obj.connections as unknown[])
          .filter(
            (c): c is Record<string, unknown> =>
              isPlainObject(c) &&
              typeof c.id === 'string' &&
              c.id.trim().length > 0 &&
              ((typeof c.fromHiloId === 'string' && typeof c.toHiloId === 'string') ||
                (typeof c.fromId === 'string' && typeof c.toId === 'string'))
          )
          .map((c) => sanitizeLabelT(c)) as unknown as EntramadoState['connections'])
      : [],
    portals: Array.isArray(obj.portals)
      ? ((obj.portals as unknown[]).filter(
          (p): p is Record<string, unknown> =>
            isPlainObject(p) &&
            typeof p.id === 'string' &&
            typeof p.hiloId === 'string' &&
            typeof p.x === 'number' &&
            Number.isFinite(p.x) &&
            typeof p.y === 'number' &&
            Number.isFinite(p.y) &&
            typeof p.width === 'number' &&
            Number.isFinite(p.width) &&
            p.width > 0 &&
            typeof p.height === 'number' &&
            Number.isFinite(p.height) &&
            p.height > 0
        ) as unknown as EntramadoState['portals'])
      : [],
    folderFrames,
    comments: Array.isArray(obj.comments)
      ? ((obj.comments as unknown[]).filter(
          (c): c is Record<string, unknown> =>
            isPlainObject(c) && typeof c.id === 'string' && c.id.trim().length > 0
        ) as unknown as EntramadoState['comments'])
      : [],
    viewport: {
      x: typeof vp.x === 'number' && Number.isFinite(vp.x) ? vp.x : 0,
      y: typeof vp.y === 'number' && Number.isFinite(vp.y) ? vp.y : 0,
      zoom: typeof vp.zoom === 'number' && Number.isFinite(vp.zoom) && vp.zoom > 0 ? vp.zoom : 1,
    },
    ...(projectViewports ? { projectViewports } : {}),
  };
}

function isValidWeaveRecord(raw: unknown): raw is WeaveSpace {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as { id?: unknown };
  return typeof candidate.id === 'string' && candidate.id.trim().length > 0;
}

function normalizeWeave(raw: WeaveSpace): WeaveSpace {
  return {
    ...raw,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : 'Hilo sin título',
    description: typeof raw.description === 'string' ? raw.description : '',
    folderId: typeof raw.folderId === 'string' ? raw.folderId : null,
    starred: Boolean(raw.starred),
    trashed: Boolean(raw.trashed),
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : Date.now(),
    lastView: raw.lastView ?? 'mindmap',
    lastMode: raw.lastMode === 'lienzo' ? 'lienzo' : 'vistas',
    nodes: Array.isArray(raw.nodes) ? raw.nodes : [],
    edges: Array.isArray(raw.edges) ? raw.edges : [],
    strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
    comments: Array.isArray(raw.comments) ? raw.comments : [],
    cardLabels:
      Array.isArray(raw.cardLabels) && raw.cardLabels.length > 0
        ? cloneCardLabels(raw.cardLabels)
        : undefined,
    lienzo: normalizeLienzo(raw.lienzo),
  };
}

function normalizeCustomPatternHilo(raw: unknown, idx: number): CustomPatternHiloSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<CustomPatternHiloSnapshot>;
  const slotKey =
    typeof obj.slotKey === 'string' && obj.slotKey.trim()
      ? obj.slotKey.trim()
      : `slot-${idx + 1}`;
  return {
    slotKey,
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title : 'Hilo sin título',
    description: typeof obj.description === 'string' ? obj.description : '',
    lastView: obj.lastView ?? 'mindmap',
    lastMode: obj.lastMode === 'lienzo' ? 'lienzo' : 'vistas',
    nodes: Array.isArray(obj.nodes) ? obj.nodes : [],
    edges: Array.isArray(obj.edges) ? obj.edges : [],
    strokes: Array.isArray(obj.strokes) ? obj.strokes : [],
    ...(Array.isArray(obj.cardLabels) && obj.cardLabels.length > 0
      ? { cardLabels: cloneCardLabels(obj.cardLabels) }
      : {}),
    lienzo: normalizeLienzo(obj.lienzo),
    ...(obj.isExecutivePanel ? { isExecutivePanel: true } : {}),
  };
}

/**
 * Validación estructural pura de `customPatterns` (R2-A1: sin importar dompurify/sanitizeHtml).
 * Descarta entradas inválidas de forma defensiva sin romper el workspace.
 */
function normalizeCustomPatterns(raw: unknown): CustomPatternDefinition[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const valid: CustomPatternDefinition[] = [];
  const seenIds = new Set<string>();
  const now = Date.now();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const pat = entry as Partial<CustomPatternDefinition>;
    if (typeof pat.id !== 'string' || !pat.id.trim() || seenIds.has(pat.id)) continue;
    if (!Array.isArray(pat.hilos) || pat.hilos.length === 0) continue;

    const hilos: CustomPatternHiloSnapshot[] = [];
    pat.hilos.forEach((h, idx) => {
      const normalized = normalizeCustomPatternHilo(h, idx);
      if (normalized) hilos.push(normalized);
    });
    if (hilos.length === 0) continue;

    seenIds.add(pat.id);
    const validFolderFrame =
      pat.folderFrame &&
      typeof pat.folderFrame === 'object' &&
      typeof pat.folderFrame.offsetX === 'number' &&
      typeof pat.folderFrame.offsetY === 'number' &&
      typeof pat.folderFrame.width === 'number' &&
      typeof pat.folderFrame.height === 'number' &&
      Number.isFinite(pat.folderFrame.offsetX) &&
      Number.isFinite(pat.folderFrame.offsetY) &&
      Number.isFinite(pat.folderFrame.width) &&
      Number.isFinite(pat.folderFrame.height)
        ? {
            offsetX: pat.folderFrame.offsetX,
            offsetY: pat.folderFrame.offsetY,
            width: pat.folderFrame.width,
            height: pat.folderFrame.height,
          }
        : undefined;

    valid.push({
      id: pat.id.trim(),
      title: typeof pat.title === 'string' && pat.title.trim() ? pat.title.trim() : 'Patrón sin título',
      description: typeof pat.description === 'string' ? pat.description : '',
      folderDefaultName:
        typeof pat.folderDefaultName === 'string' && pat.folderDefaultName.trim()
          ? pat.folderDefaultName.trim()
          : typeof pat.title === 'string' && pat.title.trim()
            ? pat.title.trim()
            : 'Carpeta de patrón',
      folderColor:
        typeof pat.folderColor === 'string' && pat.folderColor.trim()
          ? pat.folderColor.trim()
          : '#ee7c2b',
      createdAt:
        typeof pat.createdAt === 'number' && Number.isFinite(pat.createdAt) ? pat.createdAt : now,
      updatedAt:
        typeof pat.updatedAt === 'number' && Number.isFinite(pat.updatedAt) ? pat.updatedAt : now,
      captureMode: pat.captureMode === 'structure-only' ? 'structure-only' : 'with-data',
      hilos,
      layout: Array.isArray(pat.layout)
        ? pat.layout.filter(
            (l) =>
              l &&
              typeof l.slotKey === 'string' &&
              typeof l.x === 'number' &&
              typeof l.y === 'number' &&
              Number.isFinite(l.x) &&
              Number.isFinite(l.y)
          )
        : [],
      connections: Array.isArray(pat.connections)
        ? pat.connections.filter(
            (c) =>
              c &&
              typeof c.fromSlot === 'string' &&
              typeof c.toSlot === 'string'
          )
        : [],
      portals: Array.isArray(pat.portals)
        ? pat.portals.filter(
            (p) =>
              p &&
              typeof p.portalKey === 'string' &&
              typeof p.hiloSlotKey === 'string' &&
              typeof p.x === 'number' &&
              typeof p.y === 'number' &&
              typeof p.width === 'number' &&
              typeof p.height === 'number'
          )
        : [],
      ...(validFolderFrame ? { folderFrame: validFolderFrame } : {}),
    });
  }

  return valid.length > 0 ? valid : undefined;
}

export interface MigrateWorkspaceReport {
  state: WorkspaceState;
  droppedWeavesCount: number;
}

/**
 * Migra y valida de forma pura e idempotente cualquier entrada persistida o importada,
 * reportando si se descartaron elementos inválidos en `weaves` (M8).
 * Regla A7: distingue estrictamente `null`/`undefined` (arranque limpio -> seed ES)
 * de un objeto válido con arrays vacíos (respeta `weaves: []`, `folders: []`, `pocket: []`).
 */
export function migrateWorkspaceWithReport(raw: unknown): MigrateWorkspaceReport {
  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    return { state: createInitialWorkspaceState(), droppedWeavesCount: 0 };
  }

  const parsed = raw as Partial<WorkspaceState>;
  const hasSchemaVersion = typeof parsed.schemaVersion === 'number' && parsed.schemaVersion >= 1;
  const defaults = createInitialWorkspaceState();

  const projects = normalizeProjects(parsed.projects);
  const validProjectIds = new Set(projects.map((p) => p.id));

  const rawFolders = Array.isArray(parsed.folders)
    ? parsed.folders
    : hasSchemaVersion
      ? []
      : defaults.folders;
  const folders: WeaveFolder[] = rawFolders.map((f) => {
    const pid =
      typeof f.projectId === 'string' && validProjectIds.has(f.projectId) ? f.projectId : null;
    if (f.projectId !== undefined && pid === null) {
      return { ...f, projectId: null };
    }
    return pid ? { ...f, projectId: pid } : f;
  });
  const validFolderIds = new Set(folders.map((f) => f.id));

  let droppedWeavesCount = 0;
  let weaves: WeaveSpace[];
  if (Array.isArray(parsed.weaves)) {
    weaves = [];
    for (const entry of parsed.weaves) {
      if (!isValidWeaveRecord(entry)) {
        droppedWeavesCount += 1;
        continue;
      }
      try {
        const norm = normalizeWeave(entry);
        // D4.2: si tiene carpeta válida, hereda el Proyecto de la carpeta (limpiar projectId redundante)
        if (norm.folderId && validFolderIds.has(norm.folderId)) {
          if (norm.projectId !== undefined) {
            const { projectId: _omit, ...rest } = norm;
            weaves.push(rest);
          } else {
            weaves.push(norm);
          }
        } else {
          const validPid =
            typeof norm.projectId === 'string' && validProjectIds.has(norm.projectId)
              ? norm.projectId
              : null;
          if (norm.projectId !== undefined && validPid === null) {
            const { projectId: _omit, ...rest } = norm;
            weaves.push(rest);
          } else if (validPid) {
            weaves.push({ ...norm, projectId: validPid });
          } else {
            weaves.push(norm);
          }
        }
      } catch {
        droppedWeavesCount += 1;
      }
    }
  } else {
    weaves = hasSchemaVersion ? [] : defaults.weaves;
  }

  const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : hasSchemaVersion ? [] : defaults.tasks;
  const habits = Array.isArray(parsed.habits) ? parsed.habits : hasSchemaVersion ? [] : defaults.habits;
  const quickDraft = typeof parsed.quickDraft === 'string' ? parsed.quickDraft : hasSchemaVersion ? '' : defaults.quickDraft;
  const pocket = Array.isArray(parsed.pocket) ? parsed.pocket : hasSchemaVersion ? [] : defaults.pocket;
  const cardLabels = Array.isArray(parsed.cardLabels) && parsed.cardLabels.length > 0
    ? parsed.cardLabels
    : defaults.cardLabels;
  const hiddenViews = Array.isArray(parsed.hiddenViews) ? parsed.hiddenViews : [];
  const deckPanels = Array.isArray(parsed.deckPanels) ? parsed.deckPanels : defaults.deckPanels;
  const entramado = normalizeEntramado(parsed.entramado, validProjectIds);
  const customPatterns = normalizeCustomPatterns(parsed.customPatterns);

  return {
    state: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      ...(projects.length > 0 ? { projects } : {}),
      folders,
      weaves,
      tasks,
      habits,
      quickDraft,
      pocket,
      cardLabels,
      hiddenViews,
      deckPanels,
      entramado,
      ...(customPatterns ? { customPatterns } : {}),
    },
    droppedWeavesCount,
  };
}

export function migrateWorkspace(raw: unknown): WorkspaceState {
  return migrateWorkspaceWithReport(raw).state;
}

export interface LoadWorkspaceSafeResult {
  state: WorkspaceState;
  corruptedRaw: string | null;
  quarantinedKey: string | null;
  droppedWeavesCount: number;
}

/**
 * Carga el workspace desde localStorage sin destruir datos corruptos (C1 / A7 / M8).
 * - Si el JSON está roto o la raíz no es un objeto plano, guarda una copia en clave fija
 *   `trama_workspace_v1_corrupt` (idempotente ante F5/StrictMode) y retorna `corruptedRaw`.
 * - Si la raíz es válida pero se descartaron elementos inválidos en `weaves`, guarda copia
 *   best-effort y reporta `droppedWeavesCount > 0`.
 */
export function loadWorkspaceSafe(
  storageKey: string = WORKSPACE_STORAGE_KEY,
  corruptKey: string = CORRUPT_BACKUP_KEY
): LoadWorkspaceSafeResult {
  if (typeof localStorage === 'undefined') {
    return {
      state: createInitialWorkspaceState(),
      corruptedRaw: null,
      quarantinedKey: null,
      droppedWeavesCount: 0,
    };
  }

  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    return {
      state: createInitialWorkspaceState(),
      corruptedRaw: null,
      quarantinedKey: null,
      droppedWeavesCount: 0,
    };
  }

  if (raw === null) {
    return {
      state: createInitialWorkspaceState(),
      corruptedRaw: null,
      quarantinedKey: null,
      droppedWeavesCount: 0,
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const { quarantinedKey } = quarantineCorruptSnapshot(raw, corruptKey);
      return {
        state: createInitialWorkspaceState(),
        corruptedRaw: raw,
        quarantinedKey,
        droppedWeavesCount: 0,
      };
    }

    const report = migrateWorkspaceWithReport(parsed);
    if (report.droppedWeavesCount > 0) {
      const { quarantinedKey } = quarantineCorruptSnapshot(raw, corruptKey);
      return {
        state: report.state,
        corruptedRaw: null,
        quarantinedKey,
        droppedWeavesCount: report.droppedWeavesCount,
      };
    }

    return {
      state: report.state,
      corruptedRaw: null,
      quarantinedKey: null,
      droppedWeavesCount: 0,
    };
  } catch {
    const { quarantinedKey } = quarantineCorruptSnapshot(raw, corruptKey);
    return {
      state: createInitialWorkspaceState(),
      corruptedRaw: raw,
      quarantinedKey,
      droppedWeavesCount: 0,
    };
  }
}

export function loadWorkspace(storageKey: string = WORKSPACE_STORAGE_KEY): WorkspaceState {
  return loadWorkspaceSafe(storageKey).state;
}

export function saveWorkspace(state: WorkspaceState, storageKey: string = WORKSPACE_STORAGE_KEY): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Recolecta todas las URIs `media://` referenciadas activamente por el Lienzo y el Bolsillo
 * para el recolector de basura de IndexedDB (`trama_media_v1`).
 */
export function collectReferencedMediaUris(state: WorkspaceState): Set<string> {
  const uris = new Set<string>();
  for (const weave of state.weaves) {
    for (const node of weave.nodes) {
      if (isMediaUri(node.media?.url)) {
        uris.add(node.media.url);
      }
    }
    const objects = weave.lienzo?.objects ?? [];
    for (const obj of objects) {
      if (isMediaUri(obj.url)) {
        uris.add(obj.url);
      }
    }
  }
  for (const item of state.pocket) {
    if (isMediaUri(item.url)) {
      uris.add(item.url);
    }
    if (isMediaUri(item.lienzoObject?.url)) {
      uris.add(item.lienzoObject.url);
    }
    if (isMediaUri(item.card?.media?.url)) {
      uris.add(item.card.media.url);
    }
  }
  for (const pattern of state.customPatterns ?? []) {
    for (const h of pattern.hilos) {
      for (const node of h.nodes) {
        if (isMediaUri(node.media?.url)) {
          uris.add(node.media.url);
        }
      }
      for (const obj of h.lienzo?.objects ?? []) {
        if (isMediaUri(obj.url)) {
          uris.add(obj.url);
        }
      }
    }
  }
  return uris;
}

export interface StorageStats {
  kb: number;
  quotaKb: number;
  weaveCount: number;
  trashedCount: number;
  folderCount: number;
  totalCards: number;
  totalEdges: number;
  totalLienzoObjects: number;
}

export function getStorageStats(state: WorkspaceState): StorageStats {
  const serialized = JSON.stringify(state);
  const bytes = typeof Blob !== 'undefined' ? new Blob([serialized]).size : serialized.length * 2;
  const activeWeaves = state.weaves.filter((w) => !w.trashed);
  const totalCards = activeWeaves.reduce((sum, w) => sum + w.nodes.length, 0);
  const totalEdges = activeWeaves.reduce((sum, w) => sum + w.edges.length, 0);
  const totalLienzoObjects = activeWeaves.reduce((sum, w) => sum + (w.lienzo?.objects.length ?? 0), 0);
  return {
    kb: Math.max(1, Math.round((bytes / 1024) * 10) / 10),
    quotaKb: FALLBACK_QUOTA_KB,
    weaveCount: activeWeaves.length,
    trashedCount: state.weaves.filter((w) => w.trashed).length,
    folderCount: state.folders.length,
    totalCards,
    totalEdges,
    totalLienzoObjects,
  };
}

export interface DetailedStorageStats extends StorageStats {
  browserUsageKb: number | null;
  browserQuotaKb: number;
  usingBrowserEstimate: boolean;
}

export async function getDetailedStorageStats(state: WorkspaceState): Promise<DetailedStorageStats> {
  const base = getStorageStats(state);
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate && typeof estimate.quota === 'number' && estimate.quota > 0) {
      return {
        ...base,
        browserUsageKb: typeof estimate.usage === 'number' ? Math.round((estimate.usage / 1024) * 10) / 10 : null,
        browserQuotaKb: Math.round(estimate.quota / 1024),
        usingBrowserEstimate: true,
      };
    }
  } catch {
    // Fallback to fixed localStorage quota
  }
  return {
    ...base,
    browserUsageKb: null,
    browserQuotaKb: FALLBACK_QUOTA_KB,
    usingBrowserEstimate: false,
  };
}

const rtfEs =
  typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function'
    ? new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
    : null;

export function formatRelativeTime(ts: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Ahora mismo';
  if (mins < 60) return rtfEs ? rtfEs.format(-mins, 'minute') : `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return rtfEs ? rtfEs.format(-hrs, 'hour') : `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return rtfEs ? rtfEs.format(-days, 'day') : `hace ${days} d`;
}

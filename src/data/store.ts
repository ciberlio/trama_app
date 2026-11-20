export type NodeStatus = 'Backlog' | 'In Progress' | 'Done';
export type NodePriority = 'Low' | 'Medium' | 'High';
export type ViewLens = 'mindmap' | 'doc' | 'table' | 'kanban' | 'gantt' | 'calendar' | 'gallery' | 'deck' | 'slide';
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
  defaultProperties?: { name: string; type: CardPropertyType }[];
}

export const DEFAULT_CARD_LABELS: CardLabelDef[] = [
  { id: 'card', name: 'Card', color: '#8f7868' },
  { id: 'sistema', name: 'sistema', color: '#8b5cf6' },
  {
    id: 'componente',
    name: 'componente',
    color: '#3b82f6',
    defaultProperties: [{ name: 'Date', type: 'date' }],
  },
  { id: 'idea', name: 'idea', color: '#eab308' },
  { id: 'elemento', name: 'elemento', color: '#f97316' },
  { id: 'categoria', name: 'categoria', color: '#10b981' },
  {
    id: 'condicionantes',
    name: 'condicionantes',
    color: '#06b6d4',
    defaultProperties: [{ name: 'Condition', type: 'text' }],
  },
  { id: 'tareas-proyecto', name: 'tareas proyecto', color: '#8b5cf6' },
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

export interface WeaveSpace {
  id: string;
  title: string;
  description: string;
  folderId: string | null;
  starred: boolean;
  trashed: boolean;
  updatedAt: number;
  lastView: ViewLens;
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  strokes: WeaveStroke[];
}

export interface WeaveFolder {
  id: string;
  name: string;
  color: string;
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
  days: boolean[]; // 7 days (Mon..Sun)
}

export interface PocketItem {
  id: string;
  title: string;
  category: string;
  note: string;
  url?: string;
  kind?: 'note' | 'image' | 'pdf' | 'file';
  weaveId?: string;
  weaveTitle?: string;
  createdAt?: number;
}

export interface WorkspaceState {
  folders: WeaveFolder[];
  weaves: WeaveSpace[];
  tasks: HubTask[];
  habits: HubHabit[];
  quickDraft: string;
  pocket: PocketItem[];
}

const STORAGE_KEY = 'mw_workspace_v1';

const today = new Date();
const isoOffset = (days: number) => {
  const d = new Date(today);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export const INITIAL_HERO_WEAVE: WeaveSpace = {
  id: 'demo-welcome',
  title: 'Welcome to Mind Weaver',
  description: 'Interactive visual workspace — switch lenses, drag cards, run widgets, or sketch freely.',
  folderId: 'fld-work',
  starred: true,
  trashed: false,
  updatedAt: Date.now() - 1000 * 60 * 12,
  lastView: 'mindmap',
  nodes: [
    {
      id: 'n-root',
      title: '🚀 Welcome To Mind Weaver — Your Visual Second Brain!',
      notes: 'Organize notes, references, tasks, and live tools on one spatial canvas. Switch between Map, Doc, Table, Board, Gantt, Calendar, and Slides anytime.',
      x: 350,
      y: 185,
      width: 290,
      color: '#f4e8d0',
      status: 'In Progress',
      priority: 'High',
      startDate: isoOffset(-2),
      dueDate: isoOffset(3),
      tags: ['workspace', 'core'],
      kind: 'card',
    },
    {
      id: 'n-demo',
      title: 'Mind Weaver Demo',
      notes: 'Try dragging cards, switching views, or clicking any widget menu below.',
      x: 350,
      y: 25,
      width: 245,
      color: '#f4e8d0',
      status: 'In Progress',
      priority: 'Medium',
      startDate: isoOffset(0),
      dueDate: isoOffset(4),
      tags: ['demo'],
      kind: 'card',
    },
    {
      id: 'n-drop',
      title: '📥 Drop Anything, Literally!',
      notes: 'Collect web links, reading highlights, checklists, and meeting notes in structured cards without switching tabs.',
      x: 40,
      y: 300,
      width: 230,
      color: '#e87a4e',
      status: 'Done',
      priority: 'Medium',
      startDate: isoOffset(-5),
      dueDate: isoOffset(-1),
      tags: ['capture'],
      kind: 'card',
    },
    {
      id: 'n-lens',
      title: 'One Dataset, Seven Lenses',
      notes: 'Every card you place on the mindmap instantly syncs with Doc, Table, Kanban Board, Gantt Timeline, Calendar, and Slides.',
      x: 350,
      y: 395,
      width: 250,
      color: '#48a788',
      status: 'In Progress',
      priority: 'High',
      startDate: isoOffset(-1),
      dueDate: isoOffset(4),
      tags: ['views', 'sync'],
      kind: 'card',
    },
    {
      id: 'n-start',
      title: 'Start Weaving For Free!',
      notes: 'Open the Hub to group weaves into folders, track daily habits, capture quick drafts, and manage your focus sessions.',
      x: 700,
      y: 55,
      width: 240,
      color: '#417d9a',
      status: 'Backlog',
      priority: 'Medium',
      startDate: isoOffset(1),
      dueDate: isoOffset(6),
      tags: ['hub'],
      kind: 'card',
    },
    {
      id: 'w-calendar',
      title: 'Calendar',
      notes: 'Monthly schedule overview',
      x: 740,
      y: 225,
      width: 230,
      color: '#f4e8d0',
      status: 'Backlog',
      priority: 'Low',
      startDate: isoOffset(0),
      dueDate: isoOffset(5),
      tags: ['widget'],
      kind: 'widget',
      widgetKind: 'calendar',
    },
    {
      id: 'w-pomodoro',
      title: 'Pomodoro',
      notes: '25-minute focus interval timer',
      x: 35,
      y: 75,
      width: 225,
      color: '#f4e8d0',
      status: 'In Progress',
      priority: 'Medium',
      startDate: isoOffset(0),
      dueDate: isoOffset(0),
      tags: ['widget'],
      kind: 'widget',
      widgetKind: 'pomodoro',
    },
    {
      id: 'w-calc',
      title: 'Calculator',
      notes: 'Quick inline calculations',
      x: 745,
      y: 460,
      width: 220,
      color: '#f4e8d0',
      status: 'Done',
      priority: 'Low',
      startDate: isoOffset(0),
      dueDate: isoOffset(1),
      tags: ['widget'],
      kind: 'widget',
      widgetKind: 'calculator',
    },
    {
      id: 'w-checklist',
      title: 'Focus Checklist',
      notes: 'Quick actionable items inside your map',
      x: 35,
      y: 475,
      width: 235,
      color: '#f4e8d0',
      status: 'In Progress',
      priority: 'High',
      startDate: isoOffset(0),
      dueDate: isoOffset(2),
      tags: ['widget', 'tasks'],
      kind: 'widget',
      widgetKind: 'checklist',
      checklist: [
        { id: 'c1', text: 'Switch lens to Board or Table', done: true },
        { id: 'c2', text: 'Try the freehand draw tool', done: false },
        { id: 'c3', text: 'Open the Hub dashboard', done: false },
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

export const INITIAL_STATE: WorkspaceState = {
  folders: [
    { id: 'fld-work', name: 'Work & Projects', color: '#ee7c2b' },
    { id: 'fld-study', name: 'Research & Study', color: '#48a788' },
    { id: 'fld-personal', name: 'Personal Systems', color: '#417d9a' },
  ],
  weaves: [
    INITIAL_HERO_WEAVE,
    {
      id: 'wv-launch',
      title: 'Q2 Product Roadmap',
      description: 'Milestones, deliverables, and sprint tracking across Table, Kanban, and Gantt lenses.',
      folderId: 'fld-work',
      starred: true,
      trashed: false,
      updatedAt: Date.now() - 1000 * 60 * 60 * 3,
      lastView: 'kanban',
      nodes: [
        {
          id: 'l-1',
          title: 'Core Architecture Spec',
          notes: 'Finalize data schema and local persistence format.',
          x: 220,
          y: 160,
          color: '#48a788',
          status: 'Done',
          priority: 'High',
          startDate: isoOffset(-7),
          dueDate: isoOffset(-2),
          tags: ['spec'],
          kind: 'card',
        },
        {
          id: 'l-2',
          title: 'Multi-View Canvas Sync',
          notes: 'Ensure edits in Table or Board update Mindmap positions and statuses seamlessly.',
          x: 520,
          y: 160,
          color: '#e87a4e',
          status: 'In Progress',
          priority: 'High',
          startDate: isoOffset(-2),
          dueDate: isoOffset(4),
          tags: ['frontend'],
          kind: 'card',
        },
        {
          id: 'l-3',
          title: 'Release Checklist & Docs',
          notes: 'Verify responsive layout across 390px, 768px, and 1440px viewports.',
          x: 370,
          y: 350,
          color: '#417d9a',
          status: 'Backlog',
          priority: 'Medium',
          startDate: isoOffset(2),
          dueDate: isoOffset(8),
          tags: ['qa'],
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
      title: 'Systems Architecture Notes',
      description: 'Reference library for distributed storage, caching patterns, and design systems.',
      folderId: 'fld-study',
      starred: false,
      trashed: false,
      updatedAt: Date.now() - 1000 * 60 * 60 * 26,
      lastView: 'doc',
      nodes: [
        {
          id: 'r-1',
          title: 'Spatial Memory & Chunking',
          notes: 'Grouping concepts visually improves recall over linear bullet lists.',
          x: 240,
          y: 180,
          color: '#8a5a8b',
          status: 'Done',
          priority: 'Medium',
          startDate: isoOffset(-4),
          dueDate: isoOffset(0),
          tags: ['cognition'],
          kind: 'card',
        },
        {
          id: 'r-2',
          title: 'Offline-First Persistence',
          notes: 'Use deterministic local storage snapshots for instant load and privacy.',
          x: 540,
          y: 220,
          color: '#c9a050',
          status: 'In Progress',
          priority: 'High',
          startDate: isoOffset(0),
          dueDate: isoOffset(5),
          tags: ['storage'],
          kind: 'card',
        },
      ],
      edges: [{ id: 're-1', source: 'r-1', target: 'r-2', kind: 'branch', endCap: 'none' }],
      strokes: [],
    },
    {
      id: 'wv-weekly',
      title: 'Weekly Focus & Routines',
      description: 'Personal planning board with deep work blocks and reading list.',
      folderId: 'fld-personal',
      starred: true,
      trashed: false,
      updatedAt: Date.now() - 1000 * 60 * 60 * 50,
      lastView: 'calendar',
      nodes: [
        {
          id: 'p-1',
          title: 'Deep Work Sprint (90m)',
          notes: 'Morning block with notifications muted and Pomodoro timer running.',
          x: 280,
          y: 190,
          color: '#5d9b6f',
          status: 'In Progress',
          priority: 'High',
          startDate: isoOffset(0),
          dueDate: isoOffset(1),
          tags: ['focus'],
          kind: 'card',
        },
        {
          id: 'p-2',
          title: 'Weekend Review',
          notes: 'Archive completed cards, clear inbox draft, plan next 3 priorities.',
          x: 560,
          y: 210,
          color: '#3b8ea5',
          status: 'Backlog',
          priority: 'Low',
          startDate: isoOffset(3),
          dueDate: isoOffset(5),
          tags: ['review'],
          kind: 'card',
        },
      ],
      edges: [{ id: 'pe-1', source: 'p-1', target: 'p-2', kind: 'branch', endCap: 'none' }],
      strokes: [],
    },
  ],
  tasks: [
    { id: 't-1', text: 'Review Q2 Product Roadmap milestones', done: false, due: isoOffset(0) },
    { id: 't-2', text: 'Organize Systems Architecture reading notes', done: true, due: isoOffset(-1) },
    { id: 't-3', text: 'Run two 25-min Pomodoro focus sprints', done: false, due: isoOffset(1) },
    { id: 't-4', text: 'Turn Quick Draft notes into a new Weave', done: false, due: isoOffset(2) },
  ],
  habits: [
    { id: 'h-1', name: 'Morning Planning (10m)', days: [true, true, true, true, false, false, false] },
    { id: 'h-2', name: 'Deep Work Block', days: [true, true, false, true, true, false, false] },
    { id: 'h-3', name: 'Evening Inbox Zero', days: [true, false, true, true, false, false, false] },
  ],
  quickDraft:
    'Project Kickoff Ideas\n- Map core user flows on the spatial canvas\n- Track deliverables in Kanban & Gantt views\n- Keep weekly habits visible on the Hub',
  pocket: [
    {
      id: 'pk-1',
      title: 'Spatial Canvas Best Practices',
      category: 'Design Reference',
      note: 'Keep clusters to 5–7 cards per region and link branches with clear directional edges.',
    },
    {
      id: 'pk-2',
      title: 'Pomodoro 25/5 Cadence',
      category: 'Productivity',
      note: 'Four 25-minute intervals followed by a 15-minute reset keeps focus steady.',
    },
    {
      id: 'pk-3',
      title: 'Multi-Lens Thinking',
      category: 'Workflow',
      note: 'Draft visually in Map, sequence tasks in Board, and schedule dates in Gantt.',
    },
  ],
};

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    return {
      folders: parsed.folders?.length ? parsed.folders : INITIAL_STATE.folders,
      weaves: parsed.weaves?.length ? parsed.weaves : INITIAL_STATE.weaves,
      tasks: parsed.tasks ?? INITIAL_STATE.tasks,
      habits: parsed.habits ?? INITIAL_STATE.habits,
      quickDraft: typeof parsed.quickDraft === 'string' ? parsed.quickDraft : INITIAL_STATE.quickDraft,
      pocket: parsed.pocket?.length ? parsed.pocket : INITIAL_STATE.pocket,
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function getStorageStats(state: WorkspaceState) {
  const bytes = new Blob([JSON.stringify(state)]).size;
  const activeWeaves = state.weaves.filter((w) => !w.trashed);
  const totalCards = activeWeaves.reduce((sum, w) => sum + w.nodes.length, 0);
  const totalEdges = activeWeaves.reduce((sum, w) => sum + w.edges.length, 0);
  return {
    kb: Math.max(1, Math.round((bytes / 1024) * 10) / 10),
    quotaKb: 5120,
    weaveCount: activeWeaves.length,
    trashedCount: state.weaves.filter((w) => w.trashed).length,
    folderCount: state.folders.length,
    totalCards,
    totalEdges,
  };
}

export function formatRelativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

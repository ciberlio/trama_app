import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  BarChart3,
  BoxSelect,
  Calendar,
  ChevronDown,
  ChevronRight,
  Code2,
  Crosshair,
  Database,
  Download,
  Eraser,
  Eye,
  FileCode,
  FileText,
  Frame,
  GanttChart,
  GitBranch,
  Globe,
  Grid2x2,
  Grip,
  Hand,
  History,
  Image as ImageIcon,
  Kanban,
  Layers,
  LayoutGrid,
  Maximize2,
  MessageSquare,
  Minus,
  MousePointer,
  Network,
  Pencil,
  Play,
  Plus,
  Redo2,
  Rows3,
  Share2,
  Sigma,
  Square,
  StickyNote,
  Table,
  Type,
  Undo2,
  Users,
  Video,
  Workflow,
  X,
} from 'lucide-react';
import type {
  FocusSpace,
  FocusSpaceMode,
  HiloLienzoState,
  LienzoCommand,
  LienzoObject,
  LienzoObjectType,
  LienzoViewport,
} from '../../types/lienzo';
import { invertLienzoCommand } from '../../data/workspaceOps';
import { newId, remapIds } from '../../utils/ids';
import { CanvasObjectView } from './CanvasObjectView';
import { type FlushFn, FlushRegistryProvider } from './flushRegistry';
import { DEFAULT_PROCESS_EDGES, DEFAULT_PROCESS_NODES } from './ProcessChartWidget';
import { PropertiesPanel } from './PropertiesPanel';

export interface LienzoWorkspaceHandle {
  getViewportCenter: () => { x: number; y: number };
  flushAll: () => void;
  clearHistory: () => void;
}

export interface LienzoWorkspaceProps {
  hiloId: string;
  title: string;
  lienzo: HiloLienzoState;
  onCommand: (command: LienzoCommand) => void;
  onViewportCommit?: (viewport: LienzoViewport) => void;
  onTitleChange?: (title: string) => void;
  onRegisterBeforeFlush?: (hook: () => void) => () => void;
  onOpenTemplatesModal?: () => void;
  onNavigateBack?: () => void;
  backLabel?: string;
  topCenterSlot?: React.ReactNode;
  renderLiveBlock?: (obj: LienzoObject) => React.ReactNode;
}

type ToolMode = 'select' | 'pan' | 'draw' | 'erase' | 'connect';

function isContainerType(t: LienzoObjectType): boolean {
  return t === 'frame' || t === 'swimlanes' || t === 'matrix';
}

function getContainedSnapshot(container: LienzoObject, all: LienzoObject[]) {
  if (!isContainerType(container.type)) return [];
  return all
    .filter((o) => {
      if (o.id === container.id || isContainerType(o.type)) return false;
      const cx = o.x + o.width / 2;
      const cy = o.y + o.height / 2;
      return (
        cx >= container.x &&
        cx <= container.x + container.width &&
        cy >= container.y &&
        cy <= container.y + container.height
      );
    })
    .map((o) => ({
      id: o.id,
      origX: o.x,
      origY: o.y,
      origW: o.width,
      origH: o.height,
    }));
}

function describeCommand(cmd: LienzoCommand): string {
  switch (cmd.type) {
    case 'addObjects':
      return `Add ${cmd.objects.length} object(s)`;
    case 'removeObjects':
      return `Remove ${cmd.objects.length} object(s)`;
    case 'moveObjects':
      return `Move ${cmd.ids.length} object(s)`;
    case 'patchObject':
      return `Edit object`;
    case 'reorderObject':
      return `Reorder layer`;
    case 'addConnector':
      return `Add connector`;
    case 'removeConnector':
      return `Remove connector`;
    case 'addComment':
      return `Add comment`;
    case 'removeComment':
      return `Remove comment`;
    case 'patchComment':
      return `Edit comment`;
    case 'addSpace':
      return `Add space`;
    case 'removeSpace':
      return `Remove space`;
    case 'patchSpace':
      return `Update space`;
    case 'setSpaceMode':
      return `Space mode → ${cmd.after}`;
    case 'batch':
      return `Batch (${cmd.commands.length})`;
  }
}

export const LienzoWorkspace = forwardRef<LienzoWorkspaceHandle, LienzoWorkspaceProps>(
  function LienzoWorkspace(
    {
      hiloId,
      title,
      lienzo,
      onCommand,
      onViewportCommit,
      onTitleChange,
      onRegisterBeforeFlush,
      onOpenTemplatesModal,
      onNavigateBack,
      backLabel = 'TRAMA',
      topCenterSlot,
      renderLiveBlock,
    },
    ref
  ) {
    // Transient local state (never persisted on pointermove)
    const [viewport, setViewport] = useState<LienzoViewport>(() => ({ ...lienzo.viewport }));
    const viewportRef = useRef<LienzoViewport>(viewport);
    viewportRef.current = viewport;

    const lienzoRef = useRef<HiloLienzoState>(lienzo);
    lienzoRef.current = lienzo;

    const [dragOffset, setDragOffset] = useState<{ ids: Set<string>; dx: number; dy: number } | null>(null);
    const [resizeMap, setResizeMap] = useState<
      Record<string, { x: number; y: number; width: number; height: number }> | null
    >(null);
    const [spaceTransient, setSpaceTransient] = useState<{
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
    } | null>(null);
    const [drawingStroke, setDrawingStroke] = useState<LienzoObject | null>(null);
    const drawingStrokeRef = useRef<LienzoObject | null>(null);
    drawingStrokeRef.current = drawingStroke;

    // Invertible Undo/Redo stacks (H1 — StrictMode-safe, free layer only)
    const [undoStack, setUndoStack] = useState<LienzoCommand[]>([]);
    const [redoStack, setRedoStack] = useState<LienzoCommand[]>([]);
    const undoStackRef = useRef<LienzoCommand[]>([]);
    const redoStackRef = useRef<LienzoCommand[]>([]);

    // UI state
    const [tool, setTool] = useState<ToolMode>('select');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [connectFromId, setConnectFromId] = useState<string | null>(null);
    const [readOnly, setReadOnly] = useState(false);
    const [focusMode, setFocusMode] = useState(false);
    const [sidebarTab, setSidebarTab] = useState<'basic' | 'advanced'>('advanced');
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({
      insert: true,
      frames: false,
      diagrams: false,
      charts: false,
      planning: true,
      embeds: false,
      present: false,
      templates: false,
      io: false,
    });
    const [presentIdx, setPresentIdx] = useState<number | null>(null);
    const [showOverview, setShowOverview] = useState(true);
    const [activeDrawer, setActiveDrawer] = useState<'comments' | 'history' | null>(null);
    const [spacesOpen, setSpacesOpen] = useState(false);
    const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
    const [commentInput, setCommentInput] = useState('');
    const [toast, setToast] = useState<string | null>(null);
    const [templatesStubOpen, setTemplatesStubOpen] = useState(false);
    const [isPanning, setIsPanning] = useState(false);

    const canvasRef = useRef<HTMLDivElement>(null);
    const wheelCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const flushersRef = useRef<Set<FlushFn>>(new Set());

    const dragState = useRef<{
      kind: 'pan' | 'obj' | 'obj-resize' | 'draw' | 'space-move' | 'space-resize';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW?: number;
      origH?: number;
      objId?: string;
      spaceId?: string;
      lastDx?: number;
      lastDy?: number;
      lastResizeMap?: Record<string, { x: number; y: number; width: number; height: number }>;
      lastSpaceRect?: { id: string; x: number; y: number; width: number; height: number };
      contained?: { id: string; origX: number; origY: number; origW: number; origH: number }[];
    } | null>(null);

    // Sync external viewport when not dragging
    useEffect(() => {
      if (dragState.current?.kind === 'pan') return;
      const vp = lienzo.viewport;
      if (
        vp.x !== viewportRef.current.x ||
        vp.y !== viewportRef.current.y ||
        vp.zoom !== viewportRef.current.zoom
      ) {
        setViewport({ ...vp });
      }
    }, [lienzo.viewport.x, lienzo.viewport.y, lienzo.viewport.zoom]);

    // Flush registry (H3)
    const flushAll = useCallback(() => {
      for (const fn of flushersRef.current) {
        try {
          fn();
        } catch {
          // Ignore individual flusher errors
        }
      }
    }, []);

    const flushRegistryValue = useMemo(
      () => ({
        register: (fn: FlushFn) => {
          flushersRef.current.add(fn);
          return () => {
            flushersRef.current.delete(fn);
          };
        },
      }),
      []
    );

    useEffect(() => {
      if (!onRegisterBeforeFlush) return;
      return onRegisterBeforeFlush(flushAll);
    }, [onRegisterBeforeFlush, flushAll]);

    useEffect(() => {
      return () => {
        if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      };
    }, []);

    const getViewportCenter = useCallback(() => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const width = rect && rect.width > 0 ? rect.width : 960;
      const height = rect && rect.height > 0 ? rect.height : 600;
      const vp = viewportRef.current;
      return {
        x: Math.round((width / 2 - vp.x) / vp.zoom),
        y: Math.round((height / 2 - vp.y) / vp.zoom),
      };
    }, []);

    const clearHistory = useCallback(() => {
      undoStackRef.current = [];
      redoStackRef.current = [];
      setUndoStack([]);
      setRedoStack([]);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        getViewportCenter,
        flushAll,
        clearHistory,
      }),
      [getViewportCenter, flushAll, clearHistory]
    );

    const showToast = useCallback((msg: string) => {
      setToast(msg);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), 2200);
    }, []);

    const commitViewport = useCallback(
      (nextVp: LienzoViewport) => {
        setViewport(nextVp);
        viewportRef.current = nextVp;
        onViewportCommit?.(nextVp);
      },
      [onViewportCommit]
    );

    const dispatchCommand = useCallback(
      (command: LienzoCommand, recordHistory = true) => {
        onCommand(command);
        if (recordHistory) {
          const nextUndo = [...undoStackRef.current.slice(-49), command];
          undoStackRef.current = nextUndo;
          redoStackRef.current = [];
          setUndoStack(nextUndo);
          setRedoStack([]);
        }
      },
      [onCommand]
    );

    const handleUndo = useCallback(() => {
      flushAll();
      const stack = undoStackRef.current;
      if (stack.length === 0) return;
      const last = stack[stack.length - 1];
      const nextUndo = stack.slice(0, -1);
      const nextRedo = [last, ...redoStackRef.current];
      undoStackRef.current = nextUndo;
      redoStackRef.current = nextRedo;
      setUndoStack(nextUndo);
      setRedoStack(nextRedo);
      onCommand(invertLienzoCommand(last));
    }, [flushAll, onCommand]);

    const handleRedo = useCallback(() => {
      flushAll();
      const stack = redoStackRef.current;
      if (stack.length === 0) return;
      const nextCmd = stack[0];
      const nextRedo = stack.slice(1);
      const nextUndo = [...undoStackRef.current, nextCmd];
      undoStackRef.current = nextUndo;
      redoStackRef.current = nextRedo;
      setUndoStack(nextUndo);
      setRedoStack(nextRedo);
      onCommand(nextCmd);
    }, [flushAll, onCommand]);

    const toggleSection = (key: string) => {
      setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const addObject = (type: LienzoObjectType, overrides?: Partial<LienzoObject>) => {
      if (readOnly) return;
      flushAll();
      const id = newId('obj');
      const center = getViewportCenter();

      const defaults: Partial<Record<LienzoObjectType, Partial<LienzoObject>>> = {
        sticky: { width: 200, height: 160, text: 'New sticky note', color: '#ffce47' },
        text: { width: 200, height: 60, text: 'Heading text' },
        richtext: {
          width: 380,
          height: 240,
          title: 'Rich text',
          text: '<h3>Rich text</h3><p>Format with <strong>bold</strong>, <em>italic</em>, lists, headings, and colors.</p>',
        },
        markdown: {
          width: 280,
          height: 180,
          title: 'Markdown note',
          text: '# Notes\n- Key point 1\n- Key point 2',
        },
        table: {
          width: 360,
          height: 190,
          title: 'Table',
          rows: [
            ['Name', 'Status', 'Owner'],
            ['Task A', 'Done', 'Alex'],
            ['Task B', 'In progress', 'Sam'],
          ],
        },
        'code-snippet': {
          width: 340,
          height: 190,
          title: 'Code snippet',
          language: 'javascript',
          text: '// Write or paste code here\nexport const ready = true;',
        },
        shape: { width: 170, height: 84, text: 'Process step', shapeKind: 'rounded', color: '#1e293b' },
        frame: { width: 460, height: 300, title: 'New frame', color: '#7c3aed' },
        swimlanes: {
          width: 520,
          height: 300,
          title: 'Swimlanes',
          rows: [['Lane 1 — Intake', 'Lane 2 — Build', 'Lane 3 — Review']],
        },
        matrix: {
          width: 440,
          height: 300,
          title: 'Matrix 2×2',
          rows: [
            [
              'High Impact / Low Effort',
              'High Impact / High Effort',
              'Low Impact / Low Effort',
              'Low Impact / High Effort',
            ],
          ],
        },
        smartart: {
          width: 460,
          height: 150,
          title: 'SmartArt',
          rows: [['Discover', 'Design', 'Build', 'Launch']],
        },
        hierarchy: { width: 420, height: 230, title: 'Hierarchy & trees' },
        fishbone: { width: 480, height: 240, title: 'Fishbone (Ishikawa)' },
        erd: {
          width: 320,
          height: 190,
          title: 'Entity (ERD)',
          rows: [
            ['id', 'uuid', 'PK'],
            ['title', 'text', ''],
            ['board_id', 'uuid', 'FK'],
          ],
        },
        flowchart: {
          width: 480,
          height: 155,
          title: 'Flowchart',
          rows: [['Step one', 'Step two', 'Step three']],
        },
        process: {
          width: 580,
          height: 280,
          title: 'Process',
          processNodes: DEFAULT_PROCESS_NODES.map((n) => ({ ...n })),
          processEdges: DEFAULT_PROCESS_EDGES.map((e) => ({ ...e })),
        },
        sequence: {
          width: 400,
          height: 220,
          title: 'Flow & sequence',
          text: 'Client -> App: Open board\nApp -> Storage: Load JSON\nStorage -> App: Board data',
        },
        venn: {
          width: 360,
          height: 230,
          title: 'Venn diagram',
          rows: [['Set A', 'Overlap', 'Set B']],
        },
        timeline: {
          width: 480,
          height: 190,
          title: 'Timeline',
          rows: [
            ['Q1', 'Kickoff'],
            ['Q2', 'Beta'],
            ['Q3', 'Launch'],
          ],
        },
        chart: {
          width: 380,
          height: 250,
          title: 'Data chart',
          chartKind: 'bar',
          chartData: [
            { label: 'Q1', value: 45, value2: 20 },
            { label: 'Q2', value: 72, value2: 32 },
            { label: 'Q3', value: 90, value2: 40 },
            { label: 'Q4', value: 64, value2: 28 },
          ],
        },
        image: { width: 300, height: 220, title: 'Image', url: '' },
        spreadsheet: {
          width: 380,
          height: 210,
          title: 'Spreadsheet',
          rows: [
            ['Item', 'Owner', 'Value'],
            ['Alpha', 'Alex', '120'],
            ['Beta', 'Sam', '240'],
          ],
        },
        calendar: { width: 420, height: 320, title: 'Calendar', calendarEvents: [] },
        gantt: {
          width: 520,
          height: 270,
          title: 'Gantt',
          ganttTasks: [
            { id: newId('gt'), name: 'Discovery', start: 0, duration: 3, progress: 100, color: '#3b82f6' },
            { id: newId('gt'), name: 'Design', start: 2, duration: 3, progress: 60, color: '#8b5cf6' },
            { id: newId('gt'), name: 'Build', start: 4, duration: 4, progress: 25, color: '#10b981' },
          ],
        },
        kanban: {
          width: 560,
          height: 310,
          title: 'Kanban',
          kanbanColumns: [
            { id: newId('kc'), title: 'To Do', cards: [{ id: newId('kk'), text: 'Task 1' }] },
            { id: newId('kc'), title: 'Doing', cards: [{ id: newId('kk'), text: 'Task 2' }] },
            { id: newId('kc'), title: 'Done', cards: [] },
          ],
        },
        hub: {
          width: 560,
          height: 300,
          title: 'Hub',
          hubView: 'table',
          hubRecords: [
            { id: newId('hr'), name: 'Record 1', status: 'In progress', owner: 'Local', priority: 'High' },
            { id: newId('hr'), name: 'Record 2', status: 'Done', owner: 'Alex', priority: 'Medium' },
          ],
        },
        equation: {
          width: 360,
          height: 260,
          title: 'Equation & graphing',
          equationMode: 'graph',
          text: 'sin(x) * 3',
        },
        video: { width: 420, height: 280, title: 'Video', url: '' },
        webpage: { width: 480, height: 340, title: 'Web page', url: '' },
        html: {
          width: 520,
          height: 300,
          title: 'HTML embed',
          text: '<style>\n  body { font-family: system-ui; padding: 12px; background: #0f172a; color: #f8fafc; margin: 0; }\n  .card { padding: 12px; border-radius: 6px; background: #1e293b; border: 1px solid #3b82f6; }\n</style>\n<div class="card">\n  <h3 style="margin:0 0 6px">Live HTML block</h3>\n  <p style="margin:0;font-size:13px;color:#94a3b8">Edit HTML/CSS to update live.</p>\n</div>',
        },
        pdf: { width: 440, height: 340, title: 'PDF document', url: '' },
        drawing: { width: 10, height: 10, points: [] },
        'hilo-view': { width: 440, height: 280, title: 'Live Hilo View', viewKind: 'table', sourceHiloId: hiloId },
        'hilo-card': { width: 260, height: 160, title: 'Live Hilo Card', sourceHiloId: hiloId },
        'hilo-ref': { width: 260, height: 140, title: 'Hilo Reference', targetHiloId: hiloId },
      };

      const def = defaults[type] || {};
      const width = overrides?.width ?? def.width ?? 220;
      const height = overrides?.height ?? def.height ?? 150;

      const obj: LienzoObject = {
        id,
        type,
        x: Math.round(center.x - width / 2),
        y: Math.round(center.y - height / 2),
        width,
        height,
        ...def,
        ...overrides,
      };

      dispatchCommand({ type: 'addObjects', objects: [obj] });
      setSelectedId(id);
      setTool('select');
    };

    const handleUpdateObject = useCallback(
      (id: string, patch: Partial<LienzoObject>) => {
        const current = lienzoRef.current.objects.find((o) => o.id === id);
        if (!current) return;
        const before: Partial<LienzoObject> = {};
        let changed = false;
        for (const key of Object.keys(patch) as (keyof LienzoObject)[]) {
          if (current[key] !== patch[key]) {
            (before as Record<string, unknown>)[key] = current[key];
            changed = true;
          }
        }
        if (!changed) return;
        dispatchCommand({ type: 'patchObject', id, before, after: patch });
      },
      [dispatchCommand]
    );

    const handleDeleteObject = useCallback(
      (id: string) => {
        if (readOnly) return;
        flushAll();
        const cur = lienzoRef.current;
        const target = cur.objects.find((o) => o.id === id);
        if (!target || target.locked) return;
        const attached = cur.connectors.filter((c) => c.fromId === id || c.toId === id);
        const cmds: LienzoCommand[] = [
          ...attached.map((connector) => ({ type: 'removeConnector' as const, connector })),
          { type: 'removeObjects', objects: [target] },
        ];
        dispatchCommand(cmds.length === 1 ? cmds[0] : { type: 'batch', commands: cmds });
        setSelectedId((prev) => (prev === id ? null : prev));
      },
      [readOnly, flushAll, dispatchCommand]
    );

    const handleDuplicateObject = useCallback(
      (id: string) => {
        if (readOnly) return;
        flushAll();
        const src = lienzoRef.current.objects.find((o) => o.id === id);
        if (!src) return;
        const { objects: remapped } = remapIds([src], []);
        const copy: LienzoObject = {
          ...remapped[0],
          x: src.x + 28,
          y: src.y + 28,
        };
        dispatchCommand({ type: 'addObjects', objects: [copy] });
        setSelectedId(copy.id);
      },
      [readOnly, flushAll, dispatchCommand]
    );

    const handleLayerObject = useCallback(
      (id: string, action: 'front' | 'forward' | 'backward' | 'back') => {
        if (readOnly) return;
        const objs = lienzoRef.current.objects;
        const fromIndex = objs.findIndex((o) => o.id === id);
        if (fromIndex === -1) return;
        let toIndex = fromIndex;
        if (action === 'front') toIndex = objs.length - 1;
        else if (action === 'back') toIndex = 0;
        else if (action === 'forward') toIndex = Math.min(objs.length - 1, fromIndex + 1);
        else toIndex = Math.max(0, fromIndex - 1);
        if (fromIndex === toIndex) return;
        dispatchCommand({ type: 'reorderObject', id, fromIndex, toIndex });
      },
      [readOnly, dispatchCommand]
    );

    const handleAddStickyInside = useCallback(
      (container: LienzoObject) => {
        if (readOnly) return;
        const inside = getContainedSnapshot(container, lienzoRef.current.objects);
        const col = inside.length % 2;
        const row = Math.floor(inside.length / 2);
        const sticky: LienzoObject = {
          id: newId('obj'),
          type: 'sticky',
          x: container.x + 20 + col * 190,
          y: container.y + 44 + row * 140,
          width: 170,
          height: 120,
          text: 'New note',
          color: '#ffce47',
        };
        dispatchCommand({ type: 'addObjects', objects: [sticky] });
        setSelectedId(sticky.id);
      },
      [readOnly, dispatchCommand]
    );

    const handleArrangeInside = useCallback(
      (container: LienzoObject, layout: 'grid' | 'row') => {
        if (readOnly) return;
        const inside = getContainedSnapshot(container, lienzoRef.current.objects);
        if (inside.length === 0) return;
        const cols =
          layout === 'row' ? inside.length : Math.max(2, Math.ceil(Math.sqrt(inside.length)));
        const padX = 18;
        const padY = 44;
        const gap = 14;
        const cellW = Math.max(110, Math.floor((container.width - padX * 2 - gap * (cols - 1)) / cols));
        const rowsCount = Math.ceil(inside.length / cols);
        const cellH = Math.max(
          80,
          Math.floor((container.height - padY - 18 - gap * (rowsCount - 1)) / rowsCount)
        );
        const commands: LienzoCommand[] = inside.map((c, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          return {
            type: 'patchObject',
            id: c.id,
            before: { x: c.origX, y: c.origY, width: c.origW, height: c.origH },
            after: {
              x: container.x + padX + col * (cellW + gap),
              y: container.y + padY + row * (cellH + gap),
              width: cellW,
              height: cellH,
            },
          };
        });
        dispatchCommand({ type: 'batch', commands });
      },
      [readOnly, dispatchCommand]
    );

    const handleObjectPointerDown = (e: React.PointerEvent, id: string) => {
      if (e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        setIsPanning(true);
        canvasRef.current?.setPointerCapture?.(e.pointerId);
        dragState.current = {
          kind: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          origX: viewportRef.current.x,
          origY: viewportRef.current.y,
        };
        return;
      }
      e.stopPropagation();
      if (tool === 'erase') {
        handleDeleteObject(id);
        return;
      }
      if (tool === 'connect') {
        if (readOnly) return;
        if (!connectFromId) {
          setConnectFromId(id);
          showToast('Click a second object to connect');
        } else if (connectFromId !== id) {
          dispatchCommand({
            type: 'addConnector',
            connector: { id: newId('conn'), fromId: connectFromId, toId: id },
          });
          setConnectFromId(null);
        }
        return;
      }

      setSelectedId(id);
      if (readOnly || tool === 'pan') return;

      const target = lienzoRef.current.objects.find((o) => o.id === id);
      if (!target || target.locked) return;

      dragState.current = {
        kind: 'obj',
        startX: e.clientX,
        startY: e.clientY,
        origX: target.x,
        origY: target.y,
        objId: id,
        lastDx: 0,
        lastDy: 0,
        contained: getContainedSnapshot(target, lienzoRef.current.objects),
      };
    };

    const handleObjectResizeStart = (e: React.PointerEvent, id: string) => {
      if (e.button === 1 || readOnly) return;
      e.stopPropagation();
      const target = lienzoRef.current.objects.find((o) => o.id === id);
      if (!target || target.locked) return;
      setSelectedId(id);
      dragState.current = {
        kind: 'obj-resize',
        startX: e.clientX,
        startY: e.clientY,
        origX: target.x,
        origY: target.y,
        origW: target.width,
        origH: target.height,
        objId: id,
        contained: getContainedSnapshot(target, lienzoRef.current.objects),
      };
    };

    const handleCanvasPointerDown = (e: React.PointerEvent) => {
      if (e.button === 1) {
        e.preventDefault();
        setIsPanning(true);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragState.current = {
          kind: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          origX: viewportRef.current.x,
          origY: viewportRef.current.y,
        };
        return;
      }
      if (tool === 'draw' && !readOnly) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const vp = viewportRef.current;
        const x = (e.clientX - rect.left - vp.x) / vp.zoom;
        const y = (e.clientY - rect.top - vp.y) / vp.zoom;
        const newDraw: LienzoObject = {
          id: newId('draw'),
          type: 'drawing',
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          points: [{ x, y }],
        };
        setDrawingStroke(newDraw);
        drawingStrokeRef.current = newDraw;
        dragState.current = { kind: 'draw', startX: x, startY: y, origX: 0, origY: 0 };
        return;
      }

      setSelectedId(null);
      dragState.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origX: viewportRef.current.x,
        origY: viewportRef.current.y,
      };
    };

    const handlePointerMove = (e: React.PointerEvent) => {
      const st = dragState.current;
      if (!st) return;

      if (st.kind === 'pan') {
        const dx = e.clientX - st.startX;
        const dy = e.clientY - st.startY;
        const nextVp: LienzoViewport = {
          ...viewportRef.current,
          x: Math.round(st.origX + dx),
          y: Math.round(st.origY + dy),
        };
        viewportRef.current = nextVp;
        setViewport(nextVp);
      } else if (st.kind === 'obj' && st.objId) {
        const dx = Math.round((e.clientX - st.startX) / viewportRef.current.zoom);
        const dy = Math.round((e.clientY - st.startY) / viewportRef.current.zoom);
        st.lastDx = dx;
        st.lastDy = dy;
        const ids = new Set<string>([st.objId, ...(st.contained || []).map((c) => c.id)]);
        setDragOffset({ ids, dx, dy });
      } else if (st.kind === 'obj-resize' && st.objId) {
        const dx = (e.clientX - st.startX) / viewportRef.current.zoom;
        const dy = (e.clientY - st.startY) / viewportRef.current.zoom;
        const origW = st.origW || 240;
        const origH = st.origH || 160;
        const newW = Math.max(90, Math.round(origW + dx));
        const newH = Math.max(64, Math.round(origH + dy));
        const sx = newW / origW;
        const sy = newH / origH;
        const nextMap: Record<string, { x: number; y: number; width: number; height: number }> = {
          [st.objId]: { x: st.origX, y: st.origY, width: newW, height: newH },
        };
        for (const child of st.contained || []) {
          nextMap[child.id] = {
            x: Math.round(st.origX + (child.origX - st.origX) * sx),
            y: Math.round(st.origY + (child.origY - st.origY) * sy),
            width: Math.max(80, Math.round(child.origW * sx)),
            height: Math.max(48, Math.round(child.origH * sy)),
          };
        }
        st.lastResizeMap = nextMap;
        setResizeMap(nextMap);
      } else if (st.kind === 'draw' && drawingStrokeRef.current) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const vp = viewportRef.current;
        const x = (e.clientX - rect.left - vp.x) / vp.zoom;
        const y = (e.clientY - rect.top - vp.y) / vp.zoom;
        const nextStroke: LienzoObject = {
          ...drawingStrokeRef.current,
          points: [...(drawingStrokeRef.current.points || []), { x, y }],
        };
        drawingStrokeRef.current = nextStroke;
        setDrawingStroke(nextStroke);
      } else if (st.kind === 'space-move' && st.spaceId) {
        const dx = (e.clientX - st.startX) / viewportRef.current.zoom;
        const dy = (e.clientY - st.startY) / viewportRef.current.zoom;
        const nextRect = {
          id: st.spaceId,
          x: Math.round(st.origX + dx),
          y: Math.round(st.origY + dy),
          width: st.origW || 560,
          height: st.origH || 360,
        };
        st.lastSpaceRect = nextRect;
        setSpaceTransient(nextRect);
      } else if (st.kind === 'space-resize' && st.spaceId) {
        const dx = (e.clientX - st.startX) / viewportRef.current.zoom;
        const dy = (e.clientY - st.startY) / viewportRef.current.zoom;
        const nextRect = {
          id: st.spaceId,
          x: st.origX,
          y: st.origY,
          width: Math.max(180, Math.round((st.origW || 560) + dx)),
          height: Math.max(120, Math.round((st.origH || 360) + dy)),
        };
        st.lastSpaceRect = nextRect;
        setSpaceTransient(nextRect);
      }
    };

    const handlePointerUp = () => {
      const st = dragState.current;
      if (!st) return;
      dragState.current = null;
      setIsPanning(false);

      if (st.kind === 'pan') {
        onViewportCommit?.({ ...viewportRef.current });
      } else if (st.kind === 'obj' && st.objId) {
        const dx = st.lastDx || 0;
        const dy = st.lastDy || 0;
        setDragOffset(null);
        if (dx !== 0 || dy !== 0) {
          const ids = [st.objId, ...(st.contained || []).map((c) => c.id)];
          dispatchCommand({ type: 'moveObjects', ids, dx, dy });
        }
      } else if (st.kind === 'obj-resize' && st.objId) {
        const map = st.lastResizeMap;
        setResizeMap(null);
        if (map) {
          const commands: LienzoCommand[] = [];
          const mainNext = map[st.objId];
          if (mainNext && (mainNext.width !== st.origW || mainNext.height !== st.origH)) {
            commands.push({
              type: 'patchObject',
              id: st.objId,
              before: { width: st.origW, height: st.origH },
              after: { width: mainNext.width, height: mainNext.height },
            });
          }
          for (const child of st.contained || []) {
            const cn = map[child.id];
            if (cn) {
              commands.push({
                type: 'patchObject',
                id: child.id,
                before: { x: child.origX, y: child.origY, width: child.origW, height: child.origH },
                after: cn,
              });
            }
          }
          if (commands.length === 1) {
            dispatchCommand(commands[0]);
          } else if (commands.length > 1) {
            dispatchCommand({ type: 'batch', commands });
          }
        }
      } else if (st.kind === 'draw') {
        const stroke = drawingStrokeRef.current;
        setDrawingStroke(null);
        drawingStrokeRef.current = null;
        if (stroke && stroke.points && stroke.points.length >= 2) {
          dispatchCommand({ type: 'addObjects', objects: [stroke] });
        }
      } else if ((st.kind === 'space-move' || st.kind === 'space-resize') && st.spaceId) {
        const rect = st.lastSpaceRect;
        setSpaceTransient(null);
        if (rect) {
          const before: Partial<FocusSpace> = {
            x: st.origX,
            y: st.origY,
            width: st.origW,
            height: st.origH,
          };
          const after: Partial<FocusSpace> = {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
          if (
            before.x !== after.x ||
            before.y !== after.y ||
            before.width !== after.width ||
            before.height !== after.height
          ) {
            dispatchCommand({ type: 'patchSpace', id: st.spaceId, before, after });
          }
        }
      }
    };

    const setZoom = (nextZoom: number) => {
      const clamped = Math.min(2.5, Math.max(0.2, Number(nextZoom.toFixed(2))));
      commitViewport({ ...viewportRef.current, zoom: clamped });
    };

    // Native non-passive wheel zoom (commits viewport after settle, never on every tick)
    useEffect(() => {
      const el = canvasRef.current;
      if (!el) return;
      const onNativeWheel = (e: WheelEvent) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('.left-sidebar, .properties-panel, .side-drawer, .spaces-popover')) {
          return;
        }
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        const prev = viewportRef.current;
        const oldZoom = prev.zoom;
        const newZoom = Math.min(2.5, Math.max(0.2, Number((oldZoom * factor).toFixed(3))));
        if (newZoom === oldZoom) return;
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const worldX = (cursorX - prev.x) / oldZoom;
        const worldY = (cursorY - prev.y) / oldZoom;
        const nextVp: LienzoViewport = {
          x: Math.round(cursorX - worldX * newZoom),
          y: Math.round(cursorY - worldY * newZoom),
          zoom: newZoom,
        };
        viewportRef.current = nextVp;
        setViewport(nextVp);

        if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
        wheelCommitTimerRef.current = setTimeout(() => {
          onViewportCommit?.({ ...viewportRef.current });
        }, 250);
      };
      el.addEventListener('wheel', onNativeWheel, { passive: false });
      return () => el.removeEventListener('wheel', onNativeWheel);
    }, [onViewportCommit]);

    // Keyboard shortcuts with strict editing guards
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const active = document.activeElement as HTMLElement | null;
        const isEditingText =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.tagName === 'SELECT' ||
            active.isContentEditable);

        if (isEditingText) return;

        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          handleUndo();
          return;
        }

        if (
          ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
          ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
        ) {
          e.preventDefault();
          handleRedo();
          return;
        }

        if (e.key === 'Delete' && selectedId && !readOnly) {
          e.preventDefault();
          handleDeleteObject(selectedId);
        }
      };

      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleUndo, handleRedo, handleDeleteObject, selectedId, readOnly]);

    // Spaces helpers
    const spaces = lienzo.spaces || [];
    const spaceMode: FocusSpaceMode = lienzo.spaceMode || 'off';

    const addSpaceRegion = () => {
      if (readOnly) return;
      const idx = spaces.length + 1;
      const center = getViewportCenter();
      const newSpace: FocusSpace = {
        id: newId('spc'),
        name: `Space ${idx}`,
        x: Math.round(center.x - 280),
        y: Math.round(center.y - 180),
        width: 560,
        height: 360,
        color: '#7c3aed',
      };
      dispatchCommand({ type: 'addSpace', space: newSpace });
      setActiveSpaceId(newSpace.id);
    };

    const renameSpaceRegion = (id: string, name: string) => {
      const existing = spaces.find((s) => s.id === id);
      if (!existing || existing.name === name) return;
      dispatchCommand({
        type: 'patchSpace',
        id,
        before: { name: existing.name },
        after: { name },
      });
    };

    const deleteSpaceRegion = (id: string) => {
      const existing = spaces.find((s) => s.id === id);
      if (!existing) return;
      dispatchCommand({ type: 'removeSpace', space: existing });
      if (activeSpaceId === id) setActiveSpaceId(null);
    };

    const setBoardSpaceMode = (mode: FocusSpaceMode) => {
      if (mode === spaceMode) return;
      dispatchCommand({ type: 'setSpaceMode', before: spaceMode, after: mode });
      if (mode !== 'off' && !activeSpaceId && spaces.length > 0) {
        setActiveSpaceId(spaces[0].id);
      }
    };

    const focusOnSpace = (sp: FocusSpace) => {
      setActiveSpaceId(sp.id);
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const zoom = Math.min(
        1.2,
        Math.max(0.35, Math.min((rect.width - 180) / sp.width, (rect.height - 200) / sp.height))
      );
      const x = Math.round(rect.width / 2 - (sp.x + sp.width / 2) * zoom);
      const y = Math.round(rect.height / 2 - (sp.y + sp.height / 2) * zoom);
      commitViewport({ x, y, zoom: Number(zoom.toFixed(2)) });
    };

    // Export quick helpers (Lienzo JSON / CSV)
    const exportLienzoJson = () => {
      const payload = { title, hiloId, lienzo: lienzoRef.current };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lienzo'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Lienzo JSON exported');
    };

    const exportCsv = () => {
      const rows = [
        ['id', 'type', 'x', 'y', 'width', 'height', 'title_or_text'],
        ...lienzo.objects.map((o) => [
          o.id,
          o.type,
          String(o.x),
          String(o.y),
          String(o.width),
          String(o.height),
          JSON.stringify(o.title || o.text || ''),
        ]),
      ];
      const csv = rows.map((r) => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lienzo'}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };

    // Compose rendered objects with transient drag/resize/drawing state
    const renderedObjects = useMemo(() => {
      const mapped = lienzo.objects.map((o) => {
        if (dragOffset && dragOffset.ids.has(o.id)) {
          return { ...o, x: o.x + dragOffset.dx, y: o.y + dragOffset.dy };
        }
        if (resizeMap && resizeMap[o.id]) {
          return { ...o, ...resizeMap[o.id] };
        }
        return o;
      });
      return drawingStroke ? [...mapped, drawingStroke] : mapped;
    }, [lienzo.objects, dragOffset, resizeMap, drawingStroke]);

    const renderedSpaces = useMemo(() => {
      if (!spaceTransient) return spaces;
      return spaces.map((s) => (s.id === spaceTransient.id ? { ...s, ...spaceTransient } : s));
    }, [spaces, spaceTransient]);

    const selectedObj = lienzo.objects.find((o) => o.id === selectedId) || null;

    return (
      <FlushRegistryProvider value={flushRegistryValue}>
        <div className="trama-lienzo">
          <div
            ref={canvasRef}
            className="editor-viewport"
            onMouseDown={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onAuxClick={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              cursor: isPanning
                ? 'grabbing'
                : tool === 'pan'
                  ? 'grab'
                  : tool === 'draw'
                    ? 'crosshair'
                    : 'default',
            }}
          >
            {toast && <div className="toast-banner">{toast}</div>}

            {presentIdx !== null && (() => {
              const frames = lienzo.objects.filter((o) => o.type === 'frame');
              const cur = frames[presentIdx];
              return (
                <div
                  className="floating-panel"
                  style={{
                    insetBlockStart: 16,
                    insetInlineEnd: 16,
                    padding: '8px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    zIndex: 70,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    Slide {presentIdx + 1}/{frames.length}: {cur?.title || 'Frame'}
                  </span>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    disabled={presentIdx <= 0}
                    onClick={() => {
                      const next = presentIdx - 1;
                      setPresentIdx(next);
                      const f = frames[next];
                      if (f) {
                        focusOnSpace({
                          id: f.id,
                          name: f.title || '',
                          x: f.x,
                          y: f.y,
                          width: f.width,
                          height: f.height,
                        });
                      }
                    }}
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    disabled={presentIdx >= frames.length - 1}
                    onClick={() => {
                      const next = presentIdx + 1;
                      setPresentIdx(next);
                      const f = frames[next];
                      if (f) {
                        focusOnSpace({
                          id: f.id,
                          name: f.title || '',
                          x: f.x,
                          y: f.y,
                          width: f.width,
                          height: f.height,
                        });
                      }
                    }}
                  >
                    Next
                  </button>
                  <button type="button" className="icon-btn-sm danger" onClick={() => setPresentIdx(null)}>
                    Exit
                  </button>
                </div>
              );
            })()}

            {/* Infinite Canvas Layer */}
            <div
              className="editor-canvas-layer"
              style={{
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              <svg className="editor-svg-layer">
                <defs>
                  <marker
                    id={`lienzo-arrow-${hiloId}`}
                    markerWidth="8"
                    markerHeight="8"
                    refX="7"
                    refY="4"
                    orient="auto"
                  >
                    <path d="M0,0 L8,4 L0,8 Z" fill="#64748b" />
                  </marker>
                </defs>
                {lienzo.connectors.map((c) => {
                  const from = renderedObjects.find((o) => o.id === c.fromId);
                  const to = renderedObjects.find((o) => o.id === c.toId);
                  if (!from || !to) return null;
                  const x1 = from.x + from.width / 2;
                  const y1 = from.y + from.height / 2;
                  const x2 = to.x + to.width / 2;
                  const y2 = to.y + to.height / 2;
                  return (
                    <line
                      key={c.id}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#64748b"
                      strokeWidth={2}
                      markerEnd={`url(#lienzo-arrow-${hiloId})`}
                    />
                  );
                })}
              </svg>

              {renderedSpaces.map((sp) => (
                <div
                  key={sp.id}
                  className={`canvas-space ${spaceMode !== 'off' && activeSpaceId === sp.id ? 'confined' : ''}`}
                  style={{
                    left: sp.x,
                    top: sp.y,
                    width: sp.width,
                    height: sp.height,
                    borderColor: sp.color || '#7c3aed',
                  }}
                >
                  <div
                    className="canvas-space-badge"
                    style={{ backgroundColor: sp.color || '#7c3aed' }}
                    onPointerDown={(e) => {
                      if (e.button === 1) return;
                      e.stopPropagation();
                      if (readOnly) return;
                      setActiveSpaceId(sp.id);
                      dragState.current = {
                        kind: 'space-move',
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: sp.x,
                        origY: sp.y,
                        origW: sp.width,
                        origH: sp.height,
                        spaceId: sp.id,
                      };
                    }}
                  >
                    <Grip size={11} />
                    <span>{sp.name}</span>
                  </div>
                  {!readOnly && (
                    <div
                      className="canvas-space-resize"
                      title="Resize space"
                      onPointerDown={(e) => {
                        if (e.button === 1) return;
                        e.stopPropagation();
                        setActiveSpaceId(sp.id);
                        dragState.current = {
                          kind: 'space-resize',
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: sp.x,
                          origY: sp.y,
                          origW: sp.width,
                          origH: sp.height,
                          spaceId: sp.id,
                        };
                      }}
                    />
                  )}
                </div>
              ))}

              {[...renderedObjects]
                .sort((a, b) => Number(isContainerType(b.type)) - Number(isContainerType(a.type)))
                .map((obj) => (
                  <CanvasObjectView
                    key={obj.id}
                    obj={obj}
                    selected={selectedId === obj.id}
                    readOnly={readOnly}
                    onPointerDown={handleObjectPointerDown}
                    onResizeStart={handleObjectResizeStart}
                    onUpdate={handleUpdateObject}
                    renderLiveBlock={renderLiveBlock}
                  />
                ))}
            </div>

            {/* Optional Top Center Pill */}
            {topCenterSlot ? (
              <div className="floating-panel top-center-pill" onPointerDown={(e) => e.stopPropagation()}>
                {topCenterSlot}
              </div>
            ) : (
              onTitleChange && (
                <div className="floating-panel top-center-pill" onPointerDown={(e) => e.stopPropagation()}>
                  <input
                    type="text"
                    className="board-title-input"
                    aria-label="Board title"
                    value={title}
                    readOnly={readOnly}
                    onChange={(e) => onTitleChange(e.target.value)}
                  />
                </div>
              )
            )}

            {/* Left Sidebar (hidden in Focus mode) */}
            {!focusMode && (
              <aside className="floating-panel left-sidebar" onPointerDown={(e) => e.stopPropagation()}>
                <div className="left-sidebar-head">
                  {onNavigateBack ? (
                    <button type="button" className="back-dash-link" onClick={onNavigateBack}>
                      <ArrowLeft size={14} />
                      <span>{backLabel}</span>
                    </button>
                  ) : (
                    <span className="back-dash-link">{backLabel}</span>
                  )}
                  <button
                    type="button"
                    className={`icon-square-btn ${readOnly ? 'active' : ''}`}
                    title={readOnly ? 'Switch to edit mode' : 'View-only mode'}
                    aria-label="Toggle view-only mode"
                    onClick={() => setReadOnly((v) => !v)}
                  >
                    <Eye size={14} />
                  </button>
                </div>

                <div className="mode-tabs">
                  <button
                    type="button"
                    className={`mode-tab ${sidebarTab === 'basic' ? 'active' : ''}`}
                    onClick={() => setSidebarTab('basic')}
                  >
                    Basic
                  </button>
                  <button
                    type="button"
                    className={`mode-tab ${sidebarTab === 'advanced' ? 'active' : ''}`}
                    onClick={() => setSidebarTab('advanced')}
                  >
                    Advanced
                  </button>
                </div>

                <div className="tool-grid-2">
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'select' ? 'active' : ''}`}
                    onClick={() => setTool('select')}
                  >
                    <MousePointer size={13} />
                    <span>Select</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'pan' ? 'active' : ''}`}
                    onClick={() => setTool('pan')}
                  >
                    <Hand size={13} />
                    <span>Pan</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'draw' ? 'active' : ''}`}
                    onClick={() => setTool('draw')}
                  >
                    <Pencil size={13} />
                    <span>Draw</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${tool === 'erase' ? 'active' : ''}`}
                    onClick={() => setTool('erase')}
                  >
                    <Eraser size={13} />
                    <span>Erase</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn full ${tool === 'connect' ? 'active' : ''}`}
                    onClick={() => {
                      setTool('connect');
                      setConnectFromId(null);
                    }}
                  >
                    <GitBranch size={13} />
                    <span>Connect</span>
                  </button>
                  <button type="button" className="tool-btn" onClick={handleUndo} disabled={undoStack.length === 0}>
                    <Undo2 size={13} />
                    <span>Undo</span>
                  </button>
                  <button type="button" className="tool-btn" onClick={handleRedo} disabled={redoStack.length === 0}>
                    <Redo2 size={13} />
                    <span>Redo</span>
                  </button>
                </div>

                {/* Insert Section */}
                <div className="sidebar-accordion">
                  <button type="button" className="accordion-trigger" onClick={() => toggleSection('insert')}>
                    <span>Insert</span>
                    {openSections.insert ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {openSections.insert && (
                    <div className="tool-grid-2">
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('sticky')}>
                        <StickyNote size={13} />
                        <span>Sticky</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('text')}>
                        <Type size={13} />
                        <span>Text</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('richtext')}>
                        <Type size={13} />
                        <span>Rich text</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('markdown')}>
                        <FileText size={13} />
                        <span>Markdown</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('shape')}>
                        <Square size={13} />
                        <span>Shape</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('table')}>
                        <Table size={13} />
                        <span>Table</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('image')}>
                        <ImageIcon size={13} />
                        <span>Image</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('code-snippet')}>
                        <FileCode size={13} />
                        <span>Code snippet</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Frames & containers */}
                <div className="sidebar-accordion">
                  <button type="button" className="accordion-trigger" onClick={() => toggleSection('frames')}>
                    <span>Frames &amp; containers</span>
                    {openSections.frames ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {openSections.frames && (
                    <div className="tool-grid-2">
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('frame')}>
                        <Frame size={13} />
                        <span>Frame</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill" onClick={() => addObject('swimlanes')}>
                        <Rows3 size={13} />
                        <span>Swimlanes</span>
                      </button>
                      <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('matrix')}>
                        <Grid2x2 size={13} />
                        <span>Matrix 2×2</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Advanced-only sections */}
                {sidebarTab === 'advanced' && (
                  <>
                    {/* Diagrams */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('diagrams')}>
                        <span>Diagrams</span>
                        {openSections.diagrams ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.diagrams && (
                        <div className="tool-grid-2">
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('smartart')}>
                            <Layers size={13} />
                            <span>SmartArt</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('flowchart')}>
                            <Workflow size={13} />
                            <span>Flowchart</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('process', { title: 'Process' })}
                          >
                            <Workflow size={13} />
                            <span>Process chart</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('hierarchy', { title: 'Mind map', diagramKind: 'mindmap' })}
                          >
                            <Network size={13} />
                            <span>Mind map</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('hierarchy', { title: 'Org chart', diagramKind: 'org' })}
                          >
                            <Network size={13} />
                            <span>Org chart</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('fishbone')}>
                            <GitBranch size={13} />
                            <span>Fishbone</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('erd')}>
                            <Database size={13} />
                            <span>Entity ERD</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('sequence')}>
                            <Code2 size={13} />
                            <span>Sequence</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('venn')}>
                            <Layers size={13} />
                            <span>Venn</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill" onClick={() => addObject('timeline')}>
                            <GanttChart size={13} />
                            <span>Timeline</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Charts */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('charts')}>
                        <span>Charts</span>
                        {openSections.charts ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.charts && (
                        <div className="tool-grid-2">
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Bar chart', chartKind: 'bar' })}
                          >
                            <BarChart3 size={13} />
                            <span>Bar</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Stacked bar', chartKind: 'stacked' })}
                          >
                            <BarChart3 size={13} />
                            <span>Stacked</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Line chart', chartKind: 'line' })}
                          >
                            <BarChart3 size={13} />
                            <span>Line</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Area chart', chartKind: 'area' })}
                          >
                            <BarChart3 size={13} />
                            <span>Area</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Pie chart', chartKind: 'pie' })}
                          >
                            <BarChart3 size={13} />
                            <span>Pie</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Donut chart', chartKind: 'donut' })}
                          >
                            <BarChart3 size={13} />
                            <span>Donut</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Scatter plot', chartKind: 'scatter' })}
                          >
                            <BarChart3 size={13} />
                            <span>Scatter</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Radar chart', chartKind: 'radar' })}
                          >
                            <BarChart3 size={13} />
                            <span>Radar</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Funnel chart', chartKind: 'funnel' })}
                          >
                            <BarChart3 size={13} />
                            <span>Funnel</span>
                          </button>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            onClick={() => addObject('chart', { title: 'Gauge KPI', chartKind: 'gauge' })}
                          >
                            <BarChart3 size={13} />
                            <span>Gauge</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Planning & Data */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('planning')}>
                        <span>Planning &amp; data</span>
                        {openSections.planning ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.planning && (
                        <div className="tool-grid-2">
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('spreadsheet')}>
                            <Table size={13} />
                            <span>Spreadsheet</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('calendar')}>
                            <Calendar size={13} />
                            <span>Calendar</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('gantt')}>
                            <GanttChart size={13} />
                            <span>+ Gantt</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('kanban')}>
                            <Kanban size={13} />
                            <span>+ Kanban</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('hub')}>
                            <LayoutGrid size={13} />
                            <span>Hub</span>
                          </button>
                          <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('equation')}>
                            <Sigma size={13} />
                            <span>Equation</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Embeds */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('embeds')}>
                        <span>Embeds</span>
                        {openSections.embeds ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.embeds && (
                        <>
                          <div className="sub-label">Insert</div>
                          <div className="tool-grid-2">
                            <button type="button" className="tool-btn primary-fill" onClick={() => addObject('video')}>
                              <Video size={13} />
                              <span>Video</span>
                            </button>
                            <button type="button" className="tool-btn primary-fill" onClick={() => addObject('webpage')}>
                              <Globe size={13} />
                              <span>Web page</span>
                            </button>
                            <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('html')}>
                              <Code2 size={13} />
                              <span>&lt;/&gt; HTML</span>
                            </button>
                          </div>
                          <div className="sub-label">Documents</div>
                          <div className="tool-grid-2">
                            <button type="button" className="tool-btn primary-fill full" onClick={() => addObject('pdf')}>
                              <FileText size={13} />
                              <span>PDF</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Present */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('present')}>
                        <span>Present</span>
                        {openSections.present ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.present && (
                        <div className="tool-grid-2">
                          <button
                            type="button"
                            className="tool-btn primary-fill full"
                            onClick={() => {
                              const frames = lienzo.objects.filter((o) => o.type === 'frame');
                              if (frames.length === 0) {
                                showToast('Add a Frame first to present slides');
                                return;
                              }
                              setPresentIdx(0);
                              const f = frames[0];
                              focusOnSpace({
                                id: f.id,
                                name: f.title || 'Slide 1',
                                x: f.x,
                                y: f.y,
                                width: f.width,
                                height: f.height,
                              });
                            }}
                          >
                            <Play size={13} />
                            <span>Start presentation</span>
                          </button>
                          <button type="button" className="tool-btn full" onClick={() => addObject('frame')}>
                            <Plus size={13} />
                            <span>Add slide frame</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Templates stub (Etapa 2a -> wired to 102 Plantillas in Etapa 3c) */}
                    <div className="sidebar-accordion">
                      <button type="button" className="accordion-trigger" onClick={() => toggleSection('templates')}>
                        <span>Templates &amp; frameworks</span>
                        {openSections.templates ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {openSections.templates && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <button
                            type="button"
                            className="tool-btn primary-fill"
                            style={{ fontSize: 11 }}
                            onClick={() => {
                              if (onOpenTemplatesModal) {
                                onOpenTemplatesModal();
                              } else {
                                setTemplatesStubOpen(true);
                              }
                            }}
                          >
                            Insert template →
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Export */}
                <div className="sidebar-accordion">
                  <button type="button" className="accordion-trigger" onClick={() => toggleSection('io')}>
                    <span>Export</span>
                    {openSections.io ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {openSections.io && (
                    <div className="tool-grid-2">
                      <button type="button" className="tool-btn" onClick={exportLienzoJson}>
                        <Download size={12} />
                        <span>JSON</span>
                      </button>
                      <button type="button" className="tool-btn" onClick={exportCsv}>
                        <Download size={12} />
                        <span>CSV</span>
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            )}

            {/* Bottom Left: Overview Minimap & Zoom Bar */}
            <div className="bottom-left-stack" onPointerDown={(e) => e.stopPropagation()}>
              {!focusMode && (
                <div className="floating-panel overview-card">
                  <div className="overview-head">
                    <span>Overview</span>
                    <button
                      type="button"
                      style={{ background: 'transparent', border: 'none', padding: 0 }}
                      onClick={() => setShowOverview((v) => !v)}
                      aria-label="Toggle overview"
                    >
                      {showOverview ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                  </div>
                  {showOverview && (
                    <div className="overview-box">
                      {renderedObjects.map((o) => (
                        <div
                          key={o.id}
                          style={{
                            position: 'absolute',
                            left: Math.max(2, Math.min(180, o.x * 0.12 + 20)),
                            top: Math.max(2, Math.min(76, o.y * 0.1 + 10)),
                            width: Math.max(6, o.width * 0.12),
                            height: Math.max(4, o.height * 0.1),
                            background: o.color || '#3b82f6',
                            opacity: 0.75,
                            borderRadius: 1,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="floating-panel zoom-bar">
                <button
                  type="button"
                  className="icon-square-btn"
                  aria-label="Zoom out"
                  onClick={() => setZoom(viewport.zoom - 0.1)}
                >
                  <Minus size={13} />
                </button>
                <span className="zoom-pct">{Math.round(viewport.zoom * 100)}%</span>
                <button
                  type="button"
                  className="icon-square-btn"
                  aria-label="Zoom in"
                  onClick={() => setZoom(viewport.zoom + 0.1)}
                >
                  <Plus size={13} />
                </button>
                <button
                  type="button"
                  className="icon-square-btn"
                  title="Fit to screen"
                  aria-label="Fit to screen"
                  onClick={() => commitViewport({ x: 80, y: 80, zoom: 0.75 })}
                >
                  <Maximize2 size={13} />
                </button>
                <button
                  type="button"
                  className="icon-square-btn"
                  title="Reset zoom 100%"
                  aria-label="Reset zoom"
                  onClick={() => commitViewport({ x: 60, y: 60, zoom: 1 })}
                >
                  <Crosshair size={13} />
                </button>
              </div>
            </div>

            {/* Spaces Popover */}
            {spacesOpen && (
              <div className="floating-panel spaces-popover" onPointerDown={(e) => e.stopPropagation()}>
                <div className="spaces-popover-head">
                  <span>Spaces ({spaces.length})</span>
                  <button
                    type="button"
                    className="spaces-close-btn"
                    aria-label="Close Spaces"
                    onClick={() => setSpacesOpen(false)}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="spaces-mode-tabs" role="tablist" aria-label="Space mode">
                  {(['off', 'guided', 'assigned'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={spaceMode === m}
                      className={`spaces-mode-tab ${spaceMode === m ? 'active' : ''}`}
                      onClick={() => setBoardSpaceMode(m)}
                    >
                      {m === 'off' ? 'Off' : m === 'guided' ? 'Guided' : 'Assigned'}
                    </button>
                  ))}
                </div>

                <p className="spaces-caption">
                  {spaceMode === 'off'
                    ? 'Regions are just outlines — nobody is confined.'
                    : spaceMode === 'guided'
                      ? 'Guided mode — spotlights the active space region.'
                      : 'Assigned mode — jump to and isolate any space region.'}
                </p>

                <button type="button" className="spaces-add-btn" onClick={addSpaceRegion}>
                  <Plus size={13} />
                  <span>Add region</span>
                </button>

                {spaces.length > 0 && (
                  <div className="spaces-list">
                    {spaces.map((sp) => (
                      <div
                        key={sp.id}
                        className={`space-row ${activeSpaceId === sp.id ? 'active' : ''}`}
                      >
                        <input
                          type="text"
                          className="space-name-input"
                          value={sp.name}
                          aria-label="Space name"
                          onFocus={() => setActiveSpaceId(sp.id)}
                          onChange={(e) => renameSpaceRegion(sp.id, e.target.value)}
                        />
                        <button
                          type="button"
                          className="space-row-btn"
                          title="Focus on space"
                          aria-label={`Focus on ${sp.name}`}
                          onClick={() => focusOnSpace(sp)}
                        >
                          <Crosshair size={12} />
                        </button>
                        <button
                          type="button"
                          className="space-row-btn danger"
                          title="Delete space"
                          aria-label={`Delete ${sp.name}`}
                          onClick={() => deleteSpaceRegion(sp.id)}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Bottom Center Floating Bar */}
            <div className="floating-panel bottom-center-bar" onPointerDown={(e) => e.stopPropagation()}>
              <span className="bottom-bar-item" style={{ cursor: 'default' }}>
                <Users size={14} />
                <span>1</span>
              </span>
              <span className="bottom-bar-sep" />
              <button
                type="button"
                className={`bottom-bar-item ${focusMode ? 'active' : ''}`}
                onClick={() => setFocusMode((v) => !v)}
              >
                <Crosshair size={14} />
                <span>Focus</span>
              </button>
              <button
                type="button"
                className={`bottom-bar-item ${activeDrawer === 'comments' ? 'active' : ''}`}
                onClick={() => setActiveDrawer((d) => (d === 'comments' ? null : 'comments'))}
              >
                <MessageSquare size={14} />
                <span>Comments</span>
              </button>
              <button
                type="button"
                className={`bottom-bar-item ${spacesOpen ? 'active' : ''}`}
                onClick={() => setSpacesOpen((v) => !v)}
              >
                <BoxSelect size={14} />
                <span>Spaces</span>
              </button>
            </div>

            {/* Right-Side Object Properties Inspector */}
            {selectedObj && !focusMode && !activeDrawer && (
              <PropertiesPanel
                obj={selectedObj}
                sameTypeCount={lienzo.objects.filter((o) => o.type === selectedObj.type).length}
                readOnly={readOnly}
                onUpdate={handleUpdateObject}
                onDelete={handleDeleteObject}
                onDuplicate={handleDuplicateObject}
                onLayer={handleLayerObject}
                onAddStickyInside={handleAddStickyInside}
                onArrangeInside={handleArrangeInside}
                onOpenComments={() => setActiveDrawer('comments')}
                onClose={() => setSelectedId(null)}
              />
            )}

            {/* Right Panel */}
            {!focusMode && (
              <aside className="floating-panel right-panel" onPointerDown={(e) => e.stopPropagation()}>
                <div className="right-panel-head">
                  <span>Local board</span>
                  <span className="right-panel-status">{lienzo.objects.length} objs</span>
                </div>

                <button type="button" className="tool-btn primary-fill" onClick={exportLienzoJson}>
                  <Share2 size={13} />
                  <span>Export JSON</span>
                </button>

                <div className="tool-grid-2">
                  <button
                    type="button"
                    className={`tool-btn ${activeDrawer === 'comments' ? 'active' : ''}`}
                    onClick={() => setActiveDrawer((d) => (d === 'comments' ? null : 'comments'))}
                  >
                    <MessageSquare size={13} />
                    <span>Comments</span>
                  </button>
                  <button
                    type="button"
                    className={`tool-btn ${activeDrawer === 'history' ? 'active' : ''}`}
                    onClick={() => setActiveDrawer((d) => (d === 'history' ? null : 'history'))}
                  >
                    <History size={13} />
                    <span>History</span>
                  </button>
                </div>
              </aside>
            )}

            {/* Comments / History Drawer */}
            {activeDrawer && (
              <div className="floating-panel side-drawer" onPointerDown={(e) => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontWeight: 600 }}>
                  <span>{activeDrawer === 'comments' ? 'Comments' : 'Undo History (H1)'}</span>
                  <button type="button" className="icon-btn-sm" onClick={() => setActiveDrawer(null)}>
                    Close
                  </button>
                </div>

                {activeDrawer === 'comments' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="board-title-input"
                        placeholder="Add a note..."
                        value={commentInput}
                        readOnly={readOnly}
                        onChange={(e) => setCommentInput(e.target.value)}
                      />
                      <button
                        type="button"
                        className="pill-btn-primary"
                        disabled={readOnly}
                        onClick={() => {
                          if (!commentInput.trim()) return;
                          dispatchCommand({
                            type: 'addComment',
                            comment: {
                              id: newId('cmt'),
                              x: 0,
                              y: 0,
                              text: commentInput.trim(),
                              createdAt: Date.now(),
                            },
                          });
                          setCommentInput('');
                        }}
                      >
                        Add
                      </button>
                    </div>
                    {lienzo.comments.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No comments yet.</div>
                    ) : (
                      lienzo.comments.map((c) => (
                        <div
                          key={c.id}
                          style={{
                            padding: 8,
                            background: 'var(--bg-surface-2)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 4,
                            fontSize: 12,
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 6,
                          }}
                        >
                          <span>{c.text}</span>
                          {!readOnly && (
                            <button
                              type="button"
                              className="icon-btn-sm danger"
                              style={{ padding: '0 4px' }}
                              onClick={() => dispatchCommand({ type: 'removeComment', comment: c })}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {undoStack.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        No free-layer edits recorded in this session yet.
                      </div>
                    ) : (
                      <>
                        <button type="button" className="tool-btn primary-fill" onClick={handleUndo}>
                          <Undo2 size={12} />
                          <span>Undo last ({undoStack.length})</span>
                        </button>
                        {[...undoStack].reverse().map((cmd, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: '6px 8px',
                              background: 'var(--bg-surface-2)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: 4,
                              fontSize: 11,
                              display: 'flex',
                              justifyContent: 'space-between',
                            }}
                          >
                            <span>#{undoStack.length - idx}</span>
                            <span>{describeCommand(cmd)}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Explicit Templates Stub Modal (Etapa 2a) */}
            {templatesStubOpen && (
              <div
                className="floating-panel"
                style={{
                  insetBlockStart: '50%',
                  insetInlineStart: '50%',
                  transform: 'translate(-50%, -50%)',
                  inlineSize: 340,
                  padding: 16,
                  zIndex: 90,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600 }}>
                  <span>Templates Catalog (Stub — Etapa 2a)</span>
                  <button
                    type="button"
                    className="spaces-close-btn"
                    onClick={() => setTemplatesStubOpen(false)}
                    aria-label="Close templates stub"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="lienzo-stub-banner">
                  The 102 standard-M TRAMA templates gallery will be connected in Etapa 3c.
                </div>
                <button
                  type="button"
                  className="pill-btn-primary"
                  onClick={() => setTemplatesStubOpen(false)}
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      </FlushRegistryProvider>
    );
  }
);

export default LienzoWorkspace;

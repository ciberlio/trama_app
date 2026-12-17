import type {
  ChartNudoConfig,
  NudoAlertsConfig,
  NudoConfig,
  NudoRollupConfig,
  NudoTableConfig,
} from './nudos';

export type LienzoObjectType =
  | 'sticky'
  | 'text'
  | 'richtext'
  | 'markdown'
  | 'table'
  | 'code-snippet'
  | 'shape'
  | 'frame'
  | 'swimlanes'
  | 'matrix'
  | 'smartart'
  | 'hierarchy'
  | 'fishbone'
  | 'erd'
  | 'flowchart'
  | 'process'
  | 'sequence'
  | 'venn'
  | 'timeline'
  | 'chart'
  | 'image'
  | 'spreadsheet'
  | 'calendar'
  | 'gantt'
  | 'kanban'
  | 'hub'
  | 'equation'
  | 'video'
  | 'webpage'
  | 'html'
  | 'pdf'
  | 'drawing'
  | 'hilo-view'
  | 'hilo-card'
  | 'hilo-ref'
  | 'nudo-table'
  | 'nudo-rollup'
  | 'nudo-alerts';

export type HiloViewKind =
  | 'table'
  | 'kanban'
  | 'gantt'
  | 'doc'
  | 'calendar'
  | 'gallery'
  | 'deck'
  | 'mindmap';
export type DeckLivePanelKind = Exclude<HiloViewKind, 'deck'>;
export type HiloKanbanGroupBy = 'status' | 'label';
export type ChartBindingMode = 'manual' | 'by-status' | 'by-priority' | 'by-label';

export interface ChartBinding {
  mode: ChartBindingMode;
  sourceHiloId?: string;
  originBlockId?: string;
  filterLabels?: string[];
}

/** Conservado intacto para EntramadoConnection y PatternEntramadoConnectionDef (C2). */
export type ConnectorKind = 'arrow' | 'branch';
/** Exclusivo de conectores dentro del Lienzo (C2). */
export type LienzoConnectorKind = ConnectorKind | 'nudo';
export type ConnectorAnchor = 'center' | 'edge';
export type ConnectorCurve = 'straight' | 'curved' | 'elbow';
export type ConnectorStrokeStyle = 'solid' | 'dashed' | 'dotted';
export type ConnectorEndCap = 'none' | 'arrow' | 'circle' | 'tbar' | 'diamond';

export interface ConnectorStyle {
  label?: string;
  /** Posición paramétrica de la pastilla de etiqueta sobre la curva (0.15..0.85, default 0.5). */
  labelT?: number;
  kind?: ConnectorKind;
  anchor?: ConnectorAnchor;
  curve?: ConnectorCurve;
  strokeStyle?: ConnectorStrokeStyle;
  strokeWidth?: number;
  endCap?: ConnectorEndCap;
  color?: string;
}

/**
 * Tipo de lectura compartido para renderizadores y geometría (R2-A1).
 * Acepta tanto `EntramadoConnection` como `LienzoConnector` sin contaminar `ConnectorStyle`.
 */
export type AnyConnectorStyle = Omit<ConnectorStyle, 'kind'> & {
  kind?: LienzoConnectorKind;
};

export interface LienzoConnector extends AnyConnectorStyle {
  id: string;
  fromId: string;
  toId: string;
  /** Configuración reactiva cuando `kind === 'nudo'`. */
  nudo?: NudoConfig;
}

export interface CommentReply {
  id: string;
  text: string;
  createdAt: number;
}

export type CommentAnchorKind = 'object' | 'card' | 'hilo' | 'portal' | 'folder';

export interface CommentAnchorTarget {
  kind: CommentAnchorKind;
  targetId: string;
  offsetX?: number;
  offsetY?: number;
}

export interface WorkspaceComment {
  id: string;
  x: number;
  y: number;
  text: string;
  createdAt: number;
  updatedAt?: number;
  resolved?: boolean;
  replies?: CommentReply[];
  anchor?: CommentAnchorTarget;
  /** Opcional (Ola 4): ámbito de Proyecto para pines libres en el Entramado. */
  projectId?: string | null;
}

export type LienzoComment = WorkspaceComment;

export interface KanbanColumn {
  id: string;
  title: string;
  cards: { id: string; text: string; tag?: string }[];
}

export interface GanttTask {
  id: string;
  name: string;
  start: number;
  duration: number;
  color?: string;
  progress?: number;
}

export type ProcessShape = 'start' | 'process' | 'decision' | 'io' | 'end';

export interface ProcessNode {
  id: string;
  label: string;
  shape: ProcessShape;
  x: number;
  y: number;
}

export interface ProcessEdge {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
}

export interface HubRecord {
  id: string;
  name: string;
  status: string;
  owner: string;
  priority: string;
}

export interface CalendarEventItem {
  id: string;
  date: string;
  title: string;
  color?: string;
}

export type ChartKind =
  | 'bar'
  | 'stacked'
  | 'line'
  | 'area'
  | 'pie'
  | 'donut'
  | 'scatter'
  | 'radar'
  | 'funnel'
  | 'gauge';

export interface ChartDatum {
  label: string;
  value: number;
  value2?: number;
}

export type FlowchartArrowDir = 'right' | 'left' | 'both';
export type SwimlaneOrientation = 'horizontal' | 'vertical';

export interface LienzoObject {
  id: string;
  type: LienzoObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  title?: string;
  text?: string;
  color?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
  fontSize?: number;
  textAlign?: 'left' | 'center' | 'right';
  fontWeight?: 'normal' | 'bold';
  opacity?: number;
  rotation?: number;
  locked?: boolean;
  shapeKind?: 'rect' | 'rounded' | 'diamond' | 'ellipse';
  rows?: string[][];
  swimlaneOrientation?: SwimlaneOrientation;
  swimlaneHeaderSize?: number;
  matrixSize?: 2 | 3;
  flowchartArrowDirs?: FlowchartArrowDir[];
  kanbanColumns?: KanbanColumn[];
  ganttTasks?: GanttTask[];
  hubRecords?: HubRecord[];
  url?: string;
  language?: string;
  diagramKind?: string;
  chartKind?: ChartKind;
  chartData?: ChartDatum[];
  chartSeriesLabels?: [string, string];
  chartBinding?: ChartBinding;
  processNodes?: ProcessNode[];
  processEdges?: ProcessEdge[];
  calendarEvents?: CalendarEventItem[];
  hubView?: 'table' | 'board' | 'timeline' | 'dashboard';
  equationMode?: 'calc' | 'graph';
  points?: { x: number; y: number }[];
  // TRAMA live block properties
  viewKind?: HiloViewKind;
  deckSubViews?: DeckLivePanelKind[];
  sourceHiloId?: string;
  originBlockId?: string;
  filterLabels?: string[];
  visibleColumns?: string[];
  groupBy?: HiloKanbanGroupBy;
  columnOrder?: string[];
  targetCardId?: string;
  targetHiloId?: string;
  // TRAMA Nudos receptor configurations
  nudoTableConfig?: NudoTableConfig;
  nudoRollupConfig?: NudoRollupConfig;
  nudoAlertsConfig?: NudoAlertsConfig;
  chartNudoConfig?: ChartNudoConfig;
  // Bloque I — Tarjeta web expandible (webpage)
  webBookmarkOnly?: boolean;
  webDriveFolderView?: 'grid' | 'list';
  // Bloque II — Mapa Avanzado (frame + hilo-card vinculadas)
  advancedMapFrame?: boolean;
  advancedMapFrameId?: string;
  advancedMapFilterStatuses?: ('Backlog' | 'In Progress' | 'Done')[];
  updatedAt?: number;
}

export type FocusSpaceMode = 'off' | 'guided' | 'assigned';

export interface FocusSpace {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
}

export interface LienzoViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface HiloLienzoState {
  objects: LienzoObject[];
  connectors: LienzoConnector[];
  comments: LienzoComment[];
  spaces: FocusSpace[];
  spaceMode: FocusSpaceMode;
  viewport: LienzoViewport;
}

export function createEmptyLienzoState(): HiloLienzoState {
  return {
    objects: [],
    connectors: [],
    comments: [],
    spaces: [],
    spaceMode: 'off',
    viewport: { x: 0, y: 0, zoom: 1 },
  };
}

export type LienzoCommand =
  | { type: 'addObjects'; objects: LienzoObject[] }
  | { type: 'removeObjects'; objects: LienzoObject[] }
  | { type: 'moveObjects'; ids: string[]; dx: number; dy: number }
  | { type: 'patchObject'; id: string; before: Partial<LienzoObject>; after: Partial<LienzoObject> }
  | { type: 'reorderObject'; id: string; fromIndex: number; toIndex: number }
  | { type: 'addConnector'; connector: LienzoConnector }
  | { type: 'removeConnector'; connector: LienzoConnector }
  | {
      type: 'patchConnector';
      id: string;
      before: Partial<LienzoConnector>;
      after: Partial<LienzoConnector>;
    }
  | { type: 'addComment'; comment: LienzoComment }
  | { type: 'removeComment'; comment: LienzoComment }
  | { type: 'patchComment'; id: string; before: Partial<LienzoComment>; after: Partial<LienzoComment> }
  | { type: 'addSpace'; space: FocusSpace }
  | { type: 'removeSpace'; space: FocusSpace }
  | { type: 'patchSpace'; id: string; before: Partial<FocusSpace>; after: Partial<FocusSpace> }
  | { type: 'setSpaceMode'; before: FocusSpaceMode; after: FocusSpaceMode }
  | { type: 'batch'; commands: LienzoCommand[]; label?: string };

export interface EntramadoPosition {
  x: number;
  y: number;
}

export interface EntramadoConnection extends ConnectorStyle {
  id: string;
  fromHiloId: string;
  toHiloId: string;
}

export type EntramadoPortalMode =
  | 'lienzo'
  | 'mindmap'
  | 'doc'
  | 'table'
  | 'kanban'
  | 'gantt'
  | 'calendar'
  | 'gallery'
  | 'deck';

export interface EntramadoPortal {
  id: string;
  hiloId: string;
  mode: EntramadoPortalMode;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EntramadoFolderRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EntramadoState {
  positions: Record<string, EntramadoPosition>;
  connections: EntramadoConnection[];
  portals?: EntramadoPortal[];
  folderFrames?: Record<string, EntramadoFolderRect>;
  comments?: WorkspaceComment[];
  viewport: LienzoViewport;
  /** Viewports guardados por Proyecto (clave = projectId o '__unassigned__'). */
  projectViewports?: Record<string, LienzoViewport>;
}

export function createEmptyEntramadoState(): EntramadoState {
  return {
    positions: {},
    connections: [],
    portals: [],
    folderFrames: {},
    comments: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
}

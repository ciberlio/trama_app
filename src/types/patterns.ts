import type {
  CardLabelDef,
  HiloViewMode,
  ViewLens,
  WeaveCardNode,
  WeaveEdge,
  WeaveFolder,
  WeaveProject,
  WeaveSpace,
  WeaveStroke,
} from '../data/store';
import type { HybridTemplatePayload, TemplatePopulateMode } from '../data/templates/types';
import type {
  ConnectorStyle,
  EntramadoConnection,
  EntramadoFolderRect,
  EntramadoPortal,
  EntramadoPortalMode,
  EntramadoPosition,
  HiloLienzoState,
} from './lienzo';

export type PatternCategoryId =
  | 'obra-arquitectura'
  | 'estudio-operaciones'
  | 'proyectos-producto';

export type CustomPatternCaptureMode = 'with-data' | 'structure-only';

export interface PatternHiloSlotRef {
  slotKey: string;
  title: string;
  description: string;
  /** Si está definido, reutiliza la Plantilla Principal Híbrida (#1..#21). */
  templateId?: string;
  defaultMode?: HiloViewMode;
  defaultView?: ViewLens;
  /** Marca este Hilo como Panel Ejecutivo / puerta de entrada destacada del Patrón. */
  isExecutivePanel?: boolean;
  /** Constructor para Hilos dedicados (ej. Panel Ejecutivo con bloques/gráficos cruzados). */
  buildCustomHilo?: (
    mode: TemplatePopulateMode,
    slotIdMap: Record<string, string>,
    slotLabelsByKey: Record<string, CardLabelDef[]>,
    now?: number,
    slotNodesByKey?: Record<string, WeaveCardNode[]>
  ) => HybridTemplatePayload;
}

export interface PatternEntramadoNodeLayout {
  slotKey: string;
  /** Coordenadas relativas al origen (0, 0) del Patrón. */
  x: number;
  y: number;
}

export interface PatternEntramadoConnectionDef extends ConnectorStyle {
  /** Puede ser un `slotKey` de Hilo o un `portalKey` de Portal. */
  fromSlot: string;
  toSlot: string;
}

export interface PatternEntramadoPortalDef {
  portalKey: string;
  hiloSlotKey: string;
  mode: EntramadoPortalMode;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BuiltinPatternDefinition {
  id: string;
  title: string;
  description: string;
  category: PatternCategoryId;
  folderDefaultName: string;
  folderColor: string;
  hilos: PatternHiloSlotRef[];
  layout: PatternEntramadoNodeLayout[];
  connections: PatternEntramadoConnectionDef[];
  portals: PatternEntramadoPortalDef[];
  highlights: string[];
}

export interface CustomPatternHiloSnapshot {
  slotKey: string;
  title: string;
  description: string;
  lastView: ViewLens;
  lastMode: HiloViewMode;
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  strokes: WeaveStroke[];
  cardLabels?: CardLabelDef[];
  lienzo: HiloLienzoState;
  isExecutivePanel?: boolean;
}

export interface CustomPatternFolderFrame {
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

export interface CustomPatternDefinition {
  id: string;
  title: string;
  description: string;
  folderDefaultName: string;
  folderColor: string;
  createdAt: number;
  updatedAt: number;
  captureMode: CustomPatternCaptureMode;
  hilos: CustomPatternHiloSnapshot[];
  layout: PatternEntramadoNodeLayout[];
  connections: PatternEntramadoConnectionDef[];
  portals: PatternEntramadoPortalDef[];
  folderFrame?: CustomPatternFolderFrame;
}

export interface TramaPatternExportPayload {
  format: 'trama-patron';
  version: 1;
  exportedAt: string;
  pattern: CustomPatternDefinition;
}

export interface InstantiatedPatternPayload {
  patternTitle: string;
  folder: WeaveFolder;
  weaves: WeaveSpace[];
  executiveHiloId: string | null;
  entramadoPositions: Record<string, EntramadoPosition>;
  entramadoConnections: EntramadoConnection[];
  entramadoPortals: EntramadoPortal[];
  entramadoFolderFrame?: EntramadoFolderRect;
  /** Ola 4: Proyecto destino existente (o null para Sin proyecto). */
  targetProjectId?: string | null;
  /** Ola 4: Si se define, crea atómicamente este Proyecto nuevo al aplicar el Patrón. */
  createProject?: WeaveProject;
}

export interface PatternApplyReceipt {
  patternTitle: string;
  createdFolderId: string;
  createdHiloIds: string[];
  createdPortalIds: string[];
  createdConnectionIds: string[];
  executiveHiloId: string | null;
  /** Ola 4: Presente solo si aplicar el Patrón creó un Proyecto nuevo. */
  createdProjectId?: string;
}

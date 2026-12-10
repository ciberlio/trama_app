import type { CardLabelDef, HiloViewMode, ViewLens, WeaveCardNode, WeaveEdge } from '../store';
import type { FocusSpace, LienzoConnector, LienzoObject } from '../../types/lienzo';

export type TemplateTier = 'principal' | 'secundaria';
export type TemplateProfile = 'hybrid' | 'canvas';
export type TemplatePopulateMode = 'sample' | 'skeleton';

export type PrincipalPillarId =
  | 'project-management'
  | 'operations-accounting'
  | 'architecture-design'
  | 'construction-site'
  | 'crews-inventory'
  | 'legal-docs';

export type SecondaryCategoryId =
  | 'strategy-business'
  | 'diagrams-process'
  | 'ideation-meetings'
  | 'product-research'
  | 'commercial-marketing'
  | 'other-visual';

export type TemplateCategoryId = PrincipalPillarId | SecondaryCategoryId;

export type TemplateIncludeId =
  | 'kanban'
  | 'table'
  | 'gantt'
  | 'frame'
  | 'sticky'
  | 'shape'
  | 'connector'
  | 'hub';

export const PRINCIPAL_PILLAR_IDS: readonly PrincipalPillarId[] = [
  'project-management',
  'operations-accounting',
  'architecture-design',
  'construction-site',
  'crews-inventory',
  'legal-docs',
] as const;

export const SECONDARY_CATEGORY_IDS: readonly SecondaryCategoryId[] = [
  'strategy-business',
  'diagrams-process',
  'ideation-meetings',
  'product-research',
  'commercial-marketing',
  'other-visual',
] as const;

export interface TemplateBuildResult {
  objects: LienzoObject[];
  connectors: LienzoConnector[];
  spaces?: FocusSpace[];
}

export interface TemplatePreviewMeta {
  defaultView: ViewLens;
  defaultMode: HiloViewMode;
  sampleCardCount: number;
  skeletonCardCount: number;
  keyProperties: string[];
  lienzoHighlights: string[];
  laneTag?: 'obra' | 'estandar' | 'hibrida';
}

export interface HybridTemplatePayload {
  nodes: WeaveCardNode[];
  edges: WeaveEdge[];
  cardLabels: CardLabelDef[];
  lienzo: TemplateBuildResult;
  defaultView: ViewLens;
  defaultMode: HiloViewMode;
}

export interface TemplateDefinition {
  id: string;
  title: string;
  description: string;
  tier: TemplateTier;
  profile: TemplateProfile;
  category: TemplateCategoryId;
  includes: TemplateIncludeId[];
  preview: TemplatePreviewMeta;
  /** Siempre disponible: construye la capa visual de Lienzo (Secundarias y fallback "Solo Lienzo"). */
  buildObjects: () => TemplateBuildResult;
  /** Presente en las 21 Principales (profile: 'hybrid'): construye ambas capas nativas. */
  buildHilo?: (mode: TemplatePopulateMode, now?: number) => HybridTemplatePayload;
}

export type TemplateItem = TemplateDefinition;

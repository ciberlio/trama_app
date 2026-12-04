import { ARCHITECTURE_PRINCIPAL_TEMPLATES } from './principals/architecture';
import { CONSTRUCTION_PRINCIPAL_TEMPLATES } from './principals/construction';
import { CREWS_INVENTORY_PRINCIPAL_TEMPLATES } from './principals/crewsInventory';
import { LEGAL_PRINCIPAL_TEMPLATES } from './principals/legal';
import { OPERATIONS_PRINCIPAL_TEMPLATES } from './principals/operations';
import { PM_PRINCIPAL_TEMPLATES } from './principals/pm';
import { SECONDARY_TEMPLATES } from './secondaries';
import {
  PRINCIPAL_PILLAR_IDS,
  SECONDARY_CATEGORY_IDS,
  type PrincipalPillarId,
  type SecondaryCategoryId,
  type TemplateDefinition,
} from './types';

export const PRINCIPAL_PILLARS: readonly PrincipalPillarId[] = PRINCIPAL_PILLAR_IDS;
export const SECONDARY_CATEGORIES: readonly SecondaryCategoryId[] = SECONDARY_CATEGORY_IDS;

export const PRINCIPAL_TEMPLATES: TemplateDefinition[] = [
  ...PM_PRINCIPAL_TEMPLATES,
  ...OPERATIONS_PRINCIPAL_TEMPLATES,
  ...ARCHITECTURE_PRINCIPAL_TEMPLATES,
  ...CONSTRUCTION_PRINCIPAL_TEMPLATES,
  ...CREWS_INVENTORY_PRINCIPAL_TEMPLATES,
  ...LEGAL_PRINCIPAL_TEMPLATES,
];

export const TEMPLATES_V2: TemplateDefinition[] = [
  ...PRINCIPAL_TEMPLATES,
  ...SECONDARY_TEMPLATES,
];

export { SECONDARY_TEMPLATES };
export * from './types';

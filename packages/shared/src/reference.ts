import { z } from 'zod';
import { optionalText, text, uuidSchema, type RecordMeta } from './common';
import type { AppRole } from './auth';

/*
 * Reference data ("master data") maintained by administrators: the lists that employee
 * records point to. One entry per resource keeps the API routes and the admin screens in step.
 */

const isActive = z.boolean();

export const departmentInputSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,20}$/, 'Use 2 to 20 letters, digits, dashes or underscores.'),
  name: text(2, 100),
  is_active: isActive.optional(),
});

export const positionInputSchema = z.strictObject({
  title: text(2, 100),
  is_active: isActive.optional(),
});

export const locationInputSchema = z.strictObject({
  name: text(2, 100),
  is_active: isActive.optional(),
});

export const skillCategoryInputSchema = z.strictObject({
  name: text(2, 100),
  description: optionalText(500),
  is_active: isActive.optional(),
});

export const skillInputSchema = z.strictObject({
  category_id: uuidSchema,
  name: text(2, 100),
  description: optionalText(500),
  is_active: isActive.optional(),
});

export const competencyLevelInputSchema = z.strictObject({
  rank: z.number().int().min(1, 'Rank must be 1 to 5.').max(5, 'Rank must be 1 to 5.'),
  name: text(2, 50),
  description: optionalText(500),
});

export const certificationTypeInputSchema = z.strictObject({
  name: text(2, 150),
  default_issuing_body: optionalText(150),
  requires_expiry: z.boolean(),
  validity_months: z.number().int().min(1).max(120).nullable().optional(),
  expiry_warning_days: z.number().int().min(1).max(365).optional(),
  is_active: isActive.optional(),
});

export const trainingTypeInputSchema = z.strictObject({
  name: text(2, 100),
  is_active: isActive.optional(),
});

export const trainingProgramInputSchema = z.strictObject({
  title: text(2, 150),
  training_type_id: uuidSchema,
  provider: optionalText(150),
  description: optionalText(1000),
  is_active: isActive.optional(),
});

export const trainingRequirementInputSchema = z.strictObject({
  training_program_id: uuidSchema,
  department_id: uuidSchema.nullable().optional(),
  position_id: uuidSchema.nullable().optional(),
});

export interface Department extends RecordMeta {
  code: string;
  name: string;
  is_active: boolean;
}
export interface Position extends RecordMeta {
  title: string;
  is_active: boolean;
}
export interface Location extends RecordMeta {
  name: string;
  is_active: boolean;
}
export interface SkillCategory extends RecordMeta {
  name: string;
  description: string | null;
  is_active: boolean;
}
export interface Skill extends RecordMeta {
  category_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
}
export interface CompetencyLevel extends RecordMeta {
  rank: number;
  name: string;
  description: string | null;
}
export interface CertificationType extends RecordMeta {
  name: string;
  default_issuing_body: string | null;
  requires_expiry: boolean;
  validity_months: number | null;
  expiry_warning_days: number;
  is_active: boolean;
}
export interface TrainingType extends RecordMeta {
  name: string;
  is_active: boolean;
}
export interface TrainingProgram extends RecordMeta {
  title: string;
  training_type_id: string;
  provider: string | null;
  description: string | null;
  is_active: boolean;
}
export interface TrainingRequirement extends RecordMeta {
  training_program_id: string;
  department_id: string | null;
  position_id: string | null;
}

export interface ReferenceRowMap {
  departments: Department;
  positions: Position;
  locations: Location;
  'skill-categories': SkillCategory;
  skills: Skill;
  'competency-levels': CompetencyLevel;
  'certification-types': CertificationType;
  'training-types': TrainingType;
  training: TrainingProgram;
  'training-requirements': TrainingRequirement;
}

export type ReferenceResourceKey = keyof ReferenceRowMap;

export interface ReferenceResourceDefinition {
  /** URL segment under /api/v1 and under /settings in the web app. */
  key: ReferenceResourceKey;
  label: string;
  singular: string;
  inputSchema: z.ZodObject;
  /** Column shown first and used for sorting. */
  sortColumn: string;
  /** Whether rows can be deactivated instead of deleted. */
  hasActiveFlag: boolean;
  /** Roles that may create, update and delete. Everyone signed in may read. */
  writeRoles: readonly AppRole[];
}

const ADMIN_ONLY = ['admin'] as const satisfies readonly AppRole[];
const ADMIN_AND_HR = ['admin', 'hr'] as const satisfies readonly AppRole[];

export const REFERENCE_RESOURCES: readonly ReferenceResourceDefinition[] = [
  {
    key: 'departments',
    label: 'Departments',
    singular: 'department',
    inputSchema: departmentInputSchema,
    sortColumn: 'name',
    hasActiveFlag: true,
    writeRoles: ADMIN_ONLY,
  },
  {
    key: 'positions',
    label: 'Positions',
    singular: 'position',
    inputSchema: positionInputSchema,
    sortColumn: 'title',
    hasActiveFlag: true,
    writeRoles: ADMIN_ONLY,
  },
  {
    key: 'locations',
    label: 'Locations',
    singular: 'location',
    inputSchema: locationInputSchema,
    sortColumn: 'name',
    hasActiveFlag: true,
    writeRoles: ADMIN_ONLY,
  },
  {
    key: 'skill-categories',
    label: 'Skill categories',
    singular: 'skill category',
    inputSchema: skillCategoryInputSchema,
    sortColumn: 'name',
    hasActiveFlag: true,
    writeRoles: ADMIN_ONLY,
  },
  {
    key: 'skills',
    label: 'Skills',
    singular: 'skill',
    inputSchema: skillInputSchema,
    sortColumn: 'name',
    hasActiveFlag: true,
    writeRoles: ADMIN_ONLY,
  },
  {
    key: 'competency-levels',
    label: 'Competency levels',
    singular: 'competency level',
    inputSchema: competencyLevelInputSchema,
    sortColumn: 'rank',
    hasActiveFlag: false,
    writeRoles: ADMIN_ONLY,
  },
  {
    key: 'certification-types',
    label: 'Certification types',
    singular: 'certification type',
    inputSchema: certificationTypeInputSchema,
    sortColumn: 'name',
    hasActiveFlag: true,
    writeRoles: ADMIN_ONLY,
  },
  {
    key: 'training-types',
    label: 'Training types',
    singular: 'training type',
    inputSchema: trainingTypeInputSchema,
    sortColumn: 'name',
    hasActiveFlag: true,
    writeRoles: ADMIN_AND_HR,
  },
  {
    key: 'training',
    label: 'Training programs',
    singular: 'training program',
    inputSchema: trainingProgramInputSchema,
    sortColumn: 'title',
    hasActiveFlag: true,
    writeRoles: ADMIN_AND_HR,
  },
  {
    key: 'training-requirements',
    label: 'Training requirements',
    singular: 'training requirement',
    inputSchema: trainingRequirementInputSchema,
    sortColumn: 'created_at',
    hasActiveFlag: false,
    writeRoles: ADMIN_AND_HR,
  },
];

export function getReferenceResource(key: string): ReferenceResourceDefinition | undefined {
  return REFERENCE_RESOURCES.find((resource) => resource.key === key);
}

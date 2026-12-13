import { z } from 'zod';
import type { ValidityStatus } from './records';
import {
  isoDateSchema,
  optionalText,
  queryParam,
  text,
  uuidSchema,
  type RecordMeta,
} from './common';
import { manilaToday } from './dates';

export const EMPLOYMENT_STATUSES = ['active', 'inactive'] as const;
export const employmentStatusSchema = z.enum(EMPLOYMENT_STATUSES);
export type EmploymentStatus = z.infer<typeof employmentStatusSchema>;

/** Blank input becomes null so an optional email can be cleared. */
const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Must be at most 254 characters.')
  .transform((value) => (value === '' ? null : value))
  .pipe(z.email({ message: 'Enter a valid email address.' }).nullable())
  .nullable()
  .optional();

const optionalId = uuidSchema.nullable().optional();

/** Fields HR and admins maintain on an employee. Work-related only: no pay, bank or ID data. */
export const employeeFieldsSchema = z.strictObject({
  employee_no: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,20}$/, 'Use up to 20 letters, digits or dashes.'),
  first_name: text(1, 80),
  middle_name: optionalText(80),
  last_name: text(1, 80),
  email: optionalEmail,
  department_id: uuidSchema,
  position_id: uuidSchema,
  location_id: optionalId,
  supervisor_id: optionalId,
  hired_on: isoDateSchema
    .refine((value) => value <= manilaToday(), 'The hire date cannot be in the future.')
    .nullable()
    .optional(),
});

export const employeeCreateSchema = employeeFieldsSchema;
export type EmployeeCreateInput = z.input<typeof employeeCreateSchema>;

/** PATCH /employees/:id. Reactivating is `employment_status: "active"`; DELETE deactivates. */
export const employeeUpdateSchema = employeeFieldsSchema
  .partial()
  .extend({ employment_status: employmentStatusSchema.optional() })
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field to change.');
export type EmployeeUpdateInput = z.input<typeof employeeUpdateSchema>;

export const EMPLOYEE_SORTS = [
  'name',
  '-name',
  'employee_no',
  '-employee_no',
  'department',
  '-department',
  'hired_on',
  '-hired_on',
] as const;

export const CERT_FILTER_STATUSES = [
  'valid',
  'active',
  'expiring',
  'expired',
  'no_expiry',
] as const;

const optionalQueryId = queryParam(uuidSchema.optional());

/** GET /employees filters. Every filter is optional and they combine with AND. */
export const employeeListQuerySchema = z.object({
  q: queryParam(z.string().trim().max(100).optional()),
  department_id: optionalQueryId,
  position_id: optionalQueryId,
  location_id: optionalQueryId,
  status: queryParam(z.enum(['active', 'inactive', 'all']).default('active')),
  /** Has this skill, verified, at `min_level` or above (default 1). */
  skill_id: optionalQueryId,
  min_level: queryParam(z.coerce.number().int().min(1).max(5).optional()),
  /** Holds this certification type, verified, with `cert_status` (default `valid`). */
  certification_type_id: optionalQueryId,
  cert_status: queryParam(z.enum(CERT_FILTER_STATUSES).optional()),
  /** Has completed this training program (verified). */
  training_program_id: optionalQueryId,
  /** Is required to take this program and has not completed it. */
  missing_training_id: optionalQueryId,
  page: queryParam(z.coerce.number().int().min(1).max(10_000).default(1)),
  page_size: queryParam(z.coerce.number().int().min(1).max(100).default(25)),
  sort: queryParam(z.enum(EMPLOYEE_SORTS).default('name')),
});
export type EmployeeListQuery = z.infer<typeof employeeListQuerySchema>;

export interface NamedRef {
  id: string;
  name: string;
}

export interface EmployeeSummary {
  id: string;
  employee_no: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  email: string | null;
  department: { id: string; name: string; code: string };
  position: { id: string; title: string };
  location: NamedRef | null;
  employment_status: EmploymentStatus;
  /** Share of profile checks passed, 0 to 1. Null for inactive employees. */
  completeness: number | null;
  /**
   * In list results filtered by qualification: the record that matched each filter, so a
   * finder can show the level held or when the certificate expires. Absent otherwise.
   */
  matches?: EmployeeMatches;
}

export interface EmployeeMatches {
  skill?: { name: string; level_rank: number; level_name: string } | null;
  certification?: {
    name: string;
    expires_on: string | null;
    validity_status: ValidityStatus;
  } | null;
  training?: { title: string; completed_on: string | null } | null;
}

export interface PageMeta {
  total: number;
  page: number;
  page_size: number;
}

export interface PagedResponse<T> {
  data: T[];
  meta: PageMeta;
}

export interface Employee extends RecordMeta {
  employee_no: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  email: string | null;
  department_id: string;
  position_id: string;
  location_id: string | null;
  supervisor_id: string | null;
  employment_status: EmploymentStatus;
  hired_on: string | null;
  deactivated_at: string | null;
}

export function fullName(person: {
  first_name: string;
  middle_name?: string | null;
  last_name: string;
}): string {
  return [person.first_name, person.middle_name, person.last_name].filter(Boolean).join(' ');
}

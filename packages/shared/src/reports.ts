import { z } from 'zod';
import { queryParam, uuidSchema } from './common';
import type { PageMeta } from './employees';
import type { CompletenessChecks } from './profile';
import type { TrainingStatus, ValidityStatus, VerificationStatus } from './records';

const optionalQueryId = queryParam(uuidSchema.optional());

// Certification monitoring --------------------------------------------------------------------

export const CERTIFICATION_SORTS = [
  'expires_on',
  '-expires_on',
  'employee',
  '-employee',
  'type',
  '-type',
] as const;

/** GET /certifications: verified, current certifications of active employees. */
export const certificationListQuerySchema = z.object({
  status: queryParam(z.enum(['all', 'active', 'expiring', 'expired', 'no_expiry']).default('all')),
  /** Only certifications expiring between today and this many days from now. */
  days: queryParam(z.coerce.number().int().min(1).max(730).optional()),
  department_id: optionalQueryId,
  certification_type_id: optionalQueryId,
  q: queryParam(z.string().trim().max(100).optional()),
  page: queryParam(z.coerce.number().int().min(1).max(10_000).default(1)),
  page_size: queryParam(z.coerce.number().int().min(1).max(100).default(25)),
  sort: queryParam(z.enum(CERTIFICATION_SORTS).default('expires_on')),
});
export type CertificationListQuery = z.infer<typeof certificationListQuerySchema>;

export interface MonitoredCertification {
  id: string;
  employee: {
    id: string;
    employee_no: string;
    name: string;
    department: { id: string; name: string };
  };
  certification_type: { id: string; name: string };
  credential_no: string | null;
  issuing_body: string;
  issued_on: string;
  expires_on: string | null;
  validity_status: ValidityStatus;
  days_until_expiry: number | null;
  has_evidence: boolean;
}

export type ValidityCounts = Record<ValidityStatus, number>;

export interface CertificationListResponse {
  data: MonitoredCertification[];
  meta: {
    total: number;
    page: number;
    page_size: number;
    /** Counts for every status under the same filters, for the status tabs. */
    counts: ValidityCounts;
  };
}

// Dashboard -----------------------------------------------------------------------------------

export interface SkillCoverage {
  skill_id: string;
  name: string;
  employees: number;
}

export interface UpcomingExpiry {
  record_id: string;
  employee_id: string;
  employee_name: string;
  certification: string;
  expires_on: string;
  days_until_expiry: number;
}

/**
 * GET /reports/dashboard. Every number covers only the employees the caller may see:
 * a manager's departments, everyone for HR and admins, and just themselves for employees.
 */
export interface DashboardReport {
  scope: 'organization' | 'departments' | 'self';
  employees: { active: number };
  certifications: ValidityCounts;
  /** Submissions waiting for review. Staff never count their own; employees see only theirs. */
  pending_verifications: number;
  training: {
    required: number;
    completed: number;
    in_progress: number;
    pending_verification: number;
    missing: number;
    /** Share of required trainings completed (0 to 1), or null when nothing is required. */
    completion_rate: number | null;
  };
  skills: {
    verified_records: number;
    most_covered: SkillCoverage[];
    least_covered: SkillCoverage[];
  };
  completeness: {
    /** Average score of active employees, 0 to 1, or null when there are none. */
    average: number | null;
    missing_location: number;
    missing_verified_skill: number;
    missing_required_training: number;
    with_expired_certification: number;
  };
  upcoming_expiries: UpcomingExpiry[];
}

/** The employee shown on a report row. */
export interface ReportEmployee {
  id: string;
  employee_no: string;
  name: string;
  department: { id: string; name: string };
  position: string;
}

const searchParam = queryParam(z.string().trim().max(100).optional());
const pageParam = queryParam(z.coerce.number().int().min(1).max(10_000).default(1));
const pageSizeParam = (fallback: number) =>
  queryParam(z.coerce.number().int().min(1).max(100).default(fallback));

// Skills matrix -------------------------------------------------------------------------------

/** GET /reports/skills-matrix: active employees against active skills, verified levels only. */
export const skillsMatrixQuerySchema = z.object({
  department_id: optionalQueryId,
  location_id: optionalQueryId,
  skill_category_id: optionalQueryId,
  q: searchParam,
  page: pageParam,
  page_size: pageSizeParam(50),
});
export type SkillsMatrixQuery = z.infer<typeof skillsMatrixQuerySchema>;

export interface MatrixSkill {
  id: string;
  name: string;
  category: { id: string; name: string };
  /** Employees under the filters (all pages) with this skill verified at any level. */
  holders: number;
  /** Of those, how many are at level 3 (Proficient) or above. */
  proficient: number;
}

export interface MatrixRow {
  employee: ReportEmployee;
  /** Verified level rank by skill id. Skills the employee does not hold are absent. */
  levels: Record<string, number>;
}

export interface SkillsMatrixResponse {
  skills: MatrixSkill[];
  levels: { rank: number; name: string }[];
  data: MatrixRow[];
  meta: PageMeta;
}

// Required-training compliance ----------------------------------------------------------------

export const COMPLIANCE_STATUSES = [
  'completed',
  'in_progress',
  'pending_verification',
  'missing',
] as const;
export type ComplianceStatus = (typeof COMPLIANCE_STATUSES)[number];
export type ComplianceCounts = Record<ComplianceStatus, number>;

export const COMPLIANCE_LABELS: Record<ComplianceStatus, string> = {
  completed: 'Completed',
  in_progress: 'In progress',
  pending_verification: 'Awaiting review',
  missing: 'Not started',
};

/** GET /reports/training-compliance: every active program, with compliance where required. */
export const trainingComplianceQuerySchema = z.object({
  department_id: optionalQueryId,
});
export type TrainingComplianceQuery = z.infer<typeof trainingComplianceQuerySchema>;

export interface ComplianceProgram {
  id: string;
  title: string;
  provider: string | null;
  training_type: string;
}

export interface ProgramCompliance {
  program: ComplianceProgram;
  /** Who the program is required for. Empty when it is optional. */
  requirements: { department: string | null; position: string | null }[];
  /** Active employees in view who must take it. */
  required: number;
  counts: ComplianceCounts;
  /** Share of `required` completed (0 to 1), or null when nobody in view must take it. */
  completion_rate: number | null;
  /** Verified completions by anyone in view, required or not. */
  completed_by: number;
}

export interface TrainingComplianceReport {
  data: ProgramCompliance[];
}

/** GET /training/{programId}/compliance: the people a program is required for. */
export const programComplianceQuerySchema = z.object({
  status: queryParam(z.enum(['all', ...COMPLIANCE_STATUSES]).default('all')),
  department_id: optionalQueryId,
  q: searchParam,
  page: pageParam,
  page_size: pageSizeParam(25),
});
export type ProgramComplianceQuery = z.infer<typeof programComplianceQuerySchema>;

export interface ProgramComplianceRow {
  employee: ReportEmployee;
  status: ComplianceStatus;
  /** The record behind the status: the verified one, else the one waiting for review. */
  record: {
    id: string;
    status: TrainingStatus;
    started_on: string | null;
    completed_on: string | null;
    verification_status: VerificationStatus;
  } | null;
}

export interface ProgramComplianceResponse {
  program: ComplianceProgram & { description: string | null };
  requirements: ProgramCompliance['requirements'];
  data: ProgramComplianceRow[];
  meta: PageMeta & { counts: ComplianceCounts };
}

// Profile completeness ------------------------------------------------------------------------

export const COMPLETENESS_CHECKS = [
  'has_location',
  'has_verified_skill',
  'required_training_complete',
  'no_expired_certifications',
] as const satisfies readonly (keyof CompletenessChecks)[];
export type CompletenessCheck = (typeof COMPLETENESS_CHECKS)[number];

/** What each check needs, phrased as the fix. */
export const COMPLETENESS_CHECK_LABELS: Record<CompletenessCheck, string> = {
  has_location: 'Work location set',
  has_verified_skill: 'At least one verified skill',
  required_training_complete: 'Required training completed',
  no_expired_certifications: 'No expired certifications',
};

export const COMPLETENESS_SORTS = ['score', '-score', 'name', '-name'] as const;

/** GET /reports/profile-completeness: the four checks for every active employee in view. */
export const profileCompletenessQuerySchema = z.object({
  department_id: optionalQueryId,
  location_id: optionalQueryId,
  /** Only employees failing this check. */
  failing: queryParam(z.enum(COMPLETENESS_CHECKS).optional()),
  /** Hide employees who pass every check. */
  incomplete: queryParam(z.stringbool().optional()),
  q: searchParam,
  page: pageParam,
  page_size: pageSizeParam(25),
  sort: queryParam(z.enum(COMPLETENESS_SORTS).default('score')),
});
export type ProfileCompletenessQuery = z.infer<typeof profileCompletenessQuerySchema>;

export interface CompletenessRow {
  employee: ReportEmployee;
  score: number;
  checks: CompletenessChecks;
}

export interface ProfileCompletenessResponse {
  data: CompletenessRow[];
  meta: PageMeta & {
    /** Under the department, location and search filters, before `failing` and `incomplete`. */
    summary: {
      employees: number;
      complete: number;
      average: number | null;
      failing: Record<CompletenessCheck, number>;
    };
  };
}

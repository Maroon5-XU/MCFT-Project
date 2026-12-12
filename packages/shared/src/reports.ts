import { z } from 'zod';
import { queryParam, uuidSchema } from './common';
import type { ValidityStatus } from './records';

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

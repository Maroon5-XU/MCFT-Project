import type { EmployeeSummary } from './employees';
import type { CertificationRecord, PersonRef, SkillRecord, TrainingRecord } from './records';

export interface CompletenessChecks {
  has_location: boolean;
  has_verified_skill: boolean;
  required_training_complete: boolean;
  no_expired_certifications: boolean;
}

/** What the signed-in user may do on this profile. The API enforces the same rules. */
export interface ProfilePermissions {
  /** Edit details, deactivate or reactivate the employee (HR and admins). */
  edit_employee: boolean;
  /**
   * `self`: the user's own profile; additions wait for verification.
   * `reviewer`: a manager, HR or admin adding records that are verified on save.
   * `null`: read only.
   */
  record_write: 'self' | 'reviewer' | null;
  /** Archive verified records, with a reason (HR and admins). */
  archive_records: boolean;
}

/** GET /employees/:id. Current records by default; `?history=true` adds older versions. */
export interface EmployeeProfile extends Omit<EmployeeSummary, 'completeness'> {
  hired_on: string | null;
  deactivated_at: string | null;
  supervisor: PersonRef | null;
  version: number;
  created_at: string;
  updated_at: string;
  /** Null for inactive employees, who are not scored. */
  completeness: { score: number; checks: CompletenessChecks } | null;
  skills: SkillRecord[];
  certifications: CertificationRecord[];
  training: TrainingRecord[];
  permissions: ProfilePermissions;
}

import { sql, type Expression, type SqlBool } from 'kysely';
import type {
  CertificationRecord,
  RecordByKind,
  RecordKind,
  SkillRecord,
  TrainingRecord,
  VerificationStatus,
} from '@mcft/shared';
import type { Database } from '../db';

/** Statuses shown on a profile by default: the live value and anything still in review. */
export const CURRENT_STATUSES: readonly VerificationStatus[] = [
  'verified',
  'pending',
  'changes_requested',
];

export const RECORD_TABLES = {
  skills: 'employee_skills',
  certifications: 'employee_certifications',
  training: 'employee_trainings',
} as const satisfies Record<RecordKind, string>;

export type RecordTable = (typeof RECORD_TABLES)[RecordKind];

/** The column naming what a record is about; it never changes over the record's versions. */
export const RECORD_IDENTITIES = {
  skills: 'skill_id',
  certifications: 'certification_type_id',
  training: 'training_program_id',
} as const satisfies Record<RecordKind, string>;

export interface RecordFilter {
  /** Records of one employee. */
  employeeId?: string;
  /** One record. */
  recordId?: string;
  /** Several records, e.g. one page of the review queue. */
  recordIds?: readonly string[];
  /** Limit to these statuses. Omit for every status. */
  statuses?: readonly VerificationStatus[];
}

/** `{id, name}` of the app user in `column`, or null. */
function personRef(alias: string, column: 'submitted_by' | 'reviewed_by') {
  const userId = sql.ref(`${alias}.${column}`);
  return sql<{ id: string; name: string } | null>`(
    select json_build_object('id', n.id, 'name', n.name)
    from public.v_app_user_names n where n.id = ${userId}
  )`;
}

function filterCondition(alias: string, filter: RecordFilter): Expression<SqlBool> {
  const parts = [sql<boolean>`true`];
  if (filter.employeeId) {
    parts.push(sql<boolean>`${sql.ref(`${alias}.employee_id`)} = ${filter.employeeId}`);
  }
  if (filter.recordId) parts.push(sql<boolean>`${sql.ref(`${alias}.id`)} = ${filter.recordId}`);
  if (filter.recordIds) {
    parts.push(sql<boolean>`${sql.ref(`${alias}.id`)} = any(${[...filter.recordIds]}::uuid[])`);
  }
  if (filter.statuses) {
    parts.push(
      sql<boolean>`${sql.ref(`${alias}.verification_status`)} = any(${[...filter.statuses]}::public.verification_status[])`,
    );
  }
  return sql<SqlBool>`${sql.join(parts, sql` and `)}`;
}

export async function selectSkillRecords(
  db: Database,
  filter: RecordFilter,
): Promise<SkillRecord[]> {
  return db
    .selectFrom('employee_skills as r')
    .innerJoin('skills as s', 's.id', 'r.skill_id')
    .innerJoin('skill_categories as sc', 'sc.id', 's.category_id')
    .innerJoin('competency_levels as cl', 'cl.id', 'r.competency_level_id')
    .select([
      'r.id',
      'r.employee_id',
      'r.version',
      'r.created_at',
      'r.updated_at',
      'r.notes',
      'r.verification_status',
      'r.supersedes_id',
      'r.submitted_at',
      'r.reviewed_at',
      'r.review_remarks',
      sql<
        SkillRecord['skill']
      >`json_build_object('id', s.id, 'name', s.name, 'category', sc.name)`.as('skill'),
      sql<
        SkillRecord['competency_level']
      >`json_build_object('id', cl.id, 'rank', cl.rank, 'name', cl.name)`.as('competency_level'),
      personRef('r', 'submitted_by').as('submitted_by'),
      personRef('r', 'reviewed_by').as('reviewed_by'),
    ])
    .where(filterCondition('r', filter))
    .orderBy('sc.name')
    .orderBy('s.name')
    .orderBy('r.submitted_at', 'desc')
    .$castTo<SkillRecord>()
    .execute();
}

export async function selectCertificationRecords(
  db: Database,
  filter: RecordFilter,
): Promise<CertificationRecord[]> {
  return db
    .selectFrom('v_certification_status as r')
    .innerJoin('certification_types as ct', 'ct.id', 'r.certification_type_id')
    .select([
      'r.id',
      'r.employee_id',
      'r.version',
      'r.created_at',
      'r.updated_at',
      'r.credential_no',
      'r.issuing_body',
      'r.issued_on',
      'r.expires_on',
      'r.validity_status',
      'r.days_until_expiry',
      'r.verification_status',
      'r.supersedes_id',
      'r.submitted_at',
      'r.reviewed_at',
      'r.review_remarks',
      sql<boolean>`r.evidence_path is not null`.as('has_evidence'),
      sql<
        CertificationRecord['certification_type']
      >`json_build_object('id', ct.id, 'name', ct.name, 'requires_expiry', ct.requires_expiry)`.as(
        'certification_type',
      ),
      personRef('r', 'submitted_by').as('submitted_by'),
      personRef('r', 'reviewed_by').as('reviewed_by'),
    ])
    .where(filterCondition('r', filter))
    .orderBy('ct.name')
    .orderBy('r.submitted_at', 'desc')
    .$castTo<CertificationRecord>()
    .execute();
}

export async function selectTrainingRecords(
  db: Database,
  filter: RecordFilter,
): Promise<TrainingRecord[]> {
  return db
    .selectFrom('employee_trainings as r')
    .innerJoin('training_programs as tp', 'tp.id', 'r.training_program_id')
    .select([
      'r.id',
      'r.employee_id',
      'r.version',
      'r.created_at',
      'r.updated_at',
      'r.status',
      'r.started_on',
      'r.completed_on',
      'r.conducting_body',
      'r.remarks',
      'r.verification_status',
      'r.supersedes_id',
      'r.submitted_at',
      'r.reviewed_at',
      'r.review_remarks',
      sql<boolean>`r.evidence_path is not null`.as('has_evidence'),
      sql<TrainingRecord['training_program']>`json_build_object('id', tp.id, 'title', tp.title)`.as(
        'training_program',
      ),
      personRef('r', 'submitted_by').as('submitted_by'),
      personRef('r', 'reviewed_by').as('reviewed_by'),
    ])
    .where(filterCondition('r', filter))
    .orderBy(sql`coalesce(r.completed_on, r.started_on)`, (ob) => ob.desc().nullsFirst())
    .orderBy('tp.title')
    .$castTo<TrainingRecord>()
    .execute();
}

export function selectRecords<K extends RecordKind>(
  db: Database,
  kind: K,
  filter: RecordFilter,
): Promise<RecordByKind[K][]> {
  switch (kind) {
    case 'skills':
      return selectSkillRecords(db, filter) as Promise<RecordByKind[K][]>;
    case 'certifications':
      return selectCertificationRecords(db, filter) as Promise<RecordByKind[K][]>;
    default:
      return selectTrainingRecords(db, filter) as Promise<RecordByKind[K][]>;
  }
}

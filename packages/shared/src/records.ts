import { z } from 'zod';
import { isoDateSchema, optionalText, text, uuidSchema } from './common';
import { manilaToday } from './dates';

/*
 * Employee skills, certifications and training are versioned records. Employees submit their
 * own (pending until a manager or HR verifies them); manager and HR entries are verified on save.
 */

export const VERIFICATION_STATUSES = [
  'pending',
  'changes_requested',
  'verified',
  'rejected',
  'superseded',
  'archived',
] as const;
export const verificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

/** Statuses a record can still be edited or withdrawn in by its owner. */
export const OPEN_STATUSES = [
  'pending',
  'changes_requested',
] as const satisfies readonly VerificationStatus[];

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  pending: 'Pending review',
  changes_requested: 'Changes requested',
  verified: 'Verified',
  rejected: 'Rejected',
  superseded: 'Superseded',
  archived: 'Archived',
};

export const RECORD_KINDS = ['skills', 'certifications', 'training'] as const;
export const recordKindSchema = z.enum(RECORD_KINDS);
export type RecordKind = z.infer<typeof recordKindSchema>;

export const VALIDITY_STATUSES = ['active', 'expiring', 'expired', 'no_expiry'] as const;
export type ValidityStatus = (typeof VALIDITY_STATUSES)[number];

export const VALIDITY_LABELS: Record<ValidityStatus, string> = {
  active: 'Active',
  expiring: 'Expiring',
  expired: 'Expired',
  no_expiry: 'No expiry',
};

export const TRAINING_STATUSES = ['in_progress', 'completed'] as const;
export const trainingStatusSchema = z.enum(TRAINING_STATUSES);
export type TrainingStatus = z.infer<typeof trainingStatusSchema>;

export const TRAINING_STATUS_LABELS: Record<TrainingStatus, string> = {
  in_progress: 'In progress',
  completed: 'Completed',
};

const notInFuture = (label: string) =>
  isoDateSchema.refine((value) => value <= manilaToday(), `${label} cannot be in the future.`);

/** A required reason (HR correcting or archiving a verified record), kept in the audit log. */
export const reasonSchema = text(3, 500);

// Skills --------------------------------------------------------------------------------------

export const skillRecordFieldsSchema = z.strictObject({
  skill_id: uuidSchema,
  competency_level_id: uuidSchema,
  notes: optionalText(1000),
});
export type SkillRecordInput = z.input<typeof skillRecordFieldsSchema>;

/** The skill itself never changes on edit: a different skill is a different record. */
export const skillRecordUpdateSchema = z.strictObject({
  competency_level_id: uuidSchema.optional(),
  notes: optionalText(1000),
  reason: reasonSchema.optional(),
});

// Certifications ------------------------------------------------------------------------------

export const certificationRecordFieldsSchema = z.strictObject({
  certification_type_id: uuidSchema,
  credential_no: optionalText(100),
  issuing_body: text(2, 150),
  issued_on: notInFuture('The issue date'),
  expires_on: isoDateSchema.nullable().optional(),
});
export type CertificationRecordInput = z.input<typeof certificationRecordFieldsSchema>;

/** Cross-field rules, checked on create and on the merged record after an edit. */
export const certificationRecordSchema = certificationRecordFieldsSchema.superRefine(
  (value, ctx) => {
    if (value.expires_on && value.expires_on <= value.issued_on) {
      ctx.addIssue({
        code: 'custom',
        path: ['expires_on'],
        message: 'The expiry date must be after the issue date.',
      });
    }
  },
);

export const certificationRecordUpdateSchema = z.strictObject({
  credential_no: optionalText(100),
  issuing_body: text(2, 150).optional(),
  issued_on: notInFuture('The issue date').optional(),
  expires_on: isoDateSchema.nullable().optional(),
  reason: reasonSchema.optional(),
});

// Training ------------------------------------------------------------------------------------

export const trainingRecordFieldsSchema = z.strictObject({
  training_program_id: uuidSchema,
  status: trainingStatusSchema,
  started_on: notInFuture('The start date').nullable().optional(),
  completed_on: notInFuture('The completion date').nullable().optional(),
  conducting_body: optionalText(150),
  remarks: optionalText(1000),
});
export type TrainingRecordInput = z.input<typeof trainingRecordFieldsSchema>;

export const trainingRecordSchema = trainingRecordFieldsSchema.superRefine((value, ctx) => {
  if (value.status === 'completed' && !value.completed_on) {
    ctx.addIssue({
      code: 'custom',
      path: ['completed_on'],
      message: 'A completed training needs a completion date.',
    });
  }
  if (value.status === 'in_progress' && value.completed_on) {
    ctx.addIssue({
      code: 'custom',
      path: ['completed_on'],
      message: 'Leave the completion date empty while the training is in progress.',
    });
  }
  if (value.started_on && value.completed_on && value.completed_on < value.started_on) {
    ctx.addIssue({
      code: 'custom',
      path: ['completed_on'],
      message: 'The completion date cannot be before the start date.',
    });
  }
});

export const trainingRecordUpdateSchema = z.strictObject({
  status: trainingStatusSchema.optional(),
  started_on: notInFuture('The start date').nullable().optional(),
  completed_on: notInFuture('The completion date').nullable().optional(),
  conducting_body: optionalText(150),
  remarks: optionalText(1000),
  reason: reasonSchema.optional(),
});

/** Body of DELETE on a record. A reason is required to archive a verified record. */
export const recordDeleteSchema = z.strictObject({ reason: reasonSchema.optional() });

// Evidence ------------------------------------------------------------------------------------

export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
export const EVIDENCE_CONTENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export type EvidenceContentType = (typeof EVIDENCE_CONTENT_TYPES)[number];

export const evidenceUploadRequestSchema = z.strictObject({
  content_type: z.enum(EVIDENCE_CONTENT_TYPES, {
    message: 'Upload a PDF, JPEG or PNG file.',
  }),
  size: z
    .number()
    .int()
    .min(1, 'The file is empty.')
    .max(EVIDENCE_MAX_BYTES, 'The file is larger than 5 MB.'),
});

export const evidenceConfirmSchema = z.strictObject({
  path: z.string().min(1).max(300),
});

export interface EvidenceUploadTicket {
  /** Upload the file here with PUT, as the raw request body. */
  upload_url: string;
  /** Send back to confirm the upload once the PUT succeeds. */
  path: string;
}

export interface EvidenceDownload {
  url: string;
  expires_in: number;
}

// Response shapes -----------------------------------------------------------------------------

export interface PersonRef {
  id: string;
  name: string;
}

export interface VerificationInfo {
  verification_status: VerificationStatus;
  supersedes_id: string | null;
  submitted_at: string;
  submitted_by: PersonRef | null;
  reviewed_at: string | null;
  reviewed_by: PersonRef | null;
  review_remarks: string | null;
}

interface RecordBase extends VerificationInfo {
  id: string;
  employee_id: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface SkillRecord extends RecordBase {
  skill: { id: string; name: string; category: string };
  competency_level: { id: string; rank: number; name: string };
  notes: string | null;
}

export interface CertificationRecord extends RecordBase {
  certification_type: { id: string; name: string; requires_expiry: boolean };
  credential_no: string | null;
  issuing_body: string;
  issued_on: string;
  expires_on: string | null;
  validity_status: ValidityStatus;
  days_until_expiry: number | null;
  has_evidence: boolean;
}

export interface TrainingRecord extends RecordBase {
  training_program: { id: string; title: string };
  status: TrainingStatus;
  started_on: string | null;
  completed_on: string | null;
  conducting_body: string | null;
  remarks: string | null;
  has_evidence: boolean;
}

export interface RecordByKind {
  skills: SkillRecord;
  certifications: CertificationRecord;
  training: TrainingRecord;
}

export const RECORD_KIND_LABELS: Record<RecordKind, { singular: string; plural: string }> = {
  skills: { singular: 'skill', plural: 'skills' },
  certifications: { singular: 'certification', plural: 'certifications' },
  training: { singular: 'training record', plural: 'training' },
};

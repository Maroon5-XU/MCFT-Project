import { z } from 'zod';
import { queryParam, uuidSchema } from './common';
import { RECORD_KINDS, reasonSchema, type RecordByKind, type RecordKind } from './records';

// Review queue --------------------------------------------------------------------------------

/** Statuses a reviewer can list: waiting for them, or sent back and waiting for the employee. */
export const QUEUE_STATUSES = ['pending', 'changes_requested'] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

/** GET /verifications. Oldest submission first, so nothing waits longest by accident. */
export const verificationQueueQuerySchema = z.object({
  type: queryParam(z.enum(RECORD_KINDS).optional()),
  status: queryParam(z.enum(QUEUE_STATUSES).default('pending')),
  department_id: queryParam(uuidSchema.optional()),
  q: queryParam(z.string().trim().max(100).optional()),
  page: queryParam(z.coerce.number().int().min(1).max(10_000).default(1)),
  page_size: queryParam(z.coerce.number().int().min(1).max(100).default(25)),
});
export type VerificationQueueQuery = z.infer<typeof verificationQueueQuerySchema>;

export interface QueueEmployee {
  id: string;
  employee_no: string;
  name: string;
  department: { id: string; name: string };
  position: { id: string; title: string };
}

/**
 * One submission in the queue. `current` is the verified record it would replace on approval,
 * so a reviewer sees exactly what changes; null for a first submission.
 */
export type QueueItem = {
  [K in RecordKind]: {
    kind: K;
    record: RecordByKind[K];
    current: RecordByKind[K] | null;
    employee: QueueEmployee;
  };
}[RecordKind];

export interface VerificationQueueResponse {
  data: QueueItem[];
  meta: {
    total: number;
    page: number;
    page_size: number;
    /** Items per record type under the same status and filters, for the type tabs. */
    counts: Record<RecordKind, number>;
  };
}

// Decisions -----------------------------------------------------------------------------------

export const REVIEW_DECISIONS = ['approve', 'request_changes', 'reject'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const REVIEW_DECISION_LABELS: Record<ReviewDecision, string> = {
  approve: 'Approve',
  request_changes: 'Request changes',
  reject: 'Reject',
};

/**
 * POST /verifications/{type}/{recordId}/decision, with If-Match: the version reviewed.
 * Remarks are optional on approval and required otherwise, so the employee always learns why.
 */
export const reviewDecisionSchema = z
  .strictObject({
    decision: z.enum(REVIEW_DECISIONS),
    remarks: z
      .string()
      .trim()
      .max(500, 'Must be at most 500 characters.')
      .transform((value) => (value === '' ? undefined : value))
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === 'approve') return;
    const check = reasonSchema.safeParse(value.remarks ?? '');
    if (!check.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['remarks'],
        message:
          value.decision === 'reject'
            ? 'Tell the employee why this is rejected (at least 3 characters).'
            : 'Tell the employee what to change (at least 3 characters).',
      });
    }
  });
export type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;

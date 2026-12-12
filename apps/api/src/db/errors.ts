import pg from 'pg';
import { AppError } from '../errors';

/** Postgres SQLSTATE codes the API turns into client errors. */
const PG = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  CHECK_VIOLATION: '23514',
  NOT_NULL_VIOLATION: '23502',
  INVALID_TEXT_REPRESENTATION: '22P02',
  STRING_TOO_LONG: '22001',
  SERIALIZATION_FAILURE: '40001',
} as const;

/**
 * Cross-field rules that only the database can enforce, with the field a form should highlight.
 * Single-field rules are caught earlier by the Zod schemas, so they fall back to a generic message.
 */
const CHECK_MESSAGES: Record<string, { field: string; issue: string }> = {
  employee_certifications_expiry_required: {
    field: 'expires_on',
    issue: 'This certification type needs an expiry date.',
  },
  employee_certifications_dates: {
    field: 'expires_on',
    issue: 'The expiry date must be after the issue date.',
  },
  employee_trainings_completed_date: {
    field: 'completed_on',
    issue: 'A completed training needs a completion date.',
  },
  employee_trainings_in_progress_date: {
    field: 'completed_on',
    issue: 'A training in progress cannot have a completion date.',
  },
  employee_trainings_date_order: {
    field: 'completed_on',
    issue: 'The completion date cannot be before the start date.',
  },
  employee_skills_remarks_required: {
    field: 'review_remarks',
    issue: 'Explain why when rejecting or asking for changes.',
  },
  employee_certifications_remarks_required: {
    field: 'review_remarks',
    issue: 'Explain why when rejecting or asking for changes.',
  },
  employee_trainings_remarks_required: {
    field: 'review_remarks',
    issue: 'Explain why when rejecting or asking for changes.',
  },
  employees_not_own_supervisor: {
    field: 'supervisor_id',
    issue: 'An employee cannot be their own supervisor.',
  },
};

/** Duplicates a user can cause, with the message that tells them what to do instead. */
const UNIQUE_MESSAGES: Record<string, { message: string; field?: string }> = {
  employees_employee_no_key: {
    message: 'Another employee already has this employee number.',
    field: 'employee_no',
  },
  employees_email_key: { message: 'Another employee already uses this email.', field: 'email' },
  employee_skills_one_open_key: {
    message: 'This skill already has a submission waiting for review. Edit that one instead.',
  },
  employee_skills_one_verified_key: {
    message: 'This employee already has this skill on record. Edit the existing record instead.',
    field: 'skill_id',
  },
  employee_certifications_one_open_key: {
    message:
      'This certification already has a submission waiting for review. Edit that one instead.',
  },
  employee_certifications_one_verified_key: {
    message:
      'This employee already holds this certification. Edit the existing record to renew it.',
    field: 'certification_type_id',
  },
  employee_trainings_one_open_key: {
    message: 'This training already has a submission waiting for review. Edit that one instead.',
  },
};

/**
 * Names the column behind a foreign key error. Postgres hides key values from the detail on
 * tables with row level security, so the default constraint name `<table>_<column>_fkey` is
 * the reliable source.
 */
function foreignKeyColumn(err: pg.DatabaseError): string | undefined {
  const { table, constraint } = err;
  if (!table || !constraint?.startsWith(`${table}_`) || !constraint.endsWith('_fkey')) {
    return undefined;
  }
  return constraint.slice(table.length + 1, -'_fkey'.length);
}

/**
 * Converts a constraint violation into an AppError with a message a user can act on.
 * Returns undefined for anything else so the error handler treats it as a server fault.
 * Raw Postgres messages are never sent to the client: they name internal tables.
 */
export function mapDatabaseError(err: unknown): AppError | undefined {
  if (!(err instanceof pg.DatabaseError)) return undefined;

  switch (err.code) {
    case PG.UNIQUE_VIOLATION: {
      const known = err.constraint ? UNIQUE_MESSAGES[err.constraint] : undefined;
      if (!known) return new AppError('CONFLICT', 'A record with these details already exists.');
      return new AppError(
        'CONFLICT',
        known.message,
        known.field ? [{ field: known.field, issue: known.message }] : undefined,
      );
    }
    case PG.FOREIGN_KEY_VIOLATION: {
      if (err.message.startsWith('update or delete on table')) {
        return new AppError(
          'CONFLICT',
          'This record is still in use by other records. Deactivate it instead of deleting it.',
        );
      }
      const field = foreignKeyColumn(err) ?? '(root)';
      return new AppError('VALIDATION_FAILED', 'A referenced record does not exist.', [
        { field, issue: 'Does not match an existing record.' },
      ]);
    }
    case PG.CHECK_VIOLATION: {
      const known = err.constraint ? CHECK_MESSAGES[err.constraint] : undefined;
      return new AppError(
        'VALIDATION_FAILED',
        known?.issue ?? 'Some values break a data rule. Check the form and try again.',
        known ? [known] : undefined,
      );
    }
    case PG.NOT_NULL_VIOLATION:
      return new AppError('VALIDATION_FAILED', 'Required fields are missing or invalid.', [
        { field: err.column ?? '(root)', issue: 'Required.' },
      ]);
    case PG.INVALID_TEXT_REPRESENTATION:
    case PG.STRING_TOO_LONG:
      return new AppError('VALIDATION_FAILED', 'Some values are not in the expected format.');
    case PG.SERIALIZATION_FAILURE:
      return new AppError('CONFLICT', 'Someone else changed this at the same time. Try again.');
    default:
      return undefined;
  }
}

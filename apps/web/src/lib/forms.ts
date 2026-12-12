import type { ZodType } from 'zod';
import type { ErrorDetail } from '@mcft/shared';
import { ApiError } from './apiClient';

export type FieldErrors = Partial<Record<string, string>>;

/** The first message for each top-level field, from the same schema the API validates with. */
export function zodFieldErrors(schema: ZodType, value: unknown): FieldErrors {
  const result = schema.safeParse(value);
  if (result.success) return {};
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '(root)');
    errors[key] ??= issue.message;
  }
  return errors;
}

/** Maps a 422 response's details onto form fields. */
export function apiFieldErrors(details: readonly ErrorDetail[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const detail of details) {
    if (detail.field !== '(root)') errors[detail.field] ??= detail.issue;
  }
  return errors;
}

/** A message for the top of a form, with the request id when the server failed. */
export function formErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Something went wrong. Try again.';
  if (err.code === 'INTERNAL_ERROR' && err.requestId) {
    return `${err.message} (Reference: ${err.requestId})`;
  }
  return err.message;
}

/** Blank strings become null, so optional fields can be cleared. */
export function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Moves focus to the first invalid field after React has rendered the errors. */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

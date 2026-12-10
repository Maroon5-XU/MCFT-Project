import type { ZodObject } from 'zod';
import type { ErrorDetail } from '@mcft/shared';
import type { FieldDef } from './resourceUi';

export type FormValues = Record<string, string | boolean>;
export type FieldErrors = Record<string, string>;
export type ReferenceRecord = { id: string; version: number } & Record<string, unknown>;

export function emptyValues(fields: readonly FieldDef[]): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    if (field.kind === 'checkbox') values[field.name] = field.defaultValue;
    else if (field.kind === 'number' && field.defaultValue !== undefined) {
      values[field.name] = String(field.defaultValue);
    } else values[field.name] = '';
  }
  return values;
}

export function recordToValues(fields: readonly FieldDef[], record: ReferenceRecord): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    const value = record[field.name];
    if (field.kind === 'checkbox') values[field.name] = value === true;
    else
      values[field.name] =
        typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  }
  return values;
}

function isBlank(value: string | boolean | undefined): boolean {
  return typeof value !== 'boolean' && (value ?? '').trim() === '';
}

/** Converts form strings into the JSON body the API expects. */
export function valuesToPayload(
  fields: readonly FieldDef[],
  values: FormValues,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = values[field.name];
    switch (field.kind) {
      case 'checkbox':
        payload[field.name] = raw === true;
        break;
      case 'number':
        payload[field.name] = isBlank(raw) ? (field.required ? undefined : null) : Number(raw);
        break;
      case 'select':
        payload[field.name] = isBlank(raw) ? (field.required ? undefined : null) : raw;
        break;
      case 'text':
      case 'textarea': {
        const text = typeof raw === 'string' ? raw.trim() : '';
        payload[field.name] = field.upperCase ? text.toUpperCase() : text;
        break;
      }
    }
  }
  return payload;
}

function normalise(value: unknown): unknown {
  return value === '' || value === undefined ? null : value;
}

/** Only the fields that differ from the saved record, so PATCH sends a minimal change. */
export function changedFields(
  payload: Record<string, unknown>,
  record: ReferenceRecord,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(payload).filter(([key, value]) => normalise(value) !== normalise(record[key])),
  );
}

function requiredMessage(field: FieldDef): string {
  return field.kind === 'select'
    ? `Choose a ${field.label.toLowerCase()}.`
    : `Enter a ${field.label.toLowerCase()}.`;
}

/**
 * Checks a form with the same Zod schema the API uses, so users see the server's rules
 * before they submit. Returns an empty object when valid.
 */
export function validate(
  fields: readonly FieldDef[],
  schema: ZodObject,
  values: FormValues,
  mode: 'create' | 'update',
): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of fields) {
    if ('required' in field && field.required && isBlank(values[field.name])) {
      errors[field.name] = requiredMessage(field);
    }
  }
  const payload = valuesToPayload(fields, values);
  const result = (mode === 'create' ? schema : schema.partial()).safeParse(payload);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? '');
      if (key && !errors[key]) errors[key] = issue.message;
    }
  }
  return errors;
}

/** Maps the API's VALIDATION_FAILED details onto form fields. */
export function detailsToFieldErrors(details: readonly ErrorDetail[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const detail of details) {
    if (detail.field !== '(root)' && !errors[detail.field]) errors[detail.field] = detail.issue;
  }
  return errors;
}

import { z } from 'zod';

export const uuidSchema = z.uuid({ message: 'Must be a valid id.' });

/** Trimmed text with a length range. Empty strings are rejected, not stored. */
export function text(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min, `Must be at least ${min} characters.`)
    .max(max, `Must be at most ${max} characters.`);
}

/** Optional free text: blank input becomes null so the database never stores "". */
export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters.`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();
}

export const isoDateSchema = z.iso.date({ message: 'Use the format YYYY-MM-DD.' });

export interface ListMeta {
  total: number;
}

export interface ListResponse<T> {
  data: T[];
  meta: ListMeta;
}

export interface ItemResponse<T> {
  data: T;
}

/** Every editable record carries these. `version` is sent back in If-Match when updating. */
export interface RecordMeta {
  id: string;
  created_at: string;
  updated_at: string;
  version: number;
}

import type { Request } from 'express';
import { z } from 'zod';
import { AppError } from './errors';

const idSchema = z.uuid();
const IF_MATCH_PATTERN = /^(?:W\/)?"?(\d{1,9})"?$/;

/** Strong ETag carrying a record version, echoed back by clients in If-Match. */
export function etag(version: number): string {
  return `"${version}"`;
}

/**
 * Reads a uuid route parameter. Anything that is not a uuid cannot name a record, so it is a
 * 404 rather than a validation error: the client asked for something that does not exist.
 */
export function parseIdParam(req: Request, name = 'id', what = 'resource'): string {
  const parsed = idSchema.safeParse(req.params[name]);
  if (!parsed.success) throw new AppError('NOT_FOUND', `The requested ${what} was not found.`);
  return parsed.data;
}

/** The version the client is editing. Missing gets 428 so blind overwrites are impossible. */
export function parseIfMatch(req: Request): number {
  const header = req.get('if-match');
  if (!header) {
    throw new AppError(
      'PRECONDITION_REQUIRED',
      'Send the If-Match header with the version you are editing.',
    );
  }
  const match = IF_MATCH_PATTERN.exec(header.trim());
  if (!match?.[1]) {
    throw new AppError('MALFORMED_REQUEST', 'If-Match must be a record version such as "3".');
  }
  return Number(match[1]);
}

/** Express leaves req.body undefined when nothing was sent; schemas expect an object. */
export function bodyOf(req: Request): unknown {
  return (req.body as unknown) ?? {};
}

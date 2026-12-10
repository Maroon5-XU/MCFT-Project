import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Gives every request a server-generated id. It is returned in a response header and in every
 * error body so a user can quote it and we can find the matching log line.
 * Incoming ids are ignored so clients cannot inject values into our logs.
 */
export const requestId: RequestHandler = (_req, res, next) => {
  const id = `req_${randomUUID()}`;
  res.locals.requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
};

export function getRequestId(locals: Record<string, unknown>): string {
  return typeof locals.requestId === 'string' ? locals.requestId : 'req_unknown';
}

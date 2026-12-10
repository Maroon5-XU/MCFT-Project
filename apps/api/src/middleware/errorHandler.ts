import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import type { ApiErrorBody, ErrorCode, ErrorDetail } from '@mcft/shared';
import { ERROR_STATUS } from '@mcft/shared';
import { mapDatabaseError } from '../db/errors';
import { AppError } from '../errors';
import { getRequestId } from './requestId';

/** Errors raised by express.json() carry a `type` describing what went wrong. */
function bodyParserCode(err: unknown): ErrorCode | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err)) return undefined;
  switch (err.type) {
    case 'entity.parse.failed':
    case 'encoding.unsupported':
    case 'charset.unsupported':
    case 'request.aborted':
      return 'MALFORMED_REQUEST';
    case 'entity.too.large':
      return 'PAYLOAD_TOO_LARGE';
    default:
      return undefined;
  }
}

const BODY_PARSER_MESSAGES: Partial<Record<ErrorCode, string>> = {
  MALFORMED_REQUEST: 'The request body could not be read. Send valid JSON.',
  PAYLOAD_TOO_LARGE: 'The request body is too large.',
};

function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : '(root)',
    issue: issue.message,
  }));
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND', 'The requested resource was not found.'));
};

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    const requestId = getRequestId(res.locals);
    let code: ErrorCode;
    let message: string;
    let details: ErrorDetail[] | undefined;

    const parserCode = bodyParserCode(err);
    const databaseError = mapDatabaseError(err);
    if (err instanceof AppError) {
      ({ code, message, details } = err);
    } else if (databaseError) {
      ({ code, message, details } = databaseError);
    } else if (err instanceof ZodError) {
      code = 'VALIDATION_FAILED';
      message = 'Required fields are missing or invalid.';
      details = zodDetails(err);
    } else if (parserCode) {
      code = parserCode;
      message = BODY_PARSER_MESSAGES[parserCode] ?? 'The request could not be processed.';
    } else {
      code = 'INTERNAL_ERROR';
      message =
        'Something went wrong on our side. Try again, and quote the request id if it continues.';
      logger.error({ err, requestId }, 'Unhandled error');
    }

    const body: ApiErrorBody = {
      error: { code, message, ...(details ? { details } : {}), request_id: requestId },
    };
    res.status(ERROR_STATUS[code]).json(body);
  };
}

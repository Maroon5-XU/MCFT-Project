import { ERROR_STATUS, type ErrorCode, type ErrorDetail } from '@mcft/shared';

/**
 * An error that is safe to show to the client. Anything thrown that is not an AppError
 * becomes a generic 500 so internal details never leak.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: ErrorDetail[] | undefined;

  constructor(code: ErrorCode, message: string, details?: ErrorDetail[]) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
  }
}

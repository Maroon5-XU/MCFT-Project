import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ERROR_STATUS, apiErrorBodySchema } from './errors';

describe('error contract', () => {
  it('maps every error code to a 4xx or 5xx status', () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_STATUS[code]).toBeGreaterThanOrEqual(400);
      expect(ERROR_STATUS[code]).toBeLessThan(600);
    }
  });

  it('accepts the documented validation error shape', () => {
    const body = {
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Required fields are missing or invalid.',
        details: [{ field: 'expires_on', issue: 'expires_on must be after issued_on.' }],
        request_id: 'req_123',
      },
    };
    expect(apiErrorBodySchema.parse(body)).toEqual(body);
  });

  it('rejects an unknown error code', () => {
    const result = apiErrorBodySchema.safeParse({
      error: { code: 'OOPS', message: 'x', request_id: 'r' },
    });
    expect(result.success).toBe(false);
  });
});

import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiErrorBodySchema } from '@mcft/shared';
import { AppError } from '../src/errors';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestId } from '../src/middleware/requestId';
import { testLogger } from './helpers';

function appThatThrows(error: unknown) {
  const app = express();
  app.use(requestId);
  app.get('/boom', () => {
    throw error;
  });
  app.use(errorHandler(testLogger));
  return app;
}

describe('errorHandler', () => {
  it('hides internal details of unexpected errors', async () => {
    const res = await request(appThatThrows(new Error('password=hunter2 at db.ts:12'))).get(
      '/boom',
    );

    expect(res.status).toBe(500);
    const body = apiErrorBodySchema.parse(res.body);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(JSON.stringify(res.body)).not.toContain('db.ts');
  });

  it('maps Zod errors to VALIDATION_FAILED with field details', async () => {
    const schema = z.object({ issued_on: z.iso.date(), level: z.number().int().min(1).max(5) });
    const parsed = schema.safeParse({ issued_on: '2026-13-40', level: 9 });
    if (parsed.success) throw new Error('expected validation to fail');

    const res = await request(appThatThrows(parsed.error)).get('/boom');

    expect(res.status).toBe(422);
    const body = apiErrorBodySchema.parse(res.body);
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(body.error.details?.map((d) => d.field).sort()).toEqual(['issued_on', 'level']);
  });

  it('passes AppError code, message and details through', async () => {
    const error = new AppError('CONFLICT', 'This record was already decided.', [
      { field: 'verification_status', issue: 'is verified' },
    ]);
    const res = await request(appThatThrows(error)).get('/boom');

    expect(res.status).toBe(409);
    expect(apiErrorBodySchema.parse(res.body).error).toMatchObject({
      code: 'CONFLICT',
      message: 'This record was already decided.',
      details: [{ field: 'verification_status', issue: 'is verified' }],
    });
  });
});

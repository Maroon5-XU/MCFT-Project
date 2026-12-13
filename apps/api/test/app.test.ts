import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { apiErrorBodySchema, healthResponseSchema } from '@mcft/shared';
import { createApp } from '../src/app';
import { createDb, databaseSsl } from '../src/db';
import {
  ALLOWED_ORIGIN,
  bearerFor,
  createTestContext,
  testConfig,
  testLogger,
  testVerifyToken,
} from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.destroy());

describe('GET /api/v1/health', () => {
  it('returns ok with a request id', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body).data.status).toBe('ok');
    expect(res.headers['x-request-id']).toMatch(/^req_[0-9a-f-]{36}$/);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('ignores a client-supplied request id', async () => {
    const res = await request(app).get('/api/v1/health').set('X-Request-Id', 'client-chosen-id');
    expect(res.headers['x-request-id']).not.toBe('client-chosen-id');
    expect(res.headers['x-request-id']).toMatch(/^req_/);
  });

  it('sends security headers and hides the framework', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('CORS', () => {
  it('allows the configured web origin', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', ALLOWED_ORIGIN);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
  });

  it('does not allow other origins', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('error responses', () => {
  it('returns NOT_FOUND in the standard shape for unknown routes', async () => {
    const res = await request(app).get('/nope');

    expect(res.status).toBe(404);
    const body = apiErrorBodySchema.parse(res.body);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.request_id).toBe(res.headers['x-request-id']);
  });

  it('returns MALFORMED_REQUEST for invalid JSON', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"name": ');

    expect(res.status).toBe(400);
    expect(apiErrorBodySchema.parse(res.body).error.code).toBe('MALFORMED_REQUEST');
  });

  it('returns PAYLOAD_TOO_LARGE for bodies over 100 KB', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(110 * 1024) }));

    expect(res.status).toBe(413);
    expect(apiErrorBodySchema.parse(res.body).error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('database connection loss', () => {
  it('survives the server closing an idle connection', async () => {
    const { db: local } = createTestContext();
    const { sql } = await import('kysely');
    const pid = (await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(local)).rows[0]
      ?.pid;
    expect(pid).toBeTypeOf('number');

    // Kill the pooled connection from another session, as a database restart would.
    await sql`select pg_terminate_backend(${pid})`.execute(db).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 100));

    const again = await sql<{ ok: number }>`select 1 as ok`.execute(local);
    expect(again.rows[0]?.ok).toBe(1);
    await local.destroy();
  });
});

describe('database role limits', () => {
  it('applies the statement and idle-transaction timeouts to the API role', async () => {
    const { sql } = await import('kysely');
    // Set on the role (not per connection), so they also hold behind a transaction pooler.
    const timeouts = await sql<{ statement: string; idle: string }>`
      select current_setting('statement_timeout') as statement,
             current_setting('idle_in_transaction_session_timeout') as idle`.execute(db);
    expect(timeouts.rows[0]).toEqual({ statement: '10s', idle: '30s' });
  });
});

describe('databaseSsl', () => {
  it('stays off without a CA certificate', () => {
    expect(databaseSsl(undefined)).toBeUndefined();
  });

  it('verifies the server and restores newlines escaped by hosting dashboards', () => {
    const pem = '-----BEGIN CERTIFICATE-----\\nMIIB\\n-----END CERTIFICATE-----';
    expect(databaseSsl(pem)).toEqual({
      ca: '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----',
      rejectUnauthorized: true,
    });
  });
});

describe('rate limiting', () => {
  it('limits each signed-in user separately, with the standard error shape', async () => {
    const config = testConfig({ RATE_LIMIT_PER_USER: '10', RATE_LIMIT_PER_IP: '1000' });
    const limitedDb = createDb(config.DATABASE_URL, 2, testLogger);
    const limited = createApp({
      config,
      logger: testLogger,
      db: limitedDb,
      verifyToken: testVerifyToken,
      storage: null,
    });
    try {
      const hr = await bearerFor('hr');
      const manager = await bearerFor('manager');
      for (let i = 0; i < 10; i += 1) {
        expect((await request(limited).get('/api/v1/me').set('Authorization', hr)).status).toBe(
          200,
        );
      }
      const refused = await request(limited).get('/api/v1/me').set('Authorization', hr);
      expect(refused.status).toBe(429);
      expect((refused.body as { error: { code: string } }).error.code).toBe('RATE_LIMITED');

      // Another person behind the same address (an office network) is unaffected.
      expect((await request(limited).get('/api/v1/me').set('Authorization', manager)).status).toBe(
        200,
      );
    } finally {
      await limitedDb.destroy();
    }
  });
});

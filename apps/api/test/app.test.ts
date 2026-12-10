import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { apiErrorBodySchema, healthResponseSchema } from '@mcft/shared';
import { ALLOWED_ORIGIN, createTestContext } from './helpers';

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

import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { apiErrorBodySchema, type Me } from '@mcft/shared';
import { createTokenVerifier, InvalidTokenError } from '../src/auth/tokens';
import { DEMO_USERS } from '../scripts/demo-users';
import { TEST_ONLY_USERS } from './db';
import { TEST_ISSUER, createTestContext, demoUser, signToken } from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.destroy());

async function getMe(authorization?: string) {
  const req = request(app).get('/api/v1/me');
  return authorization ? req.set('Authorization', authorization) : req;
}

function errorCode(body: unknown) {
  return apiErrorBodySchema.parse(body).error.code;
}

describe('authentication', () => {
  it('rejects a request without a token', async () => {
    const res = await getMe();
    expect(res.status).toBe(401);
    expect(errorCode(res.body)).toBe('UNAUTHENTICATED');
  });

  it('rejects a malformed Authorization header', async () => {
    for (const header of ['Bearer', 'Basic abc', 'Bearer not-a-jwt', 'bearer a.b.c d']) {
      const res = await getMe(header);
      expect(res.status, header).toBe(401);
    }
  });

  it('rejects an expired token', async () => {
    const token = await signToken(demoUser('admin').id, { expiresIn: -120 });
    expect((await getMe(`Bearer ${token}`)).status).toBe(401);
  });

  it('rejects a token from another issuer or for another audience', async () => {
    const id = demoUser('admin').id;
    const otherIssuer = await signToken(id, { issuer: 'https://evil.example/auth/v1' });
    const otherAudience = await signToken(id, { audience: 'service_role' });
    expect((await getMe(`Bearer ${otherIssuer}`)).status).toBe(401);
    expect((await getMe(`Bearer ${otherAudience}`)).status).toBe(401);
  });

  it('rejects a token with a tampered payload', async () => {
    const token = await signToken(demoUser('employee').id);
    const [header, , signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ sub: demoUser('admin').id, aud: 'authenticated', iss: TEST_ISSUER }),
    ).toString('base64url');
    expect((await getMe(`Bearer ${header}.${forged}.${signature}`)).status).toBe(401);
  });

  it('rejects HS256 tokens unless a legacy secret is configured', async () => {
    const secret = new TextEncoder().encode('x'.repeat(40));
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(TEST_ISSUER)
      .setAudience('authenticated')
      .setSubject(demoUser('admin').id)
      .setExpirationTime('5m')
      .sign(secret);
    expect((await getMe(`Bearer ${token}`)).status).toBe(401);
  });

  it('accepts HS256 tokens signed with the configured legacy secret', async () => {
    const secretText = 'y'.repeat(40);
    const verify = createTokenVerifier({
      issuer: TEST_ISSUER,
      audience: 'authenticated',
      keys: () => Promise.reject(new Error('no JWKS in this test')),
      hs256Secret: secretText,
    });
    const userId = demoUser('hr').id;
    const token = await new SignJWT({ email: 'hr@example.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(TEST_ISSUER)
      .setAudience('authenticated')
      .setSubject(userId)
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(secretText));

    await expect(verify(token)).resolves.toEqual({ userId, email: 'hr@example.com' });
    await expect(verify(`${token}x`)).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it('forbids a signed-in user who has no account in this system', async () => {
    const token = await signToken(TEST_ONLY_USERS.noAccess);
    const res = await getMe(`Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('FORBIDDEN');
  });

  it('forbids a disabled account', async () => {
    const token = await signToken(TEST_ONLY_USERS.disabled);
    expect((await getMe(`Bearer ${token}`)).status).toBe(403);
  });

  it('forbids an account whose employee record was deactivated', async () => {
    const token = await signToken(TEST_ONLY_USERS.leaver);
    expect((await getMe(`Bearer ${token}`)).status).toBe(403);
  });

  it('returns 401, not 404, for unknown API routes when signed out', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/me', () => {
  it.each(DEMO_USERS.map((user) => [user.email, user] as const))(
    'describes %s',
    async (_email, user) => {
      const token = await signToken(user.id, { email: user.email });
      const res = await getMe(`Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      const me = (res.body as { data: Me }).data;
      expect(me).toMatchObject({ id: user.id, email: user.email, role: user.role });
      expect(me.employee?.employee_no ?? null).toBe(user.employeeNo);
      expect(me.managed_department_ids).toHaveLength(user.managedDepartments.length);
    },
  );

  it('gives a manager only the departments they manage', async () => {
    const manager = demoUser('manager', 'paolo.dimaculangan@example.com');
    const token = await signToken(manager.id);
    const me = ((await getMe(`Bearer ${token}`)).body as { data: Me }).data;

    const tech = await db
      .selectFrom('departments')
      .select('id')
      .where('code', '=', 'TECH')
      .executeTakeFirstOrThrow();
    expect(me.managed_department_ids).toEqual([tech.id]);
    expect(me.employee?.department.name).toBeTruthy();
  });

  it('records when the user was last seen', async () => {
    const user = demoUser('employee');
    await getMe(`Bearer ${await signToken(user.id)}`);
    await expect
      .poll(async () => {
        const row = await db
          .selectFrom('app_users')
          .select(['last_seen_at', 'version'])
          .where('id', '=', user.id)
          .executeTakeFirstOrThrow();
        return row;
      })
      .toMatchObject({ last_seen_at: expect.any(Date) as unknown, version: 1 });
  });
});

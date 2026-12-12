/**
 * LOCAL DEVELOPMENT ONLY. A tiny stand-in for Supabase Auth (and Storage, see dev-storage.ts)
 * so the app can run without Docker or a hosted project. It signs in the demo accounts from demo-users.ts with DEMO_USER_PASSWORD
 * and issues ES256 tokens shaped like Supabase's, published on the same JWKS path, so the API
 * verifies them with exactly the code it uses in production.
 *
 * Run: pnpm --filter @mcft/api dev:auth   (then set SUPABASE_URL=http://localhost:54321)
 */
import { randomBytes, randomUUID } from 'node:crypto';
import express, { type Response } from 'express';
import { SignJWT, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { loadLocalEnvFile } from '../src/env';
import { DEMO_USERS, type DemoUser } from './demo-users';
import { devStorageRouter } from './dev-storage';

loadLocalEnvFile();

if (process.env.NODE_ENV === 'production') {
  throw new Error('The dev auth server must never run in production.');
}

const PORT = Number(process.env.DEV_AUTH_PORT ?? 54321);
const BASE_URL = `http://localhost:${PORT}`;
const ISSUER = `${BASE_URL}/auth/v1`;
const PASSWORD = process.env.DEMO_USER_PASSWORD ?? 'demo-password';
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? 'local-dev-secret-key-not-for-production';
const TOKEN_TTL_SECONDS = 3600;
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim());

const KEY_ID = randomUUID();
const { publicKey, privateKey } = await generateKeyPair('ES256');
const publicJwk = { ...(await exportJWK(publicKey)), kid: KEY_ID, alg: 'ES256', use: 'sig' };

/** Refresh token -> user id. In memory: restarting the server signs everyone out. */
const refreshTokens = new Map<string, string>();

function userBody(user: DemoUser) {
  const now = new Date().toISOString();
  return {
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: now,
    phone: '',
    confirmed_at: now,
    last_sign_in_at: now,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [],
    created_at: now,
    updated_at: now,
    is_anonymous: false,
  };
}

async function sessionBody(user: DemoUser) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const accessToken = await new SignJWT({
    email: user.email,
    role: 'authenticated',
    aal: 'aal1',
    session_id: randomUUID(),
    is_anonymous: false,
  })
    .setProtectedHeader({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' })
    .setIssuer(ISSUER)
    .setAudience('authenticated')
    .setSubject(user.id)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + TOKEN_TTL_SECONDS)
    .sign(privateKey);
  const refreshToken = randomBytes(24).toString('base64url');
  refreshTokens.set(refreshToken, user.id);
  return {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: TOKEN_TTL_SECONDS,
    expires_at: issuedAt + TOKEN_TTL_SECONDS,
    refresh_token: refreshToken,
    user: userBody(user),
  };
}

function authError(res: Response, status: number, errorCode: string, message: string): void {
  res.status(status).json({ code: status, error_code: errorCode, msg: message });
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': req.get('access-control-request-headers') ?? '*',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    });
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Storage routes parse their own bodies (raw file uploads up to 5 MB).
app.use(devStorageRouter({ secretKey: SECRET_KEY }));
app.use(express.json({ limit: '10kb' }));

app.get('/auth/v1/.well-known/jwks.json', (_req, res) => {
  res.json({ keys: [publicJwk] });
});

app.post('/auth/v1/token', async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (req.query.grant_type === 'password') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const user = DEMO_USERS.find((candidate) => candidate.email === email);
    if (!user || body.password !== PASSWORD) {
      authError(res, 400, 'invalid_credentials', 'Invalid login credentials');
      return;
    }
    res.json(await sessionBody(user));
    return;
  }
  if (req.query.grant_type === 'refresh_token') {
    const token = typeof body.refresh_token === 'string' ? body.refresh_token : '';
    const userId = refreshTokens.get(token);
    refreshTokens.delete(token);
    const user = DEMO_USERS.find((candidate) => candidate.id === userId);
    if (!user) {
      authError(
        res,
        400,
        'refresh_token_not_found',
        'Invalid Refresh Token: Refresh Token Not Found',
      );
      return;
    }
    res.json(await sessionBody(user));
    return;
  }
  authError(res, 400, 'unsupported_grant_type', 'Unsupported grant type');
});

app.get('/auth/v1/user', async (req, res) => {
  const token = req.get('authorization')?.replace(/^Bearer /, '') ?? '';
  try {
    const { payload } = await jwtVerify(token, publicKey, { issuer: ISSUER });
    const user = DEMO_USERS.find((candidate) => candidate.id === payload.sub);
    if (!user) throw new Error('unknown user');
    res.json(userBody(user));
  } catch {
    authError(res, 401, 'bad_jwt', 'invalid JWT');
  }
});

app.post('/auth/v1/logout', (_req, res) => {
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`Dev auth and storage server on ${BASE_URL} (local development only).`);
  console.log(`Demo accounts (password from DEMO_USER_PASSWORD, default "demo-password"):`);
  for (const user of DEMO_USERS) console.log(`  ${user.role.padEnd(8)} ${user.email}`);
});

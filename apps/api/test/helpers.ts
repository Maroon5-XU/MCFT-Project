import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import type { AppRole } from '@mcft/shared';
import { createApp } from '../src/app';
import { createTokenVerifier } from '../src/auth/tokens';
import { loadConfig, type Config } from '../src/config';
import { createDb, type Database } from '../src/db';
import { createLogger } from '../src/logger';
import type { EvidenceStorage } from '../src/storage';
import { DEMO_USERS, type DemoUser } from '../scripts/demo-users';
import { testDatabaseUrl } from './db';

export const ALLOWED_ORIGIN = 'http://localhost:5173';
export const TEST_SUPABASE_URL = 'http://localhost:54321';
export const TEST_ISSUER = `${TEST_SUPABASE_URL}/auth/v1`;

export function testConfig(overrides: Partial<NodeJS.ProcessEnv> = {}): Config {
  return loadConfig({
    NODE_ENV: 'test',
    CORS_ORIGINS: ALLOWED_ORIGIN,
    DATABASE_URL: testDatabaseUrl(),
    SUPABASE_URL: TEST_SUPABASE_URL,
    ...overrides,
  });
}

export const testLogger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });

// A signing key pair standing in for the Supabase project's, created fresh for each test file.
const { publicKey, privateKey } = await generateKeyPair('ES256');
const publicJwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'ES256' };

export const testVerifyToken = createTokenVerifier({
  issuer: TEST_ISSUER,
  audience: 'authenticated',
  keys: createLocalJWKSet({ keys: [publicJwk] }),
});

export interface TokenOptions {
  issuer?: string;
  audience?: string;
  /** Seconds from now; negative for an expired token. */
  expiresIn?: number;
  email?: string;
}

/** Signs an access token shaped like the ones Supabase Auth issues. */
export async function signToken(userId: string, options: TokenOptions = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email: options.email ?? 'someone@example.com', role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
    .setIssuer(options.issuer ?? TEST_ISSUER)
    .setAudience(options.audience ?? 'authenticated')
    .setSubject(userId)
    .setIssuedAt(now)
    .setExpirationTime(now + (options.expiresIn ?? 600))
    .sign(privateKey);
}

export function demoUser(role: AppRole, email?: string): DemoUser {
  const user = DEMO_USERS.find((u) => u.role === role && (!email || u.email === email));
  if (!user) throw new Error(`No demo user with role ${role}`);
  return user;
}

/** Authorization header value for a demo user of the given role. */
export async function bearerFor(role: AppRole): Promise<string> {
  const user = demoUser(role);
  return `Bearer ${await signToken(user.id, { email: user.email })}`;
}

export interface TestContext {
  app: ReturnType<typeof createApp>;
  db: Database;
}

export function createTestContext(storage: EvidenceStorage | null = null): TestContext {
  const config = testConfig();
  const db = createDb(config.DATABASE_URL, 4, testLogger);
  const app = createApp({ config, logger: testLogger, db, verifyToken: testVerifyToken, storage });
  return { app, db };
}

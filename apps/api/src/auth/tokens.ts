import {
  createRemoteJWKSet,
  errors as joseErrors,
  jwtVerify,
  type JWTVerifyGetKey,
  type JWTPayload,
} from 'jose';
import type { Config } from '../config';

export interface VerifiedToken {
  /** Supabase Auth user id (auth.users.id). */
  userId: string;
  email: string | null;
}

export type TokenVerifier = (token: string) => Promise<VerifiedToken>;

/** Thrown for any token that must not be trusted. The message is for logs, never the client. */
export class InvalidTokenError extends Error {
  constructor(reason: string, options?: { cause?: unknown }) {
    super(reason, options);
    this.name = 'InvalidTokenError';
  }
}

const ASYMMETRIC_ALGORITHMS = ['ES256', 'RS256'];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TokenVerifierOptions {
  issuer: string;
  audience: string;
  /** Resolves the public key for a token, from a JWKS. */
  keys: JWTVerifyGetKey;
  /** Legacy shared secret. When set, HS256 tokens are also accepted. */
  hs256Secret?: string;
}

function toVerifiedToken(payload: JWTPayload): VerifiedToken {
  const { sub } = payload;
  if (typeof sub !== 'string' || !UUID_PATTERN.test(sub)) {
    throw new InvalidTokenError('Token subject is not a user id');
  }
  const email = typeof payload.email === 'string' ? payload.email : null;
  return { userId: sub.toLowerCase(), email };
}

export function createTokenVerifier(options: TokenVerifierOptions): TokenVerifier {
  const secret = options.hs256Secret ? new TextEncoder().encode(options.hs256Secret) : undefined;
  const algorithms = secret ? [...ASYMMETRIC_ALGORITHMS, 'HS256'] : ASYMMETRIC_ALGORITHMS;

  const getKey: JWTVerifyGetKey = (header, token) => {
    if (header.alg === 'HS256' && secret) return secret;
    return options.keys(header, token);
  };

  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, getKey, {
        issuer: options.issuer,
        audience: options.audience,
        algorithms,
        // Small allowance for clock drift between Supabase and our host.
        clockTolerance: 30,
        requiredClaims: ['sub', 'exp'],
      });
      return toVerifiedToken(payload);
    } catch (err) {
      if (err instanceof InvalidTokenError) throw err;
      if (err instanceof joseErrors.JOSEError) {
        throw new InvalidTokenError(err.code, { cause: err });
      }
      // Network failures fetching the JWKS are server problems, not bad tokens.
      throw err;
    }
  };
}

/** Verifies Supabase Auth access tokens against the project's published signing keys. */
export function createSupabaseTokenVerifier(config: Config): TokenVerifier {
  const issuer = `${config.SUPABASE_URL}/auth/v1`;
  return createTokenVerifier({
    issuer,
    audience: 'authenticated',
    keys: createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`), {
      cooldownDuration: 30_000,
      cacheMaxAge: 10 * 60_000,
    }),
    ...(config.SUPABASE_JWT_SECRET ? { hs256Secret: config.SUPABASE_JWT_SECRET } : {}),
  });
}

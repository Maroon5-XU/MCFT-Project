import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .pipe(z.array(z.url()).min(1, 'CORS_ORIGINS needs at least one origin')),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  /**
   * Requests a minute from one IP address. Generous because a whole office shares one public
   * address; it only stops floods. Signed-in users also get a per-user limit.
   */
  RATE_LIMIT_PER_IP: z.coerce.number().int().min(10).max(100_000).default(1200),
  /** Requests a minute for one signed-in user. */
  RATE_LIMIT_PER_USER: z.coerce.number().int().min(10).max(100_000).default(300),
  /** Connection string for the mcft_api role (never the postgres superuser in production). */
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\/.+/, 'DATABASE_URL must be a postgres:// connection string'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  /** PEM CA certificate of a hosted database, which turns on verified TLS. Unset locally. */
  DATABASE_SSL_CA: z.string().min(1).optional(),
  /** Supabase project URL, e.g. https://abcd.supabase.co. Tokens are verified against its JWKS. */
  SUPABASE_URL: z
    .url()
    .transform((value) => value.replace(/\/+$/, ''))
    .pipe(z.string()),
  /** Only for projects still on the legacy shared HS256 secret. Leave unset for signing keys. */
  SUPABASE_JWT_SECRET: z
    .string()
    .min(32, 'SUPABASE_JWT_SECRET must be at least 32 characters')
    .optional(),
  /**
   * Secret (service role) key, used only to sign evidence upload and download URLs. Without it
   * the API runs, but evidence uploads answer 503.
   */
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  EVIDENCE_BUCKET: z
    .string()
    .regex(/^[a-z0-9][a-z0-9_-]{2,62}$/)
    .default('evidence'),
});

export type Config = z.infer<typeof envSchema>;

/** Validates environment variables once at startup so a misconfigured server fails fast. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

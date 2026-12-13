import { createApp } from './app';
import { createSupabaseTokenVerifier } from './auth/tokens';
import { loadConfig } from './config';
import { createDb, databaseSsl } from './db';
import { loadLocalEnvFile } from './env';
import { createLogger } from './logger';
import { createSupabaseStorage } from './storage';

/**
 * Builds the API from the environment: validated config, logger, database pool, storage and the
 * Express app. Shared by the long-running server (server.ts) and the Vercel Function (handler.ts).
 */
export function bootstrap() {
  loadLocalEnvFile();
  const config = loadConfig();
  const logger = createLogger(config);
  const db = createDb(
    config.DATABASE_URL,
    config.DATABASE_POOL_MAX,
    logger,
    databaseSsl(config.DATABASE_SSL_CA),
  );
  const storage = config.SUPABASE_SECRET_KEY
    ? createSupabaseStorage({
        url: config.SUPABASE_URL,
        secretKey: config.SUPABASE_SECRET_KEY,
        bucket: config.EVIDENCE_BUCKET,
      })
    : null;
  if (!storage) logger.warn('SUPABASE_SECRET_KEY is not set: evidence uploads are disabled');
  const app = createApp({
    config,
    logger,
    db,
    verifyToken: createSupabaseTokenVerifier(config),
    storage,
  });
  return { config, logger, db, app };
}

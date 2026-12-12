import { createApp } from './app';
import { createSupabaseTokenVerifier } from './auth/tokens';
import { loadConfig } from './config';
import { createDb } from './db';
import { loadLocalEnvFile } from './env';
import { createLogger } from './logger';
import { createSupabaseStorage } from './storage';

loadLocalEnvFile();
const config = loadConfig();
const logger = createLogger(config);
const db = createDb(config.DATABASE_URL, config.DATABASE_POOL_MAX, logger);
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

const server = app.listen(config.API_PORT, () => {
  logger.info({ port: config.API_PORT }, 'API listening');
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Shutting down');
  server.close((err) => {
    void db.destroy().finally(() => {
      if (err) {
        logger.error({ err }, 'Error during shutdown');
        process.exit(1);
      }
      process.exit(0);
    });
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

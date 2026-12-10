import { loadConfig, type Config } from '../src/config';
import { createLogger } from '../src/logger';

export const ALLOWED_ORIGIN = 'http://localhost:5173';

export function testConfig(overrides: Partial<NodeJS.ProcessEnv> = {}): Config {
  return loadConfig({ NODE_ENV: 'test', CORS_ORIGINS: ALLOWED_ORIGIN, ...overrides });
}

export const testLogger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });

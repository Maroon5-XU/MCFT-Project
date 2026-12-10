import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Loads the repository-root .env file for local development, if there is one.
 * Hosted environments set real environment variables instead, and those always win.
 * Works from both src/ (tsx) and dist/ (built), which sit at the same depth.
 */
export function loadLocalEnvFile(): void {
  const envPath = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

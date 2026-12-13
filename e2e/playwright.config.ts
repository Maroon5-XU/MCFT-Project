import { defineConfig, devices } from '@playwright/test';

/*
 * Runs the real web app, API and local auth stand-in on their own ports against a throwaway
 * database (mcft_e2e), so the suite never touches development data or running dev servers.
 * Needs the local Postgres on port 54322 (see README).
 */
const PORTS = { web: 5180, api: 4180, auth: 54380 };
const WEB_URL = `http://localhost:${PORTS.web}`;
const AUTH_URL = `http://localhost:${PORTS.auth}`;
const DATABASE = 'mcft_e2e';

/** Values shared by the servers; everything else comes from the repository .env. */
const env = {
  NODE_ENV: 'development',
  LOG_LEVEL: 'warn',
  CORS_ORIGINS: WEB_URL,
  SUPABASE_URL: AUTH_URL,
  SUPABASE_SECRET_KEY: 'local-dev-secret-key-not-for-production',
  DEMO_USER_PASSWORD: 'demo-password',
  DATABASE_URL: `postgres://mcft_api:mcft_api_local@localhost:54322/${DATABASE}`,
  LOCAL_DB_NAME: DATABASE,
  // One test user browses every screen in quick succession; real limits would refuse that.
  RATE_LIMIT_PER_IP: '50000',
  RATE_LIMIT_PER_USER: '50000',
};

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 60_000,
  use: {
    baseURL: WEB_URL,
    trace: 'off',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
    // A pre-installed browser can be used instead of `playwright install`.
    launchOptions: process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH }
      : {},
  },
  webServer: [
    {
      command: 'pnpm --filter @mcft/api dev:auth',
      url: `${AUTH_URL}/auth/v1/.well-known/jwks.json`,
      env: { ...env, DEV_AUTH_PORT: String(PORTS.auth) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @mcft/api exec tsx src/server.ts',
      url: `http://localhost:${PORTS.api}/api/v1/health`,
      env: { ...env, API_PORT: String(PORTS.api) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `pnpm --filter @mcft/web exec vite --port ${PORTS.web} --strictPort --bypass-lock`,
      url: WEB_URL,
      env: {
        VITE_SUPABASE_URL: AUTH_URL,
        VITE_SUPABASE_PUBLISHABLE_KEY: 'local-dev-publishable-key',
        MCFT_API_PROXY_TARGET: `http://localhost:${PORTS.api}`,
      },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});

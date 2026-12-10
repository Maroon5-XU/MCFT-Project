import { withDatabase } from '../scripts/local-db';

/*
 * Integration tests run against a throwaway database on the local Postgres server that
 * `supabase start` provides (port 54322), or the Postgres service in CI.
 */
export const TEST_ADMIN_URL =
  process.env.TEST_DB_ADMIN_URL ?? 'postgres://postgres:postgres@localhost:54322/postgres';
export const TEST_DB_NAME = 'mcft_test';
export const TEST_API_PASSWORD = 'mcft_api_test';

/** The API connects as mcft_api, exactly as in production, so missing grants fail tests. */
export function testDatabaseUrl(): string {
  const url = new URL(withDatabase(TEST_ADMIN_URL, TEST_DB_NAME));
  url.username = 'mcft_api';
  url.password = TEST_API_PASSWORD;
  return url.toString();
}

/** Accounts that exist only in the test database, for the access-denied cases. */
export const TEST_ONLY_USERS = {
  /** Has an auth account but no app_users row. */
  noAccess: '00000000-0000-4000-8000-00000000b001',
  /** app_users row marked inactive. */
  disabled: '00000000-0000-4000-8000-00000000b002',
  /** Active account whose employee record HR has deactivated. */
  leaver: '00000000-0000-4000-8000-00000000b003',
} as const;

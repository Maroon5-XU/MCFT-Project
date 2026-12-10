/**
 * Rebuilds a local development database: Supabase shim, migrations, synthetic seed and demo
 * accounts. Usage: pnpm db:reset [--no-seed]. Never points at a hosted database.
 */
import { loadLocalEnvFile } from '../src/env';
import { resetLocalDatabase } from './local-db';

loadLocalEnvFile();

const adminUrl =
  process.env.LOCAL_DB_ADMIN_URL ?? 'postgres://postgres:postgres@localhost:54322/postgres';
const database = process.env.LOCAL_DB_NAME ?? 'mcft_dev';
const apiPassword = process.env.LOCAL_DB_API_PASSWORD ?? 'mcft_api_local';
const seed = !process.argv.includes('--no-seed');

await resetLocalDatabase({ adminUrl, database, seed, apiPassword });
console.log(`Database ${database} rebuilt${seed ? ' with synthetic seed data' : ''}.`);

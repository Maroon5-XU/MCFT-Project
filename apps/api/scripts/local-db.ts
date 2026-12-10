import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { DEMO_USERS } from './demo-users';

const SUPABASE_DIR = new URL('../../../supabase/', import.meta.url);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const DATABASE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

/** These helpers drop databases, so they refuse anything that is not on this machine. */
export function assertLocalDatabase(connectionString: string): void {
  const { hostname } = new URL(connectionString);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`Refusing to touch a non-local database (${hostname}).`);
  }
}

async function readSql(relativePath: string): Promise<string> {
  return readFile(new URL(relativePath, SUPABASE_DIR), 'utf8');
}

async function migrationFiles(): Promise<string[]> {
  const files = await readdir(new URL('migrations/', SUPABASE_DIR));
  return files.filter((file) => file.endsWith('.sql')).sort();
}

export function withDatabase(connectionString: string, database: string): string {
  const url = new URL(connectionString);
  url.pathname = `/${database}`;
  return url.toString();
}

export interface ResetOptions {
  /** Superuser connection to any database on the local server, usually /postgres. */
  adminUrl: string;
  database: string;
  seed: boolean;
  /** Password that lets the mcft_api role sign in locally. */
  apiPassword: string;
}

/** Drops and recreates a local database with the Supabase shim, every migration and the seed. */
export async function resetLocalDatabase(options: ResetOptions): Promise<void> {
  assertLocalDatabase(options.adminUrl);
  if (!DATABASE_NAME.test(options.database)) {
    throw new Error(`Invalid database name: ${options.database}`);
  }

  const admin = new pg.Client({ connectionString: options.adminUrl });
  await admin.connect();
  try {
    await admin.query(`drop database if exists ${options.database} with (force)`);
    await admin.query(`create database ${options.database}`);
  } finally {
    await admin.end();
  }

  const client = new pg.Client({
    connectionString: withDatabase(options.adminUrl, options.database),
  });
  await client.connect();
  try {
    await client.query(await readSql('tests/local-bootstrap.sql'));
    for (const file of await migrationFiles()) {
      await client.query(await readSql(`migrations/${file}`));
    }
    if (options.seed) {
      await client.query(await readSql('seed.sql'));
      await insertLocalDemoUsers(client);
    }
    await client.query(
      `alter role mcft_api with login password ${client.escapeLiteral(options.apiPassword)}`,
    );
  } finally {
    await client.end();
  }
}

/** Upserts app_users rows and manager scopes for the demo accounts. Works on any database. */
export async function upsertAppUsers(
  client: pg.ClientBase,
  users: readonly {
    id: string;
    role: string;
    employeeNo: string | null;
    managedDepartments: readonly string[];
  }[],
): Promise<void> {
  for (const user of users) {
    const result = await client.query(
      `insert into public.app_users (id, role, employee_id)
       select $1::uuid, $2::public.app_role,
              (select id from public.employees where employee_no = $3::text)
       on conflict (id) do update
         set role = excluded.role, employee_id = excluded.employee_id, is_active = true`,
      [user.id, user.role, user.employeeNo],
    );
    if (result.rowCount !== 1) throw new Error(`Could not save app user ${user.id}`);
    await client.query('delete from public.manager_scopes where user_id = $1', [user.id]);
    await client.query(
      `insert into public.manager_scopes (user_id, department_id)
       select $1::uuid, id from public.departments where code = any($2::text[])`,
      [user.id, user.managedDepartments],
    );
  }
}

/** Local and CI only: creates the demo accounts in the auth.users shim, then their app users. */
export async function insertLocalDemoUsers(client: pg.ClientBase): Promise<void> {
  for (const user of DEMO_USERS) {
    await client.query(
      'insert into auth.users (id, email) values ($1, $2) on conflict (id) do update set email = excluded.email',
      [user.id, user.email],
    );
  }
  await upsertAppUsers(client, DEMO_USERS);
}

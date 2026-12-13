/**
 * Creates the demo sign-in accounts on a hosted Supabase project and links them to the
 * invented employees from supabase/seed.sql. Safe to run more than once.
 *
 * Needs, in the environment or the root .env file:
 *   SUPABASE_URL          https://<project>.supabase.co
 *   SUPABASE_SECRET_KEY   secret (service role) key; never commit it or expose it to the browser
 *   DEMO_USER_PASSWORD    at least 10 characters, shared with the demo team only
 *   DATABASE_URL          connection that can write public.app_users (the mcft_api role)
 *   DATABASE_SSL_CA       optional: the project's CA certificate, for a verified TLS connection
 */
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { z } from 'zod';
import { databaseSsl } from '../src/db';
import { loadLocalEnvFile } from '../src/env';
import { DEMO_USERS } from './demo-users';
import { upsertAppUsers } from './local-db';

loadLocalEnvFile();

const env = z
  .object({
    SUPABASE_URL: z.url(),
    SUPABASE_SECRET_KEY: z.string().min(20),
    DEMO_USER_PASSWORD: z.string().min(10),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
    DATABASE_SSL_CA: z.string().min(1).optional(),
  })
  .parse(process.env);

// The local default is public in .env.example; a hosted project is reachable by anyone.
if (
  env.DEMO_USER_PASSWORD === 'demo-password' &&
  !/localhost|127\.0\.0\.1/.test(env.SUPABASE_URL)
) {
  throw new Error(
    'Choose a private DEMO_USER_PASSWORD for a hosted project, not the local default.',
  );
}

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: existing, error: listError } = await supabase.auth.admin.listUsers({
  perPage: 1000,
});
if (listError) throw listError;
const existingIds = new Map(existing.users.map((user) => [user.email?.toLowerCase(), user.id]));

const linked = [];
for (const demo of DEMO_USERS) {
  let id = existingIds.get(demo.email);
  if (!id) {
    const { data, error } = await supabase.auth.admin.createUser({
      id: demo.id,
      email: demo.email,
      password: env.DEMO_USER_PASSWORD,
      email_confirm: true,
    });
    if (error) throw error;
    id = data.user.id;
    console.log(`Created ${demo.email} (${demo.role})`);
  } else {
    const { error } = await supabase.auth.admin.updateUserById(id, {
      password: env.DEMO_USER_PASSWORD,
    });
    if (error) throw error;
    console.log(`Updated password for ${demo.email} (${demo.role})`);
  }
  linked.push({ ...demo, id });
}

const ssl = databaseSsl(env.DATABASE_SSL_CA);
const client = new pg.Client({ connectionString: env.DATABASE_URL, ...(ssl ? { ssl } : {}) });
await client.connect();
try {
  await client.query('begin');
  await upsertAppUsers(client, linked);
  await client.query('commit');
} catch (err) {
  await client.query('rollback');
  throw err;
} finally {
  await client.end();
}
console.log(`Linked ${linked.length} demo accounts to their roles.`);

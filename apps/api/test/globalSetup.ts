import pg from 'pg';
import { resetLocalDatabase, withDatabase } from '../scripts/local-db';
import { TEST_ADMIN_URL, TEST_API_PASSWORD, TEST_DB_NAME, TEST_ONLY_USERS } from './db';

/** Builds a fresh test database once per run: migrations, synthetic seed and test accounts. */
export default async function setup(): Promise<void> {
  await resetLocalDatabase({
    adminUrl: TEST_ADMIN_URL,
    database: TEST_DB_NAME,
    seed: true,
    apiPassword: TEST_API_PASSWORD,
  });

  const client = new pg.Client({ connectionString: withDatabase(TEST_ADMIN_URL, TEST_DB_NAME) });
  await client.connect();
  try {
    await client.query(
      `insert into auth.users (id, email) values
         ($1, 'no.access@example.com'), ($2, 'disabled@example.com'), ($3, 'leaver@example.com')`,
      [TEST_ONLY_USERS.noAccess, TEST_ONLY_USERS.disabled, TEST_ONLY_USERS.leaver],
    );
    await client.query(
      `insert into public.app_users (id, role, employee_id, is_active)
       select $1::uuid, 'employee', id, false from public.employees where employee_no = 'T-1011'`,
      [TEST_ONLY_USERS.disabled],
    );
    await client.query(
      `with leaver as (
         insert into public.employees
           (employee_no, first_name, last_name, department_id, position_id,
            employment_status, deactivated_at)
         select 'X-9001', 'Former', 'Staff', d.id, p.id, 'inactive', now()
         from public.departments d, public.positions p
         where d.code = 'OPS' and p.title = 'Service Desk Coordinator'
         returning id
       )
       insert into public.app_users (id, role, employee_id)
       select $1::uuid, 'employee', id from leaver`,
      [TEST_ONLY_USERS.leaver],
    );
  } finally {
    await client.end();
  }
}

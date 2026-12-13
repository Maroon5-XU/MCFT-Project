import { Router, type Response } from 'express';
import { sql, type Expression, type SqlBool } from 'kysely';
import {
  employeeCreateSchema,
  employeeListQuerySchema,
  employeeUpdateSchema,
  type Employee,
  type EmployeeListQuery,
  type EmployeeMatches,
  type EmployeeProfile,
  type EmployeeSummary,
  type PagedResponse,
} from '@mcft/shared';
import { getAuth } from '../auth/context';
import { requireRole } from '../auth/middleware';
import {
  canArchiveRecords,
  canManageEmployees,
  employeeScope,
  recordWriteMode,
} from '../auth/scope';
import type { AuthContext } from '../auth/context';
import { withActor, type Database } from '../db';
import { likePattern } from '../db/search';
import { AppError } from '../errors';
import { bodyOf, etag, parseIdParam, parseIfMatch } from '../http';
import {
  CURRENT_STATUSES,
  selectCertificationRecords,
  selectSkillRecords,
  selectTrainingRecords,
} from '../records/queries';

const NAME_SQL = sql`lower(e.first_name || ' ' || coalesce(e.middle_name || ' ', '') || e.last_name)`;

const VALID_CERT_STATUSES = ['active', 'expiring', 'no_expiry'];

/** Every list filter as one SQL condition on the aliased employees table `e`. */
function listConditions(auth: AuthContext, query: EmployeeListQuery): Expression<SqlBool> {
  const parts = [employeeScope(auth, 'e')];

  if (query.status !== 'all') {
    parts.push(sql<boolean>`e.employment_status = ${query.status}::public.employment_status`);
  }
  if (query.q) {
    const pattern = likePattern(query.q);
    parts.push(sql<boolean>`(${NAME_SQL} like ${pattern}
      or lower(e.employee_no) like ${pattern}
      or lower(e.email::text) like ${pattern})`);
  }
  if (query.department_id) parts.push(sql<boolean>`e.department_id = ${query.department_id}`);
  if (query.position_id) parts.push(sql<boolean>`e.position_id = ${query.position_id}`);
  if (query.location_id) parts.push(sql<boolean>`e.location_id = ${query.location_id}`);

  if (query.skill_id || query.min_level) {
    const skill = query.skill_id ? sql`and es.skill_id = ${query.skill_id}` : sql``;
    parts.push(sql<boolean>`exists (
      select 1 from public.employee_skills es
      join public.competency_levels cl on cl.id = es.competency_level_id
      where es.employee_id = e.id and es.verification_status = 'verified'
        ${skill} and cl.rank >= ${query.min_level ?? 1})`);
  }
  if (query.certification_type_id || query.cert_status) {
    const statuses =
      !query.cert_status || query.cert_status === 'valid'
        ? VALID_CERT_STATUSES
        : [query.cert_status];
    const type = query.certification_type_id
      ? sql`and cs.certification_type_id = ${query.certification_type_id}`
      : sql``;
    parts.push(sql<boolean>`exists (
      select 1 from public.v_certification_status cs
      where cs.employee_id = e.id and cs.verification_status = 'verified'
        ${type} and cs.validity_status = any(${statuses}::text[]))`);
  }
  if (query.training_program_id) {
    parts.push(sql<boolean>`exists (
      select 1 from public.employee_trainings et
      where et.employee_id = e.id and et.training_program_id = ${query.training_program_id}
        and et.verification_status = 'verified' and et.status = 'completed')`);
  }
  if (query.missing_training_id) {
    parts.push(sql<boolean>`exists (
      select 1 from public.v_training_compliance tc
      where tc.employee_id = e.id and tc.training_program_id = ${query.missing_training_id}
        and tc.compliance_status <> 'completed')`);
  }
  return sql<SqlBool>`${sql.join(parts, sql` and `)}`;
}

function hasMatchFilters(query: EmployeeListQuery): boolean {
  return Boolean(query.skill_id || query.certification_type_id || query.training_program_id);
}

/**
 * For qualification searches, the record behind each filter: the verified skill and level,
 * the certificate that satisfied the status filter (latest expiry first), the completed training.
 */
function matchColumn(query: EmployeeListQuery) {
  const parts: ReturnType<typeof sql>[] = [];
  if (query.skill_id) {
    parts.push(sql`'skill', (
      select json_build_object('name', s.name, 'level_rank', cl.rank, 'level_name', cl.name)
      from public.employee_skills es
      join public.skills s on s.id = es.skill_id
      join public.competency_levels cl on cl.id = es.competency_level_id
      where es.employee_id = e.id and es.skill_id = ${query.skill_id}
        and es.verification_status = 'verified'
      limit 1)`);
  }
  if (query.certification_type_id) {
    const statuses =
      !query.cert_status || query.cert_status === 'valid'
        ? VALID_CERT_STATUSES
        : [query.cert_status];
    parts.push(sql`'certification', (
      select json_build_object('name', cs.certification_type_name, 'expires_on', cs.expires_on,
        'validity_status', cs.validity_status)
      from public.v_certification_status cs
      where cs.employee_id = e.id and cs.certification_type_id = ${query.certification_type_id}
        and cs.verification_status = 'verified' and cs.validity_status = any(${statuses}::text[])
      order by cs.expires_on desc nulls first
      limit 1)`);
  }
  if (query.training_program_id) {
    parts.push(sql`'training', (
      select json_build_object('title', tp.title, 'completed_on', et.completed_on)
      from public.employee_trainings et
      join public.training_programs tp on tp.id = et.training_program_id
      where et.employee_id = e.id and et.training_program_id = ${query.training_program_id}
        and et.verification_status = 'verified' and et.status = 'completed'
      order by et.completed_on desc nulls last
      limit 1)`);
  }
  return sql<EmployeeMatches>`json_build_object(${sql.join(parts, sql`, `)})`.as('matches');
}

const SORTS: Record<EmployeeListQuery['sort'], ReturnType<typeof sql>> = {
  name: sql`e.last_name asc, e.first_name asc`,
  '-name': sql`e.last_name desc, e.first_name desc`,
  employee_no: sql`lower(e.employee_no) asc`,
  '-employee_no': sql`lower(e.employee_no) desc`,
  department: sql`d.name asc, e.last_name asc, e.first_name asc`,
  '-department': sql`d.name desc, e.last_name asc, e.first_name asc`,
  hired_on: sql`e.hired_on asc nulls last, e.last_name asc`,
  '-hired_on': sql`e.hired_on desc nulls last, e.last_name asc`,
};

function employeeSummaryQuery(db: Database) {
  return db
    .selectFrom('employees as e')
    .innerJoin('departments as d', 'd.id', 'e.department_id')
    .innerJoin('positions as p', 'p.id', 'e.position_id')
    .leftJoin('locations as l', 'l.id', 'e.location_id')
    .leftJoin('v_profile_completeness as pc', 'pc.employee_id', 'e.id');
}

const SUMMARY_COLUMNS = [
  'e.id',
  'e.employee_no',
  'e.first_name',
  'e.middle_name',
  'e.last_name',
  sql<string | null>`e.email::text`.as('email'),
  'e.employment_status',
  sql<
    EmployeeSummary['department']
  >`json_build_object('id', d.id, 'name', d.name, 'code', d.code)`.as('department'),
  sql<EmployeeSummary['position']>`json_build_object('id', p.id, 'title', p.title)`.as('position'),
  sql<EmployeeSummary['location']>`case when l.id is null then null
    else json_build_object('id', l.id, 'name', l.name) end`.as('location'),
  sql<number | null>`pc.score`.as('completeness'),
] as const;

function sendEmployee(res: Response, employee: Employee, status = 200): void {
  res.status(status).set('ETag', etag(employee.version)).json({ data: employee });
}

async function loadEmployee(db: Database, id: string): Promise<Employee | undefined> {
  return db
    .selectFrom('employees')
    .selectAll()
    .where('id', '=', id)
    .$castTo<Employee>()
    .executeTakeFirst();
}

/** The employee, if the caller may see them. Out-of-scope employees are indistinguishable from missing ones. */
async function findVisibleEmployee(
  db: Database,
  auth: AuthContext,
  id: string,
): Promise<{ id: string; department_id: string; employment_status: string } | undefined> {
  return db
    .selectFrom('employees as e')
    .select(['e.id', 'e.department_id', 'e.employment_status'])
    .where('e.id', '=', id)
    .where(employeeScope(auth, 'e'))
    .executeTakeFirst();
}

const employeeNotFound = () => new AppError('NOT_FOUND', 'This employee does not exist.');

/** Columns written on create and update, with deactivation kept consistent with the status. */
function toColumns(input: Record<string, unknown>): Record<string, unknown> {
  const { employment_status: status, ...rest } = input;
  if (status === undefined) return rest;
  return {
    ...rest,
    employment_status: status,
    deactivated_at: status === 'inactive' ? sql`coalesce(deactivated_at, now())` : null,
  };
}

export function employeesRouter({ db }: { db: Database }): Router {
  const router = Router();
  const staffOnly = requireRole('manager', 'hr', 'admin');
  const hrOnly = requireRole('hr', 'admin');

  router.get('/employees', staffOnly, async (req, res) => {
    const auth = getAuth(res);
    const query = employeeListQuerySchema.parse(req.query);
    const where = listConditions(auth, query);

    const [rows, count] = await Promise.all([
      employeeSummaryQuery(db)
        .select(SUMMARY_COLUMNS)
        .$if(hasMatchFilters(query), (qb) => qb.select(matchColumn(query)))
        .where(where)
        .orderBy(SORTS[query.sort])
        .orderBy('e.id')
        .limit(query.page_size)
        .offset((query.page - 1) * query.page_size)
        .$castTo<EmployeeSummary>()
        .execute(),
      db
        .selectFrom('employees as e')
        .innerJoin('departments as d', 'd.id', 'e.department_id')
        .select(sql<string>`count(*)`.as('total'))
        .where(where)
        .executeTakeFirstOrThrow(),
    ]);

    const body: PagedResponse<EmployeeSummary> = {
      data: rows,
      meta: { total: Number(count.total), page: query.page, page_size: query.page_size },
    };
    res.json(body);
  });

  router.get('/employees/:id', async (req, res) => {
    const auth = getAuth(res);
    const id = parseIdParam(req, 'id', 'employee');
    const history = req.query.history === 'true';

    const summary = await employeeSummaryQuery(db)
      .leftJoin('employees as s', 's.id', 'e.supervisor_id')
      .select(SUMMARY_COLUMNS)
      .select([
        'e.hired_on',
        'e.version',
        // Timestamps leave the API as ISO strings once serialised.
        sql<string | null>`e.deactivated_at`.as('deactivated_at'),
        sql<string>`e.created_at`.as('created_at'),
        sql<string>`e.updated_at`.as('updated_at'),
        'pc.has_location',
        'pc.has_verified_skill',
        'pc.required_training_complete',
        'pc.no_expired_certifications',
        sql<EmployeeProfile['supervisor']>`case when s.id is null then null
          else json_build_object('id', s.id, 'name', s.first_name || ' ' || s.last_name) end`.as(
          'supervisor',
        ),
      ])
      .where('e.id', '=', id)
      .where(employeeScope(auth, 'e'))
      .executeTakeFirst();
    if (!summary) throw employeeNotFound();

    const statuses = history ? undefined : CURRENT_STATUSES;
    const filter = { employeeId: id, ...(statuses ? { statuses } : {}) };
    const [skills, certifications, training] = await Promise.all([
      selectSkillRecords(db, filter),
      selectCertificationRecords(db, filter),
      selectTrainingRecords(db, filter),
    ]);

    const {
      has_location,
      has_verified_skill,
      required_training_complete,
      no_expired_certifications,
      completeness,
      ...employee
    } = summary;
    const active = employee.employment_status === 'active';
    const writeMode = active
      ? recordWriteMode(auth, { id, department_id: employee.department.id })
      : null;

    const body: { data: EmployeeProfile } = {
      data: {
        ...employee,
        completeness:
          completeness === null
            ? null
            : {
                score: completeness,
                checks: {
                  has_location: has_location === true,
                  has_verified_skill: has_verified_skill === true,
                  required_training_complete: required_training_complete === true,
                  no_expired_certifications: no_expired_certifications === true,
                },
              },
        skills,
        certifications,
        training,
        permissions: {
          edit_employee: canManageEmployees(auth),
          record_write: writeMode,
          archive_records: active && canArchiveRecords(auth),
        },
      },
    };
    res.set('ETag', etag(employee.version)).json(body);
  });

  router.post('/employees', hrOnly, async (req, res) => {
    const input = employeeCreateSchema.parse(bodyOf(req));
    const created = await withActor(db, { userId: getAuth(res).userId }, (trx) =>
      trx.insertInto('employees').values(input).returning('id').executeTakeFirstOrThrow(),
    );
    const employee = await loadEmployee(db, created.id);
    if (!employee) throw employeeNotFound();
    res.location(`${req.baseUrl}/employees/${employee.id}`);
    sendEmployee(res, employee, 201);
  });

  router.patch('/employees/:id', hrOnly, async (req, res) => {
    const auth = getAuth(res);
    const id = parseIdParam(req, 'id', 'employee');
    const expectedVersion = parseIfMatch(req);
    const changes = employeeUpdateSchema.parse(bodyOf(req));
    if (changes.supervisor_id === id) {
      throw new AppError('VALIDATION_FAILED', 'An employee cannot be their own supervisor.', [
        { field: 'supervisor_id', issue: 'An employee cannot be their own supervisor.' },
      ]);
    }
    if (changes.employment_status === 'inactive' && auth.employeeId === id) {
      throw new AppError('CONFLICT', 'You cannot deactivate your own employee record.');
    }

    const updated = await withActor(db, { userId: auth.userId }, (trx) =>
      trx
        .updateTable('employees')
        .set(toColumns(changes))
        .where('id', '=', id)
        .where('version', '=', expectedVersion)
        .returning('id')
        .executeTakeFirst(),
    );
    if (!updated) {
      const current = await loadEmployee(db, id);
      if (!current) throw employeeNotFound();
      throw new AppError(
        'CONFLICT',
        'Someone else changed this employee after you opened it. Reload to see their changes, then try again.',
      );
    }
    const employee = await loadEmployee(db, id);
    if (!employee) throw employeeNotFound();
    sendEmployee(res, employee);
  });

  /** Deactivates. Records are kept for history; the person disappears from searches and counts. */
  router.delete('/employees/:id', hrOnly, async (req, res) => {
    const auth = getAuth(res);
    const id = parseIdParam(req, 'id', 'employee');
    if (auth.employeeId === id) {
      throw new AppError('CONFLICT', 'You cannot deactivate your own employee record.');
    }
    const updated = await withActor(db, { userId: auth.userId }, (trx) =>
      trx
        .updateTable('employees')
        .set(toColumns({ employment_status: 'inactive' }))
        .where('id', '=', id)
        .returning('id')
        .executeTakeFirst(),
    );
    if (!updated) throw employeeNotFound();
    res.status(204).end();
  });

  return router;
}

export { findVisibleEmployee };

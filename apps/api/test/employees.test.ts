import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EmployeeProfile, EmployeeSummary, PagedResponse } from '@mcft/shared';
import { bearerFor, createTestContext, demoUser, signToken } from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.destroy());

const tokens = {
  admin: '',
  hr: '',
  techManager: '',
  opsManager: '',
  employee: '',
};
const ids = { tech: '', proc: '', position: '', location: '' };
const employees = { tolentino: '', fernandez: '' };

beforeAll(async () => {
  tokens.admin = await bearerFor('admin');
  tokens.hr = await bearerFor('hr');
  tokens.techManager = await bearerFor('manager');
  tokens.employee = await bearerFor('employee');
  const ops = demoUser('manager', 'liza.fernandez@example.com');
  tokens.opsManager = `Bearer ${await signToken(ops.id, { email: ops.email })}`;

  const departments = await db.selectFrom('departments').select(['id', 'code']).execute();
  const byCode = Object.fromEntries(departments.map((d) => [d.code, d.id]));
  ids.tech = byCode.TECH ?? '';
  ids.proc = byCode.PROC ?? '';
  ids.position = (
    await db
      .selectFrom('positions')
      .select('id')
      .where('title', '=', 'Supply Chain Assistant')
      .executeTakeFirstOrThrow()
  ).id;
  ids.location = (
    await db
      .selectFrom('locations')
      .select('id')
      .where('name', '=', 'Head Office')
      .executeTakeFirstOrThrow()
  ).id;

  const byNo = async (no: string) =>
    (
      await db
        .selectFrom('employees')
        .select('id')
        .where('employee_no', '=', no)
        .executeTakeFirstOrThrow()
    ).id;
  employees.tolentino = await byNo('T-1010');
  employees.fernandez = await byNo('O-2001');
});

type List = PagedResponse<EmployeeSummary>;

function newEmployee(overrides: Record<string, unknown> = {}) {
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  return {
    employee_no: `X-${suffix}`,
    first_name: 'Test',
    last_name: `Person ${suffix}`,
    email: `test.${suffix.toLowerCase()}@example.com`,
    department_id: ids.proc,
    position_id: ids.position,
    location_id: ids.location,
    ...overrides,
  };
}

describe('GET /employees', () => {
  it('is closed to the employee role', async () => {
    const res = await request(app).get('/api/v1/employees').set('Authorization', tokens.employee);
    expect(res.status).toBe(403);
  });

  it('lists every active employee for HR, paged, with completeness', async () => {
    const res = await request(app)
      .get('/api/v1/employees?page_size=5')
      .set('Authorization', tokens.hr);
    expect(res.status).toBe(200);
    const body = res.body as List;
    expect(body.data).toHaveLength(5);
    expect(body.meta).toMatchObject({ page: 1, page_size: 5 });
    expect(body.meta.total).toBeGreaterThanOrEqual(40);
    for (const row of body.data) {
      expect(row.employment_status).toBe('active');
      expect(row.department.name).toEqual(expect.any(String));
      expect(row.completeness).toBeGreaterThanOrEqual(0);
      expect(row.completeness).toBeLessThanOrEqual(1);
    }
  });

  it('limits a manager to their own departments', async () => {
    const res = await request(app)
      .get('/api/v1/employees?page_size=100')
      .set('Authorization', tokens.techManager);
    expect(res.status).toBe(200);
    const body = res.body as List;
    expect(body.data.length).toBeGreaterThan(10);
    expect(new Set(body.data.map((row) => row.department.code))).toEqual(new Set(['TECH']));

    const ops = await request(app)
      .get(`/api/v1/employees?department_id=${ids.tech}`)
      .set('Authorization', tokens.opsManager);
    expect((ops.body as List).meta.total).toBe(0);
  });

  it('searches by name, employee number and email', async () => {
    for (const q of ['tolentino', 'T-1010', 'emmanuel.tolentino@']) {
      const res = await request(app)
        .get(`/api/v1/employees?q=${encodeURIComponent(q)}`)
        .set('Authorization', tokens.hr);
      expect((res.body as List).data.map((row) => row.employee_no)).toContain('T-1010');
    }
    const wildcard = await request(app)
      .get('/api/v1/employees?q=%25')
      .set('Authorization', tokens.hr);
    expect((wildcard.body as List).meta.total).toBe(0);
  });

  it('finds people by verified skill level, valid certification and missing training', async () => {
    const skill = await db
      .selectFrom('skills')
      .select('id')
      .where('name', '=', 'Refrigerant Handling')
      .executeTakeFirstOrThrow();
    const res = await request(app)
      .get(`/api/v1/employees?skill_id=${skill.id}&min_level=3&page_size=100`)
      .set('Authorization', tokens.hr);
    expect(res.status).toBe(200);
    const found = (res.body as List).data.map((row) => row.id);
    const expected = await db
      .selectFrom('employee_skills as es')
      .innerJoin('competency_levels as cl', 'cl.id', 'es.competency_level_id')
      .innerJoin('employees as e', 'e.id', 'es.employee_id')
      .select('es.employee_id')
      .where('es.skill_id', '=', skill.id)
      .where('es.verification_status', '=', 'verified')
      .where('cl.rank', '>=', 3)
      .where('e.employment_status', '=', 'active')
      .execute();
    expect(found.sort()).toEqual(expected.map((row) => row.employee_id).sort());

    const expired = await request(app)
      .get('/api/v1/employees?cert_status=expired&page_size=100')
      .set('Authorization', tokens.hr);
    const expiredNos = (expired.body as List).data.map((row) => row.employee_no);
    expect(expiredNos).toEqual(expect.arrayContaining(['T-1012', 'T-1021']));

    const program = await db
      .selectFrom('training_programs')
      .select('id')
      .where('title', '=', 'Lockout/Tagout Safety')
      .executeTakeFirstOrThrow();
    const missing = await request(app)
      .get(`/api/v1/employees?missing_training_id=${program.id}&page_size=100`)
      .set('Authorization', tokens.hr);
    const missingNos = (missing.body as List).data.map((row) => row.employee_no);
    expect(missingNos).toEqual(expect.arrayContaining(['T-1019', 'T-1022']));
    expect(missingNos.every((no) => no.startsWith('T-'))).toBe(true);
  });

  it('answers the finder question with the record behind each match', async () => {
    // "Who can handle refrigerant at level 3+, holds a valid EPA certificate and works in Luzon?"
    const [skill, certType, location] = await Promise.all([
      db
        .selectFrom('skills')
        .select('id')
        .where('name', '=', 'Refrigerant Handling')
        .executeTakeFirstOrThrow(),
      db
        .selectFrom('certification_types')
        .select('id')
        .where('name', '=', 'EPA Universal Refrigerant Handling')
        .executeTakeFirstOrThrow(),
      db.selectFrom('locations').select('id').where('name', '=', 'Luzon').executeTakeFirstOrThrow(),
    ]);
    const res = await request(app)
      .get(
        `/api/v1/employees?skill_id=${skill.id}&min_level=3&certification_type_id=${certType.id}` +
          `&location_id=${location.id}&page_size=100`,
      )
      .set('Authorization', tokens.hr);
    expect(res.status).toBe(200);
    const rows = (res.body as List).data;

    const expected = await db
      .selectFrom('employees as e')
      .select('e.id')
      .where('e.employment_status', '=', 'active')
      .where('e.location_id', '=', location.id)
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom('employee_skills as es')
            .innerJoin('competency_levels as cl', 'cl.id', 'es.competency_level_id')
            .select('es.id')
            .whereRef('es.employee_id', '=', 'e.id')
            .where('es.skill_id', '=', skill.id)
            .where('es.verification_status', '=', 'verified')
            .where('cl.rank', '>=', 3),
        ),
      )
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom('v_certification_status as cs')
            .select('cs.id')
            .whereRef('cs.employee_id', '=', 'e.id')
            .where('cs.certification_type_id', '=', certType.id)
            .where('cs.verification_status', '=', 'verified')
            .where('cs.validity_status', 'in', ['active', 'expiring', 'no_expiry']),
        ),
      )
      .execute();
    expect(expected.length).toBeGreaterThan(0);
    expect(rows.map((row) => row.id).sort()).toEqual(expected.map((row) => row.id).sort());

    for (const row of rows) {
      expect(row.location?.name).toBe('Luzon');
      expect(row.matches?.skill).toMatchObject({ name: 'Refrigerant Handling' });
      expect(row.matches?.skill?.level_rank).toBeGreaterThanOrEqual(3);
      expect(row.matches?.certification).toMatchObject({
        name: 'EPA Universal Refrigerant Handling',
      });
      expect(['active', 'expiring', 'no_expiry']).toContain(
        row.matches?.certification?.validity_status,
      );
      expect(row.matches).not.toHaveProperty('training');
    }

    const plain = await request(app)
      .get('/api/v1/employees?page_size=1')
      .set('Authorization', tokens.hr);
    expect((plain.body as List).data[0]).not.toHaveProperty('matches');
  });

  it('rejects invalid filters with field details', async () => {
    const res = await request(app)
      .get('/api/v1/employees?page_size=500&sort=salary')
      .set('Authorization', tokens.hr);
    expect(res.status).toBe(422);
    const fields = (res.body as { error: { details: { field: string }[] } }).error.details.map(
      (detail) => detail.field,
    );
    expect(fields).toEqual(expect.arrayContaining(['page_size', 'sort']));
  });
});

describe('GET /employees/:id', () => {
  it('shows an employee their own profile with self-service rights', async () => {
    const res = await request(app)
      .get(`/api/v1/employees/${employees.tolentino}`)
      .set('Authorization', tokens.employee);
    expect(res.status).toBe(200);
    expect(res.headers.etag).toMatch(/^"\d+"$/);
    const profile = (res.body as { data: EmployeeProfile }).data;
    expect(profile.employee_no).toBe('T-1010');
    expect(profile.permissions).toEqual({
      edit_employee: false,
      record_write: 'self',
      archive_records: false,
    });
    expect(profile.completeness?.checks).toEqual(expect.objectContaining({ has_location: true }));
    expect(Array.isArray(profile.skills)).toBe(true);
    expect(
      profile.skills.every((record) =>
        ['verified', 'pending', 'changes_requested'].includes(record.verification_status),
      ),
    ).toBe(true);
  });

  it('hides other people from an employee and other departments from a manager', async () => {
    const asEmployee = await request(app)
      .get(`/api/v1/employees/${employees.fernandez}`)
      .set('Authorization', tokens.employee);
    expect(asEmployee.status).toBe(404);

    const asOtherManager = await request(app)
      .get(`/api/v1/employees/${employees.tolentino}`)
      .set('Authorization', tokens.opsManager);
    expect(asOtherManager.status).toBe(404);

    const asOwnManager = await request(app)
      .get(`/api/v1/employees/${employees.tolentino}`)
      .set('Authorization', tokens.techManager);
    expect(asOwnManager.status).toBe(200);
    expect((asOwnManager.body as { data: EmployeeProfile }).data.permissions).toEqual({
      edit_employee: false,
      record_write: 'reviewer',
      archive_records: false,
    });
  });

  it('answers 404 for ids that are not uuids', async () => {
    const res = await request(app)
      .get('/api/v1/employees/not-a-uuid')
      .set('Authorization', tokens.hr);
    expect(res.status).toBe(404);
  });

  it('lists certifications with their computed validity', async () => {
    const id = (
      await db
        .selectFrom('employees')
        .select('id')
        .where('employee_no', '=', 'T-1012')
        .executeTakeFirstOrThrow()
    ).id;
    const res = await request(app).get(`/api/v1/employees/${id}`).set('Authorization', tokens.hr);
    const epa = (res.body as { data: EmployeeProfile }).data.certifications.find(
      (record) => record.certification_type.name === 'EPA Universal Refrigerant Handling',
    );
    expect(epa).toMatchObject({ validity_status: 'expired', days_until_expiry: -20 });
  });
});

describe('creating and editing employees', () => {
  it('lets HR create an employee and returns it with a version', async () => {
    const input = newEmployee({ middle_name: '  ', hired_on: '2025-01-06' });
    const res = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', tokens.hr)
      .send(input);
    expect(res.status).toBe(201);
    expect(res.headers.location).toMatch(/\/api\/v1\/employees\/[0-9a-f-]{36}$/);
    expect(res.headers.etag).toBe('"1"');
    expect(res.body).toMatchObject({
      data: {
        employee_no: input.employee_no,
        middle_name: null,
        email: input.email,
        employment_status: 'active',
        hired_on: '2025-01-06',
      },
    });
  });

  it('refuses managers and employees', async () => {
    for (const token of [tokens.techManager, tokens.employee]) {
      const res = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', token)
        .send(newEmployee());
      expect(res.status).toBe(403);
    }
  });

  it('names the field when an employee number is taken', async () => {
    const res = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', tokens.hr)
      .send(newEmployee({ employee_no: 'T-1010' }));
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      error: { code: 'CONFLICT', details: [{ field: 'employee_no' }] },
    });
  });

  it('validates every field and never accepts unknown ones', async () => {
    const res = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', tokens.hr)
      .send({
        ...newEmployee(),
        email: 'not-an-email',
        hired_on: '2999-01-01',
        salary: 50000,
      });
    expect(res.status).toBe(422);
    const fields = (res.body as { error: { details: { field: string }[] } }).error.details.map(
      (detail) => detail.field,
    );
    expect(fields).toEqual(expect.arrayContaining(['email', 'hired_on', '(root)']));
  });

  it('requires If-Match, refuses stale versions and saves current ones', async () => {
    const created = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', tokens.hr)
      .send(newEmployee());
    const id = (created.body as { data: { id: string } }).data.id;

    const missing = await request(app)
      .patch(`/api/v1/employees/${id}`)
      .set('Authorization', tokens.hr)
      .send({ first_name: 'Changed' });
    expect(missing.status).toBe(428);

    const saved = await request(app)
      .patch(`/api/v1/employees/${id}`)
      .set('Authorization', tokens.hr)
      .set('If-Match', '"1"')
      .send({ first_name: 'Changed', location_id: null });
    expect(saved.status).toBe(200);
    expect(saved.headers.etag).toBe('"2"');
    expect(saved.body).toMatchObject({ data: { first_name: 'Changed', location_id: null } });

    const stale = await request(app)
      .patch(`/api/v1/employees/${id}`)
      .set('Authorization', tokens.admin)
      .set('If-Match', '"1"')
      .send({ first_name: 'Overwrite' });
    expect(stale.status).toBe(409);
  });

  it('deactivates and reactivates, keeping the history consistent', async () => {
    const created = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', tokens.hr)
      .send(newEmployee());
    const id = (created.body as { data: { id: string } }).data.id;

    const deactivated = await request(app)
      .delete(`/api/v1/employees/${id}`)
      .set('Authorization', tokens.hr);
    expect(deactivated.status).toBe(204);

    const profile = await request(app)
      .get(`/api/v1/employees/${id}`)
      .set('Authorization', tokens.hr);
    const data = (profile.body as { data: EmployeeProfile }).data;
    expect(data.employment_status).toBe('inactive');
    expect(data.deactivated_at).not.toBeNull();
    expect(data.completeness).toBeNull();
    expect(data.permissions.record_write).toBeNull();

    const reactivated = await request(app)
      .patch(`/api/v1/employees/${id}`)
      .set('Authorization', tokens.hr)
      .set('If-Match', profile.headers.etag ?? '')
      .send({ employment_status: 'active' });
    expect(reactivated.status).toBe(200);
    expect(reactivated.body).toMatchObject({
      data: { employment_status: 'active', deactivated_at: null },
    });

    const audit = await db
      .selectFrom('audit_log')
      .select(['action', 'actor_user_id'])
      .where('table_name', '=', 'employees')
      .where('record_id', '=', id)
      .orderBy('id')
      .execute();
    expect(audit.map((row) => row.action)).toEqual(['insert', 'update', 'update']);
    expect(new Set(audit.map((row) => row.actor_user_id))).toEqual(new Set([demoUser('hr').id]));
  });

  it('stops HR from deactivating their own record', async () => {
    const own = (
      await db
        .selectFrom('employees')
        .select('id')
        .where('employee_no', '=', 'H-3001')
        .executeTakeFirstOrThrow()
    ).id;
    const res = await request(app)
      .delete(`/api/v1/employees/${own}`)
      .set('Authorization', tokens.hr);
    expect(res.status).toBe(409);
  });
});

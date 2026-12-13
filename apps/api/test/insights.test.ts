import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ProfileCompletenessResponse,
  ProgramComplianceResponse,
  SkillsMatrixResponse,
  TrainingComplianceReport,
} from '@mcft/shared';
import { bearerFor, createTestContext, demoUser, signToken } from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.destroy());

const tokens = { hr: '', techManager: '', opsManager: '', employee: '' };
const ids = { refrigerant: '', lockout: '', technicalCategory: '' };

beforeAll(async () => {
  tokens.hr = await bearerFor('hr');
  tokens.techManager = await bearerFor('manager');
  tokens.employee = await bearerFor('employee');
  const ops = demoUser('manager', 'liza.fernandez@example.com');
  tokens.opsManager = `Bearer ${await signToken(ops.id)}`;

  const skill = await db
    .selectFrom('skills')
    .select(['id', 'category_id'])
    .where('name', '=', 'Refrigerant Handling')
    .executeTakeFirstOrThrow();
  ids.refrigerant = skill.id;
  ids.technicalCategory = skill.category_id;
  ids.lockout = (
    await db
      .selectFrom('training_programs')
      .select('id')
      .where('title', '=', 'Lockout/Tagout Safety')
      .executeTakeFirstOrThrow()
  ).id;
});

const get = (path: string, token: string) =>
  request(app).get(`/api/v1${path}`).set('Authorization', token);

describe('workforce reports are for managers, HR and admins', () => {
  it.each([
    '/reports/skills-matrix',
    '/reports/training-compliance',
    '/reports/profile-completeness',
  ])('refuses employees on %s', async (path) => {
    expect((await get(path, tokens.employee)).status).toBe(403);
  });

  it('refuses employees on program compliance', async () => {
    expect((await get(`/training/${ids.lockout}/compliance`, tokens.employee)).status).toBe(403);
  });
});

describe('GET /reports/skills-matrix', () => {
  it('lists verified levels per employee with coverage that matches the records', async () => {
    const res = await get('/reports/skills-matrix?page_size=100', tokens.hr);
    expect(res.status).toBe(200);
    const body = res.body as SkillsMatrixResponse;

    const active = await db
      .selectFrom('employees')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('employment_status', '=', 'active')
      .executeTakeFirstOrThrow();
    expect(body.meta.total).toBe(Number(active.n));
    expect(body.levels.map((level) => level.rank)).toEqual([1, 2, 3, 4, 5]);

    const refrigerant = body.skills.find((skill) => skill.id === ids.refrigerant);
    expect(refrigerant).toBeDefined();
    const holders = body.data.filter((row) => row.levels[ids.refrigerant] !== undefined);
    expect(refrigerant?.holders).toBe(holders.length);
    expect(refrigerant?.proficient).toBe(
      holders.filter((row) => (row.levels[ids.refrigerant] ?? 0) >= 3).length,
    );

    // Each level shown is the verified one on record.
    const sample = holders[0];
    const record = await db
      .selectFrom('employee_skills as es')
      .innerJoin('competency_levels as cl', 'cl.id', 'es.competency_level_id')
      .select('cl.rank')
      .where('es.employee_id', '=', sample?.employee.id ?? '')
      .where('es.skill_id', '=', ids.refrigerant)
      .where('es.verification_status', '=', 'verified')
      .executeTakeFirstOrThrow();
    expect(sample?.levels[ids.refrigerant]).toBe(record.rank);
  });

  it('narrows skills by category and people by scope', async () => {
    const res = await get(
      `/reports/skills-matrix?skill_category_id=${ids.technicalCategory}&page_size=100`,
      tokens.opsManager,
    );
    const body = res.body as SkillsMatrixResponse;
    expect(body.skills.length).toBeGreaterThan(0);
    expect(body.skills.every((skill) => skill.category.id === ids.technicalCategory)).toBe(true);
    const skillIds = new Set(body.skills.map((skill) => skill.id));
    for (const row of body.data) {
      expect(row.employee.department.name).toBe('Operations');
      for (const id of Object.keys(row.levels)) expect(skillIds.has(id)).toBe(true);
    }
  });

  it('pages rows and validates filters', async () => {
    const first = (await get('/reports/skills-matrix?page_size=5', tokens.hr))
      .body as SkillsMatrixResponse;
    const second = (await get('/reports/skills-matrix?page_size=5&page=2', tokens.hr))
      .body as SkillsMatrixResponse;
    expect(first.data).toHaveLength(5);
    expect(second.data[0]?.employee.id).not.toBe(first.data[0]?.employee.id);

    const bad = await get('/reports/skills-matrix?skill_category_id=nope', tokens.hr);
    expect(bad.status).toBe(422);
  });
});

describe('training compliance', () => {
  it('summarises every active program, required ones first, with counts that add up', async () => {
    const res = await get('/reports/training-compliance', tokens.hr);
    expect(res.status).toBe(200);
    const { data } = res.body as TrainingComplianceReport;

    const lockout = data.find((row) => row.program.id === ids.lockout);
    expect(lockout?.requirements.length).toBeGreaterThan(0);
    expect(lockout?.required).toBe(
      Object.values(lockout?.counts ?? {}).reduce((sum, value) => sum + value, 0),
    );
    const viewCounts = await db
      .selectFrom('v_training_compliance')
      .select(['compliance_status', (eb) => eb.fn.countAll<string>().as('n')])
      .where('training_program_id', '=', ids.lockout)
      .groupBy('compliance_status')
      .execute();
    for (const row of viewCounts) {
      expect(lockout?.counts[row.compliance_status as keyof typeof lockout.counts]).toBe(
        Number(row.n),
      );
    }

    const firstOptional = data.findIndex((row) => row.completion_rate === null);
    if (firstOptional !== -1) {
      expect(data.slice(firstOptional).every((row) => row.completion_rate === null)).toBe(true);
    }
    const rates = data
      .filter((row) => row.completion_rate !== null)
      .map((row) => row.completion_rate ?? 0);
    expect(rates).toEqual([...rates].sort((a, b) => a - b));
  });

  it('lists who still needs a program, missing first, with the record behind each status', async () => {
    const res = await get(`/training/${ids.lockout}/compliance?page_size=100`, tokens.hr);
    expect(res.status).toBe(200);
    const body = res.body as ProgramComplianceResponse;
    expect(body.program.title).toBe('Lockout/Tagout Safety');
    expect(body.meta.total).toBe(body.data.length);

    const order = ['missing', 'in_progress', 'pending_verification', 'completed'];
    const ranks = body.data.map((row) => order.indexOf(row.status));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    for (const row of body.data) {
      if (row.status === 'missing') expect(row.record).toBeNull();
      if (row.status === 'completed') {
        expect(row.record).toMatchObject({ status: 'completed', verification_status: 'verified' });
      }
    }
    expect(body.data.map((row) => row.employee.employee_no)).toEqual(
      expect.arrayContaining(['T-1019', 'T-1022']),
    );

    const missing = (await get(`/training/${ids.lockout}/compliance?status=missing`, tokens.hr))
      .body as ProgramComplianceResponse;
    expect(missing.data.every((row) => row.status === 'missing')).toBe(true);
    expect(missing.meta.total).toBe(missing.meta.counts.missing);
  });

  it('keeps a manager to their departments and 404s unknown programs', async () => {
    const ops = (await get(`/training/${ids.lockout}/compliance`, tokens.opsManager))
      .body as ProgramComplianceResponse;
    expect(ops.data.every((row) => row.employee.department.name === 'Operations')).toBe(true);

    const unknown = await get(
      '/training/00000000-0000-4000-8000-000000000000/compliance',
      tokens.hr,
    );
    expect(unknown.status).toBe(404);
    expect((await get('/training/not-a-uuid/compliance', tokens.hr)).status).toBe(404);
  });
});

describe('GET /reports/profile-completeness', () => {
  it('scores everyone in view, lowest first, with a summary of failing checks', async () => {
    const res = await get('/reports/profile-completeness?page_size=100', tokens.hr);
    expect(res.status).toBe(200);
    const body = res.body as ProfileCompletenessResponse;
    const scores = body.data.map((row) => row.score);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));

    const { summary } = body.meta;
    expect(summary.employees).toBe(body.meta.total);
    expect(summary.complete).toBe(body.data.filter((row) => row.score === 1).length);
    expect(summary.failing.has_location).toBe(
      body.data.filter((row) => !row.checks.has_location).length,
    );
    for (const row of body.data) {
      const passed = Object.values(row.checks).filter(Boolean).length;
      expect(row.score).toBeCloseTo(passed / 4, 2);
    }
  });

  it('filters by a failing check and hides complete profiles', async () => {
    const failing = (
      await get(
        '/reports/profile-completeness?failing=required_training_complete&page_size=100',
        tokens.hr,
      )
    ).body as ProfileCompletenessResponse;
    expect(failing.data.length).toBeGreaterThan(0);
    expect(failing.data.every((row) => !row.checks.required_training_complete)).toBe(true);
    expect(failing.meta.total).toBe(failing.meta.summary.failing.required_training_complete);

    const incomplete = (
      await get('/reports/profile-completeness?incomplete=true&page_size=100', tokens.hr)
    ).body as ProfileCompletenessResponse;
    expect(incomplete.data.every((row) => row.score < 1)).toBe(true);
    expect(incomplete.meta.total).toBe(
      incomplete.meta.summary.employees - incomplete.meta.summary.complete,
    );

    const bad = await get('/reports/profile-completeness?failing=salary', tokens.hr);
    expect(bad.status).toBe(422);
  });
});

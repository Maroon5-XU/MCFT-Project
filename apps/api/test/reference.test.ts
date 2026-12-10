import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_ROLES,
  REFERENCE_RESOURCES,
  apiErrorBodySchema,
  type AppRole,
  type ReferenceResourceKey,
} from '@mcft/shared';
import { bearerFor, createTestContext, demoUser } from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.destroy());

const tokens = {} as Record<AppRole, string>;
const fixtures = {
  skillCategoryId: '',
  trainingTypeId: '',
  trainingProgramId: '',
  positionId: '',
  departmentIds: {} as Record<string, string>,
};

beforeAll(async () => {
  for (const role of APP_ROLES) tokens[role] = await bearerFor(role);
  fixtures.skillCategoryId = (
    await db.selectFrom('skill_categories').select('id').executeTakeFirstOrThrow()
  ).id;
  fixtures.trainingTypeId = (
    await db.selectFrom('training_types').select('id').executeTakeFirstOrThrow()
  ).id;
  fixtures.trainingProgramId = (
    await db.selectFrom('training_programs').select('id').executeTakeFirstOrThrow()
  ).id;
  fixtures.positionId = (
    await db.selectFrom('positions').select('id').executeTakeFirstOrThrow()
  ).id;
  const departments = await db.selectFrom('departments').select(['id', 'code']).execute();
  fixtures.departmentIds = Object.fromEntries(departments.map((d) => [d.code, d.id]));
});

function uniqueName(prefix: string): string {
  return `${prefix} ${randomUUID().slice(0, 8)}`;
}

/** A valid body for creating a row. Unique per call so tests never collide. */
function createInput(key: ReferenceResourceKey, role: AppRole): Record<string, unknown> {
  switch (key) {
    case 'departments':
      return { code: `D${randomUUID().slice(0, 6).toUpperCase()}`, name: uniqueName('Dept') };
    case 'positions':
      return { title: uniqueName('Position') };
    case 'locations':
      return { name: uniqueName('Location') };
    case 'skill-categories':
      return { name: uniqueName('Category'), description: 'Test category' };
    case 'skills':
      return { category_id: fixtures.skillCategoryId, name: uniqueName('Skill') };
    case 'competency-levels':
      return { rank: 3, name: uniqueName('Level') };
    case 'certification-types':
      return { name: uniqueName('Cert'), requires_expiry: true, validity_months: 24 };
    case 'training-types':
      return { name: uniqueName('Training type') };
    case 'training':
      return { title: uniqueName('Program'), training_type_id: fixtures.trainingTypeId };
    case 'training-requirements':
      return {
        training_program_id: fixtures.trainingProgramId,
        department_id: fixtures.departmentIds[role === 'admin' ? 'SALES' : 'FIN'],
      };
  }
}

/** A field every resource can change, for PATCH. */
function patchInput(key: ReferenceResourceKey): Record<string, unknown> {
  switch (key) {
    case 'departments':
    case 'locations':
    case 'skill-categories':
    case 'skills':
    case 'certification-types':
    case 'training-types':
      return { name: uniqueName('Renamed') };
    case 'positions':
    case 'training':
      return { title: uniqueName('Renamed') };
    case 'competency-levels':
      return { description: 'Updated by a test.' };
    case 'training-requirements':
      return { position_id: fixtures.positionId };
  }
}

async function firstId(key: ReferenceResourceKey): Promise<{ id: string; version: number }> {
  const res = await request(app).get(`/api/v1/${key}`).set('Authorization', tokens.admin);
  const rows = (res.body as { data: { id: string; version: number }[] }).data;
  if (!rows[0]) throw new Error(`No ${key} rows in the seed`);
  return rows[0];
}

describe.each(REFERENCE_RESOURCES.map((resource) => [resource.key, resource] as const))(
  'permissions for /api/v1/%s',
  (key, resource) => {
    it.each(APP_ROLES)('lets %s read the list and a single item', async (role) => {
      const list = await request(app).get(`/api/v1/${key}`).set('Authorization', tokens[role]);
      expect(list.status).toBe(200);
      const { data, meta } = list.body as { data: { id: string }[]; meta: { total: number } };
      expect(meta.total).toBe(data.length);
      expect(data.length).toBeGreaterThan(0);

      const item = await request(app)
        .get(`/api/v1/${key}/${data[0]?.id}`)
        .set('Authorization', tokens[role]);
      expect(item.status).toBe(200);
      expect(item.headers.etag).toMatch(/^"\d+"$/);
    });

    const readOnlyRoles = APP_ROLES.filter((role) => !resource.writeRoles.includes(role));
    if (readOnlyRoles.length > 0) {
      it.each(readOnlyRoles)('forbids %s from creating, editing or deleting', async (role) => {
        const target = await firstId(key);
        const auth = tokens[role];

        const created = await request(app)
          .post(`/api/v1/${key}`)
          .set('Authorization', auth)
          .send(createInput(key, role));
        const patched = await request(app)
          .patch(`/api/v1/${key}/${target.id}`)
          .set('Authorization', auth)
          .set('If-Match', `"${target.version}"`)
          .send(patchInput(key));
        const deleted = await request(app)
          .delete(`/api/v1/${key}/${target.id}`)
          .set('Authorization', auth);

        for (const res of [created, patched, deleted]) {
          expect(res.status).toBe(403);
          expect(apiErrorBodySchema.parse(res.body).error.code).toBe('FORBIDDEN');
        }
      });
    }

    if (key !== 'competency-levels') {
      it.each([...resource.writeRoles])('lets %s create, edit and delete', async (role) => {
        const auth = tokens[role];
        const created = await request(app)
          .post(`/api/v1/${key}`)
          .set('Authorization', auth)
          .send(createInput(key, role));
        expect(created.status).toBe(201);
        const row = (created.body as { data: { id: string; version: number } }).data;
        expect(created.headers.location).toBe(`/api/v1/${key}/${row.id}`);
        expect(created.headers.etag).toBe('"1"');

        const patched = await request(app)
          .patch(`/api/v1/${key}/${row.id}`)
          .set('Authorization', auth)
          .set('If-Match', created.headers.etag ?? '')
          .send(patchInput(key));
        expect(patched.status).toBe(200);
        expect((patched.body as { data: { version: number } }).data.version).toBe(2);
        expect(patched.headers.etag).toBe('"2"');

        const deleted = await request(app)
          .delete(`/api/v1/${key}/${row.id}`)
          .set('Authorization', auth);
        expect(deleted.status).toBe(204);

        const gone = await request(app).get(`/api/v1/${key}/${row.id}`).set('Authorization', auth);
        expect(gone.status).toBe(404);
      });
    }
  },
);

describe('reference data rules', () => {
  it('rejects unknown and invalid fields with details', async () => {
    const res = await request(app)
      .post('/api/v1/departments')
      .set('Authorization', tokens.admin)
      .send({ code: 'bad code!', name: ' ', is_admin: true });

    expect(res.status).toBe(422);
    const body = apiErrorBodySchema.parse(res.body);
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(body.error.details?.map((d) => d.field).sort()).toEqual(['(root)', 'code', 'name']);
  });

  it('normalises department codes to upper case and trims names', async () => {
    const suffix = randomUUID().slice(0, 4).toUpperCase();
    const res = await request(app)
      .post('/api/v1/departments')
      .set('Authorization', tokens.admin)
      .send({ code: `qa-${suffix.toLowerCase()}`, name: `  Quality ${suffix}  ` });

    expect(res.status).toBe(201);
    expect((res.body as { data: { code: string; name: string } }).data).toMatchObject({
      code: `QA-${suffix}`,
      name: `Quality ${suffix}`,
    });
  });

  it('returns CONFLICT for a duplicate', async () => {
    const res = await request(app)
      .post('/api/v1/departments')
      .set('Authorization', tokens.admin)
      .send({ code: 'TECH', name: uniqueName('Another') });
    expect(res.status).toBe(409);
    expect(apiErrorBodySchema.parse(res.body).error.code).toBe('CONFLICT');
  });

  it('returns CONFLICT for a competency rank that is already used', async () => {
    const res = await request(app)
      .post('/api/v1/competency-levels')
      .set('Authorization', tokens.admin)
      .send({ rank: 1, name: uniqueName('Level') });
    expect(res.status).toBe(409);
  });

  it('lets an admin edit a competency level description', async () => {
    const level = await firstId('competency-levels');
    const res = await request(app)
      .patch(`/api/v1/competency-levels/${level.id}`)
      .set('Authorization', tokens.admin)
      .set('If-Match', `"${level.version}"`)
      .send(patchInput('competency-levels'));
    expect(res.status).toBe(200);
  });

  it('points at the field when a referenced record does not exist', async () => {
    const res = await request(app)
      .post('/api/v1/skills')
      .set('Authorization', tokens.admin)
      .send({ category_id: randomUUID(), name: uniqueName('Orphan') });

    expect(res.status).toBe(422);
    expect(apiErrorBodySchema.parse(res.body).error.details).toEqual([
      { field: 'category_id', issue: 'Does not match an existing record.' },
    ]);
  });

  describe('optimistic locking', () => {
    it('requires If-Match on PATCH', async () => {
      const target = await firstId('locations');
      const res = await request(app)
        .patch(`/api/v1/locations/${target.id}`)
        .set('Authorization', tokens.admin)
        .send({ name: uniqueName('Renamed') });
      expect(res.status).toBe(428);
      expect(apiErrorBodySchema.parse(res.body).error.code).toBe('PRECONDITION_REQUIRED');
    });

    it('rejects a malformed If-Match', async () => {
      const target = await firstId('locations');
      const res = await request(app)
        .patch(`/api/v1/locations/${target.id}`)
        .set('Authorization', tokens.admin)
        .set('If-Match', '*')
        .send({ name: uniqueName('Renamed') });
      expect(res.status).toBe(400);
    });

    it('rejects an edit based on an old version', async () => {
      const created = await request(app)
        .post('/api/v1/positions')
        .set('Authorization', tokens.admin)
        .send({ title: uniqueName('Lock test') });
      const id = (created.body as { data: { id: string } }).data.id;

      const first = await request(app)
        .patch(`/api/v1/positions/${id}`)
        .set('Authorization', tokens.admin)
        .set('If-Match', '"1"')
        .send({ title: uniqueName('First edit') });
      const second = await request(app)
        .patch(`/api/v1/positions/${id}`)
        .set('Authorization', tokens.admin)
        .set('If-Match', '"1"')
        .send({ title: uniqueName('Second edit') });

      expect(first.status).toBe(200);
      expect(second.status).toBe(409);
      expect(apiErrorBodySchema.parse(second.body).error.message).toMatch(/Reload/);
    });

    it('rejects an empty PATCH', async () => {
      const target = await firstId('locations');
      const res = await request(app)
        .patch(`/api/v1/locations/${target.id}`)
        .set('Authorization', tokens.admin)
        .set('If-Match', `"${target.version}"`)
        .send({});
      expect(res.status).toBe(422);
    });
  });

  it('refuses to delete a department that employees belong to', async () => {
    const res = await request(app)
      .delete(`/api/v1/departments/${fixtures.departmentIds.TECH}`)
      .set('Authorization', tokens.admin);
    expect(res.status).toBe(409);
    expect(apiErrorBodySchema.parse(res.body).error.message).toMatch(/Deactivate/);
  });

  it('returns NOT_FOUND for a malformed or unknown id', async () => {
    for (const id of ['not-a-uuid', randomUUID()]) {
      const res = await request(app).get(`/api/v1/skills/${id}`).set('Authorization', tokens.hr);
      expect(res.status, id).toBe(404);
    }
  });

  it('hides inactive rows unless asked', async () => {
    const created = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', tokens.admin)
      .send({ name: uniqueName('Closed branch'), is_active: false });
    const id = (created.body as { data: { id: string } }).data.id;

    const list = async (query: string) =>
      (
        (await request(app).get(`/api/v1/locations${query}`).set('Authorization', tokens.employee))
          .body as { data: { id: string }[] }
      ).data.map((row) => row.id);

    expect(await list('')).not.toContain(id);
    expect(await list('?include_inactive=true')).toContain(id);
  });

  it('records who made each change in the audit log', async () => {
    const hr = demoUser('hr');
    const created = await request(app)
      .post('/api/v1/training-types')
      .set('Authorization', tokens.hr)
      .send({ name: uniqueName('Audited') });
    const id = (created.body as { data: { id: string } }).data.id;

    const entry = await db
      .selectFrom('audit_log')
      .select(['actor_user_id', 'action', 'table_name'])
      .where('record_id', '=', id)
      .executeTakeFirstOrThrow();
    expect(entry).toEqual({ actor_user_id: hr.id, action: 'insert', table_name: 'training_types' });
  });
});

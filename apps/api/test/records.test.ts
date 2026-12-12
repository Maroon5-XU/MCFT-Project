import { randomUUID } from 'node:crypto';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CertificationRecord, SkillRecord, TrainingRecord } from '@mcft/shared';
import { manilaToday } from '@mcft/shared';
import { withDatabase } from '../scripts/local-db';
import { TEST_ADMIN_URL, TEST_DB_NAME } from './db';
import { NOT_A_PDF, PDF_BYTES, createFakeStorage } from './fakeStorage';
import { bearerFor, createTestContext, demoUser, signToken } from './helpers';

const storage = createFakeStorage();
const { app, db } = createTestContext(storage);
const noStorage = createTestContext(null);
afterAll(async () => {
  await db.destroy();
  await noStorage.db.destroy();
});

/*
 * Every test here works on employees created for this file, so other test files running in
 * parallel never see their counts move. Each gets their own sign-in for self-service.
 */
const tokens = { hr: '', admin: '', techManager: '', opsManager: '' };
const ref = {
  proc: '',
  ops: '',
  position: '',
  skill: '',
  otherSkill: '',
  inactiveSkill: '',
  level2: '',
  level4: '',
  epa: '',
  bosh: '',
  program: '',
};

interface Person {
  employeeId: string;
  token: string;
}

async function createPerson(departmentId: string): Promise<Person> {
  const userId = randomUUID();
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const admin = new pg.Client({ connectionString: withDatabase(TEST_ADMIN_URL, TEST_DB_NAME) });
  await admin.connect();
  try {
    const { rows } = await admin.query<{ id: string }>(
      `insert into public.employees (employee_no, first_name, last_name, department_id, position_id)
       values ($1, 'Record', $2, $3, $4) returning id`,
      [`R-${suffix}`, `Tester ${suffix}`, departmentId, ref.position],
    );
    const employeeId = rows[0]?.id ?? '';
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      userId,
      `r.${suffix.toLowerCase()}@example.com`,
    ]);
    await admin.query(
      `insert into public.app_users (id, role, employee_id) values ($1, 'employee', $2)`,
      [userId, employeeId],
    );
    return { employeeId, token: `Bearer ${await signToken(userId)}` };
  } finally {
    await admin.end();
  }
}

async function idOf(table: 'skills' | 'certification_types', name: string): Promise<string> {
  return (
    await db.selectFrom(table).select('id').where('name', '=', name).executeTakeFirstOrThrow()
  ).id;
}

beforeAll(async () => {
  tokens.hr = await bearerFor('hr');
  tokens.admin = await bearerFor('admin');
  tokens.techManager = await bearerFor('manager');
  const ops = demoUser('manager', 'liza.fernandez@example.com');
  tokens.opsManager = `Bearer ${await signToken(ops.id)}`;

  const departments = await db.selectFrom('departments').select(['id', 'code']).execute();
  ref.proc = departments.find((d) => d.code === 'PROC')?.id ?? '';
  ref.ops = departments.find((d) => d.code === 'OPS')?.id ?? '';
  ref.position = (
    await db
      .selectFrom('positions')
      .select('id')
      .where('title', '=', 'Supply Chain Assistant')
      .executeTakeFirstOrThrow()
  ).id;
  ref.skill = await idOf('skills', 'Customer Communication');
  ref.otherSkill = await idOf('skills', 'Service Reporting');
  const levels = await db.selectFrom('competency_levels').select(['id', 'rank']).execute();
  ref.level2 = levels.find((l) => l.rank === 2)?.id ?? '';
  ref.level4 = levels.find((l) => l.rank === 4)?.id ?? '';
  ref.epa = await idOf('certification_types', 'EPA Universal Refrigerant Handling');
  ref.bosh = await idOf('certification_types', 'Basic Occupational Safety and Health');
  ref.program = (
    await db
      .selectFrom('training_programs')
      .select('id')
      .where('title', '=', 'Customer Service Excellence')
      .executeTakeFirstOrThrow()
  ).id;

  const category = await db.selectFrom('skill_categories').select('id').executeTakeFirstOrThrow();
  ref.inactiveSkill = (
    await db
      .insertInto('skills')
      .values({
        category_id: category.id,
        name: `Retired skill ${randomUUID().slice(0, 6)}`,
        is_active: false,
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
});

const base = (employeeId: string, kind: string) => `/api/v1/employees/${employeeId}/${kind}`;

function errorFields(body: unknown): string[] {
  return ((body as { error: { details?: { field: string }[] } }).error.details ?? []).map(
    (detail) => detail.field,
  );
}

describe('records entered by HR and managers', () => {
  it('saves HR entries as verified, with who verified them', async () => {
    const person = await createPerson(ref.proc);
    const res = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr)
      .send({
        skill_id: ref.skill,
        competency_level_id: ref.level4,
        notes: '  Assessed on site. ',
      });
    expect(res.status).toBe(201);
    expect(res.headers.etag).toBe('"1"');
    const record = (res.body as { data: SkillRecord }).data;
    expect(record).toMatchObject({
      verification_status: 'verified',
      notes: 'Assessed on site.',
      skill: { name: 'Customer Communication', category: 'Customer Service' },
      competency_level: { rank: 4 },
      submitted_by: { name: 'Maricel Gatchalian' },
      reviewed_by: { name: 'Maricel Gatchalian' },
    });

    const duplicate = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    expect(duplicate.status).toBe(409);
    expect(errorFields(duplicate.body)).toEqual(['skill_id']);
  });

  it('lets a manager record skills only inside their departments', async () => {
    const opsPerson = await createPerson(ref.ops);
    const procPerson = await createPerson(ref.proc);
    const body = { skill_id: ref.skill, competency_level_id: ref.level2 };

    const own = await request(app)
      .post(base(opsPerson.employeeId, 'skills'))
      .set('Authorization', tokens.opsManager)
      .send(body);
    expect(own.status).toBe(201);
    expect((own.body as { data: SkillRecord }).data.verification_status).toBe('verified');

    const outside = await request(app)
      .post(base(procPerson.employeeId, 'skills'))
      .set('Authorization', tokens.opsManager)
      .send(body);
    expect(outside.status).toBe(404);
  });

  it('refuses skills that have been retired from the catalogue', async () => {
    const person = await createPerson(ref.proc);
    const res = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr)
      .send({ skill_id: ref.inactiveSkill, competency_level_id: ref.level2 });
    expect(res.status).toBe(422);
    expect(errorFields(res.body)).toEqual(['skill_id']);
  });

  it('versions a verified record when HR corrects it, and requires a reason', async () => {
    const person = await createPerson(ref.proc);
    const created = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    const original = (created.body as { data: SkillRecord }).data;
    const url = `${base(person.employeeId, 'skills')}/${original.id}`;

    const noReason = await request(app)
      .patch(url)
      .set('Authorization', tokens.hr)
      .set('If-Match', '"1"')
      .send({ competency_level_id: ref.level4 });
    expect(noReason.status).toBe(422);
    expect(errorFields(noReason.body)).toEqual(['reason']);

    const corrected = await request(app)
      .patch(url)
      .set('Authorization', tokens.hr)
      .set('If-Match', '"1"')
      .send({ competency_level_id: ref.level4, reason: 'Reassessed after the practical exam.' });
    expect(corrected.status).toBe(201);
    const next = (corrected.body as { data: SkillRecord }).data;
    expect(next).toMatchObject({
      verification_status: 'verified',
      supersedes_id: original.id,
      competency_level: { rank: 4 },
      review_remarks: 'Reassessed after the practical exam.',
    });

    const history = await request(app)
      .get(`${base(person.employeeId, 'skills')}?history=true`)
      .set('Authorization', tokens.hr);
    const statuses = (history.body as { data: SkillRecord[] }).data.map(
      (r) => r.verification_status,
    );
    expect(statuses.sort()).toEqual(['superseded', 'verified']);

    const stale = await request(app)
      .patch(url)
      .set('Authorization', tokens.hr)
      .set('If-Match', '"1"')
      .send({ competency_level_id: ref.level2, reason: 'Again' });
    expect(stale.status).toBe(409);

    const audit = await db
      .selectFrom('audit_log')
      .select(['reason', 'action'])
      .where('table_name', '=', 'employee_skills')
      .where('record_id', 'in', [original.id, next.id])
      .where('reason', 'is not', null)
      .execute();
    expect(audit.length).toBe(2);
    expect(audit.every((row) => row.reason === 'Reassessed after the practical exam.')).toBe(true);
  });

  it('lets only HR and admins archive a verified record, with a reason', async () => {
    const person = await createPerson(ref.ops);
    const created = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr)
      .send({ skill_id: ref.otherSkill, competency_level_id: ref.level2 });
    const url = `${base(person.employeeId, 'skills')}/${(created.body as { data: SkillRecord }).data.id}`;

    expect((await request(app).delete(url).set('Authorization', tokens.opsManager)).status).toBe(
      403,
    );
    expect((await request(app).delete(url).set('Authorization', person.token)).status).toBe(403);
    const noReason = await request(app).delete(url).set('Authorization', tokens.hr).send({});
    expect(noReason.status).toBe(422);

    const archived = await request(app)
      .delete(url)
      .set('Authorization', tokens.admin)
      .send({ reason: 'Recorded against the wrong employee.' });
    expect(archived.status).toBe(204);

    const current = await request(app)
      .get(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr);
    expect((current.body as { data: SkillRecord[] }).data).toHaveLength(0);
    const again = await request(app)
      .delete(url)
      .set('Authorization', tokens.hr)
      .send({ reason: 'Twice' });
    expect(again.status).toBe(409);
  });
});

describe('employee self-service', () => {
  it('saves submissions as pending, editable and withdrawable only by their owner', async () => {
    const person = await createPerson(ref.proc);
    const created = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', person.token)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    expect(created.status).toBe(201);
    const record = (created.body as { data: SkillRecord }).data;
    expect(record).toMatchObject({ verification_status: 'pending', reviewed_by: null });
    const url = `${base(person.employeeId, 'skills')}/${record.id}`;

    const byReviewer = await request(app)
      .patch(url)
      .set('Authorization', tokens.hr)
      .set('If-Match', '"1"')
      .send({ notes: 'HR edit' });
    expect(byReviewer.status).toBe(409);
    expect((await request(app).delete(url).set('Authorization', tokens.hr)).status).toBe(409);

    const edited = await request(app)
      .patch(url)
      .set('Authorization', person.token)
      .set('If-Match', '"1"')
      .send({ competency_level_id: ref.level4, notes: 'Led three installs.' });
    expect(edited.status).toBe(200);
    expect(edited.headers.etag).toBe('"2"');
    expect((edited.body as { data: SkillRecord }).data).toMatchObject({
      id: record.id,
      verification_status: 'pending',
      competency_level: { rank: 4 },
    });

    const second = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', person.token)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    expect(second.status).toBe(409);

    const withdrawn = await request(app).delete(url).set('Authorization', person.token);
    expect(withdrawn.status).toBe(204);
    const trail = await db
      .selectFrom('audit_log')
      .select('action')
      .where('record_id', '=', record.id)
      .orderBy('id')
      .execute();
    expect(trail.map((row) => row.action)).toEqual(['insert', 'update', 'delete']);
  });

  it('turns an edit of a verified record into a pending version and keeps the verified one live', async () => {
    const person = await createPerson(ref.proc);
    const verified = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    const original = (verified.body as { data: SkillRecord }).data;
    const url = `${base(person.employeeId, 'skills')}/${original.id}`;

    const proposed = await request(app)
      .patch(url)
      .set('Authorization', person.token)
      .set('If-Match', '"1"')
      .send({ competency_level_id: ref.level4 });
    expect(proposed.status).toBe(201);
    expect((proposed.body as { data: SkillRecord }).data).toMatchObject({
      verification_status: 'pending',
      supersedes_id: original.id,
      competency_level: { rank: 4 },
    });

    const current = await request(app)
      .get(base(person.employeeId, 'skills'))
      .set('Authorization', person.token);
    const rows = (current.body as { data: SkillRecord[] }).data;
    expect(rows.map((r) => [r.verification_status, r.competency_level.rank]).sort()).toEqual([
      ['pending', 4],
      ['verified', 2],
    ]);

    const again = await request(app)
      .patch(url)
      .set('Authorization', person.token)
      .set('If-Match', '"1"')
      .send({ notes: 'One more change' });
    expect(again.status).toBe(409);
  });

  it('keeps people out of colleagues records', async () => {
    const person = await createPerson(ref.proc);
    const colleague = await createPerson(ref.proc);
    const res = await request(app)
      .post(base(colleague.employeeId, 'skills'))
      .set('Authorization', person.token)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    expect(res.status).toBe(404);
  });
});

describe('certification and training rules', () => {
  it('checks dates, and expiry against the certification type', async () => {
    const person = await createPerson(ref.proc);
    const url = base(person.employeeId, 'certifications');
    const today = manilaToday();

    const backwards = await request(app).post(url).set('Authorization', tokens.hr).send({
      certification_type_id: ref.epa,
      issuing_body: 'EPA',
      issued_on: '2025-06-01',
      expires_on: '2025-05-01',
    });
    expect(backwards.status).toBe(422);
    expect(errorFields(backwards.body)).toEqual(['expires_on']);

    const future = await request(app)
      .post(url)
      .set('Authorization', tokens.hr)
      .send({ certification_type_id: ref.bosh, issuing_body: 'DOLE', issued_on: '2999-01-01' });
    expect(errorFields(future.body)).toEqual(['issued_on']);

    const noExpiry = await request(app)
      .post(url)
      .set('Authorization', tokens.hr)
      .send({ certification_type_id: ref.epa, issuing_body: 'EPA', issued_on: '2025-06-01' });
    expect(noExpiry.status).toBe(422);
    expect(errorFields(noExpiry.body)).toEqual(['expires_on']);

    const expiringToday = await request(app).post(url).set('Authorization', tokens.hr).send({
      certification_type_id: ref.epa,
      issuing_body: 'EPA',
      issued_on: '2024-01-15',
      expires_on: today,
    });
    expect(expiringToday.status).toBe(201);
    expect((expiringToday.body as { data: CertificationRecord }).data).toMatchObject({
      validity_status: 'expiring',
      days_until_expiry: 0,
      has_evidence: false,
    });

    const permanent = await request(app)
      .post(url)
      .set('Authorization', tokens.hr)
      .send({ certification_type_id: ref.bosh, issuing_body: 'DOLE', issued_on: '2025-01-15' });
    expect((permanent.body as { data: CertificationRecord }).data.validity_status).toBe(
      'no_expiry',
    );
  });

  it('checks training status against its dates, including after an edit', async () => {
    const person = await createPerson(ref.proc);
    const url = base(person.employeeId, 'training');

    const noDate = await request(app)
      .post(url)
      .set('Authorization', person.token)
      .send({ training_program_id: ref.program, status: 'completed' });
    expect(errorFields(noDate.body)).toEqual(['completed_on']);

    const started = await request(app)
      .post(url)
      .set('Authorization', person.token)
      .send({ training_program_id: ref.program, status: 'in_progress', started_on: '2026-11-02' });
    expect(started.status).toBe(201);
    const record = (started.body as { data: TrainingRecord }).data;

    const finishedBeforeStart = await request(app)
      .patch(`${url}/${record.id}`)
      .set('Authorization', person.token)
      .set('If-Match', '"1"')
      .send({ status: 'completed', completed_on: '2026-10-01' });
    expect(errorFields(finishedBeforeStart.body)).toEqual(['completed_on']);

    const finished = await request(app)
      .patch(`${url}/${record.id}`)
      .set('Authorization', person.token)
      .set('If-Match', '"1"')
      .send({ status: 'completed', completed_on: '2026-11-04' });
    expect(finished.status).toBe(200);
    expect((finished.body as { data: TrainingRecord }).data).toMatchObject({
      status: 'completed',
      started_on: '2026-11-02',
      completed_on: '2026-11-04',
      verification_status: 'pending',
    });
  });

  it('refuses changes to an inactive employee', async () => {
    const person = await createPerson(ref.proc);
    await request(app)
      .delete(`/api/v1/employees/${person.employeeId}`)
      .set('Authorization', tokens.hr);
    const res = await request(app)
      .post(base(person.employeeId, 'skills'))
      .set('Authorization', tokens.hr)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    expect(res.status).toBe(409);
  });
});

describe('evidence files', () => {
  async function certificationFor(person: Person, token: string) {
    const res = await request(app)
      .post(base(person.employeeId, 'certifications'))
      .set('Authorization', token)
      .send({ certification_type_id: ref.bosh, issuing_body: 'DOLE', issued_on: '2025-03-01' });
    return (res.body as { data: CertificationRecord }).data;
  }

  it('uploads through a signed URL, checks the file, and hands out short download links', async () => {
    const person = await createPerson(ref.proc);
    const record = await certificationFor(person, tokens.hr);
    const url = `${base(person.employeeId, 'certifications')}/${record.id}/evidence`;

    const ticket = await request(app)
      .post(url)
      .set('Authorization', tokens.hr)
      .send({ content_type: 'application/pdf', size: PDF_BYTES.byteLength });
    expect(ticket.status).toBe(201);
    const { path, upload_url } = (ticket.body as { data: { path: string; upload_url: string } })
      .data;
    expect(path).toMatch(new RegExp(`^${person.employeeId}/${record.id}/[0-9a-f-]{36}\\.pdf$`));
    expect(upload_url).toContain(path);

    storage.put(path, PDF_BYTES);
    const confirmed = await request(app)
      .post(`${url}/confirm`)
      .set('Authorization', tokens.hr)
      .send({ path });
    expect(confirmed.status).toBe(200);
    expect((confirmed.body as { data: CertificationRecord }).data.has_evidence).toBe(true);

    const download = await request(app).get(url).set('Authorization', person.token);
    expect(download.status).toBe(200);
    expect(download.body).toEqual({
      data: { url: expect.stringContaining(path) as string, expires_in: 60 },
    });
  });

  it('deletes uploads that are not really PDFs or images', async () => {
    const person = await createPerson(ref.proc);
    const record = await certificationFor(person, tokens.hr);
    const url = `${base(person.employeeId, 'certifications')}/${record.id}/evidence`;
    const ticket = await request(app)
      .post(url)
      .set('Authorization', tokens.hr)
      .send({ content_type: 'application/pdf', size: NOT_A_PDF.byteLength });
    const { path } = (ticket.body as { data: { path: string } }).data;
    storage.put(path, NOT_A_PDF);

    const res = await request(app)
      .post(`${url}/confirm`)
      .set('Authorization', tokens.hr)
      .send({ path });
    expect(res.status).toBe(422);
    expect(storage.objects.has(path)).toBe(false);

    const foreign = await request(app)
      .post(`${url}/confirm`)
      .set('Authorization', tokens.hr)
      .send({ path: `${randomUUID()}/${record.id}/${randomUUID()}.pdf` });
    expect(foreign.status).toBe(422);
  });

  it('rejects large or unsupported files before issuing an upload URL', async () => {
    const person = await createPerson(ref.proc);
    const record = await certificationFor(person, tokens.hr);
    const url = `${base(person.employeeId, 'certifications')}/${record.id}/evidence`;

    const big = await request(app)
      .post(url)
      .set('Authorization', tokens.hr)
      .send({ content_type: 'application/pdf', size: 6 * 1024 * 1024 });
    expect(big.status).toBe(413);

    const exe = await request(app)
      .post(url)
      .set('Authorization', tokens.hr)
      .send({ content_type: 'application/x-msdownload', size: 1000 });
    expect(exe.status).toBe(422);
  });

  it('lets an employee attach files to their own submissions but not to verified records', async () => {
    const person = await createPerson(ref.proc);
    const own = await certificationFor(person, person.token);
    const ownTicket = await request(app)
      .post(`${base(person.employeeId, 'certifications')}/${own.id}/evidence`)
      .set('Authorization', person.token)
      .send({ content_type: 'image/png', size: 2048 });
    expect(ownTicket.status).toBe(201);

    const verified = await request(app)
      .post(base(person.employeeId, 'certifications'))
      .set('Authorization', tokens.hr)
      .send({
        certification_type_id: ref.epa,
        issuing_body: 'EPA',
        issued_on: '2025-03-01',
        expires_on: '2028-03-01',
      });
    const verifiedId = (verified.body as { data: CertificationRecord }).data.id;
    const refused = await request(app)
      .post(`${base(person.employeeId, 'certifications')}/${verifiedId}/evidence`)
      .set('Authorization', person.token)
      .send({ content_type: 'image/png', size: 2048 });
    expect(refused.status).toBe(403);
  });

  it('answers 503 when the server has no storage configured', async () => {
    const person = await createPerson(ref.proc);
    const record = await certificationFor(person, tokens.hr);
    const res = await request(noStorage.app)
      .post(`${base(person.employeeId, 'certifications')}/${record.id}/evidence`)
      .set('Authorization', tokens.hr)
      .send({ content_type: 'application/pdf', size: 1000 });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ error: { code: 'SERVICE_UNAVAILABLE' } });
  });
});

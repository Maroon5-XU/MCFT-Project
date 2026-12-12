import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { QueueItem, SkillRecord, VerificationQueueResponse } from '@mcft/shared';
import { withDatabase } from '../scripts/local-db';
import { TEST_ADMIN_URL, TEST_DB_NAME } from './db';
import { bearerFor, createTestContext, demoUser, signToken } from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.destroy());

/*
 * Every test works on people created for this file and filters the queue by their unique
 * surname, so submissions from other test files never change what these tests see.
 */
const tokens = { hr: '', admin: '', opsManager: '', employee: '' };
const ref = { proc: '', ops: '', position: '', skill: '', otherSkill: '', level2: '', level4: '' };

interface Person {
  employeeId: string;
  userId: string;
  token: string;
  /** Unique surname fragment, used as the queue search. */
  tag: string;
}

async function createPerson(
  departmentId: string,
  role: 'employee' | 'manager' = 'employee',
): Promise<Person> {
  const userId = randomUUID();
  const tag = `Rev${randomUUID().slice(0, 6)}`;
  const admin = new pg.Client({ connectionString: withDatabase(TEST_ADMIN_URL, TEST_DB_NAME) });
  await admin.connect();
  try {
    const { rows } = await admin.query<{ id: string }>(
      `insert into public.employees (employee_no, first_name, last_name, department_id, position_id)
       values ($1, 'Queue', $2, $3, $4) returning id`,
      [`V-${tag}`, tag, departmentId, ref.position],
    );
    const employeeId = rows[0]?.id ?? '';
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      userId,
      `${tag.toLowerCase()}@example.com`,
    ]);
    await admin.query(`insert into public.app_users (id, role, employee_id) values ($1, $2, $3)`, [
      userId,
      role,
      employeeId,
    ]);
    if (role === 'manager') {
      await admin.query(
        'insert into public.manager_scopes (user_id, department_id) values ($1, $2)',
        [userId, departmentId],
      );
    }
    return { employeeId, userId, tag, token: `Bearer ${await signToken(userId)}` };
  } finally {
    await admin.end();
  }
}

beforeAll(async () => {
  tokens.hr = await bearerFor('hr');
  tokens.admin = await bearerFor('admin');
  tokens.employee = await bearerFor('employee');
  tokens.opsManager = `Bearer ${await signToken(demoUser('manager', 'liza.fernandez@example.com').id)}`;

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
  const skills = await db.selectFrom('skills').select(['id', 'name']).execute();
  ref.skill = skills.find((s) => s.name === 'Customer Communication')?.id ?? '';
  ref.otherSkill = skills.find((s) => s.name === 'Service Reporting')?.id ?? '';
  const levels = await db.selectFrom('competency_levels').select(['id', 'rank']).execute();
  ref.level2 = levels.find((l) => l.rank === 2)?.id ?? '';
  ref.level4 = levels.find((l) => l.rank === 4)?.id ?? '';
});

const skillsUrl = (person: Person) => `/api/v1/employees/${person.employeeId}/skills`;
const decisionUrl = (id: string, kind = 'skills') => `/api/v1/verifications/${kind}/${id}/decision`;

async function submitSkill(person: Person, skillId = ref.skill): Promise<SkillRecord> {
  const res = await request(app)
    .post(skillsUrl(person))
    .set('Authorization', person.token)
    .send({ skill_id: skillId, competency_level_id: ref.level2, notes: 'Handled 20 calls.' });
  expect(res.status).toBe(201);
  return (res.body as { data: SkillRecord }).data;
}

async function queue(
  token: string,
  query: Record<string, string>,
): Promise<{ status: number; body: VerificationQueueResponse }> {
  const res = await request(app)
    .get('/api/v1/verifications')
    .query(query)
    .set('Authorization', token);
  return { status: res.status, body: res.body as VerificationQueueResponse };
}

function decide(token: string, record: { id: string; version: number }, body: object) {
  return request(app)
    .post(decisionUrl(record.id))
    .set('Authorization', token)
    .set('If-Match', `"${record.version}"`)
    .send(body);
}

async function auditTrail(recordId: string) {
  const { rows } = await sql<{ action: string; status: string | null; reason: string | null }>`
    select action, new_data ->> 'verification_status' as status, reason
    from public.audit_log
    where table_name = 'employee_skills' and record_id = ${recordId}
    order by id`.execute(db);
  return rows;
}

describe('review queue', () => {
  it('lists submissions oldest first, with the employee and counts per type', async () => {
    const person = await createPerson(ref.proc);
    const first = await submitSkill(person);
    const second = await submitSkill(person, ref.otherSkill);

    const res = await queue(tokens.hr, { q: person.tag });
    expect(res.status).toBe(200);
    expect(res.body.data.map((item) => item.record.id)).toEqual([first.id, second.id]);
    const [item] = res.body.data;
    expect(item).toMatchObject({
      kind: 'skills',
      current: null,
      employee: {
        id: person.employeeId,
        name: `Queue ${person.tag}`,
        employee_no: `V-${person.tag}`,
      },
    });
    expect(res.body.meta).toMatchObject({
      total: 2,
      counts: { skills: 2, certifications: 0, training: 0 },
    });

    const onlyTraining = await queue(tokens.hr, { q: person.tag, type: 'training' });
    expect(onlyTraining.body.data).toEqual([]);
    expect(onlyTraining.body.meta.counts.skills).toBe(2);
  });

  it('shows the verified value a change would replace', async () => {
    const person = await createPerson(ref.proc);
    const verified = await request(app)
      .post(skillsUrl(person))
      .set('Authorization', tokens.hr)
      .send({ skill_id: ref.skill, competency_level_id: ref.level2 });
    const original = (verified.body as { data: SkillRecord }).data;
    const change = await request(app)
      .patch(`${skillsUrl(person)}/${original.id}`)
      .set('Authorization', person.token)
      .set('If-Match', `"${original.version}"`)
      .send({ competency_level_id: ref.level4 });
    expect(change.status).toBe(201);

    const [item] = (await queue(tokens.hr, { q: person.tag })).body.data as [
      Extract<QueueItem, { kind: 'skills' }>,
    ];
    expect(item.record.competency_level.rank).toBe(4);
    expect(item.current?.id).toBe(original.id);
    expect(item.current?.competency_level.rank).toBe(2);
  });

  it('limits managers to their departments and is closed to employees', async () => {
    const proc = await createPerson(ref.proc);
    const ops = await createPerson(ref.ops);
    const procRecord = await submitSkill(proc);
    await submitSkill(ops);

    expect((await queue(tokens.opsManager, { q: proc.tag })).body.data).toEqual([]);
    expect((await queue(tokens.opsManager, { q: ops.tag })).body.data).toHaveLength(1);
    const outside = await decide(tokens.opsManager, procRecord, { decision: 'approve' });
    expect(outside.status).toBe(404);

    expect((await queue(tokens.employee, {})).status).toBe(403);
  });

  it('never shows reviewers their own submissions and refuses to let them decide them', async () => {
    const manager = await createPerson(ref.ops, 'manager');
    const own = await submitSkill(manager);

    expect((await queue(manager.token, { q: manager.tag })).body.data).toEqual([]);
    const res = await decide(manager.token, own, { decision: 'approve' });
    expect(res.status).toBe(403);
    expect((res.body as { error: { message: string } }).error.message).toMatch(/own submission/);

    // Someone else can.
    expect((await queue(tokens.hr, { q: manager.tag })).body.data).toHaveLength(1);
  });
});

describe('review decisions', () => {
  it('runs the full submit, request changes, resubmit, approve loop, all in the audit log', async () => {
    const person = await createPerson(ref.ops);
    const submitted = await submitSkill(person);

    const missingRemarks = await decide(tokens.opsManager, submitted, {
      decision: 'request_changes',
    });
    expect(missingRemarks.status).toBe(422);

    const sentBack = await decide(tokens.opsManager, submitted, {
      decision: 'request_changes',
      remarks: 'Add which accounts you handled.',
    });
    expect(sentBack.status).toBe(200);
    const returned = (sentBack.body as { data: SkillRecord }).data;
    expect(returned).toMatchObject({
      verification_status: 'changes_requested',
      review_remarks: 'Add which accounts you handled.',
      reviewed_by: { name: expect.any(String) as string },
    });
    expect((await queue(tokens.hr, { q: person.tag })).body.data).toEqual([]);
    expect(
      (await queue(tokens.hr, { q: person.tag, status: 'changes_requested' })).body.data,
    ).toHaveLength(1);

    const resubmitted = await request(app)
      .patch(`${skillsUrl(person)}/${submitted.id}`)
      .set('Authorization', person.token)
      .set('If-Match', `"${returned.version}"`)
      .send({ notes: 'Handled 20 calls for the Jollibee and Max’s accounts.' });
    expect(resubmitted.status).toBe(200);
    const pending = (resubmitted.body as { data: SkillRecord }).data;
    expect(pending.verification_status).toBe('pending');
    expect((await queue(tokens.hr, { q: person.tag })).body.data).toHaveLength(1);

    const approved = await decide(tokens.hr, pending, { decision: 'approve' });
    expect(approved.status).toBe(200);
    expect(approved.headers.etag).toBe(
      `"${(approved.body as { data: SkillRecord }).data.version}"`,
    );
    expect((approved.body as { data: SkillRecord }).data).toMatchObject({
      verification_status: 'verified',
      review_remarks: null,
    });

    expect(await auditTrail(submitted.id)).toEqual([
      { action: 'insert', status: 'pending', reason: null },
      { action: 'update', status: 'changes_requested', reason: 'Add which accounts you handled.' },
      { action: 'update', status: 'pending', reason: null },
      { action: 'update', status: 'verified', reason: null },
    ]);
  });

  it('supersedes the verified value when a change is approved', async () => {
    const person = await createPerson(ref.proc);
    const original = (
      (
        await request(app)
          .post(skillsUrl(person))
          .set('Authorization', tokens.hr)
          .send({ skill_id: ref.skill, competency_level_id: ref.level2 })
      ).body as {
        data: SkillRecord;
      }
    ).data;
    const change = (
      (
        await request(app)
          .patch(`${skillsUrl(person)}/${original.id}`)
          .set('Authorization', person.token)
          .set('If-Match', `"${original.version}"`)
          .send({ competency_level_id: ref.level4 })
      ).body as { data: SkillRecord }
    ).data;

    const res = await decide(tokens.admin, change, { decision: 'approve', remarks: 'Checked.' });
    expect(res.status).toBe(200);

    const rows = await db
      .selectFrom('employee_skills')
      .select(['id', 'verification_status'])
      .where('employee_id', '=', person.employeeId)
      .execute();
    expect(Object.fromEntries(rows.map((row) => [row.id, row.verification_status]))).toEqual({
      [original.id]: 'superseded',
      [change.id]: 'verified',
    });
  });

  it('approves a fresh submission for a skill that already has a verified value', async () => {
    const person = await createPerson(ref.proc);
    const original = (
      (
        await request(app)
          .post(skillsUrl(person))
          .set('Authorization', tokens.hr)
          .send({ skill_id: ref.skill, competency_level_id: ref.level2 })
      ).body as {
        data: SkillRecord;
      }
    ).data;
    const fresh = await submitSkill(person);

    expect((await decide(tokens.hr, fresh, { decision: 'approve' })).status).toBe(200);
    const old = await db
      .selectFrom('employee_skills')
      .select('verification_status')
      .where('id', '=', original.id)
      .executeTakeFirstOrThrow();
    expect(old.verification_status).toBe('superseded');
  });

  it('rejects with a reason, and a second decision is refused', async () => {
    const person = await createPerson(ref.proc);
    const submitted = await submitSkill(person);

    const rejected = await decide(tokens.hr, submitted, {
      decision: 'reject',
      remarks: 'No evidence of this skill.',
    });
    expect(rejected.status).toBe(200);
    expect((rejected.body as { data: SkillRecord }).data.verification_status).toBe('rejected');

    const again = await decide(tokens.admin, submitted, { decision: 'approve' });
    expect(again.status).toBe(409);
    expect((again.body as { error: { message: string } }).error.message).toMatch(/already decided/);
  });

  it('refuses a decision on a version the reviewer has not seen', async () => {
    const person = await createPerson(ref.proc);
    const submitted = await submitSkill(person);
    const edited = await request(app)
      .patch(`${skillsUrl(person)}/${submitted.id}`)
      .set('Authorization', person.token)
      .set('If-Match', `"${submitted.version}"`)
      .send({ competency_level_id: ref.level4 });
    expect(edited.status).toBe(200);

    const stale = await decide(tokens.hr, submitted, { decision: 'approve' });
    expect(stale.status).toBe(409);
    expect((stale.body as { error: { message: string } }).error.message).toMatch(/changed/);

    const blind = await request(app)
      .post(decisionUrl(submitted.id))
      .set('Authorization', tokens.hr)
      .send({ decision: 'approve' });
    expect(blind.status).toBe(428);
  });

  it('answers 404 for unknown kinds and records, and 422 for unknown decisions', async () => {
    const person = await createPerson(ref.proc);
    const submitted = await submitSkill(person);

    const wrongKind = await request(app)
      .post(decisionUrl(submitted.id, 'invoices'))
      .set('Authorization', tokens.hr)
      .set('If-Match', '"1"')
      .send({ decision: 'approve' });
    expect(wrongKind.status).toBe(404);

    const missing = await decide(
      tokens.hr,
      { id: randomUUID(), version: 1 },
      {
        decision: 'approve',
      },
    );
    expect(missing.status).toBe(404);

    const unknown = await decide(tokens.hr, submitted, { decision: 'maybe' });
    expect(unknown.status).toBe(422);
  });
});

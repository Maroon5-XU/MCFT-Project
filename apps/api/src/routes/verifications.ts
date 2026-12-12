import { Router } from 'express';
import { sql, type Expression, type Kysely, type SqlBool } from 'kysely';
import {
  RECORD_KINDS,
  RECORD_KIND_LABELS,
  reviewDecisionSchema,
  verificationQueueQuerySchema,
  type QueueEmployee,
  type QueueItem,
  type RecordByKind,
  type RecordKind,
  type VerificationQueueQuery,
  type VerificationQueueResponse,
  type VerificationStatus,
} from '@mcft/shared';
import { getAuth, type AuthContext } from '../auth/context';
import { requireRole } from '../auth/middleware';
import { canSeeEmployee, employeeScope, recordWriteMode } from '../auth/scope';
import { withActor, type Database } from '../db';
import { likePattern } from '../db/search';
import { AppError } from '../errors';
import { bodyOf, etag, parseIdParam, parseIfMatch } from '../http';
import {
  RECORD_IDENTITIES,
  RECORD_TABLES,
  selectRecords,
  type RecordTable,
} from '../records/queries';

/*
 * The review queue: submissions from employees waiting for a manager, HR or an admin.
 * Reviewers never see or decide their own submissions; those go to someone else.
 * Table and column names come only from the fixed maps in records/queries.ts.
 */

interface DecisionRow {
  id: string;
  employee_id: string;
  version: number;
  verification_status: VerificationStatus;
  supersedes_id: string | null;
  [column: string]: unknown;
}
type DecisionDb = Kysely<Record<RecordTable, DecisionRow>>;

/** All three record tables as one relation, with just what the queue needs to filter and sort. */
const QUEUE_SOURCE = sql`(
  select 'skills'::text as kind, id, employee_id, verification_status, submitted_at
    from public.employee_skills
  union all
  select 'certifications', id, employee_id, verification_status, submitted_at
    from public.employee_certifications
  union all
  select 'training', id, employee_id, verification_status, submitted_at
    from public.employee_trainings
)`;

function queueConditions(auth: AuthContext, query: VerificationQueueQuery): Expression<SqlBool> {
  const parts = [
    employeeScope(auth, 'e'),
    sql<boolean>`e.employment_status = 'active'`,
    sql<boolean>`q.verification_status = ${query.status}::public.verification_status`,
  ];
  if (auth.employeeId) parts.push(sql<boolean>`q.employee_id <> ${auth.employeeId}`);
  if (query.department_id) parts.push(sql<boolean>`e.department_id = ${query.department_id}`);
  if (query.q) {
    const pattern = likePattern(query.q);
    parts.push(sql<boolean>`(lower(e.first_name || ' ' || e.last_name) like ${pattern}
      or lower(e.employee_no) like ${pattern})`);
  }
  return sql<SqlBool>`${sql.join(parts, sql` and `)}`;
}

/** Records by id for each kind on the page, plus the verified records they would replace. */
async function loadItems(
  db: Database,
  rows: readonly { kind: RecordKind; id: string }[],
): Promise<QueueItem[]> {
  const idsByKind = new Map<RecordKind, string[]>();
  for (const row of rows) idsByKind.set(row.kind, [...(idsByKind.get(row.kind) ?? []), row.id]);

  const records = new Map<string, RecordByKind[RecordKind]>();
  const currents = new Map<string, RecordByKind[RecordKind]>();
  for (const [kind, ids] of idsByKind) {
    const table = RECORD_TABLES[kind];
    const identity = RECORD_IDENTITIES[kind];
    for (const record of await selectRecords(db, kind, { recordIds: ids })) {
      records.set(record.id, record);
    }
    // The verified row an approval would supersede: the one the submission names, or for
    // skills and certifications the verified row for the same skill or type.
    const pairs = await sql<{ pending_id: string; current_id: string }>`
      select p.id as pending_id, c.id as current_id
      from ${sql.table(`public.${table}`)} p
      join ${sql.table(`public.${table}`)} c
        on c.employee_id = p.employee_id
       and c.verification_status = 'verified'
       and (c.id = p.supersedes_id
            ${kind === 'training' ? sql`` : sql`or c.${sql.ref(identity)} = p.${sql.ref(identity)}`})
      where p.id = any(${ids}::uuid[])`.execute(db);
    const currentIds = pairs.rows.map((pair) => pair.current_id);
    if (currentIds.length > 0) {
      const byId = new Map(
        (await selectRecords(db, kind, { recordIds: currentIds })).map((record) => [
          record.id,
          record,
        ]),
      );
      for (const pair of pairs.rows) {
        const current = byId.get(pair.current_id);
        if (current) currents.set(pair.pending_id, current);
      }
    }
  }

  const employeeIds = [...new Set([...records.values()].map((record) => record.employee_id))];
  const employees = new Map<string, QueueEmployee>();
  if (employeeIds.length > 0) {
    const found = await db
      .selectFrom('employees as e')
      .innerJoin('departments as d', 'd.id', 'e.department_id')
      .innerJoin('positions as p', 'p.id', 'e.position_id')
      .select([
        'e.id',
        'e.employee_no',
        sql<string>`e.first_name || ' ' || e.last_name`.as('name'),
        sql<QueueEmployee['department']>`json_build_object('id', d.id, 'name', d.name)`.as(
          'department',
        ),
        sql<QueueEmployee['position']>`json_build_object('id', p.id, 'title', p.title)`.as(
          'position',
        ),
      ])
      .where('e.id', 'in', employeeIds)
      .execute();
    for (const employee of found) employees.set(employee.id, employee);
  }

  return rows.flatMap((row) => {
    const record = records.get(row.id);
    const employee = record && employees.get(record.employee_id);
    if (!record || !employee) return [];
    return [
      {
        kind: row.kind,
        record,
        current: currents.get(row.id) ?? null,
        employee,
      } as QueueItem,
    ];
  });
}

export function verificationsRouter({ db }: { db: Database }): Router {
  const router = Router();
  const reviewers = requireRole('manager', 'hr', 'admin');
  const decisionDb = db as unknown as DecisionDb;

  router.get('/verifications', reviewers, async (req, res) => {
    const auth = getAuth(res);
    const query = verificationQueueQuerySchema.parse(req.query);
    const where = queueConditions(auth, query);
    const typeFilter = query.type ? sql`and q.kind = ${query.type}` : sql``;

    const [countRows, pageRows] = await Promise.all([
      sql<{ kind: RecordKind; total: string }>`
        select q.kind, count(*) as total
        from ${QUEUE_SOURCE} q join public.employees e on e.id = q.employee_id
        where ${where}
        group by q.kind`.execute(db),
      sql<{ kind: RecordKind; id: string }>`
        select q.kind, q.id
        from ${QUEUE_SOURCE} q join public.employees e on e.id = q.employee_id
        where ${where} ${typeFilter}
        order by q.submitted_at asc, q.id asc
        limit ${query.page_size} offset ${(query.page - 1) * query.page_size}`.execute(db),
    ]);

    const counts = Object.fromEntries(RECORD_KINDS.map((kind) => [kind, 0])) as Record<
      RecordKind,
      number
    >;
    for (const row of countRows.rows) counts[row.kind] = Number(row.total);
    const total = query.type
      ? counts[query.type]
      : Object.values(counts).reduce((sum, value) => sum + value, 0);

    const body: VerificationQueueResponse = {
      data: await loadItems(db, pageRows.rows),
      meta: { total, page: query.page, page_size: query.page_size, counts },
    };
    res.json(body);
  });

  router.post('/verifications/:type/:recordId/decision', reviewers, async (req, res) => {
    const auth = getAuth(res);
    const kind = RECORD_KINDS.find((candidate) => candidate === req.params.type);
    if (!kind) throw new AppError('NOT_FOUND', 'There is no such kind of record.');
    const { singular } = RECORD_KIND_LABELS[kind];
    const recordId = parseIdParam(req, 'recordId', singular);
    const expectedVersion = parseIfMatch(req);
    const { decision, remarks } = reviewDecisionSchema.parse(bodyOf(req));
    const table = RECORD_TABLES[kind];

    const row = await decisionDb
      .selectFrom(table)
      .selectAll()
      .where('id', '=', recordId)
      .$castTo<DecisionRow>()
      .executeTakeFirst();
    const employee = row
      ? await db
          .selectFrom('employees')
          .select(['id', 'department_id', 'employment_status'])
          .where('id', '=', row.employee_id)
          .executeTakeFirst()
      : undefined;
    if (!row || !employee || !canSeeEmployee(auth, employee)) {
      throw new AppError('NOT_FOUND', `This ${singular} does not exist.`);
    }
    if (auth.employeeId === employee.id) {
      throw new AppError(
        'FORBIDDEN',
        'You cannot review your own submission. Another manager or HR will review it.',
      );
    }
    if (recordWriteMode(auth, employee) !== 'reviewer') {
      throw new AppError('FORBIDDEN', `You cannot review this ${singular}.`);
    }
    if (employee.employment_status !== 'active') {
      throw new AppError(
        'CONFLICT',
        'This employee is inactive, so their submissions are on hold.',
      );
    }
    if (row.verification_status !== 'pending') {
      throw new AppError(
        'CONFLICT',
        row.verification_status === 'changes_requested'
          ? `Changes were already requested on this ${singular}. It returns to the queue when the employee resubmits.`
          : `This ${singular} was already decided by someone else. Reload the queue.`,
      );
    }
    const stale = new AppError(
      'CONFLICT',
      `The employee changed this ${singular} after you opened it. Reload to review the latest version.`,
    );
    if (row.version !== expectedVersion) throw stale;

    await withActor(
      db,
      { userId: auth.userId, ...(remarks ? { reason: remarks } : {}) },
      async (trx) => {
        const records = trx as unknown as DecisionDb;
        if (decision === 'approve') {
          // Retire the verified value first: only one verified row per skill or type may exist.
          const identity = RECORD_IDENTITIES[kind];
          await records
            .updateTable(table)
            .set({ verification_status: 'superseded' } as unknown as DecisionRow)
            .where('employee_id', '=', row.employee_id)
            .where('verification_status', '=', 'verified')
            .where((eb) =>
              kind === 'training' || !row[identity]
                ? eb('id', '=', row.supersedes_id ?? recordId)
                : eb.or([
                    eb('id', '=', row.supersedes_id ?? recordId),
                    eb(identity, '=', row[identity] as string),
                  ]),
            )
            .execute();
        }
        const status: VerificationStatus =
          decision === 'approve'
            ? 'verified'
            : decision === 'reject'
              ? 'rejected'
              : 'changes_requested';
        const decided = await records
          .updateTable(table)
          .set({
            verification_status: status,
            reviewed_by: auth.userId,
            reviewed_at: sql`now()`,
            review_remarks: remarks ?? null,
          } as unknown as DecisionRow)
          .where('id', '=', recordId)
          .where('version', '=', expectedVersion)
          .where('verification_status', '=', 'pending')
          .returning('id')
          .executeTakeFirst();
        // Another reviewer or the employee got there first; roll everything back.
        if (!decided) throw stale;
      },
    );

    const [record] = await selectRecords(db, kind, { recordId });
    if (!record) throw new Error(`Record ${recordId} vanished after deciding it`);
    res.set('ETag', etag(record.version)).json({ data: record });
  });

  return router;
}

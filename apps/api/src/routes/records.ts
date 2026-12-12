import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { sql, type Kysely } from 'kysely';
import type { Logger } from 'pino';
import type { z } from 'zod';
import {
  EVIDENCE_MAX_BYTES,
  OPEN_STATUSES,
  RECORD_KINDS,
  RECORD_KIND_LABELS,
  certificationRecordSchema,
  certificationRecordUpdateSchema,
  evidenceConfirmSchema,
  evidenceUploadRequestSchema,
  recordDeleteSchema,
  skillRecordFieldsSchema,
  skillRecordUpdateSchema,
  trainingRecordSchema,
  trainingRecordUpdateSchema,
  type EvidenceDownload,
  type EvidenceUploadTicket,
  type RecordKind,
  type VerificationStatus,
} from '@mcft/shared';
import { getAuth, type AuthContext } from '../auth/context';
import { canArchiveRecords, recordWriteMode, type RecordWriteMode } from '../auth/scope';
import { withActor, type Database } from '../db';
import { AppError } from '../errors';
import { bodyOf, etag, parseIdParam, parseIfMatch } from '../http';
import { RECORD_TABLES, selectRecords, type RecordTable } from '../records/queries';
import { EVIDENCE_EXTENSIONS, sniffEvidenceType, type EvidenceStorage } from '../storage';
import { findVisibleEmployee } from './employees';

/*
 * Skills, certifications and training share one lifecycle, so one set of handlers serves all
 * three. Table and column names come only from the fixed configuration below, never from the
 * request; every value is a bound parameter.
 */

interface RawRecord {
  id: string;
  employee_id: string;
  version: number;
  verification_status: VerificationStatus;
  evidence_path?: string | null;
  [column: string]: unknown;
}
type RecordDb = Kysely<Record<RecordTable, RawRecord>>;

interface KindConfig {
  kind: RecordKind;
  table: RecordTable;
  /** What the record is about. Fixed for the record's life: a different skill is a new record. */
  identity: 'skill_id' | 'certification_type_id' | 'training_program_id';
  reference: { table: 'skills' | 'certification_types' | 'training_programs'; label: string };
  /** Columns copied into a new version when a verified record is edited. */
  editable: readonly string[];
  createSchema: z.ZodType<Record<string, unknown>>;
  updateSchema: z.ZodType<Record<string, unknown> & { reason?: string | undefined }>;
  /** Validates the record as it would be after an edit, so cross-field rules always hold. */
  mergedSchema: z.ZodType<Record<string, unknown>>;
  hasEvidence: boolean;
}

const KINDS: Record<RecordKind, KindConfig> = {
  skills: {
    kind: 'skills',
    table: RECORD_TABLES.skills,
    identity: 'skill_id',
    reference: { table: 'skills', label: 'skill' },
    editable: ['competency_level_id', 'notes'],
    createSchema: skillRecordFieldsSchema,
    updateSchema: skillRecordUpdateSchema,
    mergedSchema: skillRecordFieldsSchema,
    hasEvidence: false,
  },
  certifications: {
    kind: 'certifications',
    table: RECORD_TABLES.certifications,
    identity: 'certification_type_id',
    reference: { table: 'certification_types', label: 'certification type' },
    editable: ['credential_no', 'issuing_body', 'issued_on', 'expires_on'],
    createSchema: certificationRecordSchema,
    updateSchema: certificationRecordUpdateSchema,
    mergedSchema: certificationRecordSchema,
    hasEvidence: true,
  },
  training: {
    kind: 'training',
    table: RECORD_TABLES.training,
    identity: 'training_program_id',
    reference: { table: 'training_programs', label: 'training program' },
    editable: ['status', 'started_on', 'completed_on', 'conducting_body', 'remarks'],
    createSchema: trainingRecordSchema,
    updateSchema: trainingRecordUpdateSchema,
    mergedSchema: trainingRecordSchema,
    hasEvidence: true,
  },
};

const isOpen = (status: VerificationStatus) =>
  (OPEN_STATUSES as readonly VerificationStatus[]).includes(status);

/** Dates come back from Postgres as YYYY-MM-DD strings (see db/index.ts); everything else as is. */
function pick(row: RawRecord, columns: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(columns.map((column) => [column, row[column] ?? null]));
}

/** Zod output for optional fields can hold `undefined`; the database wants them left out. */
function definedOnly(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

const DOWNLOAD_TTL_SECONDS = 60;
const PATH_PATTERN = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpg)$/;

export interface RecordsRouterDeps {
  db: Database;
  storage: EvidenceStorage | null;
  logger: Logger;
}

export function recordsRouter({ db, storage, logger }: RecordsRouterDeps): Router {
  const router = Router();
  const recordDb = db as unknown as RecordDb;

  interface Target {
    auth: AuthContext;
    employee: { id: string; department_id: string; employment_status: string };
    mode: RecordWriteMode;
  }

  /** The employee in the URL, if the caller may see them, and what the caller may do. */
  async function loadTarget(req: Request, res: Response): Promise<Target> {
    const auth = getAuth(res);
    const employeeId = parseIdParam(req, 'id', 'employee');
    const employee = await findVisibleEmployee(db, auth, employeeId);
    if (!employee) throw new AppError('NOT_FOUND', 'This employee does not exist.');
    return { auth, employee, mode: recordWriteMode(auth, employee) };
  }

  function requireActiveEmployee(target: Target): void {
    if (target.employee.employment_status !== 'active') {
      throw new AppError(
        'CONFLICT',
        'This employee is inactive. Reactivate them before changing their records.',
      );
    }
  }

  async function loadRaw(config: KindConfig, target: Target, req: Request): Promise<RawRecord> {
    const recordId = parseIdParam(req, 'recordId', RECORD_KIND_LABELS[config.kind].singular);
    const row = await recordDb
      .selectFrom(config.table)
      .selectAll()
      .where('id', '=', recordId)
      .where('employee_id', '=', target.employee.id)
      .$castTo<RawRecord>()
      .executeTakeFirst();
    if (!row) {
      throw new AppError(
        'NOT_FOUND',
        `This ${RECORD_KIND_LABELS[config.kind].singular} does not exist.`,
      );
    }
    return row;
  }

  async function sendRecord(
    res: Response,
    config: KindConfig,
    id: string,
    status: number,
    location?: string,
  ): Promise<void> {
    const [record] = await selectRecords(db, config.kind, { recordId: id });
    if (!record) throw new Error(`Record ${id} vanished after writing it`);
    if (location) res.location(location);
    res.status(status).set('ETag', etag(record.version)).json({ data: record });
  }

  /** New records must point at a reference item that exists and is still in use. */
  async function assertActiveReference(config: KindConfig, id: unknown): Promise<void> {
    const { table, label } = config.reference;
    const row =
      typeof id === 'string'
        ? await db.selectFrom(table).select('is_active').where('id', '=', id).executeTakeFirst()
        : undefined;
    if (!row) {
      throw new AppError('VALIDATION_FAILED', `Choose a ${label} from the list.`, [
        { field: config.identity, issue: 'Does not match an existing record.' },
      ]);
    }
    if (!row.is_active) {
      throw new AppError('VALIDATION_FAILED', `This ${label} is no longer in use.`, [
        { field: config.identity, issue: `This ${label} is no longer in use. Choose another.` },
      ]);
    }
  }

  function requireReason(reason: string | undefined, action: string): string {
    if (!reason) {
      throw new AppError('VALIDATION_FAILED', `Give a reason for ${action}.`, [
        { field: 'reason', issue: `Give a reason for ${action}. It is kept in the audit log.` },
      ]);
    }
    return reason;
  }

  const staleVersion = (config: KindConfig) =>
    new AppError(
      'CONFLICT',
      `Someone else changed this ${RECORD_KIND_LABELS[config.kind].singular} after you opened it. Reload to see their changes, then try again.`,
    );

  const notCurrent = (config: KindConfig) =>
    new AppError(
      'CONFLICT',
      `This ${RECORD_KIND_LABELS[config.kind].singular} is no longer current and cannot be changed.`,
    );

  const awaitingReview = (config: KindConfig) =>
    new AppError(
      'CONFLICT',
      `This ${RECORD_KIND_LABELS[config.kind].singular} is waiting for review. Approve, reject or ask for changes instead.`,
    );

  /** Deletes stored files nothing points to any more. Failures only leave an orphan behind. */
  async function removeOrphanedEvidence(config: KindConfig, path: string | null | undefined) {
    if (!path || !storage) return;
    const stillUsed = await recordDb
      .selectFrom(config.table)
      .select('id')
      .where('evidence_path', '=', path)
      .executeTakeFirst();
    if (stillUsed) return;
    await storage.remove([path]).catch((err: unknown) => {
      logger.warn({ err, path }, 'Could not delete an orphaned evidence file');
    });
  }

  for (const kind of RECORD_KINDS) {
    const config = KINDS[kind];
    const base = `/employees/:id/${kind}`;
    const item = `${base}/:recordId`;
    const { singular } = RECORD_KIND_LABELS[kind];

    router.get(base, async (req, res) => {
      const target = await loadTarget(req, res);
      const history = req.query.history === 'true';
      const records = await selectRecords(db, kind, {
        employeeId: target.employee.id,
        ...(history ? {} : { statuses: ['verified', ...OPEN_STATUSES] }),
      });
      res.json({ data: records, meta: { total: records.length } });
    });

    router.get(item, async (req, res) => {
      const target = await loadTarget(req, res);
      const row = await loadRaw(config, target, req);
      await sendRecord(res, config, row.id, 200);
    });

    router.post(base, async (req, res) => {
      const target = await loadTarget(req, res);
      if (!target.mode)
        throw new AppError('FORBIDDEN', 'You cannot add records for this employee.');
      requireActiveEmployee(target);
      const input = config.createSchema.parse(bodyOf(req));
      await assertActiveReference(config, input[config.identity]);

      const { auth } = target;
      const verified = target.mode === 'reviewer';
      const created = await withActor(db, { userId: auth.userId }, (trx) =>
        (trx as unknown as RecordDb)
          .insertInto(config.table)
          .values({
            ...definedOnly(input),
            employee_id: target.employee.id,
            verification_status: verified ? 'verified' : 'pending',
            submitted_by: auth.userId,
            ...(verified ? { reviewed_by: auth.userId, reviewed_at: sql`now()` } : {}),
          })
          .returning('id')
          .executeTakeFirstOrThrow(),
      );
      await sendRecord(
        res,
        config,
        created.id,
        201,
        `${req.baseUrl}/employees/${target.employee.id}/${kind}/${created.id}`,
      );
    });

    router.patch(item, async (req, res) => {
      const target = await loadTarget(req, res);
      const row = await loadRaw(config, target, req);
      const expectedVersion = parseIfMatch(req);
      const { reason, ...changes } = config.updateSchema.parse(bodyOf(req));
      const fields = definedOnly(changes);
      if (Object.keys(fields).length === 0) {
        throw new AppError('VALIDATION_FAILED', 'Send at least one field to change.');
      }
      if (!target.mode) throw new AppError('FORBIDDEN', `You cannot change this ${singular}.`);
      requireActiveEmployee(target);
      if (row.version !== expectedVersion) throw staleVersion(config);

      const merged = config.mergedSchema.parse({
        [config.identity]: row[config.identity],
        ...pick(row, config.editable),
        ...fields,
      });
      const next = pick(merged as RawRecord, config.editable);
      const { auth } = target;

      if (isOpen(row.verification_status)) {
        // Only the person who submitted can rework a submission; reviewers decide on it instead.
        if (target.mode !== 'self') throw awaitingReview(config);
        const updated = await withActor(db, { userId: auth.userId }, (trx) =>
          (trx as unknown as RecordDb)
            .updateTable(config.table)
            .set({
              ...next,
              verification_status: 'pending',
              submitted_at: sql`now()`,
            } as unknown as RawRecord)
            .where('id', '=', row.id)
            .where('version', '=', expectedVersion)
            .returning('id')
            .executeTakeFirst(),
        );
        if (!updated) throw staleVersion(config);
        await sendRecord(res, config, row.id, 200);
        return;
      }

      if (row.verification_status !== 'verified') throw notCurrent(config);

      // A verified record is never edited in place: the change becomes a new version, so the
      // verified value stays searchable until the change itself is verified.
      const newVersion = {
        ...next,
        [config.identity]: row[config.identity],
        employee_id: row.employee_id,
        supersedes_id: row.id,
        submitted_by: auth.userId,
        ...(config.hasEvidence ? { evidence_path: row.evidence_path ?? null } : {}),
      };

      if (target.mode === 'self') {
        const created = await withActor(db, { userId: auth.userId }, (trx) =>
          (trx as unknown as RecordDb)
            .insertInto(config.table)
            .values({ ...newVersion, verification_status: 'pending' })
            .returning('id')
            .executeTakeFirstOrThrow(),
        );
        await sendRecord(
          res,
          config,
          created.id,
          201,
          `${req.baseUrl}/employees/${target.employee.id}/${kind}/${created.id}`,
        );
        return;
      }

      const why = requireReason(reason, 'changing a verified record');
      const created = await withActor(db, { userId: auth.userId, reason: why }, async (trx) => {
        const superseded = await (trx as unknown as RecordDb)
          .updateTable(config.table)
          .set({
            verification_status: 'superseded',
          } as unknown as RawRecord)
          .where('id', '=', row.id)
          .where('version', '=', expectedVersion)
          .where('verification_status', '=', 'verified')
          .returning('id')
          .executeTakeFirst();
        if (!superseded) throw staleVersion(config);
        return (trx as unknown as RecordDb)
          .insertInto(config.table)
          .values({
            ...newVersion,
            verification_status: 'verified',
            reviewed_by: auth.userId,
            reviewed_at: sql`now()`,
            review_remarks: why,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
      });
      await sendRecord(
        res,
        config,
        created.id,
        201,
        `${req.baseUrl}/employees/${target.employee.id}/${kind}/${created.id}`,
      );
    });

    router.delete(item, async (req, res) => {
      const target = await loadTarget(req, res);
      const row = await loadRaw(config, target, req);
      const { reason } = recordDeleteSchema.parse(bodyOf(req));
      const { auth } = target;

      if (isOpen(row.verification_status)) {
        // Withdrawing a submission deletes it; the audit log keeps the trail.
        if (target.mode !== 'self') throw awaitingReview(config);
        await withActor(db, { userId: auth.userId }, (trx) =>
          (trx as unknown as RecordDb).deleteFrom(config.table).where('id', '=', row.id).execute(),
        );
        if (config.hasEvidence) await removeOrphanedEvidence(config, row.evidence_path);
        res.status(204).end();
        return;
      }

      if (row.verification_status !== 'verified') throw notCurrent(config);
      if (!canArchiveRecords(auth)) {
        throw new AppError('FORBIDDEN', `Only HR can archive a verified ${singular}.`);
      }
      const why = requireReason(reason, 'archiving');
      const archived = await withActor(db, { userId: auth.userId, reason: why }, (trx) =>
        (trx as unknown as RecordDb)
          .updateTable(config.table)
          .set({
            verification_status: 'archived',
            reviewed_by: auth.userId,
            reviewed_at: sql`now()`,
            review_remarks: why,
          } as unknown as RawRecord)
          .where('id', '=', row.id)
          .where('verification_status', '=', 'verified')
          .returning('id')
          .executeTakeFirst(),
      );
      if (!archived) throw staleVersion(config);
      res.status(204).end();
    });

    if (!config.hasEvidence) continue;

    function requireStorage(): EvidenceStorage {
      if (!storage) {
        throw new AppError(
          'SERVICE_UNAVAILABLE',
          'File uploads are not set up on this server yet. Save the record without evidence for now.',
        );
      }
      return storage;
    }

    /** The owner can attach files while a submission is open; reviewers to any current record. */
    function assertCanAttach(target: Target, row: RawRecord): void {
      const open = isOpen(row.verification_status);
      const allowed =
        (target.mode === 'self' && open) ||
        (target.mode === 'reviewer' && (open || row.verification_status === 'verified'));
      if (!allowed) {
        throw new AppError(
          'FORBIDDEN',
          row.verification_status === 'verified' && target.mode === 'self'
            ? `Edit this ${singular} to send new evidence with the change.`
            : `You cannot attach evidence to this ${singular}.`,
        );
      }
    }

    router.post(`${item}/evidence`, async (req, res) => {
      const target = await loadTarget(req, res);
      const row = await loadRaw(config, target, req);
      requireActiveEmployee(target);
      assertCanAttach(target, row);
      const declared = bodyOf(req) as { size?: unknown };
      if (typeof declared.size === 'number' && declared.size > EVIDENCE_MAX_BYTES) {
        throw new AppError('PAYLOAD_TOO_LARGE', 'The file is larger than 5 MB.', [
          { field: 'size', issue: 'Upload a file of 5 MB or less.' },
        ]);
      }
      const { content_type: contentType } = evidenceUploadRequestSchema.parse(declared);
      const path = `${target.employee.id}/${row.id}/${randomUUID()}.${EVIDENCE_EXTENSIONS[contentType]}`;
      const uploadUrl = await requireStorage().createUploadUrl(path);
      const body: { data: EvidenceUploadTicket } = { data: { upload_url: uploadUrl, path } };
      res.status(201).json(body);
    });

    router.post(`${item}/evidence/confirm`, async (req, res) => {
      const target = await loadTarget(req, res);
      const row = await loadRaw(config, target, req);
      requireActiveEmployee(target);
      assertCanAttach(target, row);
      const { path } = evidenceConfirmSchema.parse(bodyOf(req));
      if (!PATH_PATTERN.test(path) || !path.startsWith(`${target.employee.id}/${row.id}/`)) {
        throw new AppError('VALIDATION_FAILED', 'This upload does not belong to this record.', [
          { field: 'path', issue: 'Upload the file again.' },
        ]);
      }

      const files = requireStorage();
      const bytes = await files.read(path);
      if (!bytes) {
        throw new AppError('VALIDATION_FAILED', 'The file was not uploaded. Try again.', [
          { field: 'path', issue: 'No file was found at this upload address.' },
        ]);
      }
      const reject = async (code: 'PAYLOAD_TOO_LARGE' | 'VALIDATION_FAILED', message: string) => {
        await files.remove([path]).catch(() => undefined);
        throw new AppError(code, message, [{ field: 'file', issue: message }]);
      };
      if (bytes.byteLength > EVIDENCE_MAX_BYTES) {
        await reject('PAYLOAD_TOO_LARGE', 'The file is larger than 5 MB.');
      }
      const actualType = sniffEvidenceType(bytes);
      const declaredExtension = path.split('.').at(-1);
      if (!actualType || EVIDENCE_EXTENSIONS[actualType] !== declaredExtension) {
        await reject(
          'VALIDATION_FAILED',
          'This file is not a PDF, JPEG or PNG. Upload a scan or photo of the certificate.',
        );
      }

      const previous = row.evidence_path ?? null;
      const updated = await withActor(db, { userId: target.auth.userId }, (trx) =>
        (trx as unknown as RecordDb)
          .updateTable(config.table)
          .set({ evidence_path: path } as unknown as RawRecord)
          .where('id', '=', row.id)
          .where('verification_status', '=', row.verification_status)
          .returning('id')
          .executeTakeFirst(),
      );
      if (!updated) {
        await files.remove([path]).catch(() => undefined);
        throw staleVersion(config);
      }
      if (previous && previous !== path) await removeOrphanedEvidence(config, previous);
      await sendRecord(res, config, row.id, 200);
    });

    router.get(`${item}/evidence`, async (req, res) => {
      const target = await loadTarget(req, res);
      const row = await loadRaw(config, target, req);
      if (!row.evidence_path) {
        throw new AppError('NOT_FOUND', `No evidence is attached to this ${singular}.`);
      }
      const url = await requireStorage().createDownloadUrl(row.evidence_path, DOWNLOAD_TTL_SECONDS);
      const body: { data: EvidenceDownload } = {
        data: { url, expires_in: DOWNLOAD_TTL_SECONDS },
      };
      res.json(body);
    });
  }

  return router;
}

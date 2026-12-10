import { Router, type Request, type Response } from 'express';
import type { Insertable, Kysely, Updateable } from 'kysely';
import { z } from 'zod';
import {
  REFERENCE_RESOURCES,
  type ReferenceResourceDefinition,
  type ReferenceResourceKey,
} from '@mcft/shared';
import { requireRole } from '../auth/middleware';
import { getAuth } from '../auth/context';
import { withActor } from '../db';
import type { DB } from '../db/schema';
import { AppError } from '../errors';

type ReferenceTable =
  | 'departments'
  | 'positions'
  | 'locations'
  | 'skill_categories'
  | 'skills'
  | 'competency_levels'
  | 'certification_types'
  | 'training_types'
  | 'training_programs'
  | 'training_requirements';

const TABLES: Record<ReferenceResourceKey, ReferenceTable> = {
  departments: 'departments',
  positions: 'positions',
  locations: 'locations',
  'skill-categories': 'skill_categories',
  skills: 'skills',
  'competency-levels': 'competency_levels',
  'certification-types': 'certification_types',
  'training-types': 'training_types',
  training: 'training_programs',
  'training-requirements': 'training_requirements',
};

/*
 * The ten reference tables share one shape (id, version, timestamps, a few columns), so one
 * handler serves them all. Table and column names come only from the fixed lists above and in
 * REFERENCE_RESOURCES, never from the request; every value is a bound parameter.
 */
interface ReferenceRow {
  id: string;
  version: number;
  is_active?: boolean;
  [column: string]: unknown;
}
type ReferenceDb = Kysely<Record<ReferenceTable, ReferenceRow>>;

const MAX_ROWS = 1000;
const idSchema = z.uuid();
const listQuerySchema = z.object({
  include_inactive: z.stringbool().optional(),
});
const IF_MATCH_PATTERN = /^(?:W\/)?"?(\d{1,9})"?$/;

function etag(version: number): string {
  return `"${version}"`;
}

function parseId(req: Request): string {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) throw new AppError('NOT_FOUND', 'The requested resource was not found.');
  return parsed.data;
}

function parseIfMatch(req: Request): number {
  const header = req.get('if-match');
  if (!header) {
    throw new AppError(
      'PRECONDITION_REQUIRED',
      'Send the If-Match header with the version you are editing.',
    );
  }
  const match = IF_MATCH_PATTERN.exec(header.trim());
  if (!match?.[1]) {
    throw new AppError('MALFORMED_REQUEST', 'If-Match must be a record version such as "3".');
  }
  return Number(match[1]);
}

function sendItem(res: Response, row: ReferenceRow, status = 200): void {
  res.status(status).set('ETag', etag(row.version)).json({ data: row });
}

function resourceRoutes(db: ReferenceDb, resource: ReferenceResourceDefinition): Router {
  const router = Router();
  const table = TABLES[resource.key];
  const base = `/${resource.key}`;
  const notFound = () => new AppError('NOT_FOUND', `This ${resource.singular} does not exist.`);
  const canWrite = requireRole(...resource.writeRoles);
  const updateSchema = resource.inputSchema
    .partial()
    .refine((value) => Object.keys(value).length > 0, 'Send at least one field to change.');

  router.get(base, async (req, res) => {
    const query = listQuerySchema.parse(req.query);
    let select = db.selectFrom(table).selectAll();
    if (resource.hasActiveFlag && !query.include_inactive) {
      select = select.where('is_active', '=', true);
    }
    const rows = await select.orderBy(resource.sortColumn).orderBy('id').limit(MAX_ROWS).execute();
    res.json({ data: rows, meta: { total: rows.length } });
  });

  router.get(`${base}/:id`, async (req, res) => {
    const row = await db
      .selectFrom(table)
      .selectAll()
      .where('id', '=', parseId(req))
      .$castTo<ReferenceRow>()
      .executeTakeFirst();
    if (!row) throw notFound();
    sendItem(res, row);
  });

  router.post(base, canWrite, async (req, res) => {
    const input = resource.inputSchema.parse(req.body) as Insertable<ReferenceRow>;
    const row = await withActor(db, { userId: getAuth(res).userId }, (trx) =>
      trx
        .insertInto(table)
        .values(input)
        .returningAll()
        .$castTo<ReferenceRow>()
        .executeTakeFirstOrThrow(),
    );
    res.location(`${req.baseUrl}${base}/${row.id}`);
    sendItem(res, row, 201);
  });

  router.patch(`${base}/:id`, canWrite, async (req, res) => {
    const id = parseId(req);
    const expectedVersion = parseIfMatch(req);
    const changes: Updateable<ReferenceRow> = updateSchema.parse(req.body);

    const row = await withActor(db, { userId: getAuth(res).userId }, (trx) =>
      trx
        .updateTable(table)
        .set(changes)
        .where('id', '=', id)
        .where('version', '=', expectedVersion)
        .returningAll()
        .$castTo<ReferenceRow>()
        .executeTakeFirst(),
    );
    if (!row) {
      const current = await db
        .selectFrom(table)
        .select('version')
        .where('id', '=', id)
        .executeTakeFirst();
      if (!current) throw notFound();
      throw new AppError(
        'CONFLICT',
        `Someone else changed this ${resource.singular} after you opened it. Reload to see their changes, then try again.`,
      );
    }
    sendItem(res, row);
  });

  router.delete(`${base}/:id`, canWrite, async (req, res) => {
    const id = parseId(req);
    const deleted = await withActor(db, { userId: getAuth(res).userId }, (trx) =>
      trx.deleteFrom(table).where('id', '=', id).returning('id').executeTakeFirst(),
    );
    if (!deleted) throw notFound();
    res.status(204).end();
  });

  return router;
}

/** CRUD routes for every reference list. Reads: any signed-in user. Writes: per resource. */
export function referenceRouter({ db }: { db: Kysely<DB> }): Router {
  const router = Router();
  const referenceDb = db as unknown as ReferenceDb;
  for (const resource of REFERENCE_RESOURCES) {
    router.use(resourceRoutes(referenceDb, resource));
  }
  return router;
}

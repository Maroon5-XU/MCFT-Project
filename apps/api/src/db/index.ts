import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely';
import pg from 'pg';
import type { Logger } from 'pino';
import type { DB } from './schema';

export type Database = Kysely<DB>;
export type DatabaseTransaction = Transaction<DB>;

const DATE_OID = 1082;
const NUMERIC_OID = 1700;

/*
 * Keep DATE columns as 'YYYY-MM-DD' strings. Parsing them into JS Dates shifts them by the
 * server's timezone offset, which turns 17 Dec into 16 Dec for a UTC server reading Manila data.
 * NUMERIC values in this schema are small ratios, so a JS number is exact enough.
 */
pg.types.setTypeParser(DATE_OID, (value) => value);
pg.types.setTypeParser(NUMERIC_OID, (value) => Number(value));

/**
 * TLS settings for a hosted database. With the provider's CA certificate (Supabase: Database
 * Settings, SSL Configuration) the server is fully verified; without one, local connections stay
 * plain. Keep `sslmode` out of DATABASE_URL: settings in the URL override these.
 */
export function databaseSsl(caCertificate: string | undefined): pg.PoolConfig['ssl'] {
  if (!caCertificate) return undefined;
  // Hosting dashboards often store a pasted PEM with literal "\n" sequences.
  return { ca: caCertificate.replace(/\\n/g, '\n'), rejectUnauthorized: true };
}

export function createDb(
  connectionString: string,
  poolMax: number,
  logger?: Logger,
  ssl?: pg.PoolConfig['ssl'],
): Database {
  const pool = new pg.Pool({
    connectionString,
    max: poolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    // statement_timeout is set on the mcft_api role (migration 20261213000100): the transaction
    // pooler used in hosting rejects or drops per-connection settings.
    application_name: 'mcft-api',
    ...(ssl ? { ssl } : {}),
  });
  // An idle connection can be cut by the server (restart, failover, pooler timeout). Without a
  // listener, pg re-throws that as an uncaught 'error' event and the whole API process exits.
  // The pool already discards the broken client, so logging is all that is needed.
  pool.on('error', (err) => {
    logger?.warn({ err }, 'Idle database connection closed by the server');
  });
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
}

export interface Actor {
  userId: string;
  /** Optional free-text reason stored with every audit row the transaction writes. */
  reason?: string;
}

/**
 * Runs writes in a transaction that tells the audit trigger who made the change.
 * `set_config(..., true)` scopes the settings to this transaction, so pooled connections
 * never carry one user's identity into another request.
 */
export async function withActor<Schema, T>(
  db: Kysely<Schema>,
  actor: Actor,
  work: (trx: Transaction<Schema>) => Promise<T>,
): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.actor_id', ${actor.userId}, true), set_config('app.reason', ${actor.reason ?? ''}, true)`.execute(
      trx,
    );
    return work(trx);
  });
}

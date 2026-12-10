import type { RequestHandler } from 'express';
import type { Logger } from 'pino';
import { sql } from 'kysely';
import type { AppRole } from '@mcft/shared';
import type { Database } from '../db';
import { AppError } from '../errors';
import type { AuthContext } from './context';
import { InvalidTokenError, type TokenVerifier } from './tokens';

const BEARER_PATTERN = /^Bearer ([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/;
const LAST_SEEN_INTERVAL = '5 minutes';

const NO_ACCESS_MESSAGE =
  'Your account does not have access to this system. Ask an administrator to give you access.';

async function loadAuthContext(
  db: Database,
  userId: string,
  email: string | null,
): Promise<AuthContext | undefined> {
  const user = await db
    .selectFrom('app_users as u')
    .leftJoin('employees as e', 'e.id', 'u.employee_id')
    .select(['u.id', 'u.role', 'u.is_active', 'u.employee_id', 'e.employment_status'])
    .where('u.id', '=', userId)
    .executeTakeFirst();

  if (!user?.is_active) return undefined;
  // An employee account stops working the moment HR marks the employee inactive.
  if (user.employee_id && user.employment_status === 'inactive') return undefined;

  const managedDepartmentIds =
    user.role === 'manager'
      ? (
          await db
            .selectFrom('manager_scopes')
            .select('department_id')
            .where('user_id', '=', userId)
            .orderBy('department_id')
            .execute()
        ).map((row) => row.department_id)
      : [];

  return {
    userId: user.id,
    email,
    role: user.role,
    employeeId: user.employee_id,
    managedDepartmentIds,
  };
}

export interface AuthenticateDeps {
  db: Database;
  verifyToken: TokenVerifier;
  logger: Logger;
}

/**
 * Requires a valid Supabase access token in the Authorization header and an active app_users
 * row. Tokens travel in a header rather than a cookie, so cross-site requests cannot carry them
 * and CSRF does not apply.
 */
export function authenticate({ db, verifyToken, logger }: AuthenticateDeps): RequestHandler {
  return async (req, res, next) => {
    const match = BEARER_PATTERN.exec(req.get('authorization') ?? '');
    if (!match?.[1]) {
      next(new AppError('UNAUTHENTICATED', 'Sign in to continue.'));
      return;
    }

    let verified;
    try {
      verified = await verifyToken(match[1]);
    } catch (err) {
      if (err instanceof InvalidTokenError) {
        req.log.info({ reason: err.message }, 'Rejected access token');
        next(new AppError('UNAUTHENTICATED', 'Your session has expired. Sign in again.'));
        return;
      }
      next(err);
      return;
    }

    const auth = await loadAuthContext(db, verified.userId, verified.email);
    if (!auth) {
      next(new AppError('FORBIDDEN', NO_ACCESS_MESSAGE));
      return;
    }
    res.locals.auth = auth;

    // Throttled so a busy session writes at most once every few minutes. Failure is not fatal.
    void sql`update app_users set last_seen_at = now()
             where id = ${auth.userId}
               and (last_seen_at is null or last_seen_at < now() - ${LAST_SEEN_INTERVAL}::interval)`
      .execute(db)
      .catch((err: unknown) => logger.warn({ err }, 'Could not record last_seen_at'));

    next();
  };
}

/** Allows the request only for the listed roles. Must run after authenticate(). */
export function requireRole(...roles: readonly AppRole[]): RequestHandler {
  return (_req, res, next) => {
    const role = res.locals.auth?.role;
    if (!role || !roles.includes(role)) {
      next(new AppError('FORBIDDEN', 'You do not have permission to do this.'));
      return;
    }
    next();
  };
}

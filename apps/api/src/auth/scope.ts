import { sql, type RawBuilder } from 'kysely';
import type { AuthContext } from './context';

/*
 * Who may see and change which employee's data. Every employee route goes through these
 * helpers, so the rules live in one place:
 *   - HR and admins: every employee.
 *   - Managers: employees in the departments they manage, plus themselves.
 *   - Employees: only themselves.
 * Records outside the caller's reach answer 404, so their existence never leaks.
 */

/** True when the caller sees every employee. */
export function seesEveryone(auth: AuthContext): boolean {
  return auth.role === 'hr' || auth.role === 'admin';
}

/**
 * SQL condition restricting an employees query to what the caller may see.
 * `alias` is the employees table alias in the query; it is always a literal from our code.
 */
export function employeeScope(auth: AuthContext, alias = 'e'): RawBuilder<boolean> {
  const id = sql.ref(`${alias}.id`);
  const department = sql.ref(`${alias}.department_id`);

  if (seesEveryone(auth)) return sql<boolean>`true`;
  if (auth.role === 'manager') {
    return sql<boolean>`(${department} = any(${auth.managedDepartmentIds}::uuid[]) or ${id} = ${auth.employeeId})`;
  }
  return auth.employeeId ? sql<boolean>`${id} = ${auth.employeeId}` : sql<boolean>`false`;
}

export function canSeeEmployee(
  auth: AuthContext,
  employee: { id: string; department_id: string },
): boolean {
  if (seesEveryone(auth)) return true;
  if (auth.employeeId === employee.id) return true;
  return auth.role === 'manager' && auth.managedDepartmentIds.includes(employee.department_id);
}

/**
 * How the caller may add or change this employee's skills, certifications and training:
 *   - `self`: their own records. Submissions wait for a manager or HR to verify them.
 *   - `reviewer`: someone else's records they are responsible for. Saved as verified.
 *   - `null`: not allowed.
 */
export type RecordWriteMode = 'self' | 'reviewer' | null;

export function recordWriteMode(
  auth: AuthContext,
  employee: { id: string; department_id: string },
): RecordWriteMode {
  if (auth.employeeId === employee.id) return 'self';
  if (seesEveryone(auth)) return 'reviewer';
  if (auth.role === 'manager' && auth.managedDepartmentIds.includes(employee.department_id)) {
    return 'reviewer';
  }
  return null;
}

/** Archiving a verified record removes it from searches, so it is limited to HR and admins. */
export function canArchiveRecords(auth: AuthContext): boolean {
  return seesEveryone(auth);
}

/** Creating, editing and deactivating employees is an HR task. */
export function canManageEmployees(auth: AuthContext): boolean {
  return seesEveryone(auth);
}

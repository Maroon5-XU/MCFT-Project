import type { Response } from 'express';
import type { AppRole } from '@mcft/shared';

export interface AuthContext {
  userId: string;
  email: string | null;
  role: AppRole;
  /** Linked employee record. Always set for the employee role; optional for staff roles. */
  employeeId: string | null;
  /** Departments a manager may see. Empty for every other role. */
  managedDepartmentIds: string[];
}

declare global {
  // Express declares Locals in this namespace; augmenting it types res.locals everywhere.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Locals {
      requestId?: string;
      auth?: AuthContext;
    }
  }
}

/** Returns the signed-in user. Only call it behind the authenticate middleware. */
export function getAuth(res: Response): AuthContext {
  const { auth } = res.locals;
  if (!auth) throw new Error('getAuth called on a route without authenticate()');
  return auth;
}

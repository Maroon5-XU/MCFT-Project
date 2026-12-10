import type { ReactNode } from 'react';
import type { AppRole } from '@mcft/shared';
import { ForbiddenPage } from '../pages/ForbiddenPage';
import { hasRole, useMe } from './authContext';

interface RequireRoleProps {
  roles: readonly AppRole[];
  children: ReactNode;
}

/**
 * Hides a page from roles that cannot use it. This is for a clear experience only:
 * the API enforces the same rules on every request.
 */
export function RequireRole({ roles, children }: RequireRoleProps) {
  const me = useMe();
  return hasRole(me, roles) ? children : <ForbiddenPage />;
}

import { z } from 'zod';

export const APP_ROLES = ['employee', 'manager', 'hr', 'admin'] as const;
export const appRoleSchema = z.enum(APP_ROLES);
export type AppRole = z.infer<typeof appRoleSchema>;

export const ROLE_LABELS: Record<AppRole, string> = {
  employee: 'Employee',
  manager: 'Manager',
  hr: 'HR',
  admin: 'Administrator',
};

export interface MeEmployee {
  id: string;
  employee_no: string;
  first_name: string;
  last_name: string;
  department: { id: string; name: string };
  position: { id: string; title: string };
}

/** Response body of GET /api/v1/me. */
export interface Me {
  id: string;
  email: string | null;
  role: AppRole;
  employee: MeEmployee | null;
  /** Departments a manager may see. Empty for other roles, who are not department-scoped. */
  managed_department_ids: string[];
}

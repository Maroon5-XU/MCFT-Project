import type { AppRole } from '@mcft/shared';

/**
 * Sign-in accounts for the demo and for local development, linked to invented employees in
 * supabase/seed.sql. Fixed ids keep local databases, tests and the dev auth server in step.
 * Passwords are never stored here: they come from DEMO_USER_PASSWORD.
 */
export interface DemoUser {
  id: string;
  email: string;
  role: AppRole;
  label: string;
  /** employee_no in seed.sql, or null for an account not tied to an employee. */
  employeeNo: string | null;
  /** Department codes a manager may see. */
  managedDepartments: readonly string[];
}

export const DEMO_USERS: readonly DemoUser[] = [
  {
    id: '00000000-0000-4000-8000-00000000a001',
    email: 'admin@example.com',
    role: 'admin',
    label: 'System administrator',
    employeeNo: null,
    managedDepartments: [],
  },
  {
    id: '00000000-0000-4000-8000-00000000a002',
    email: 'maricel.gatchalian@example.com',
    role: 'hr',
    label: 'HR supervisor',
    employeeNo: 'H-3001',
    managedDepartments: [],
  },
  {
    id: '00000000-0000-4000-8000-00000000a003',
    email: 'paolo.dimaculangan@example.com',
    role: 'manager',
    label: 'Technical manager',
    employeeNo: 'T-1001',
    managedDepartments: ['TECH'],
  },
  {
    id: '00000000-0000-4000-8000-00000000a004',
    email: 'liza.fernandez@example.com',
    role: 'manager',
    label: 'Operations manager',
    employeeNo: 'O-2001',
    managedDepartments: ['OPS'],
  },
  {
    id: '00000000-0000-4000-8000-00000000a005',
    email: 'emmanuel.tolentino@example.com',
    role: 'employee',
    label: 'Senior service technician',
    employeeNo: 'T-1010',
    managedDepartments: [],
  },
];

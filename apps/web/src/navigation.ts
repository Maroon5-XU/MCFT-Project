import {
  Award,
  CircleUser,
  ChartColumn,
  ClipboardCheck,
  GraduationCap,
  Brain,
  LayoutDashboard,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { AppRole, Me } from '@mcft/shared';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** One line shown in the page header. */
  subtitle: string;
  /** Roles that see this link and may open the page. The API enforces the same rules. */
  roles: readonly AppRole[];
  /** Shown only to users whose sign-in is linked to an employee record. */
  requiresEmployee?: boolean;
}

const EVERYONE = ['employee', 'manager', 'hr', 'admin'] as const satisfies readonly AppRole[];
const STAFF = ['manager', 'hr', 'admin'] as const satisfies readonly AppRole[];

export const DASHBOARD_NAV: NavItem = {
  path: '/',
  label: 'Dashboard',
  icon: LayoutDashboard,
  subtitle: 'Monitor. Develop. Empower.',
  roles: EVERYONE,
};

export const PROFILE_NAV: NavItem = {
  path: '/profile',
  label: 'My Profile',
  icon: CircleUser,
  subtitle: 'Your skills, certifications and training.',
  // Managers and HR staff are employees too, and submit their own records for review.
  roles: EVERYONE,
  requiresEmployee: true,
};

export const SECTION_NAV: readonly NavItem[] = [
  {
    path: '/employees',
    label: 'Employees',
    icon: Users,
    subtitle: 'Find employees by skill, certification, training, department and position.',
    roles: STAFF,
  },
  {
    path: '/skills-matrix',
    label: 'Skills Matrix',
    icon: Brain,
    subtitle: 'Verified skill levels across the workforce.',
    roles: STAFF,
  },
  {
    path: '/verifications',
    label: 'Verifications',
    icon: ClipboardCheck,
    subtitle: 'Review submitted skills, certifications and training.',
    roles: STAFF,
  },
  {
    path: '/certifications',
    label: 'Certifications',
    icon: Award,
    subtitle: 'Active, expiring and expired certifications.',
    roles: STAFF,
  },
  {
    path: '/training',
    label: 'Training',
    icon: GraduationCap,
    subtitle: 'Training programs and required-training compliance.',
    roles: STAFF,
  },
  {
    path: '/reports',
    label: 'Reports',
    icon: ChartColumn,
    subtitle: 'Profile completeness across the workforce.',
    roles: STAFF,
  },
];

export const SETTINGS_NAV: NavItem = {
  path: '/settings',
  label: 'Settings',
  icon: Settings,
  subtitle: 'Reference lists used across the system.',
  roles: ['hr', 'admin'],
};

/** Every page link in sidebar order, before settings. */
export const MAIN_NAV: readonly NavItem[] = [DASHBOARD_NAV, PROFILE_NAV, ...SECTION_NAV];

/** Whether the signed-in user gets this link. */
export function canSeeNav(me: Pick<Me, 'role' | 'employee'>, item: NavItem): boolean {
  return item.roles.includes(me.role) && (!item.requiresEmployee || me.employee !== null);
}

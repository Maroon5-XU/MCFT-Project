import {
  Award,
  ChartColumn,
  ClipboardCheck,
  GraduationCap,
  Brain,
  LayoutDashboard,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** One line shown in the page header. */
  subtitle: string;
}

export const DASHBOARD_NAV: NavItem = {
  path: '/',
  label: 'Dashboard',
  icon: LayoutDashboard,
  subtitle: 'Monitor. Develop. Empower.',
};

export const SECTION_NAV: readonly NavItem[] = [
  {
    path: '/employees',
    label: 'Employees',
    icon: Users,
    subtitle: 'Find employees by skill, certification, training, department and position.',
  },
  {
    path: '/skills-matrix',
    label: 'Skills Matrix',
    icon: Brain,
    subtitle: 'Verified skill levels across the workforce.',
  },
  {
    path: '/verifications',
    label: 'Verifications',
    icon: ClipboardCheck,
    subtitle: 'Review submitted skills, certifications and training.',
  },
  {
    path: '/certifications',
    label: 'Certifications',
    icon: Award,
    subtitle: 'Active, expiring and expired certifications.',
  },
  {
    path: '/training',
    label: 'Training',
    icon: GraduationCap,
    subtitle: 'Training programs and required-training compliance.',
  },
  {
    path: '/reports',
    label: 'Reports',
    icon: ChartColumn,
    subtitle: 'Workforce competency reports.',
  },
];

export const SETTINGS_NAV: NavItem = {
  path: '/settings',
  label: 'Settings',
  icon: Settings,
  subtitle: 'Reference data, users and roles.',
};

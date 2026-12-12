import {
  Award,
  Brain,
  CalendarClock,
  CircleUser,
  ClipboardCheck,
  FileChartColumn,
  GraduationCap,
  Search,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import type { AppRole } from '@mcft/shared';
import { useMe } from '../../auth/authContext';
import { Panel } from '../../components/ui/Panel';
import styles from './Dashboard.module.css';

interface QuickAction {
  to: string;
  label: string;
  icon: LucideIcon;
}

const REVIEW: QuickAction = {
  to: '/verifications',
  label: 'Review Submissions',
  icon: ClipboardCheck,
};
const RENEWALS: QuickAction = {
  to: '/certifications?status=expiring',
  label: 'Certification Renewals',
  icon: CalendarClock,
};
const TRAINING: QuickAction = {
  to: '/training',
  label: 'Training Compliance',
  icon: GraduationCap,
};

const ACTIONS: Record<AppRole, readonly QuickAction[]> = {
  admin: [
    { to: '/employees?new=1', label: 'Add Employee', icon: UserPlus },
    REVIEW,
    RENEWALS,
    TRAINING,
    { to: '/reports', label: 'Generate Report', icon: FileChartColumn },
  ],
  hr: [
    { to: '/employees?new=1', label: 'Add Employee', icon: UserPlus },
    REVIEW,
    RENEWALS,
    TRAINING,
    { to: '/reports', label: 'Generate Report', icon: FileChartColumn },
  ],
  manager: [
    { to: '/employees', label: 'Find Employees', icon: Search },
    REVIEW,
    RENEWALS,
    TRAINING,
    { to: '/skills-matrix', label: 'Skills Matrix', icon: Brain },
  ],
  employee: [
    { to: '/profile', label: 'My Profile', icon: CircleUser },
    { to: '/profile?add=skills', label: 'Add a Skill', icon: Brain },
    { to: '/profile?add=certifications', label: 'Add a Certification', icon: Award },
    { to: '/profile?add=training', label: 'Record Training', icon: GraduationCap },
  ],
};

export function QuickActionsPanel() {
  const me = useMe();
  return (
    <Panel title="Quick Actions" tone="pink">
      <ul className={styles.actionList}>
        {ACTIONS[me.role].map((action) => {
          const Icon = action.icon;
          return (
            <li key={action.label}>
              <Link to={action.to} className={styles.actionLink}>
                <Icon aria-hidden="true" focusable="false" />
                {action.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

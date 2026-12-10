import {
  Award,
  Brain,
  FileChartColumn,
  GraduationCap,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Panel } from '../../components/ui/Panel';
import styles from './Dashboard.module.css';

interface QuickAction {
  to: string;
  label: string;
  icon: LucideIcon;
}

const ACTIONS: readonly QuickAction[] = [
  { to: '/employees', label: 'Add Employee', icon: UserPlus },
  { to: '/employees', label: 'Record Skill', icon: Brain },
  { to: '/certifications', label: 'Add Certification', icon: Award },
  { to: '/training', label: 'Add Training Record', icon: GraduationCap },
  { to: '/reports', label: 'Generate Report', icon: FileChartColumn },
];

export function QuickActionsPanel() {
  return (
    <Panel title="Quick Actions" tone="pink">
      <ul className={styles.actionList}>
        {ACTIONS.map((action) => {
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

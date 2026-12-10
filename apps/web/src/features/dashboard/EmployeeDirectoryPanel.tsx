import { Users } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '../../components/ui/EmptyState';
import { Panel } from '../../components/ui/Panel';
import styles from './Dashboard.module.css';

/**
 * Until employees exist there is nothing to filter, so the panel shows one clear next step
 * instead of disabled filters and an empty table. The filterable table arrives with the
 * employee API.
 */
export function EmployeeDirectoryPanel() {
  return (
    <Panel
      title="Employee Directory"
      action={{ to: '/employees', label: 'View all', srContext: 'employees' }}
    >
      <EmptyState
        icon={Users}
        title="No employees yet"
        description="Employees appear here with their department, position and status."
        action={
          <Link to="/employees" className={styles.inlineLink}>
            Add the first employee
          </Link>
        }
      />
    </Panel>
  );
}

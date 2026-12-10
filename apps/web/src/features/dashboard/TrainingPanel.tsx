import { ChartNoAxesCombined } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { Panel } from '../../components/ui/Panel';
import { StatValue } from '../../components/ui/StatValue';
import styles from './Dashboard.module.css';
import { formatCount } from './format';
import type { DashboardFigures } from './types';

export function TrainingPanel({ figures }: { figures: DashboardFigures }) {
  const training = figures.training;
  return (
    <Panel
      title="Training Overview"
      action={{ to: '/training', label: 'View all', srContext: 'training' }}
    >
      <EmptyState
        icon={ChartNoAxesCombined}
        title="No training records yet"
        description="Completion by program appears once training is recorded."
      />
      <dl className={styles.statList}>
        <div>
          <dt>Completed</dt>
          <dd>
            <StatValue value={formatCount(training?.completed)} />
          </dd>
        </div>
        <div>
          <dt>In progress</dt>
          <dd>
            <StatValue value={formatCount(training?.inProgress)} />
          </dd>
        </div>
        <div>
          <dt>Required, not completed</dt>
          <dd>
            <StatValue value={formatCount(training?.notCompleted)} />
          </dd>
        </div>
      </dl>
    </Panel>
  );
}

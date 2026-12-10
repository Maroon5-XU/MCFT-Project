import { Brain } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { Panel } from '../../components/ui/Panel';
import { StatValue } from '../../components/ui/StatValue';
import styles from './Dashboard.module.css';
import type { DashboardFigures } from './types';

export function SkillsPanel({ figures }: { figures: DashboardFigures }) {
  return (
    <Panel
      title="Workforce Skills Overview"
      action={{ to: '/skills-matrix', label: 'View all', srContext: 'skills' }}
    >
      <EmptyState
        icon={Brain}
        title="No verified skills yet"
        description="Coverage by skill appears once skills are recorded and verified."
      />
      <div className={styles.insights}>
        <div className={styles.insight}>
          <p className={styles.insightLabel}>Most covered skill</p>
          <p className={styles.insightValue}>
            <StatValue value={figures.skills?.mostCovered} />
          </p>
        </div>
        <div className={styles.insight}>
          <p className={styles.insightLabel}>Least covered skill</p>
          <p className={styles.insightValue}>
            <StatValue value={figures.skills?.leastCovered} />
          </p>
        </div>
      </div>
    </Panel>
  );
}

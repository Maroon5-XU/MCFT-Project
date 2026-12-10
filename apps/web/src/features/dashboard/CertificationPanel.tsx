import { ChartPie } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { Panel } from '../../components/ui/Panel';
import { StatValue } from '../../components/ui/StatValue';
import { cx } from '../../lib/cx';
import styles from './Dashboard.module.css';
import { formatCount } from './format';
import type { DashboardFigures } from './types';

export function CertificationPanel({ figures }: { figures: DashboardFigures }) {
  const certs = figures.certifications;
  return (
    <Panel
      title="Certification Monitoring"
      action={{ to: '/certifications', label: 'View all', srContext: 'certifications' }}
    >
      <div className={styles.panelContent}>
        <EmptyState
          icon={ChartPie}
          title="No certifications recorded yet"
          description="The status chart appears once certifications are added."
        />
        <ul className={styles.legend} aria-label="Certification status">
          <li>
            <span className={cx(styles.dot, styles.dotGreen)} aria-hidden="true" />
            Active
            <span className={styles.legendValue}>
              <StatValue value={formatCount(certs?.active)} />
            </span>
          </li>
          <li>
            <span className={cx(styles.dot, styles.dotAmber)} aria-hidden="true" />
            Expiring
            <span className={styles.legendValue}>
              <StatValue value={formatCount(certs?.expiring)} />
            </span>
          </li>
          <li>
            <span className={cx(styles.dot, styles.dotRed)} aria-hidden="true" />
            Expired
            <span className={styles.legendValue}>
              <StatValue value={formatCount(certs?.expired)} />
            </span>
          </li>
        </ul>
      </div>
    </Panel>
  );
}

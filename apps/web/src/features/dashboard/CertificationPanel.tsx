import { Award } from 'lucide-react';
import {
  VALIDITY_LABELS,
  VALIDITY_STATUSES,
  type DashboardReport,
  type ValidityStatus,
} from '@mcft/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { Panel } from '../../components/ui/Panel';
import { SegmentedBar, type Segment } from '../../components/ui/SegmentedBar';
import styles from './Dashboard.module.css';
import { formatCount } from './format';

/** Status fills, in bar order. Checked together for colour-blind separation. */
const FILLS: Record<ValidityStatus, Pick<Segment, 'color' | 'ink'>> = {
  active: { color: 'var(--green)', ink: 'light' },
  expiring: { color: 'var(--amber)', ink: 'dark' },
  expired: { color: 'var(--red)', ink: 'light' },
  no_expiry: { color: 'var(--chart-blue)', ink: 'light' },
};

export function CertificationPanel({ report }: { report: DashboardReport }) {
  const counts = report.certifications;
  const total = VALIDITY_STATUSES.reduce((sum, status) => sum + counts[status], 0);
  const segments: Segment[] = VALIDITY_STATUSES.map((status) => ({
    key: status,
    label: VALIDITY_LABELS[status],
    value: counts[status],
    ...FILLS[status],
  }));
  const self = report.scope === 'self';

  return (
    <Panel
      title={self ? 'My Certifications' : 'Certification Monitoring'}
      action={
        self
          ? { to: '/profile', label: 'Open profile', srContext: 'to manage certifications' }
          : { to: '/certifications', label: 'View all', srContext: 'certifications' }
      }
    >
      {total === 0 ? (
        <EmptyState
          icon={Award}
          title="No verified certifications yet"
          description={
            self
              ? 'Add your certifications on your profile. They count here once verified.'
              : 'Certifications count here once they are recorded and verified.'
          }
        />
      ) : (
        <div className={styles.split}>
          <p className={styles.splitTotal}>
            <span className={styles.splitValue}>{formatCount(total)}</span> verified
            {total === 1 ? ' certification' : ' certifications'}
          </p>
          <SegmentedBar segments={segments} label="Certifications by status" />
          <ul className={styles.legend} aria-label="Certification status">
            {segments.map((segment) => (
              <li key={segment.key}>
                <span
                  className={styles.dot}
                  style={{ background: segment.color }}
                  aria-hidden="true"
                />
                {segment.label}{' '}
                <span className={styles.legendValue}>{formatCount(segment.value)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

import { GraduationCap } from 'lucide-react';
import type { DashboardReport } from '@mcft/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { Panel } from '../../components/ui/Panel';
import { StatValue } from '../../components/ui/StatValue';
import styles from './Dashboard.module.css';
import { formatCount, formatRate } from './format';

/** Progress on the training each employee's department and position require. */
export function TrainingPanel({ report }: { report: DashboardReport }) {
  const training = report.training;
  const self = report.scope === 'self';
  const rate = training.completion_rate;

  return (
    <Panel
      title={self ? 'My Required Training' : 'Training Overview'}
      action={
        self
          ? { to: '/profile', label: 'Open profile', srContext: 'to record training' }
          : { to: '/training', label: 'View all', srContext: 'training' }
      }
    >
      {training.required === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No required training"
          description={
            self
              ? 'Nothing is required for your department and position yet.'
              : 'Set required training per department or position in Settings to track completion.'
          }
        />
      ) : (
        <>
          <p className={styles.meterValue}>
            <StatValue value={formatRate(rate)} />
            <span className={styles.meterCaption}> of required training completed</span>
          </p>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="Required training completed"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rate === null ? undefined : Math.round(rate * 100)}
            aria-valuetext={`${formatRate(rate) ?? '0%'}, ${training.completed} of ${training.required}`}
          >
            <div className={styles.progressFill} style={{ width: `${(rate ?? 0) * 100}%` }} />
          </div>
          <dl className={styles.statList}>
            <div>
              <dt>Completed</dt>
              <dd>{formatCount(training.completed)}</dd>
            </div>
            <div>
              <dt>Awaiting verification</dt>
              <dd>{formatCount(training.pending_verification)}</dd>
            </div>
            <div>
              <dt>In progress</dt>
              <dd>{formatCount(training.in_progress)}</dd>
            </div>
            <div>
              <dt>Not started</dt>
              <dd>{formatCount(training.missing)}</dd>
            </div>
          </dl>
        </>
      )}
    </Panel>
  );
}

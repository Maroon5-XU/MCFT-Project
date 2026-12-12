import type { DashboardReport } from '@mcft/shared';
import { Panel } from '../../components/ui/Panel';
import { StatValue } from '../../components/ui/StatValue';
import styles from './Dashboard.module.css';
import { formatCount, formatRate } from './format';

/** Average profile completeness and which checks hold it back, for the employees in view. */
export function DataQualityPanel({ report }: { report: DashboardReport }) {
  const quality = report.completeness;
  const rate = quality.average;

  return (
    <Panel title="Data Quality">
      <p className={styles.qualityValue}>
        <StatValue value={formatRate(rate)} />
      </p>
      <p className={styles.qualityLabel}>Average profile completeness</p>
      <div
        className={styles.progress}
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rate === null ? undefined : Math.round(rate * 100)}
        aria-valuetext={rate === null ? 'No data yet' : formatRate(rate)}
      >
        <div className={styles.progressFill} style={{ width: `${(rate ?? 0) * 100}%` }} />
      </div>
      <dl className={styles.statList}>
        <div>
          <dt>No verified skill</dt>
          <dd>{formatCount(quality.missing_verified_skill)}</dd>
        </div>
        <div>
          <dt>Required training missing</dt>
          <dd>{formatCount(quality.missing_required_training)}</dd>
        </div>
        <div>
          <dt>Has an expired certification</dt>
          <dd>{formatCount(quality.with_expired_certification)}</dd>
        </div>
        <div>
          <dt>No work location</dt>
          <dd>{formatCount(quality.missing_location)}</dd>
        </div>
      </dl>
    </Panel>
  );
}

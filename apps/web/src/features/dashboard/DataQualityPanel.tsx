import { Panel } from '../../components/ui/Panel';
import { StatValue } from '../../components/ui/StatValue';
import styles from './Dashboard.module.css';
import { formatCount, formatRate } from './format';
import type { DashboardFigures } from './types';

export function DataQualityPanel({ figures }: { figures: DashboardFigures }) {
  const quality = figures.profileCompleteness;
  const rate = quality?.rate;

  return (
    <Panel title="Data Quality">
      <p className={styles.qualityValue}>
        <StatValue value={formatRate(rate)} />
      </p>
      <p className={styles.qualityLabel}>Profile completeness</p>
      <div
        className={styles.progress}
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rate === undefined ? undefined : Math.round(rate * 100)}
        aria-valuetext={rate === undefined ? 'No data yet' : formatRate(rate)}
      >
        <div className={styles.progressFill} style={{ width: `${(rate ?? 0) * 100}%` }} />
      </div>
      <dl className={styles.statList}>
        <div>
          <dt>Missing skills</dt>
          <dd>
            <StatValue value={formatCount(quality?.missingSkills)} />
          </dd>
        </div>
        <div>
          <dt>Missing certifications</dt>
          <dd>
            <StatValue value={formatCount(quality?.missingCertifications)} />
          </dd>
        </div>
        <div>
          <dt>Missing training</dt>
          <dd>
            <StatValue value={formatCount(quality?.missingTraining)} />
          </dd>
        </div>
      </dl>
    </Panel>
  );
}

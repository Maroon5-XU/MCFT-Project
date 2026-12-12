import { formatPercent } from '../../lib/format';
import styles from './Page.module.css';

/** A 0 to 1 score as a percentage with a small bar. The number is the accessible value. */
export function ScoreMeter({ value }: { value: number | null }) {
  if (value === null) return <span className={styles.muted}>Not scored</span>;
  const level = value < 0.5 ? 'low' : value < 1 ? 'mid' : 'full';
  return (
    <span className={styles.meter}>
      <span className={styles.meterTrack} aria-hidden="true">
        <span
          className={styles.meterFill}
          data-level={level}
          style={{ width: `${Math.round(value * 100)}%`, display: 'block' }}
        />
      </span>
      {formatPercent(value)}
    </span>
  );
}

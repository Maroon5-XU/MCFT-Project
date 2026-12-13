import type { ComplianceCounts } from '@mcft/shared';
import { complianceSegments } from './compliance';
import styles from './Training.module.css';

const NONE: ComplianceCounts = {
  completed: 0,
  in_progress: 0,
  pending_verification: 0,
  missing: 0,
};

/** Names each compliance colour; with counts, also says how many fall in each. */
export function ComplianceLegend({ counts }: { counts?: ComplianceCounts }) {
  return (
    <ul className={styles.legend} aria-label="Compliance status">
      {complianceSegments(counts ?? NONE).map((segment) => (
        <li key={segment.key}>
          <span className={styles.dot} style={{ background: segment.color }} aria-hidden="true" />
          {segment.label}
          {counts && (
            <>
              {' '}
              <span className={styles.legendValue}>{segment.value}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

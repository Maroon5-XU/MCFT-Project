import { wholePercents } from '../../lib/wholePercents';
import styles from './SegmentedBar.module.css';

export interface Segment {
  key: string;
  label: string;
  value: number;
  /** CSS colour for the block. */
  color: string;
  /** Label colour inside the block: white, or near-black on light fills such as amber. */
  ink?: 'light' | 'dark';
}

/** Blocks narrower than this share print no figure; the legend and accessible name still carry it. */
const LABEL_MIN_SHARE = 0.1;

/**
 * One whole split into parts: each part is a block whose width is its share. Parts at zero
 * draw nothing. The accessible name lists every part, so the bar never relies on colour alone.
 */
export function SegmentedBar({ segments, label }: { segments: readonly Segment[]; label: string }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const shares = wholePercents(segments.map((segment) => segment.value));
  const shareOf = new Map(segments.map((segment, index) => [segment.key, shares[index] ?? 0]));
  const visible = segments.filter((segment) => segment.value > 0);
  const summary = `${label}: ${segments
    .map(
      (segment) =>
        `${segment.label} ${segment.value}${total ? ` (${shareOf.get(segment.key) ?? 0}%)` : ''}`,
    )
    .join(', ')}`;

  return (
    <div className={styles.bar} role="img" aria-label={summary}>
      {visible.map((segment) => {
        const share = segment.value / total;
        const shown = `${shareOf.get(segment.key) ?? 0}%`;
        return (
          <span
            key={segment.key}
            className={styles.block}
            style={{
              flexGrow: segment.value,
              background: segment.color,
              color: segment.ink === 'dark' ? 'var(--chart-label-dark)' : '#fff',
            }}
            title={`${segment.label}: ${segment.value} (${shown})`}
          >
            {share >= LABEL_MIN_SHARE ? shown : ''}
          </span>
        );
      })}
    </div>
  );
}

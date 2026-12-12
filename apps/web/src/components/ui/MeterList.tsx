import styles from './MeterList.module.css';

export interface MeterRow {
  key: string;
  label: string;
  value: number;
  /** Figure printed after the bar, e.g. "12 people". */
  figure: string;
}

/** Named rows, each with a bar against the same whole (`max`) and its figure. */
export function MeterList({
  rows,
  max,
  label,
}: {
  rows: readonly MeterRow[];
  max: number;
  label: string;
}) {
  return (
    <ul className={styles.list} aria-label={label}>
      {rows.map((row) => {
        const share = max > 0 ? Math.min(1, row.value / max) : 0;
        return (
          <li key={row.key} className={styles.row}>
            <span className={styles.name} title={row.label}>
              {row.label}
            </span>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.fill} style={{ width: `${share * 100}%` }} />
            </span>
            <span className={styles.figure}>{row.figure}</span>
          </li>
        );
      })}
    </ul>
  );
}

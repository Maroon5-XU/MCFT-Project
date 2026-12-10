import type { ReactNode } from 'react';
import styles from './FullPageStatus.module.css';

interface FullPageStatusProps {
  /** Shown to screen readers and under the spinner while loading. */
  label?: string;
  children?: ReactNode;
}

/** Centres a loading indicator or message on an otherwise empty page. */
export function FullPageStatus({ label, children }: FullPageStatusProps) {
  return (
    <div className={styles.page}>
      {children ?? (
        <div className={styles.loading} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span>{label}…</span>
        </div>
      )}
    </div>
  );
}

import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '../../lib/cx';
import styles from './Panel.module.css';

interface PanelAction {
  to: string;
  label: string;
  /** Extra words for screen readers so repeated "View all" links stay distinguishable. */
  srContext?: string;
}

interface PanelProps {
  title: string;
  action?: PanelAction;
  tone?: 'default' | 'pink';
  className?: string;
  children: ReactNode;
}

export function Panel({ title, action, tone = 'default', className, children }: PanelProps) {
  const titleId = useId();
  return (
    <section
      className={cx(styles.panel, tone === 'pink' && styles.pink, className)}
      aria-labelledby={titleId}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {action && (
          <Link to={action.to} className={styles.action}>
            {action.label}
            {action.srContext && (
              <>
                {' '}
                <span className="visually-hidden">{action.srContext}</span>
              </>
            )}
            <span aria-hidden="true"> →</span>
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

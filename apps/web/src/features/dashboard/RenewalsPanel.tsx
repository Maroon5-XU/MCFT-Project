import { CalendarCheck } from 'lucide-react';
import { Link } from 'react-router';
import type { DashboardReport } from '@mcft/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { Panel } from '../../components/ui/Panel';
import { cx } from '../../lib/cx';
import { formatDate, relativeDays } from '../../lib/format';
import styles from './Dashboard.module.css';

/** The next certifications to renew: expired first, then the soonest to expire. */
export function RenewalsPanel({ report }: { report: DashboardReport }) {
  const self = report.scope === 'self';
  const items = report.upcoming_expiries;

  return (
    <Panel
      title="Upcoming Renewals"
      action={
        self
          ? undefined
          : { to: '/certifications?status=expiring', label: 'View all', srContext: 'renewals' }
      }
    >
      {items.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="Nothing to renew"
          description="No verified certification is expired or inside its renewal window."
        />
      ) : (
        <ul className={styles.renewals}>
          {items.map((item) => {
            const expired = item.days_until_expiry < 0;
            return (
              <li key={item.record_id} className={styles.renewal}>
                <div className={styles.renewalText}>
                  {self ? (
                    <span className={styles.renewalName}>{item.certification}</span>
                  ) : (
                    <>
                      <Link to={`/employees/${item.employee_id}`} className={styles.renewalName}>
                        {item.employee_name}
                      </Link>
                      <span className={styles.renewalSub}>{item.certification}</span>
                    </>
                  )}
                </div>
                <div className={styles.renewalWhen}>
                  <span
                    className={cx(
                      styles.renewalBadge,
                      expired ? styles.badgeExpired : styles.badgeExpiring,
                    )}
                  >
                    {expired ? 'Expired' : 'Expiring'}
                  </span>
                  <span className={styles.renewalSub}>
                    <time dateTime={item.expires_on}>{formatDate(item.expires_on)}</time>,{' '}
                    {relativeDays(item.days_until_expiry)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

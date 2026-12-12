import { ErrorState } from '../../components/ui/ErrorState';
import { cx } from '../../lib/cx';
import { useDashboard } from '../employees/api';
import { CertificationPanel } from './CertificationPanel';
import styles from './Dashboard.module.css';
import { DataQualityPanel } from './DataQualityPanel';
import { QuickActionsPanel } from './QuickActionsPanel';
import { RenewalsPanel } from './RenewalsPanel';
import { SkillsPanel } from './SkillsPanel';
import { SummaryCards, SummaryCardsSkeleton } from './SummaryCards';
import { TrainingPanel } from './TrainingPanel';

function DashboardSkeleton() {
  return (
    <div className={styles.content} role="status" aria-label="Loading dashboard">
      <SummaryCardsSkeleton />
      <div className={styles.grid} aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className={cx(styles.card, styles.panelSkeleton)}>
            <span className={cx(styles.shimmer, styles.shimmerLine)} />
            <span className={cx(styles.shimmer, styles.shimmerBlock)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Figures for everyone the signed-in user may see: the whole organisation for HR and admins,
 * a manager's departments, or an employee's own records.
 */
export function DashboardPage() {
  const dashboard = useDashboard();

  if (dashboard.isPending) return <DashboardSkeleton />;
  if (dashboard.isError) {
    return (
      <ErrorState
        title="Could not load the dashboard"
        error={dashboard.error}
        onRetry={() => void dashboard.refetch()}
      />
    );
  }

  const report = dashboard.data;
  const self = report.scope === 'self';

  return (
    <div className={styles.content}>
      <SummaryCards report={report} />
      <div className={cx(styles.grid, self && styles.gridSelf)}>
        <CertificationPanel report={report} />
        {!self && <SkillsPanel report={report} />}
        <TrainingPanel report={report} />
      </div>
      <div className={cx(styles.grid, styles.lowerGrid, self && styles.lowerGridSelf)}>
        <RenewalsPanel report={report} />
        {!self && <DataQualityPanel report={report} />}
        <QuickActionsPanel />
      </div>
    </div>
  );
}

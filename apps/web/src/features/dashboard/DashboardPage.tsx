import { CertificationPanel } from './CertificationPanel';
import { cx } from '../../lib/cx';
import styles from './Dashboard.module.css';
import { DataQualityPanel } from './DataQualityPanel';
import { EmployeeDirectoryPanel } from './EmployeeDirectoryPanel';
import { QuickActionsPanel } from './QuickActionsPanel';
import { SkillsPanel } from './SkillsPanel';
import { SummaryCards } from './SummaryCards';
import { TrainingPanel } from './TrainingPanel';
import type { DashboardFigures } from './types';

/** No figures until the API is connected; every panel renders its empty state. */
const NO_FIGURES: DashboardFigures = {};

export function DashboardPage() {
  const figures = NO_FIGURES;

  return (
    <div className={styles.content}>
      <SummaryCards figures={figures} />
      <div className={styles.grid}>
        <CertificationPanel figures={figures} />
        <SkillsPanel figures={figures} />
        <TrainingPanel figures={figures} />
      </div>
      <div className={cx(styles.grid, styles.lowerGrid)}>
        <EmployeeDirectoryPanel />
        <DataQualityPanel figures={figures} />
        <QuickActionsPanel />
      </div>
    </div>
  );
}

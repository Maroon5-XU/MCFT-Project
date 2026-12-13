import { ChevronRight, GraduationCap } from 'lucide-react';
import { Link } from 'react-router';
import { COMPLIANCE_LABELS, type ProgramCompliance } from '@mcft/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import page from '../../components/ui/Page.module.css';
import { SegmentedBar } from '../../components/ui/SegmentedBar';
import table from '../../components/ui/Table.module.css';
import { cx } from '../../lib/cx';
import { useUpdateSearchParams } from '../../lib/useUpdateSearchParams';
import { useTrainingCompliance } from '../reports/api';
import { DepartmentFilter } from '../reports/ReportFilters';
import { ComplianceLegend } from './ComplianceLegend';
import { complianceSegments, describeRequirements } from './compliance';
import styles from './Training.module.css';

const percent = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 0 });

/** /training — every active program, with required-training compliance where it applies. */
export function TrainingPage() {
  const { params, update } = useUpdateSearchParams();
  const departmentId = params.get('department_id') ?? '';
  const report = useTrainingCompliance({ department_id: departmentId || undefined });

  let body;
  if (report.isPending) {
    body = (
      <div className={table.skeleton} role="status" aria-label="Loading training programs">
        {Array.from({ length: 5 }, (_, index) => (
          <span key={index} className={table.skeletonRow} />
        ))}
      </div>
    );
  } else if (report.isError) {
    body = (
      <ErrorState
        title="Could not load training compliance"
        error={report.error}
        onRetry={() => void report.refetch()}
      />
    );
  } else if (report.data.length === 0) {
    body = (
      <EmptyState
        icon={GraduationCap}
        size="page"
        title="No training programs yet"
        description="HR can add programs and say who must take them in Settings."
      />
    );
  } else {
    body = (
      <>
        <ComplianceLegend />
        <div
          className={table.tableWrap}
          role="region"
          aria-label="Training programs table"
          // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-busy={report.isPlaceholderData}
        >
          <table className={cx(table.table, table.wide)}>
            <thead>
              <tr>
                <th scope="col">Program</th>
                <th scope="col">Required for</th>
                <th scope="col">Required-training compliance</th>
                <th scope="col">Completed by</th>
                <th scope="col">
                  <span className="visually-hidden">Details</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {report.data.map((row) => (
                <ProgramRow key={row.program.id} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  return (
    <section className={page.card} aria-labelledby="training-heading">
      <div className={page.header}>
        <div>
          <h2 id="training-heading" className={page.heading}>
            Training compliance
          </h2>
          <p className={page.description}>
            Who has completed the training their department or position requires. Only verified
            records count as completed. Programs furthest behind are listed first.
          </p>
        </div>
      </div>
      <div
        className={cx(page.filters, styles.narrowFilters)}
        role="search"
        aria-label="Filter training compliance"
      >
        <DepartmentFilter
          value={departmentId}
          onChange={(department_id) => update({ department_id })}
        />
      </div>
      {body}
    </section>
  );
}

function ProgramRow({ row }: { row: ProgramCompliance }) {
  const { program, counts } = row;
  const required = row.required > 0;
  return (
    <tr>
      <th scope="row">
        <Link to={`/training/${program.id}`} className={page.nameLink}>
          {program.title}
        </Link>
        <span className={page.cellSub}>
          {program.training_type}
          {program.provider ? ` · ${program.provider}` : ''}
        </span>
      </th>
      <td>{describeRequirements(row.requirements)}</td>
      <td className={styles.progressCell}>
        {required ? (
          <>
            <SegmentedBar
              segments={complianceSegments(counts)}
              label={`${program.title} compliance`}
            />
            <span className={styles.progressCaption}>
              {counts.completed} of {row.required} completed
              {row.completion_rate !== null && ` (${percent.format(row.completion_rate)})`}
              {counts.missing > 0 &&
                ` · ${counts.missing} ${COMPLIANCE_LABELS.missing.toLowerCase()}`}
            </span>
          </>
        ) : row.requirements.length > 0 ? (
          <span className={page.muted}>Nobody in view needs it</span>
        ) : (
          <span className={page.muted}>Not required</span>
        )}
      </td>
      <td>
        {row.completed_by} {row.completed_by === 1 ? 'person' : 'people'}
      </td>
      <td>
        {required && (
          <Link to={`/training/${program.id}`} className={page.iconLabel}>
            View people <span className="visually-hidden">for {program.title}</span>
            <ChevronRight aria-hidden="true" focusable="false" />
          </Link>
        )}
      </td>
    </tr>
  );
}

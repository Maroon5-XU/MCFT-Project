import { ArrowLeft, PartyPopper, Users } from 'lucide-react';
import { Link, useParams } from 'react-router';
import {
  COMPLIANCE_LABELS,
  TRAINING_STATUS_LABELS,
  type ProgramComplianceQuery,
  type ProgramComplianceRow,
} from '@mcft/shared';
import { Badge } from '../../components/ui/Badge';
import { buttonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import page from '../../components/ui/Page.module.css';
import { Pagination } from '../../components/ui/Pagination';
import { SegmentedBar } from '../../components/ui/SegmentedBar';
import table from '../../components/ui/Table.module.css';
import { ApiError } from '../../lib/apiClient';
import { cx } from '../../lib/cx';
import { formatDate } from '../../lib/format';
import { readPage } from '../../lib/readPage';
import { useUpdateSearchParams } from '../../lib/useUpdateSearchParams';
import { useUrlSearchInput } from '../../lib/useUrlSearchInput';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { useProgramCompliance } from '../reports/api';
import { DepartmentFilter, SearchFilter } from '../reports/ReportFilters';
import { ComplianceLegend } from './ComplianceLegend';
import {
  COMPLIANCE_TONES,
  STATUS_TABS,
  complianceSegments,
  describeRequirements,
} from './compliance';
import styles from './Training.module.css';

const PAGE_SIZE = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Status = ProgramComplianceQuery['status'];

/** /training/:programId — everyone a program is required for, and where they stand. */
export function ProgramCompliancePage() {
  const { programId = '' } = useParams();
  if (!UUID.test(programId)) return <NotFoundPage />;
  return <ProgramCompliance programId={programId} />;
}

function ProgramCompliance({ programId }: { programId: string }) {
  const { params, update, clear } = useUpdateSearchParams();
  const rawStatus = params.get('status') ?? '';
  const query = {
    status: (STATUS_TABS as readonly string[]).includes(rawStatus) ? (rawStatus as Status) : 'all',
    department_id: params.get('department_id') ?? '',
    q: params.get('q') ?? '',
    page: readPage(params),
  };
  const [search, setSearch] = useUrlSearchInput(query.q, (q) => update({ q }));

  const report = useProgramCompliance(programId, {
    status: query.status,
    department_id: query.department_id || undefined,
    q: query.q || undefined,
    page: query.page,
    page_size: PAGE_SIZE,
  });

  if (report.isError && report.error instanceof ApiError && report.error.status === 404) {
    return <NotFoundPage />;
  }

  const counts = report.data?.meta.counts;
  const filtered = Boolean(query.q || query.department_id);
  const required = counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : 0;

  let body;
  if (report.isPending) {
    body = (
      <div className={table.skeleton} role="status" aria-label="Loading compliance">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={table.skeletonRow} />
        ))}
      </div>
    );
  } else if (report.isError) {
    body = (
      <ErrorState
        title="Could not load compliance for this program"
        error={report.error}
        onRetry={() => void report.refetch()}
      />
    );
  } else if (report.data.data.length === 0) {
    const allDone = !filtered && query.status === 'missing';
    body = (
      <EmptyState
        icon={allDone ? PartyPopper : Users}
        size="page"
        title={
          allDone
            ? 'Nobody is missing this training'
            : filtered || query.status !== 'all'
              ? 'Nobody matches these filters'
              : 'Nobody in view must take this program'
        }
        description={filtered ? 'Try a shorter search or another department.' : undefined}
        action={
          filtered ? (
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                setSearch('');
                clear();
              }}
            >
              Clear filters
            </button>
          ) : undefined
        }
      />
    );
  } else {
    body = (
      <>
        <div
          className={table.tableWrap}
          role="region"
          aria-label="Compliance table"
          // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-busy={report.isPlaceholderData}
        >
          <table className={cx(table.table, table.wide)}>
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col">Department</th>
                <th scope="col">Position</th>
                <th scope="col">Status</th>
                <th scope="col">Record</th>
              </tr>
            </thead>
            <tbody>
              {report.data.data.map((row) => (
                <ComplianceRow key={row.employee.id} row={row} />
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={report.data.meta.page}
          pageSize={report.data.meta.page_size}
          total={report.data.meta.total}
          noun="employees"
          onPageChange={(next) => update({ page: String(next) }, false)}
        />
      </>
    );
  }

  const program = report.data?.program;
  return (
    <section className={page.card} aria-labelledby="program-heading" aria-busy={report.isPending}>
      <Link to="/training" className={page.back}>
        <ArrowLeft aria-hidden="true" focusable="false" />
        All training programs
      </Link>
      <div className={page.header}>
        <div>
          <h2 id="program-heading" className={page.heading}>
            {program?.title ?? 'Training program'}
          </h2>
          {program?.description && <p className={page.description}>{program.description}</p>}
          {report.data && (
            <dl className={styles.programMeta}>
              <div>
                <dt>Type</dt>
                <dd>{report.data.program.training_type}</dd>
              </div>
              {report.data.program.provider && (
                <div>
                  <dt>Provider</dt>
                  <dd>{report.data.program.provider}</dd>
                </div>
              )}
              <div>
                <dt>Required for</dt>
                <dd>{describeRequirements(report.data.requirements)}</dd>
              </div>
            </dl>
          )}
        </div>
      </div>

      {counts && required > 0 && (
        <div className={styles.summaryBar}>
          <SegmentedBar
            segments={complianceSegments(counts)}
            label={`${program?.title ?? 'Program'} compliance`}
          />
        </div>
      )}
      {counts && required > 0 && <ComplianceLegend counts={counts} />}

      <ul className={page.tabs} aria-label="Filter by status">
        {STATUS_TABS.map((status) => (
          <li key={status}>
            <button
              type="button"
              className={page.tab}
              aria-pressed={query.status === status}
              onClick={() => update({ status: status === 'all' ? '' : status })}
            >
              {status === 'all' ? 'All' : COMPLIANCE_LABELS[status]}
              {counts && (
                <>
                  {' '}
                  <span className={page.tabCount}>
                    {status === 'all' ? required : counts[status]}
                  </span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>

      <div className={page.filters} role="search" aria-label="Filter employees">
        <SearchFilter value={search} onChange={setSearch} />
        <DepartmentFilter
          value={query.department_id}
          onChange={(department_id) => update({ department_id })}
        />
      </div>

      {body}
    </section>
  );
}

function ComplianceRow({ row }: { row: ProgramComplianceRow }) {
  return (
    <tr>
      <th scope="row">
        <Link to={`/employees/${row.employee.id}`} className={page.nameLink}>
          {row.employee.name}
        </Link>
        <span className={page.cellSub}>{row.employee.employee_no}</span>
      </th>
      <td>{row.employee.department.name}</td>
      <td>{row.employee.position}</td>
      <td>
        <Badge tone={COMPLIANCE_TONES[row.status]}>{COMPLIANCE_LABELS[row.status]}</Badge>
      </td>
      <td>
        <RecordSummary row={row} />
      </td>
    </tr>
  );
}

function RecordSummary({ row }: { row: ProgramComplianceRow }) {
  const record = row.record;
  if (!record) return <span className={page.muted}>No record</span>;
  const dated =
    record.status === 'completed'
      ? `Completed ${formatDate(record.completed_on)}`
      : record.started_on
        ? `Started ${formatDate(record.started_on)}`
        : TRAINING_STATUS_LABELS[record.status];
  return (
    <>
      {dated}
      {record.verification_status !== 'verified' && (
        <span className={page.cellSub}>
          {record.verification_status === 'changes_requested'
            ? 'Sent back for changes'
            : 'Waiting for review'}
        </span>
      )}
    </>
  );
}

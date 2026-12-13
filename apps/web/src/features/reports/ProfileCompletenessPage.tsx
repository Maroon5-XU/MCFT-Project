import { Check, ClipboardList, X } from 'lucide-react';
import { Link } from 'react-router';
import {
  COMPLETENESS_CHECKS,
  COMPLETENESS_CHECK_LABELS,
  COMPLETENESS_SORTS,
  type CompletenessCheck,
  type CompletenessRow,
  type ProfileCompletenessQuery,
  type ProfileCompletenessResponse,
} from '@mcft/shared';
import { buttonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import page from '../../components/ui/Page.module.css';
import { Pagination } from '../../components/ui/Pagination';
import { ScoreMeter } from '../../components/ui/ScoreMeter';
import { SortHeader } from '../../components/ui/SortHeader';
import table from '../../components/ui/Table.module.css';
import { cx } from '../../lib/cx';
import { formatPercent } from '../../lib/format';
import { readPage } from '../../lib/readPage';
import { useUpdateSearchParams } from '../../lib/useUpdateSearchParams';
import { useUrlSearchInput } from '../../lib/useUrlSearchInput';
import { useProfileCompleteness } from './api';
import styles from './ProfileCompleteness.module.css';
import { DepartmentFilter, LocationFilter, SearchFilter } from './ReportFilters';

const PAGE_SIZE = 25;
type Sort = ProfileCompletenessQuery['sort'];

/** Short column headers; the full wording is on the summary tiles. */
const CHECK_HEADERS: Record<CompletenessCheck, string> = {
  has_location: 'Location',
  has_verified_skill: 'Verified skill',
  required_training_complete: 'Required training',
  no_expired_certifications: 'Certifications current',
};

/** What a failing check means, for the summary tiles. */
const FAILING_LABELS: Record<CompletenessCheck, string> = {
  has_location: 'No work location',
  has_verified_skill: 'No verified skill',
  required_training_complete: 'Required training not done',
  no_expired_certifications: 'An expired certification',
};

function readQuery(params: URLSearchParams) {
  const failing = params.get('failing') ?? '';
  const sort = params.get('sort') ?? '';
  return {
    q: params.get('q') ?? '',
    department_id: params.get('department_id') ?? '',
    location_id: params.get('location_id') ?? '',
    failing: (COMPLETENESS_CHECKS as readonly string[]).includes(failing)
      ? (failing as CompletenessCheck)
      : undefined,
    incomplete: params.get('incomplete') === 'true',
    sort: (COMPLETENESS_SORTS as readonly string[]).includes(sort) ? (sort as Sort) : 'score',
    page: readPage(params),
  };
}

/** /reports — profile completeness: the four checks for every active employee in view. */
export function ProfileCompletenessPage() {
  const { params, update, clear } = useUpdateSearchParams();
  const query = readQuery(params);
  const [search, setSearch] = useUrlSearchInput(query.q, (q) => update({ q }));

  const report = useProfileCompleteness({
    q: query.q || undefined,
    department_id: query.department_id || undefined,
    location_id: query.location_id || undefined,
    failing: query.failing,
    incomplete: query.incomplete || undefined,
    sort: query.sort,
    page: query.page,
    page_size: PAGE_SIZE,
  });
  const filtered = Boolean(
    query.q || query.department_id || query.location_id || query.failing || query.incomplete,
  );

  let body;
  if (report.isPending) {
    body = (
      <div className={table.skeleton} role="status" aria-label="Loading profile completeness">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={table.skeletonRow} />
        ))}
      </div>
    );
  } else if (report.isError) {
    body = (
      <ErrorState
        title="Could not load profile completeness"
        error={report.error}
        onRetry={() => void report.refetch()}
      />
    );
  } else if (report.data.data.length === 0) {
    body = (
      <EmptyState
        icon={ClipboardList}
        size="page"
        title={filtered ? 'No profiles match these filters' : 'No active employees in view'}
        description={
          query.failing || query.incomplete
            ? 'Every profile in view passes this check.'
            : filtered
              ? 'Try a shorter search or clear a filter.'
              : undefined
        }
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
    const { data, meta } = report.data;
    body = (
      <>
        <div
          className={table.tableWrap}
          role="region"
          aria-label="Profile completeness table"
          // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-busy={report.isPlaceholderData}
        >
          <table className={cx(table.table, table.wide)}>
            <thead>
              <tr>
                <SortHeader
                  label="Employee"
                  column="name"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort })}
                />
                <th scope="col">Department</th>
                <SortHeader
                  label="Score"
                  column="score"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort: sort === 'score' ? '' : sort })}
                />
                {COMPLETENESS_CHECKS.map((check) => (
                  <th key={check} scope="col" className={styles.checkHeader}>
                    {CHECK_HEADERS[check]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <CompletenessRowView key={row.employee.id} row={row} />
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={meta.page}
          pageSize={meta.page_size}
          total={meta.total}
          noun="employees"
          onPageChange={(next) => update({ page: String(next) }, false)}
        />
      </>
    );
  }

  return (
    <section className={page.card} aria-labelledby="completeness-heading">
      <div className={page.header}>
        <div>
          <h2 id="completeness-heading" className={page.heading}>
            Profile completeness
          </h2>
          <p className={page.description}>
            Four checks per active employee: a work location, at least one verified skill, all
            required training completed, and no expired certifications. Lowest scores first.
          </p>
        </div>
      </div>

      {report.data && (
        <Summary
          summary={report.data.meta.summary}
          failing={query.failing}
          onFailing={(failing) => update({ failing: failing ?? '' })}
        />
      )}

      <div className={page.filters} role="search" aria-label="Filter profiles">
        <SearchFilter value={search} onChange={setSearch} />
        <DepartmentFilter
          value={query.department_id}
          onChange={(department_id) => update({ department_id })}
        />
        <LocationFilter
          value={query.location_id}
          onChange={(location_id) => update({ location_id })}
        />
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={query.incomplete}
            onChange={(event) => update({ incomplete: event.target.checked ? 'true' : '' })}
          />
          Only incomplete profiles
        </label>
      </div>

      {body}
    </section>
  );
}

function Summary({
  summary,
  failing,
  onFailing,
}: {
  summary: ProfileCompletenessResponse['meta']['summary'];
  failing: CompletenessCheck | undefined;
  onFailing: (check: CompletenessCheck | undefined) => void;
}) {
  return (
    <div className={styles.summary}>
      <div className={styles.headline}>
        <p className={styles.headlineValue}>{formatPercent(summary.average)}</p>
        <p className={styles.headlineLabel}>
          average score · {summary.complete} of {summary.employees} profiles complete
        </p>
      </div>
      <ul className={styles.tiles} aria-label="Show only profiles missing">
        {COMPLETENESS_CHECKS.map((check) => {
          const pressed = failing === check;
          return (
            <li key={check}>
              <button
                type="button"
                className={styles.tile}
                aria-pressed={pressed}
                onClick={() => onFailing(pressed ? undefined : check)}
              >
                <span className={styles.tileValue}>{summary.failing[check]}</span>{' '}
                <span className={styles.tileLabel}>{FAILING_LABELS[check]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CompletenessRowView({ row }: { row: CompletenessRow }) {
  return (
    <tr>
      <th scope="row">
        <Link to={`/employees/${row.employee.id}`} className={page.nameLink}>
          {row.employee.name}
        </Link>
        <span className={page.cellSub}>{row.employee.position}</span>
      </th>
      <td>{row.employee.department.name}</td>
      <td>
        <ScoreMeter value={row.score} />
      </td>
      {COMPLETENESS_CHECKS.map((check) => (
        <td key={check} className={styles.checkCell}>
          {row.checks[check] ? (
            <span className={styles.pass} title={COMPLETENESS_CHECK_LABELS[check]}>
              <Check aria-hidden="true" focusable="false" />
              <span className="visually-hidden">Passed</span>
            </span>
          ) : (
            <span className={styles.fail} title={`Missing: ${COMPLETENESS_CHECK_LABELS[check]}`}>
              <X aria-hidden="true" focusable="false" />
              Missing
            </span>
          )}
        </td>
      ))}
    </tr>
  );
}

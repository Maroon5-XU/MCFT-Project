import { Award, Paperclip, Search } from 'lucide-react';
import { Link } from 'react-router';
import {
  CERTIFICATION_SORTS,
  VALIDITY_LABELS,
  VALIDITY_STATUSES,
  type CertificationListQuery,
  type ValidityCounts,
} from '@mcft/shared';
import { useMe } from '../../auth/authContext';
import { buttonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import page from '../../components/ui/Page.module.css';
import { Pagination } from '../../components/ui/Pagination';
import { SortHeader } from '../../components/ui/SortHeader';
import table from '../../components/ui/Table.module.css';
import { cx } from '../../lib/cx';
import { formatDate, relativeDays } from '../../lib/format';
import { useReference } from '../../lib/useReference';
import { useUpdateSearchParams } from '../../lib/useUpdateSearchParams';
import { useUrlSearchInput } from '../../lib/useUrlSearchInput';
import { useCertificationList } from '../employees/api';
import { ValidityBadge } from '../records/badges';

const PAGE_SIZE = 25;
const STATUS_TABS = ['all', ...VALIDITY_STATUSES] as const;
const WINDOWS = [30, 60, 90, 180] as const;

type Status = CertificationListQuery['status'];
type Sort = CertificationListQuery['sort'];

function readQuery(params: URLSearchParams) {
  const status = params.get('status') ?? '';
  const sort = params.get('sort') ?? '';
  const days = Number(params.get('days'));
  const pageNumber = Number(params.get('page') ?? '1');
  return {
    status: (STATUS_TABS as readonly string[]).includes(status) ? (status as Status) : 'all',
    sort: (CERTIFICATION_SORTS as readonly string[]).includes(sort) ? (sort as Sort) : 'expires_on',
    q: params.get('q') ?? '',
    department_id: params.get('department_id') ?? '',
    certification_type_id: params.get('certification_type_id') ?? '',
    days: (WINDOWS as readonly number[]).includes(days) ? days : undefined,
    page: Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1,
  };
}

function tabCount(status: Status, counts: ValidityCounts | undefined): number | undefined {
  if (!counts) return undefined;
  return status === 'all'
    ? Object.values(counts).reduce((sum, value) => sum + value, 0)
    : counts[status];
}

/** /certifications — verified certifications of active employees, by validity. */
export function CertificationsPage() {
  const me = useMe();
  const { params, update, clear } = useUpdateSearchParams();
  const query = readQuery(params);
  const [search, setSearch] = useUrlSearchInput(query.q, (q) => update({ q }));
  const departments = useReference('departments');
  const types = useReference('certification-types');

  const list = useCertificationList({
    status: query.status,
    sort: query.sort,
    q: query.q || undefined,
    department_id: query.department_id || undefined,
    certification_type_id: query.certification_type_id || undefined,
    days: query.days,
    page: query.page,
    page_size: PAGE_SIZE,
  });
  const counts = list.data?.meta.counts;
  const filtered = Boolean(
    query.q || query.department_id || query.certification_type_id || query.days,
  );

  let body;
  if (list.isPending) {
    body = (
      <div className={table.skeleton} role="status" aria-label="Loading certifications">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={table.skeletonRow} />
        ))}
      </div>
    );
  } else if (list.isError) {
    body = (
      <ErrorState
        title="Could not load certifications"
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  } else if (list.data.data.length === 0) {
    const statusLabel =
      query.status === 'all' ? '' : ` ${VALIDITY_LABELS[query.status].toLowerCase()}`;
    body = (
      <EmptyState
        icon={Award}
        size="page"
        title={
          filtered || query.status !== 'all'
            ? `No${statusLabel} certifications match`
            : 'No verified certifications yet'
        }
        description={
          filtered || query.status !== 'all'
            ? 'Try another status, a shorter search or fewer filters.'
            : 'Certifications appear here once they are recorded on employee profiles and verified.'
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
    const { data, meta } = list.data;
    body = (
      <>
        <div
          className={table.tableWrap}
          role="region"
          aria-label="Certifications table"
          // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-busy={list.isPlaceholderData}
        >
          <table className={cx(table.table, table.wide)}>
            <thead>
              <tr>
                <SortHeader
                  label="Employee"
                  column="employee"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort })}
                />
                <th scope="col">Department</th>
                <SortHeader
                  label="Certification"
                  column="type"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort })}
                />
                <th scope="col">Issued</th>
                <SortHeader
                  label="Expires"
                  column="expires_on"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort })}
                />
                <th scope="col">Status</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {data.map((cert) => (
                <tr key={cert.id}>
                  <th scope="row">
                    <Link to={`/employees/${cert.employee.id}`} className={page.nameLink}>
                      {cert.employee.name}
                    </Link>
                    <span className={page.cellSub}>{cert.employee.employee_no}</span>
                  </th>
                  <td>{cert.employee.department.name}</td>
                  <td>
                    {cert.certification_type.name}
                    <span className={page.cellSub}>
                      {cert.issuing_body}
                      {cert.credential_no ? ` · ${cert.credential_no}` : ''}
                    </span>
                  </td>
                  <td>{formatDate(cert.issued_on)}</td>
                  <td>
                    {cert.expires_on ? (
                      <>
                        {formatDate(cert.expires_on)}
                        <span className={page.cellSub}>{relativeDays(cert.days_until_expiry)}</span>
                      </>
                    ) : (
                      <span className={page.muted}>Does not expire</span>
                    )}
                  </td>
                  <td>
                    <ValidityBadge status={cert.validity_status} />
                  </td>
                  <td>
                    {cert.has_evidence ? (
                      <span className={page.iconLabel}>
                        <Paperclip aria-hidden="true" focusable="false" />
                        Attached
                      </span>
                    ) : (
                      <span className={page.muted}>None</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={meta.page}
          pageSize={meta.page_size}
          total={meta.total}
          noun="certifications"
          onPageChange={(next) => update({ page: String(next) }, false)}
        />
      </>
    );
  }

  return (
    <section className={page.card} aria-labelledby="certifications-heading">
      <div className={page.header}>
        <div>
          <h2 id="certifications-heading" className={page.heading}>
            Certification monitoring
          </h2>
          <p className={page.description}>
            Verified certifications of active employees. A certification is expiring once it is
            inside its type&rsquo;s renewal window. Open an employee to renew or replace one.
          </p>
        </div>
      </div>

      <div className={page.tabs} role="group" aria-label="Validity status">
        {STATUS_TABS.map((status) => {
          const count = tabCount(status, counts);
          return (
            <button
              key={status}
              type="button"
              className={page.tab}
              aria-pressed={query.status === status}
              onClick={() => update({ status: status === 'all' ? '' : status })}
            >
              {status === 'all' ? 'All' : VALIDITY_LABELS[status]}
              {count !== undefined && (
                <>
                  {' '}
                  <span className={page.tabCount}>{count}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className={page.filters} role="search" aria-label="Filter certifications">
        <label className={page.filter}>
          Search
          <span className={page.searchBox}>
            <Search aria-hidden="true" focusable="false" />
            <input
              type="search"
              value={search}
              placeholder="Name, number or credential"
              autoComplete="off"
              onChange={(event) => setSearch(event.target.value)}
            />
          </span>
        </label>
        <label className={page.filter}>
          Department
          <select
            value={query.department_id}
            onChange={(event) => update({ department_id: event.target.value })}
          >
            <option value="">All departments</option>
            {departments.data
              ?.filter(
                (department) =>
                  me.role !== 'manager' || me.managed_department_ids.includes(department.id),
              )
              .map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
          </select>
        </label>
        <label className={page.filter}>
          Certification
          <select
            value={query.certification_type_id}
            onChange={(event) => update({ certification_type_id: event.target.value })}
          >
            <option value="">All certifications</option>
            {types.data?.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </label>
        <label className={page.filter}>
          Expires within
          <select
            value={query.days ?? ''}
            onChange={(event) => update({ days: event.target.value })}
          >
            <option value="">Any time</option>
            {WINDOWS.map((days) => (
              <option key={days} value={days}>
                {days} days
              </option>
            ))}
          </select>
        </label>
      </div>

      {body}
    </section>
  );
}

import { Award, Brain, ClipboardCheck, GraduationCap, Search, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import {
  QUEUE_STATUSES,
  RECORD_KINDS,
  type QueueItem,
  type QueueStatus,
  type RecordKind,
} from '@mcft/shared';
import { useMe } from '../../auth/authContext';
import { Badge } from '../../components/ui/Badge';
import { buttonClass, secondaryButtonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import page from '../../components/ui/Page.module.css';
import { Pagination } from '../../components/ui/Pagination';
import table from '../../components/ui/Table.module.css';
import { cx } from '../../lib/cx';
import { formatDateTime, timeAgo } from '../../lib/format';
import { useReference } from '../../lib/useReference';
import { useUpdateSearchParams } from '../../lib/useUpdateSearchParams';
import { useUrlSearchInput } from '../../lib/useUrlSearchInput';
import { useVerificationQueue } from './api';
import { describeRecord, KIND_TITLES, submissionType } from './describeRecord';
import { ReviewPanel } from './ReviewPanel';
import styles from './Verifications.module.css';

const PAGE_SIZE = 25;
const TYPE_TABS = ['all', ...RECORD_KINDS] as const;

const KIND_ICONS: Record<RecordKind, LucideIcon> = {
  skills: Brain,
  certifications: Award,
  training: GraduationCap,
};

const TAB_LABELS: Record<(typeof TYPE_TABS)[number], string> = {
  all: 'All',
  skills: 'Skills',
  certifications: 'Certifications',
  training: 'Training',
};

const STATUS_LABELS: Record<QueueStatus, string> = {
  pending: 'Awaiting review',
  changes_requested: 'Sent back for changes',
};

function readQuery(params: URLSearchParams) {
  const type = params.get('type') ?? '';
  const status = params.get('status') ?? '';
  const pageNumber = Number(params.get('page') ?? '1');
  return {
    type: (RECORD_KINDS as readonly string[]).includes(type) ? (type as RecordKind) : undefined,
    status: (QUEUE_STATUSES as readonly string[]).includes(status)
      ? (status as QueueStatus)
      : 'pending',
    department_id: params.get('department_id') ?? '',
    q: params.get('q') ?? '',
    page: Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1,
  };
}

/** /verifications — submissions waiting for the signed-in manager, HR officer or admin. */
export function VerificationsPage() {
  const me = useMe();
  const { params, update, clear } = useUpdateSearchParams();
  const query = readQuery(params);
  const [search, setSearch] = useUrlSearchInput(query.q, (q) => update({ q }));
  const [selected, setSelected] = useState<QueueItem | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const departments = useReference('departments');
  const pending = query.status === 'pending';

  const queue = useVerificationQueue({
    status: query.status,
    type: query.type,
    department_id: query.department_id || undefined,
    q: query.q || undefined,
    page: query.page,
    page_size: PAGE_SIZE,
  });
  const counts = queue.data?.meta.counts;
  const filtered = Boolean(query.q || query.department_id);

  let body;
  if (queue.isPending) {
    body = (
      <div className={table.skeleton} role="status" aria-label="Loading submissions">
        {Array.from({ length: 5 }, (_, index) => (
          <span key={index} className={table.skeletonRow} />
        ))}
      </div>
    );
  } else if (queue.isError) {
    body = (
      <ErrorState
        title="Could not load the review queue"
        error={queue.error}
        onRetry={() => void queue.refetch()}
      />
    );
  } else if (queue.data.data.length === 0) {
    body = (
      <EmptyState
        icon={ClipboardCheck}
        size="page"
        title={
          filtered
            ? 'No submissions match these filters'
            : pending
              ? 'You are all caught up'
              : 'Nothing is waiting on employees'
        }
        description={
          filtered
            ? 'Try a shorter search or another department.'
            : pending
              ? 'New skills, certifications and training that employees submit appear here for review.'
              : 'Submissions you send back for changes wait here until the employee resubmits.'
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
    const { data, meta } = queue.data;
    body = (
      <>
        <div
          className={table.tableWrap}
          role="region"
          aria-label="Submissions table"
          // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-busy={queue.isPlaceholderData}
        >
          <table className={cx(table.table, table.wide)}>
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col">Submission</th>
                <th scope="col">Department</th>
                <th scope="col">{pending ? 'Submitted' : 'Sent back'}</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((item) => {
                const Icon = KIND_ICONS[item.kind];
                const { title } = describeRecord(item);
                const type = submissionType(item);
                const when = pending ? item.record.submitted_at : item.record.reviewed_at;
                return (
                  <tr key={item.record.id}>
                    <th scope="row">
                      <Link to={`/employees/${item.employee.id}`} className={page.nameLink}>
                        {item.employee.name}
                      </Link>
                      <span className={page.cellSub}>{item.employee.employee_no}</span>
                    </th>
                    <td>
                      <div className={styles.subjectCell}>
                        <span className={styles.kindLabel}>
                          <Icon aria-hidden="true" focusable="false" />
                          {KIND_TITLES[item.kind]}
                        </span>
                        <span>
                          {title} <Badge tone={type === 'New' ? 'blue' : 'amber'}>{type}</Badge>
                        </span>
                        {!pending && item.record.review_remarks && (
                          <span className={page.cellSub}>“{item.record.review_remarks}”</span>
                        )}
                      </div>
                    </td>
                    <td>{item.employee.department.name}</td>
                    <td>
                      {when ? (
                        <time dateTime={when} title={formatDateTime(when)}>
                          {timeAgo(when)}
                        </time>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {pending && (
                        <button
                          type="button"
                          className={secondaryButtonClass}
                          onClick={() => {
                            setStatus(null);
                            setSelected(item);
                          }}
                        >
                          Review{' '}
                          <span className="visually-hidden">
                            {title} for {item.employee.name}
                          </span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination
          page={meta.page}
          pageSize={meta.page_size}
          total={meta.total}
          noun="submissions"
          onPageChange={(next) => update({ page: String(next) }, false)}
        />
      </>
    );
  }

  return (
    <section className={page.card} aria-labelledby="verifications-heading">
      <div className={page.header}>
        <div>
          <h2 id="verifications-heading" className={page.heading}>
            Review queue
          </h2>
          <p className={page.description}>
            Oldest first. Approving a change replaces the verified value; until then searches and
            reports keep using the verified one. Your own submissions go to another reviewer.
          </p>
        </div>
      </div>

      <div role="status" aria-live="polite">
        {status && <p className={page.success}>{status}</p>}
      </div>

      <div className={styles.statusSwitch} role="group" aria-label="Queue">
        {QUEUE_STATUSES.map((option) => (
          <button
            key={option}
            type="button"
            className={styles.statusOption}
            aria-pressed={query.status === option}
            onClick={() => update({ status: option === 'pending' ? '' : option })}
          >
            {STATUS_LABELS[option]}
          </button>
        ))}
      </div>

      <div className={page.tabs} role="group" aria-label="Record type">
        {TYPE_TABS.map((tab) => {
          const count =
            counts &&
            (tab === 'all'
              ? Object.values(counts).reduce((sum, value) => sum + value, 0)
              : counts[tab]);
          const active = (query.type ?? 'all') === tab;
          return (
            <button
              key={tab}
              type="button"
              className={page.tab}
              aria-pressed={active}
              onClick={() => update({ type: tab === 'all' ? '' : tab })}
            >
              {TAB_LABELS[tab]}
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

      <div className={page.filters} role="search" aria-label="Filter submissions">
        <label className={page.filter}>
          Search
          <span className={page.searchBox}>
            <Search aria-hidden="true" focusable="false" />
            <input
              type="search"
              value={search}
              placeholder="Employee name or number"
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
      </div>

      {body}

      {selected && (
        <ReviewPanel
          item={selected}
          onClose={() => setSelected(null)}
          onDecided={(message) => {
            setSelected(null);
            setStatus(message);
          }}
        />
      )}
    </section>
  );
}

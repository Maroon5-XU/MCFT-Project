import { Search, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import {
  EMPLOYEE_SORTS,
  fullName,
  type EmployeeListQuery,
  type EmployeeMatches,
} from '@mcft/shared';
import { hasRole, useMe } from '../../auth/authContext';
import { buttonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Pagination } from '../../components/ui/Pagination';
import { ScoreMeter } from '../../components/ui/ScoreMeter';
import { SortHeader } from '../../components/ui/SortHeader';
import { Badge } from '../../components/ui/Badge';
import page from '../../components/ui/Page.module.css';
import table from '../../components/ui/Table.module.css';
import { cx } from '../../lib/cx';
import { formatDate } from '../../lib/format';
import { useReference } from '../../lib/useReference';
import { useUpdateSearchParams } from '../../lib/useUpdateSearchParams';
import { useUrlSearchInput } from '../../lib/useUrlSearchInput';
import { useEmployeeList } from './api';
import { EmployeeFormDialog } from './EmployeeFormDialog';
import { ValidityBadge } from '../records/badges';
import { QualificationFilters } from './QualificationFilters';
import {
  countQualifications,
  readQualifications,
  type QualificationValues,
} from './qualifications';

const PAGE_SIZE = 25;
const STATUSES = ['active', 'inactive', 'all'] as const;

type Sort = EmployeeListQuery['sort'];

function readQuery(params: URLSearchParams) {
  const status = params.get('status');
  const sort = params.get('sort');
  const pageNumber = Number(params.get('page') ?? '1');
  return {
    q: params.get('q') ?? '',
    department_id: params.get('department_id') ?? '',
    position_id: params.get('position_id') ?? '',
    location_id: params.get('location_id') ?? '',
    status: (STATUSES as readonly string[]).includes(status ?? '')
      ? (status as (typeof STATUSES)[number])
      : 'active',
    sort: (EMPLOYEE_SORTS as readonly string[]).includes(sort ?? '') ? (sort as Sort) : 'name',
    page: Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1,
  };
}

export function EmployeesPage() {
  const me = useMe();
  const { params, update, clear } = useUpdateSearchParams();
  const query = readQuery(params);
  const [search, setSearch] = useUrlSearchInput(query.q, (q) => update({ q }));
  const canCreate = hasRole(me, ['hr', 'admin']);
  // The dashboard's "Add employee" action links here with ?new=1.
  const [creating, setCreating] = useState(() => canCreate && params.get('new') === '1');

  const departments = useReference('departments');
  const positions = useReference('positions');
  const locations = useReference('locations');

  const qualifications = readQualifications(params);

  const list = useEmployeeList({
    q: query.q || undefined,
    department_id: query.department_id || undefined,
    position_id: query.position_id || undefined,
    location_id: query.location_id || undefined,
    skill_id: qualifications.skill_id || undefined,
    min_level:
      qualifications.skill_id && qualifications.min_level
        ? Number(qualifications.min_level)
        : undefined,
    certification_type_id: qualifications.certification_type_id || undefined,
    cert_status: (qualifications.cert_status || undefined) as EmployeeListQuery['cert_status'],
    training_program_id: qualifications.training_program_id || undefined,
    missing_training_id: qualifications.missing_training_id || undefined,
    status: query.status,
    sort: query.sort,
    page: query.page,
    page_size: PAGE_SIZE,
  });

  const filtered =
    query.q ||
    query.department_id ||
    query.position_id ||
    query.location_id ||
    query.status !== 'active' ||
    countQualifications(qualifications) > 0;

  // A qualification search shows what matched instead of the profile score.
  const matchColumns = {
    skill: Boolean(qualifications.skill_id),
    certification: Boolean(qualifications.certification_type_id),
    training: Boolean(qualifications.training_program_id),
  };
  const finding = matchColumns.skill || matchColumns.certification || matchColumns.training;

  let body;
  if (list.isPending) {
    body = (
      <div className={table.skeleton} role="status" aria-label="Loading employees">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={table.skeletonRow} />
        ))}
      </div>
    );
  } else if (list.isError) {
    body = (
      <ErrorState
        title="Could not load employees"
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  } else if (list.data.data.length === 0) {
    body = (
      <EmptyState
        icon={Users}
        size="page"
        title={filtered ? 'No employees match these filters' : 'No employees yet'}
        description={
          filtered
            ? countQualifications(qualifications) > 0
              ? 'Nobody in view has all of these verified qualifications. Try a lower level, another location or fewer filters.'
              : 'Try a shorter search or clear a filter.'
            : 'Add employees to start recording their skills, certifications and training.'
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
          ) : canCreate ? (
            <button type="button" className={buttonClass} onClick={() => setCreating(true)}>
              <UserPlus aria-hidden="true" focusable="false" />
              Add employee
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
          aria-label="Employees table"
          // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-busy={list.isPlaceholderData}
        >
          <table className={cx(table.table, table.wide)}>
            <thead>
              <tr>
                <SortHeader
                  label="Name"
                  column="name"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort })}
                />
                <SortHeader
                  label="Employee no."
                  column="employee_no"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort })}
                />
                <SortHeader
                  label="Department"
                  column="department"
                  sort={query.sort}
                  onSort={(sort: Sort) => update({ sort })}
                />
                <th scope="col">Position</th>
                <th scope="col">Location</th>
                {matchColumns.skill && <th scope="col">Skill level</th>}
                {matchColumns.certification && <th scope="col">Certificate</th>}
                {matchColumns.training && <th scope="col">Training completed</th>}
                {!finding && <th scope="col">Profile</th>}
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map((employee) => (
                <tr key={employee.id}>
                  <th scope="row">
                    <Link to={`/employees/${employee.id}`} className={page.nameLink}>
                      {fullName(employee)}
                    </Link>
                    {employee.email && <span className={page.cellSub}>{employee.email}</span>}
                  </th>
                  <td>{employee.employee_no}</td>
                  <td>{employee.department.name}</td>
                  <td>{employee.position.title}</td>
                  <td>{employee.location?.name ?? <span className={page.muted}>Not set</span>}</td>
                  {matchColumns.skill && <SkillMatchCell match={employee.matches?.skill} />}
                  {matchColumns.certification && (
                    <CertificationMatchCell match={employee.matches?.certification} />
                  )}
                  {matchColumns.training && (
                    <td>
                      {employee.matches?.training?.completed_on ? (
                        formatDate(employee.matches.training.completed_on)
                      ) : (
                        <span className={page.muted}>Date not recorded</span>
                      )}
                    </td>
                  )}
                  {!finding && (
                    <td>
                      <ScoreMeter value={employee.completeness} />
                    </td>
                  )}
                  <td>
                    <Badge tone={employee.employment_status === 'active' ? 'green' : 'grey'}>
                      {employee.employment_status === 'active' ? 'Active' : 'Inactive'}
                    </Badge>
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
          noun="employees"
          onPageChange={(next) => update({ page: String(next) }, false)}
        />
      </>
    );
  }

  return (
    <section className={page.card} aria-labelledby="employees-heading">
      <div className={page.header}>
        <div>
          <h2 id="employees-heading" className={page.heading}>
            Employee directory
          </h2>
          <p className={page.description}>
            Search by name, employee number or email, and narrow by department, position or
            location. Use Find by qualification to see who holds a verified skill, a valid
            certificate or completed training.
          </p>
        </div>
        {canCreate && (
          <div className={page.actions}>
            <button type="button" className={buttonClass} onClick={() => setCreating(true)}>
              <UserPlus aria-hidden="true" focusable="false" />
              Add employee
            </button>
          </div>
        )}
      </div>

      <div className={page.filters} role="search" aria-label="Filter employees">
        <label className={page.filter}>
          Search
          <span className={page.searchBox}>
            <Search aria-hidden="true" focusable="false" />
            <input
              type="search"
              value={search}
              placeholder="Name, number or email"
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
          Position
          <select
            value={query.position_id}
            onChange={(event) => update({ position_id: event.target.value })}
          >
            <option value="">All positions</option>
            {positions.data?.map((position) => (
              <option key={position.id} value={position.id}>
                {position.title}
              </option>
            ))}
          </select>
        </label>
        <label className={page.filter}>
          Location
          <select
            value={query.location_id}
            onChange={(event) => update({ location_id: event.target.value })}
          >
            <option value="">All locations</option>
            {locations.data?.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </label>
        <label className={page.filter}>
          Status
          <select
            value={query.status}
            onChange={(event) =>
              update({ status: event.target.value === 'active' ? '' : event.target.value })
            }
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All</option>
          </select>
        </label>
      </div>

      <QualificationFilters
        values={qualifications}
        onChange={(changes: Partial<QualificationValues>) => update(changes)}
      />

      {body}

      {creating && (
        <EmployeeFormDialog
          onClose={() => {
            setCreating(false);
            if (params.has('new')) update({ new: '' }, false);
          }}
        />
      )}
    </section>
  );
}

function SkillMatchCell({ match }: { match: EmployeeMatches['skill'] }) {
  if (!match) return <td className={page.muted}>Not recorded</td>;
  return (
    <td>
      Level {match.level_rank}
      <span className={page.cellSub}>{match.level_name}</span>
    </td>
  );
}

function CertificationMatchCell({ match }: { match: EmployeeMatches['certification'] }) {
  if (!match) return <td className={page.muted}>Not recorded</td>;
  return (
    <td>
      <ValidityBadge status={match.validity_status} />
      <span className={page.cellSub}>
        {match.expires_on ? `Expires ${formatDate(match.expires_on)}` : 'No expiry date'}
      </span>
    </td>
  );
}

import { Brain, Users } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router';
import type { MatrixRow, MatrixSkill, SkillsMatrixResponse } from '@mcft/shared';
import { buttonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import page from '../../components/ui/Page.module.css';
import { Pagination } from '../../components/ui/Pagination';
import table from '../../components/ui/Table.module.css';
import { readPage } from '../../lib/readPage';
import { useReference } from '../../lib/useReference';
import { useUpdateSearchParams } from '../../lib/useUpdateSearchParams';
import { useUrlSearchInput } from '../../lib/useUrlSearchInput';
import { useSkillsMatrix } from './api';
import { DepartmentFilter, LocationFilter, SearchFilter } from './ReportFilters';
import styles from './SkillsMatrix.module.css';

const PAGE_SIZE = 50;

/** /skills-matrix — verified skill levels of active employees, one column per skill. */
export function SkillsMatrixPage() {
  const { params, update, clear } = useUpdateSearchParams();
  const query = {
    q: params.get('q') ?? '',
    department_id: params.get('department_id') ?? '',
    location_id: params.get('location_id') ?? '',
    skill_category_id: params.get('skill_category_id') ?? '',
    page: readPage(params),
  };
  const [search, setSearch] = useUrlSearchInput(query.q, (q) => update({ q }));
  const categories = useReference('skill-categories');

  const matrix = useSkillsMatrix({
    q: query.q || undefined,
    department_id: query.department_id || undefined,
    location_id: query.location_id || undefined,
    skill_category_id: query.skill_category_id || undefined,
    page: query.page,
    page_size: PAGE_SIZE,
  });
  const filtered = Boolean(
    query.q || query.department_id || query.location_id || query.skill_category_id,
  );

  let body;
  if (matrix.isPending) {
    body = (
      <div className={table.skeleton} role="status" aria-label="Loading the skills matrix">
        {Array.from({ length: 8 }, (_, index) => (
          <span key={index} className={table.skeletonRow} />
        ))}
      </div>
    );
  } else if (matrix.isError) {
    body = (
      <ErrorState
        title="Could not load the skills matrix"
        error={matrix.error}
        onRetry={() => void matrix.refetch()}
      />
    );
  } else if (matrix.data.skills.length === 0 || matrix.data.data.length === 0) {
    const noSkills = matrix.data.skills.length === 0;
    body = (
      <EmptyState
        icon={noSkills ? Brain : Users}
        size="page"
        title={noSkills ? 'No active skills in this category' : 'No employees match these filters'}
        description={
          filtered
            ? 'Try another category, department or location.'
            : 'Add skills in Settings and record them on employee profiles.'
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
    body = (
      <>
        <MatrixLegend levels={matrix.data.levels} />
        <MatrixTable report={matrix.data} busy={matrix.isPlaceholderData} />
        <Pagination
          page={matrix.data.meta.page}
          pageSize={matrix.data.meta.page_size}
          total={matrix.data.meta.total}
          noun="employees"
          onPageChange={(next) => update({ page: String(next) }, false)}
        />
      </>
    );
  }

  return (
    <section className={page.card} aria-labelledby="matrix-heading">
      <div className={page.header}>
        <div>
          <h2 id="matrix-heading" className={page.heading}>
            Skills matrix
          </h2>
          <p className={page.description}>
            Verified skill levels of active employees. Darker cells mean a higher level. Select a
            skill name to find everyone who holds it.
          </p>
        </div>
      </div>

      <div className={page.filters} role="search" aria-label="Filter the skills matrix">
        <SearchFilter value={search} onChange={setSearch} />
        <DepartmentFilter
          value={query.department_id}
          onChange={(department_id) => update({ department_id })}
        />
        <LocationFilter
          value={query.location_id}
          onChange={(location_id) => update({ location_id })}
        />
        <label className={page.filter}>
          Skill category
          <select
            value={query.skill_category_id}
            onChange={(event) => update({ skill_category_id: event.target.value })}
          >
            <option value="">All categories</option>
            {categories.data?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {body}
    </section>
  );
}

function MatrixLegend({ levels }: { levels: SkillsMatrixResponse['levels'] }) {
  return (
    <ul className={styles.legend} aria-label="Competency levels">
      {levels.map((level) => (
        <li key={level.rank}>
          <span className={styles.swatch} data-level={level.rank} aria-hidden="true">
            {level.rank}
          </span>
          {level.name}
        </li>
      ))}
      <li>
        <span className={styles.swatch} data-level="none" aria-hidden="true" />
        No verified record
      </li>
    </ul>
  );
}

/** Skills grouped under their category, in the order the API returns them. */
function groupByCategory(skills: MatrixSkill[]) {
  const groups: { id: string; name: string; skills: MatrixSkill[] }[] = [];
  for (const skill of skills) {
    const last = groups.at(-1);
    if (last?.id === skill.category.id) last.skills.push(skill);
    else groups.push({ id: skill.category.id, name: skill.category.name, skills: [skill] });
  }
  return groups;
}

function MatrixTable({ report, busy }: { report: SkillsMatrixResponse; busy: boolean }) {
  const groups = groupByCategory(report.skills);
  const levelNames = new Map(report.levels.map((level) => [level.rank, level.name]));

  return (
    <div
      className={`${table.tableWrap} ${styles.scroller}`}
      role="region"
      aria-label="Skills matrix table"
      // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      aria-busy={busy}
    >
      <table className={styles.matrix}>
        <caption className="visually-hidden">
          Verified skill level by employee. Each cell shows the level number, 1 to 5.
        </caption>
        <colgroup>
          <col />
        </colgroup>
        {groups.map((group) => (
          <colgroup key={group.id} span={group.skills.length} />
        ))}
        <thead>
          <tr>
            <td className={styles.corner} rowSpan={2} />
            {groups.map((group) => (
              <th key={group.id} scope="colgroup" colSpan={group.skills.length}>
                {group.name}
              </th>
            ))}
          </tr>
          <tr>
            {report.skills.map((skill) => (
              <th key={skill.id} scope="col" className={styles.skill}>
                <Link
                  to={`/employees?skill_id=${skill.id}`}
                  title={`Find everyone with ${skill.name}`}
                >
                  {skill.name}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.data.map((row) => (
            <MatrixRowView
              key={row.employee.id}
              row={row}
              skills={report.skills}
              levelNames={levelNames}
            />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">
              Holders
              <span className={page.cellSub}>All {report.meta.total} in view</span>
            </th>
            {report.skills.map((skill) => (
              <td key={skill.id} className={styles.total}>
                {skill.holders}
                <span className={styles.totalSub}>
                  {skill.proficient} <span className="visually-hidden">at level 3 or above</span>
                  <span aria-hidden="true">at 3+</span>
                </span>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function MatrixRowView({
  row,
  skills,
  levelNames,
}: {
  row: MatrixRow;
  skills: MatrixSkill[];
  levelNames: Map<number, string>;
}) {
  return (
    <tr>
      <th scope="row">
        <Link to={`/employees/${row.employee.id}`} className={page.nameLink}>
          {row.employee.name}
        </Link>
        <span className={page.cellSub}>{row.employee.department.name}</span>
      </th>
      {skills.map((skill) => {
        const level = row.levels[skill.id];
        const name = level === undefined ? undefined : levelNames.get(level);
        return (
          <td
            key={skill.id}
            className={styles.cell}
            data-level={level ?? 'none'}
            title={
              level === undefined
                ? `${row.employee.name}: no verified ${skill.name}`
                : `${row.employee.name}, ${skill.name}: level ${level}${name ? ` (${name})` : ''}`
            }
          >
            {level === undefined ? (
              <span className="visually-hidden">None</span>
            ) : (
              <Fragment>
                {level}
                {name && (
                  <>
                    {' '}
                    <span className="visually-hidden">{name}</span>
                  </>
                )}
              </Fragment>
            )}
          </td>
        );
      })}
    </tr>
  );
}

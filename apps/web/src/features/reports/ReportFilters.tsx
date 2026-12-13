import { Search } from 'lucide-react';
import { useMe } from '../../auth/authContext';
import page from '../../components/ui/Page.module.css';
import { useReference } from '../../lib/useReference';

/** Filters shared by the report screens. Each is a labelled control inside `page.filters`. */

export function SearchFilter({
  value,
  onChange,
  placeholder = 'Name or employee number',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className={page.filter}>
      Search
      <span className={page.searchBox}>
        <Search aria-hidden="true" focusable="false" />
        <input
          type="search"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
    </label>
  );
}

/** Departments the user can see: a manager gets only the ones they manage. */
export function DepartmentFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const me = useMe();
  const departments = useReference('departments');
  return (
    <label className={page.filter}>
      Department
      <select value={value} onChange={(event) => onChange(event.target.value)}>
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
  );
}

export function LocationFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const locations = useReference('locations');
  return (
    <label className={page.filter}>
      Location
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">All locations</option>
        {locations.data?.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </select>
    </label>
  );
}

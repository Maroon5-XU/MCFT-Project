import table from './Table.module.css';

interface SortHeaderProps<S extends string> {
  label: string;
  /** The ascending sort key; descending is the same key with a leading "-". */
  column: S;
  sort: string;
  onSort: (sort: S) => void;
}

/** Sortable column header. Clicking toggles ascending and descending; aria-sort reports it. */
export function SortHeader<S extends string>({ label, column, sort, onSort }: SortHeaderProps<S>) {
  const descendingKey = `-${column}` as S;
  const active = sort === column || sort === descendingKey;
  const descending = sort === descendingKey;
  return (
    <th scope="col" aria-sort={active ? (descending ? 'descending' : 'ascending') : undefined}>
      <button
        type="button"
        className={table.sortButton}
        onClick={() => onSort(active && !descending ? descendingKey : column)}
      >
        {label}
        <span aria-hidden="true">{active ? (descending ? ' ↓' : ' ↑') : ''}</span>
      </button>
    </th>
  );
}

import { Pencil, Power, Trash2 } from 'lucide-react';
import type { ReferenceResourceDefinition } from '@mcft/shared';
import { cx } from '../../lib/cx';
import type { ReferenceRecord } from './formValues';
import type { FieldDef, ResourceUi } from './resourceUi';
import type { Lookups } from './useReferenceData';
import styles from '../../components/ui/Table.module.css';

interface ReferenceTableProps {
  resource: ReferenceResourceDefinition;
  ui: ResourceUi;
  rows: readonly ReferenceRecord[];
  lookups: Lookups;
  labelOf: (row: ReferenceRecord) => string;
  onEdit: (row: ReferenceRecord) => void;
  onToggleActive: (row: ReferenceRecord) => void;
  onDelete: (row: ReferenceRecord) => void;
}

function cellText(field: FieldDef, row: ReferenceRecord, lookups: Lookups): string {
  const value = row[field.name];
  switch (field.kind) {
    case 'checkbox':
      return value === true ? 'Yes' : 'No';
    case 'select':
      if (typeof value !== 'string') return field.emptyLabel ?? '—';
      return lookups[field.name]?.get(value)?.label ?? '…';
    default:
      return typeof value === 'number' || (typeof value === 'string' && value !== '')
        ? String(value)
        : '—';
  }
}

export function ReferenceTable({
  resource,
  ui,
  rows,
  lookups,
  labelOf,
  onEdit,
  onToggleActive,
  onDelete,
}: ReferenceTableProps) {
  const columns = ui.fields.filter((field) => field.inTable);

  return (
    <div
      className={styles.tableWrap}
      role="region"
      aria-label={`${resource.label} table`}
      // A scrollable region must be reachable by keyboard (WCAG 2.1.1).
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
    >
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((field) => (
              <th key={field.name} scope="col">
                {field.label}
              </th>
            ))}
            {resource.hasActiveFlag && <th scope="col">Status</th>}
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const label = labelOf(row);
            const active = row.is_active !== false;
            return (
              <tr key={row.id} className={cx(!active && styles.inactiveRow)}>
                {columns.map((field, index) =>
                  index === 0 ? (
                    <th key={field.name} scope="row">
                      {cellText(field, row, lookups)}
                    </th>
                  ) : (
                    <td
                      key={field.name}
                      className={field.kind === 'textarea' ? styles.clamp : undefined}
                    >
                      {cellText(field, row, lookups)}
                    </td>
                  ),
                )}
                {resource.hasActiveFlag && (
                  <td>
                    <span
                      className={cx(
                        styles.badge,
                        active ? styles.badgeActive : styles.badgeInactive,
                      )}
                    >
                      {active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                )}
                <td>
                  <div className={styles.rowActions}>
                    <button type="button" className={styles.rowAction} onClick={() => onEdit(row)}>
                      <Pencil aria-hidden="true" focusable="false" />
                      Edit <span className="visually-hidden">{label}</span>
                    </button>
                    {resource.hasActiveFlag && (
                      <button
                        type="button"
                        className={styles.rowAction}
                        onClick={() => onToggleActive(row)}
                      >
                        <Power aria-hidden="true" focusable="false" />
                        {active ? 'Deactivate' : 'Activate'}{' '}
                        <span className="visually-hidden">{label}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className={cx(styles.rowAction, styles.rowActionDanger)}
                      onClick={() => onDelete(row)}
                    >
                      <Trash2 aria-hidden="true" focusable="false" />
                      Delete <span className="visually-hidden">{label}</span>
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ReferenceTableSkeleton({ label }: { label: string }) {
  return (
    <div className={styles.skeleton} role="status" aria-label={`Loading ${label.toLowerCase()}`}>
      {Array.from({ length: 5 }, (_, index) => (
        <span key={index} className={styles.skeletonRow} />
      ))}
    </div>
  );
}

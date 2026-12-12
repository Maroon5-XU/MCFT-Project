import { ArrowLeft, FolderOpen, Plus, RefreshCw, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { getReferenceResource, type ReferenceResourceDefinition } from '@mcft/shared';
import { hasRole, useMe } from '../../auth/authContext';
import { buttonClass, secondaryButtonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import { ApiError } from '../../lib/apiClient';
import { ForbiddenPage } from '../../pages/ForbiddenPage';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import type { ReferenceRecord } from './formValues';
import { ReferenceFormDialog } from './ReferenceFormDialog';
import { ReferenceTable, ReferenceTableSkeleton } from './ReferenceTable';
import { RESOURCE_UI } from './resourceUi';
import { useLookups, useReferenceList, useToggleActive } from './useReferenceData';
import formStyles from '../../components/ui/Form.module.css';
import styles from './Settings.module.css';

type DialogState =
  | { kind: 'none' }
  | { kind: 'create' }
  | { kind: 'edit'; record: ReferenceRecord }
  | { kind: 'delete'; record: ReferenceRecord };

function ResourceManager({ resource }: { resource: ReferenceResourceDefinition }) {
  const ui = RESOURCE_UI[resource.key];
  const [includeInactive, setIncludeInactive] = useState(false);
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [status, setStatus] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const list = useReferenceList(resource.key, includeInactive);
  const { lookups } = useLookups(ui.fields);
  const toggle = useToggleActive(resource.key, includeInactive);

  const labelOf = (row: ReferenceRecord): string => {
    const value = row[ui.labelField];
    if (typeof value !== 'string') return resource.singular;
    return lookups[ui.labelField]?.get(value)?.label ?? value;
  };

  function announce(message: string) {
    setActionError(null);
    setStatus(message);
  }

  function handleToggle(row: ReferenceRecord) {
    const activating = row.is_active === false;
    const label = labelOf(row);
    announce(`${label} ${activating ? 'activated' : 'deactivated'}.`);
    toggle.mutate(row, {
      onError: (error) => {
        setStatus('');
        setActionError(
          `${label} was not ${activating ? 'activated' : 'deactivated'}. ${
            error instanceof ApiError ? error.message : 'Try again.'
          }`,
        );
      },
    });
  }

  const closeDialog = () => setDialog({ kind: 'none' });
  const rows = list.data ?? [];
  const addButton = (
    <button type="button" className={buttonClass} onClick={() => setDialog({ kind: 'create' })}>
      <Plus aria-hidden="true" focusable="false" />
      Add {resource.singular}
    </button>
  );

  let body;
  if (list.isPending) {
    body = <ReferenceTableSkeleton label={resource.label} />;
  } else if (list.isError) {
    body = (
      <EmptyState
        icon={TriangleAlert}
        title={`Could not load ${resource.label.toLowerCase()}`}
        description={list.error.message}
        action={
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => void list.refetch()}
          >
            <RefreshCw aria-hidden="true" focusable="false" />
            Try again
          </button>
        }
      />
    );
  } else if (rows.length === 0) {
    body = (
      <EmptyState
        icon={FolderOpen}
        title={
          includeInactive || !resource.hasActiveFlag
            ? `No ${resource.label.toLowerCase()} yet`
            : `No active ${resource.label.toLowerCase()}`
        }
        description={ui.description}
        action={addButton}
      />
    );
  } else {
    body = (
      <ReferenceTable
        resource={resource}
        ui={ui}
        rows={rows}
        lookups={lookups}
        labelOf={labelOf}
        onEdit={(record) => setDialog({ kind: 'edit', record })}
        onToggleActive={handleToggle}
        onDelete={(record) => setDialog({ kind: 'delete', record })}
      />
    );
  }

  return (
    <section className={styles.card} aria-labelledby="resource-heading">
      <Link to="/settings" className={styles.back}>
        <ArrowLeft aria-hidden="true" focusable="false" />
        All settings
      </Link>
      <div className={styles.cardHeader}>
        <div>
          <h2 id="resource-heading" className={styles.heading}>
            {resource.label}
            {list.data && (
              <>
                {' '}
                <span className={styles.count}>({list.data.length})</span>
              </>
            )}
          </h2>
          <p className={styles.description}>{ui.description}</p>
        </div>
        <div className={styles.toolbar}>
          {resource.hasActiveFlag && (
            <label className={styles.toggle}>
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(event) => setIncludeInactive(event.target.checked)}
              />
              Show inactive
            </label>
          )}
          {addButton}
        </div>
      </div>

      <p className="visually-hidden" role="status">
        {status}
      </p>
      {actionError && (
        <p className={formStyles.formError} role="alert">
          {actionError}
        </p>
      )}

      {body}

      {(dialog.kind === 'create' || dialog.kind === 'edit') && (
        <ReferenceFormDialog
          resource={resource}
          ui={ui}
          lookups={lookups}
          {...(dialog.kind === 'edit' ? { record: dialog.record } : {})}
          onClose={closeDialog}
          onSaved={(saved, mode) => {
            closeDialog();
            announce(`${labelOf(saved)} ${mode === 'created' ? 'added' : 'saved'}.`);
          }}
        />
      )}
      {dialog.kind === 'delete' && (
        <ConfirmDeleteDialog
          resource={resource}
          record={dialog.record}
          label={labelOf(dialog.record)}
          onClose={closeDialog}
          onDeleted={() => {
            const label = labelOf(dialog.record);
            closeDialog();
            announce(`${label} deleted.`);
          }}
        />
      )}
    </section>
  );
}

/** /settings/:resource — list, add, edit, deactivate and delete one reference list. */
export function ReferenceResourcePage() {
  const { resource: key = '' } = useParams();
  const me = useMe();
  const resource = getReferenceResource(key);

  if (!resource) return <NotFoundPage />;
  if (!hasRole(me, resource.writeRoles)) return <ForbiddenPage />;
  // Keyed so switching lists resets filters and dialogs.
  return <ResourceManager key={resource.key} resource={resource} />;
}

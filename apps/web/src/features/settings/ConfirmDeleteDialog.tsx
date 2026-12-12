import { useState } from 'react';
import type { ReferenceResourceDefinition } from '@mcft/shared';
import { dangerButtonClass, secondaryButtonClass } from '../../components/ui/buttonStyles';
import { Dialog } from '../../components/ui/Dialog';
import { ApiError } from '../../lib/apiClient';
import type { ReferenceRecord } from './formValues';
import { useDeleteReference } from './useReferenceData';
import styles from '../../components/ui/Form.module.css';

interface ConfirmDeleteDialogProps {
  resource: ReferenceResourceDefinition;
  record: ReferenceRecord;
  label: string;
  onClose: () => void;
  onDeleted: () => void;
}

export function ConfirmDeleteDialog({
  resource,
  record,
  label,
  onClose,
  onDeleted,
}: ConfirmDeleteDialogProps) {
  const remove = useDeleteReference(resource.key);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setError(null);
    try {
      await remove.mutateAsync(record);
      onDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    }
  }

  return (
    <Dialog title={`Delete ${resource.singular}?`} onClose={onClose}>
      <div className={styles.form}>
        <p className={styles.confirmText}>
          <strong>{label}</strong> will be removed permanently. This cannot be undone.
          {resource.hasActiveFlag && ' If it is still in use, deactivate it instead.'}
        </p>
        {error && (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          <button type="button" className={secondaryButtonClass} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={dangerButtonClass}
            onClick={() => void handleDelete()}
            disabled={remove.isPending}
          >
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

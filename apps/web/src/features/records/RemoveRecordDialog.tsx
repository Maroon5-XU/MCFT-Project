import { useState, type FormEvent } from 'react';
import { RECORD_KIND_LABELS, reasonSchema, type RecordKind } from '@mcft/shared';
import {
  buttonClass,
  dangerButtonClass,
  secondaryButtonClass,
} from '../../components/ui/buttonStyles';
import { Dialog } from '../../components/ui/Dialog';
import { Field } from '../../components/ui/Field';
import form from '../../components/ui/Form.module.css';
import { formErrorMessage } from '../../lib/forms';
import { useRemoveRecord } from '../employees/api';

interface RemoveRecordDialogProps {
  kind: RecordKind;
  employeeId: string;
  recordId: string;
  /** What the record is, e.g. "Refrigerant Handling". */
  name: string;
  /** `withdraw` deletes the owner's own submission; `archive` retires a verified record. */
  action: 'withdraw' | 'archive';
  onClose: () => void;
  onDone: (message: string) => void;
}

export function RemoveRecordDialog({
  kind,
  employeeId,
  recordId,
  name,
  action,
  onClose,
  onDone,
}: RemoveRecordDialogProps) {
  const remove = useRemoveRecord();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const label = RECORD_KIND_LABELS[kind].singular;
  const archiving = action === 'archive';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (archiving && !reasonSchema.safeParse(reason).success) {
      setReasonError('Say why this record is being archived (at least 3 characters).');
      return;
    }
    try {
      await remove.mutateAsync({
        kind,
        employeeId,
        recordId,
        ...(archiving ? { reason: reason.trim() } : {}),
      });
      onDone(archiving ? `${name} archived.` : `${name} withdrawn.`);
    } catch (err) {
      setFormError(formErrorMessage(err));
    }
  }

  return (
    <Dialog title={archiving ? `Archive ${name}?` : `Withdraw ${name}?`} onClose={onClose}>
      <form className={form.form} onSubmit={(event) => void handleSubmit(event)} noValidate>
        {formError && (
          <div className={form.formError} role="alert">
            <p>{formError}</p>
          </div>
        )}
        <p className={form.confirmText}>
          {archiving
            ? `The ${label} leaves the profile, searches and reports. Its history stays in the audit log.`
            : `Your submission is removed before anyone reviews it. You can submit it again later.`}
        </p>
        {archiving && (
          <Field label="Reason" required error={reasonError} hint="Kept in the audit log.">
            {(control) => (
              <textarea
                {...control}
                rows={2}
                maxLength={500}
                value={reason}
                // eslint-disable-next-line jsx-a11y/no-autofocus -- the only field in a confirmation
                autoFocus
                onChange={(event) => {
                  setReason(event.target.value);
                  setReasonError(undefined);
                }}
              />
            )}
          </Field>
        )}
        <div className={form.dialogActions}>
          <button type="button" className={secondaryButtonClass} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={archiving ? dangerButtonClass : buttonClass}
            disabled={remove.isPending}
          >
            {remove.isPending ? 'Working…' : archiving ? 'Archive' : 'Withdraw'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

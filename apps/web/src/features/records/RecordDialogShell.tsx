import { useEffect, type ReactNode } from 'react';
import { EVIDENCE_CONTENT_TYPES, type VerificationInfo } from '@mcft/shared';
import { buttonClass, secondaryButtonClass } from '../../components/ui/buttonStyles';
import { Dialog } from '../../components/ui/Dialog';
import { Field } from '../../components/ui/Field';
import form from '../../components/ui/Form.module.css';
import type { useRecordForm } from './useRecordForm';

type ShellState = Pick<
  ReturnType<typeof useRecordForm>,
  | 'formRef'
  | 'errors'
  | 'formError'
  | 'needsReason'
  | 'reason'
  | 'setReason'
  | 'chooseFile'
  | 'busy'
  | 'handleSubmit'
>;

interface RecordDialogShellProps {
  title: string;
  submitLabel: string;
  state: ShellState;
  /** Shown above the fields, e.g. that a manager will review the submission. */
  notice?: ReactNode;
  /** Offer an evidence file (certifications and training). */
  evidence?: { hasFile: boolean };
  /** The record being edited, so a reviewer's request for changes is shown with the form. */
  record?: Pick<VerificationInfo, 'verification_status' | 'review_remarks' | 'reviewed_by'>;
  onClose: () => void;
  children: ReactNode;
}

/** The parts every record form shares: errors, the reason for corrections, evidence and buttons. */
export function RecordDialogShell({
  title,
  submitLabel,
  state,
  notice,
  evidence,
  record,
  onClose,
  children,
}: RecordDialogShellProps) {
  const requested =
    record?.verification_status === 'changes_requested' && record.review_remarks ? record : null;
  const { formRef } = state;

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('select:not(:disabled), input:not(:disabled), textarea')
      ?.focus();
  }, [formRef]);

  return (
    <Dialog title={title} onClose={onClose} size="wide">
      <form
        ref={formRef}
        className={form.form}
        onSubmit={(event) => void state.handleSubmit(event)}
        noValidate
      >
        {state.formError && (
          <div className={form.formError} role="alert">
            <p>{state.formError}</p>
          </div>
        )}
        {requested && (
          <p className={form.requested}>
            <strong>{requested.reviewed_by?.name ?? 'Your reviewer'} asked for changes:</strong> “
            {requested.review_remarks}” Saving sends it back for review.
          </p>
        )}
        {notice && <p className={form.notice}>{notice}</p>}
        {children}
        {evidence && (
          <Field
            label={evidence.hasFile ? 'Replace evidence file' : 'Evidence file'}
            error={state.errors.file}
            hint="A scan or photo of the certificate: PDF, JPEG or PNG, up to 5 MB."
          >
            {(control) => (
              <input
                {...control}
                type="file"
                className={form.fileInput}
                accept={EVIDENCE_CONTENT_TYPES.join(',')}
                onChange={(event) => state.chooseFile(event.target.files?.[0] ?? null)}
              />
            )}
          </Field>
        )}
        {state.needsReason && (
          <Field
            label="Reason for the change"
            required
            error={state.errors.reason}
            hint="Kept in the audit log with the old and new values."
          >
            {(control) => (
              <textarea
                {...control}
                rows={2}
                maxLength={500}
                value={state.reason}
                onChange={(event) => state.setReason(event.target.value)}
              />
            )}
          </Field>
        )}
        <div className={form.dialogActions}>
          <button type="button" className={secondaryButtonClass} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={buttonClass} disabled={state.busy}>
            {state.busy ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

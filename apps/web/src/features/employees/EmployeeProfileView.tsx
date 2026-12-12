import { UserX } from 'lucide-react';
import { useState } from 'react';
import { fullName, type EmployeeProfile, type RecordKind } from '@mcft/shared';
import {
  buttonClass,
  dangerButtonClass,
  secondaryButtonClass,
} from '../../components/ui/buttonStyles';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import form from '../../components/ui/Form.module.css';
import page from '../../components/ui/Page.module.css';
import table from '../../components/ui/Table.module.css';
import { ApiError } from '../../lib/apiClient';
import { formErrorMessage } from '../../lib/forms';
import { CertificationRecordDialog } from '../records/CertificationRecordDialog';
import {
  CertificationsSection,
  SkillsSection,
  TrainingSection,
  type RecordIntent,
} from '../records/RecordSections';
import { takenIdentities } from '../records/recordRules';
import { RemoveRecordDialog } from '../records/RemoveRecordDialog';
import { SkillRecordDialog } from '../records/SkillRecordDialog';
import { TrainingRecordDialog } from '../records/TrainingRecordDialog';
import { useDeactivateEmployee, useEmployeeProfile, useSaveEmployee } from './api';
import { EmployeeFormDialog } from './EmployeeFormDialog';
import { ProfileHeader } from './ProfileHeader';
import styles from './Profile.module.css';

type Notice = { text: string; tone: 'status' | 'warning' } | null;

function ToggleActiveDialog({
  profile,
  onClose,
  onDone,
}: {
  profile: EmployeeProfile;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const deactivate = useDeactivateEmployee();
  const save = useSaveEmployee();
  const [error, setError] = useState<string | null>(null);
  const name = fullName(profile);
  const active = profile.employment_status === 'active';
  const busy = deactivate.isPending || save.isPending;

  async function confirm() {
    setError(null);
    try {
      if (active) await deactivate.mutateAsync(profile.id);
      else {
        await save.mutateAsync({
          id: profile.id,
          version: profile.version,
          payload: { employment_status: 'active' },
        });
      }
      onDone(active ? `${name} deactivated.` : `${name} reactivated.`);
    } catch (err) {
      setError(formErrorMessage(err));
    }
  }

  return (
    <Dialog title={active ? `Deactivate ${name}?` : `Reactivate ${name}?`} onClose={onClose}>
      <div className={form.form}>
        {error && (
          <div className={form.formError} role="alert">
            <p>{error}</p>
          </div>
        )}
        <p className={form.confirmText}>
          {active
            ? 'They disappear from searches, reports and counts, and can no longer sign in. Their records are kept and come back if you reactivate them.'
            : 'They appear in searches and reports again, and can sign in if they have an account.'}
        </p>
        <div className={form.dialogActions}>
          <button type="button" className={secondaryButtonClass} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={active ? dangerButtonClass : buttonClass}
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? 'Working…' : active ? 'Deactivate' : 'Reactivate'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

type DialogState = RecordIntent | { type: 'editEmployee' } | { type: 'toggleActive' } | null;

/** One employee's profile and records, for HR, managers and the employee themselves. */
export function EmployeeProfileView({
  employeeId,
  initialAdd,
}: {
  employeeId: string;
  /** Opens the add form for this kind of record as soon as the profile loads. */
  initialAdd?: RecordKind;
}) {
  const [history, setHistory] = useState(false);
  const profile = useEmployeeProfile(employeeId, history);
  const [dialog, setDialog] = useState<DialogState>(
    initialAdd ? { type: 'add', kind: initialAdd } : null,
  );
  const [notice, setNotice] = useState<Notice>(null);

  function announce(text: string, isError = false) {
    setNotice({ text, tone: isError ? 'warning' : 'status' });
  }

  if (profile.isPending) {
    return (
      <div className={page.card}>
        <div className={table.skeleton} role="status" aria-label="Loading profile">
          {Array.from({ length: 6 }, (_, index) => (
            <span key={index} className={table.skeletonRow} />
          ))}
        </div>
      </div>
    );
  }
  if (profile.isError) {
    if (profile.error instanceof ApiError && profile.error.code === 'NOT_FOUND') {
      return (
        <EmptyState
          icon={UserX}
          size="page"
          title="Employee not found"
          description="They may have been removed, or they are outside the departments you can see."
        />
      );
    }
    return (
      <ErrorState
        title="Could not load this profile"
        error={profile.error}
        onRetry={() => void profile.refetch()}
      />
    );
  }

  const data = profile.data;
  const mode = data.permissions.record_write;
  const close = () => setDialog(null);
  const done = (message: string, warning?: string) => {
    setDialog(null);
    if (warning) announce(warning, true);
    else announce(message);
  };

  return (
    <div className={page.stack}>
      <ProfileHeader
        profile={data}
        onEdit={
          data.permissions.edit_employee ? () => setDialog({ type: 'editEmployee' }) : undefined
        }
        onToggleActive={
          data.permissions.edit_employee ? () => setDialog({ type: 'toggleActive' }) : undefined
        }
      />

      <div className={styles.toolbar}>
        <div aria-live="polite" role="status">
          {notice?.tone === 'status' && <p className={styles.status}>{notice.text}</p>}
        </div>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={history}
            onChange={(event) => setHistory(event.target.checked)}
          />
          Show past versions
        </label>
      </div>
      {notice?.tone === 'warning' && (
        <p className={styles.warning} role="alert">
          {notice.text}
        </p>
      )}

      <SkillsSection profile={data} onIntent={setDialog} onMessage={announce} />
      <CertificationsSection profile={data} onIntent={setDialog} onMessage={announce} />
      <TrainingSection profile={data} onIntent={setDialog} onMessage={announce} />

      {dialog?.type === 'editEmployee' && <EmployeeFormDialog employee={data} onClose={close} />}
      {dialog?.type === 'toggleActive' && (
        <ToggleActiveDialog profile={data} onClose={close} onDone={(message) => done(message)} />
      )}
      {mode && (dialog?.type === 'add' || dialog?.type === 'edit') && (
        <>
          {dialog.kind === 'skills' && (
            <SkillRecordDialog
              employeeId={data.id}
              mode={mode}
              record={dialog.type === 'edit' ? dialog.record : undefined}
              taken={takenIdentities('skills', data.skills)}
              onClose={close}
              onDone={done}
            />
          )}
          {dialog.kind === 'certifications' && (
            <CertificationRecordDialog
              employeeId={data.id}
              mode={mode}
              record={dialog.type === 'edit' ? dialog.record : undefined}
              taken={takenIdentities('certifications', data.certifications)}
              onClose={close}
              onDone={done}
            />
          )}
          {dialog.kind === 'training' && (
            <TrainingRecordDialog
              employeeId={data.id}
              mode={mode}
              record={dialog.type === 'edit' ? dialog.record : undefined}
              taken={takenIdentities('training', data.training)}
              onClose={close}
              onDone={done}
            />
          )}
        </>
      )}
      {(dialog?.type === 'withdraw' || dialog?.type === 'archive') && (
        <RemoveRecordDialog
          kind={dialog.kind}
          employeeId={data.id}
          recordId={dialog.recordId}
          name={dialog.name}
          action={dialog.type}
          onClose={close}
          onDone={(message) => done(message)}
        />
      )}
    </div>
  );
}

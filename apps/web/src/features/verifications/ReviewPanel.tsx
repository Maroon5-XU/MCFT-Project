import { FileText } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import {
  REVIEW_DECISIONS,
  REVIEW_DECISION_LABELS,
  reviewDecisionSchema,
  type QueueItem,
  type ReviewDecision,
} from '@mcft/shared';
import { Badge } from '../../components/ui/Badge';
import {
  buttonClass,
  dangerButtonClass,
  secondaryButtonClass,
} from '../../components/ui/buttonStyles';
import { Dialog } from '../../components/ui/Dialog';
import { Field } from '../../components/ui/Field';
import form from '../../components/ui/Form.module.css';
import { ApiError } from '../../lib/apiClient';
import { formatDateTime, initials, timeAgo } from '../../lib/format';
import { apiFieldErrors, formErrorMessage, zodFieldErrors } from '../../lib/forms';
import { useViewEvidence } from '../records/useViewEvidence';
import { useDecide } from './api';
import { describeRecord, KIND_TITLES, submissionType } from './describeRecord';
import styles from './Verifications.module.css';

const SUBMIT_LABELS: Record<ReviewDecision, string> = {
  approve: 'Approve',
  request_changes: 'Send back for changes',
  reject: 'Reject',
};

const REMARKS_HINTS: Record<ReviewDecision, string> = {
  approve: 'The employee sees this with the approval.',
  request_changes: 'Tell the employee what to change. They can edit and resubmit.',
  reject: 'Tell the employee why. A rejected submission is closed.',
};

interface ReviewPanelProps {
  item: QueueItem;
  onClose: () => void;
  /** Called after the decision is saved, with a sentence describing it. */
  onDecided: (message: string) => void;
}

/** One submission in full, with what it changes, its evidence and the decision form. */
export function ReviewPanel({ item, onClose, onDecided }: ReviewPanelProps) {
  const decide = useDecide();
  const evidence = useViewEvidence();
  const [decision, setDecision] = useState<ReviewDecision>('approve');
  const [remarks, setRemarks] = useState('');
  const [remarksError, setRemarksError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const remarksRef = useRef<HTMLTextAreaElement>(null);

  const { title, fields } = describeRecord(item);
  const { record, employee } = item;
  const type = submissionType(item);
  const resubmitted = record.reviewed_at !== null && record.review_remarks !== null;
  const showEvidence = item.kind !== 'skills' && item.record.has_evidence;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const input = { decision, remarks };
    const parsed = reviewDecisionSchema.safeParse(input);
    if (!parsed.success) {
      setRemarksError(zodFieldErrors(reviewDecisionSchema, input).remarks);
      remarksRef.current?.focus();
      return;
    }
    setRemarksError(undefined);
    try {
      await decide.mutateAsync({ item, ...parsed.data });
      const verb =
        decision === 'approve'
          ? 'Approved'
          : decision === 'reject'
            ? 'Rejected'
            : 'Sent back for changes:';
      onDecided(`${verb} ${employee.name}’s ${title}.`);
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        setRemarksError(apiFieldErrors(err.details).remarks);
      }
      setConflict(err instanceof ApiError && err.code === 'CONFLICT');
      setFormError(formErrorMessage(err));
    }
  }

  async function viewEvidence() {
    if (item.kind === 'skills') return;
    try {
      await evidence.view({ kind: item.kind, employeeId: employee.id, recordId: record.id });
    } catch (err) {
      setFormError(`Could not open the file. ${formErrorMessage(err)}`);
    }
  }

  return (
    <Dialog
      title={`Review ${KIND_TITLES[item.kind].toLowerCase()}`}
      size="drawer"
      onClose={onClose}
    >
      <div className={styles.panel}>
        <div className={styles.person}>
          <span className={styles.avatar} aria-hidden="true">
            {initials(employee.name)}
          </span>
          <div>
            <Link to={`/employees/${employee.id}`} className={styles.personName}>
              {employee.name}
            </Link>
            <p className={styles.personMeta}>
              {employee.employee_no} · {employee.position.title} · {employee.department.name}
            </p>
          </div>
        </div>

        <div>
          <div className={styles.subject}>
            <h3 className={styles.subjectTitle}>{title}</h3>
            <Badge tone={type === 'New' ? 'blue' : 'amber'}>
              {type === 'New' ? 'New submission' : 'Change to verified record'}
            </Badge>
          </div>
          <p className={styles.submitted}>
            Submitted{' '}
            <time dateTime={record.submitted_at} title={formatDateTime(record.submitted_at)}>
              {timeAgo(record.submitted_at)}
            </time>
            {record.submitted_by ? ` by ${record.submitted_by.name}` : ''}
          </p>
        </div>

        {resubmitted && (
          <p className={styles.earlier}>
            Resubmitted after {record.reviewed_by?.name ?? 'a reviewer'} asked for changes: “
            {record.review_remarks}”
          </p>
        )}

        <dl className={styles.fields} aria-label="Submitted details">
          {fields.map((field) => (
            <div key={field.label} className={styles.fieldRow}>
              <dt>{field.label}</dt>
              <dd>
                <span className={field.previous ? styles.changed : undefined}>{field.value}</span>
                {field.previous && (
                  <span className={styles.was}>Verified now: {field.previous}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>

        {showEvidence && (
          <div>
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={evidence.isPending}
              onClick={() => void viewEvidence()}
            >
              <FileText aria-hidden="true" focusable="false" />
              View evidence
            </button>
          </div>
        )}

        <form className={styles.decision} noValidate onSubmit={(event) => void submit(event)}>
          {formError && (
            <div className={form.formError} role="alert">
              <p>{formError}</p>
              {conflict && (
                <button type="button" className={secondaryButtonClass} onClick={onClose}>
                  Close and refresh the queue
                </button>
              )}
            </div>
          )}
          <fieldset className={form.choiceGroup}>
            <legend>Decision</legend>
            {REVIEW_DECISIONS.map((option) => (
              <label key={option} className={form.choice}>
                <input
                  type="radio"
                  name="decision"
                  value={option}
                  checked={decision === option}
                  onChange={() => {
                    setDecision(option);
                    setRemarksError(undefined);
                  }}
                />
                {REVIEW_DECISION_LABELS[option]}
              </label>
            ))}
          </fieldset>
          <Field
            label="Remarks"
            required={decision !== 'approve'}
            hint={REMARKS_HINTS[decision]}
            error={remarksError}
          >
            {(control) => (
              <textarea
                {...control}
                ref={remarksRef}
                rows={3}
                maxLength={500}
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            )}
          </Field>
          <div className={form.dialogActions}>
            <button type="button" className={secondaryButtonClass} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className={decision === 'reject' ? dangerButtonClass : buttonClass}
              disabled={decide.isPending}
            >
              {decide.isPending ? 'Saving…' : SUBMIT_LABELS[decision]}
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}

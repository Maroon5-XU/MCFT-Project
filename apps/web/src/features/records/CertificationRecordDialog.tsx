import {
  certificationRecordSchema,
  certificationRecordUpdateSchema,
  manilaToday,
  type CertificationRecord,
} from '@mcft/shared';
import { Field } from '../../components/ui/Field';
import form from '../../components/ui/Form.module.css';
import { blankToNull } from '../../lib/forms';
import { useReference } from '../../lib/useReference';
import { RecordDialogShell } from './RecordDialogShell';
import type { RecordDialogProps } from './SkillRecordDialog';
import { useRecordForm } from './useRecordForm';

interface CertificationValues {
  certification_type_id: string;
  credential_no: string;
  issuing_body: string;
  issued_on: string;
  expires_on: string;
}

/** The usual expiry for a type with a fixed validity, e.g. 36 months after issue. */
function suggestedExpiry(issuedOn: string, validityMonths: number | null): string | null {
  if (!issuedOn || !validityMonths) return null;
  const date = new Date(`${issuedOn}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + validityMonths);
  return date.toISOString().slice(0, 10);
}

export function CertificationRecordDialog({
  employeeId,
  mode,
  record,
  taken,
  onClose,
  onDone,
}: RecordDialogProps<CertificationRecord>) {
  const types = useReference('certification-types');
  const typeOf = (id: string) => types.data?.find((type) => type.id === id);

  const state = useRecordForm<CertificationValues>({
    kind: 'certifications',
    employeeId,
    mode,
    record,
    initial: {
      certification_type_id: record?.certification_type.id ?? '',
      credential_no: record?.credential_no ?? '',
      issuing_body: record?.issuing_body ?? '',
      issued_on: record?.issued_on ?? '',
      expires_on: record?.expires_on ?? '',
    },
    toPayload: (values) => ({
      ...(record ? {} : { certification_type_id: values.certification_type_id }),
      credential_no: blankToNull(values.credential_no),
      issuing_body: values.issuing_body.trim(),
      issued_on: values.issued_on,
      expires_on: values.expires_on || null,
    }),
    original: record
      ? {
          credential_no: record.credential_no,
          issuing_body: record.issuing_body,
          issued_on: record.issued_on,
          expires_on: record.expires_on,
        }
      : undefined,
    createSchema: certificationRecordSchema,
    updateSchema: certificationRecordUpdateSchema,
    validate: (values) => {
      const type = typeOf(values.certification_type_id);
      return {
        ...(!record && !values.certification_type_id
          ? { certification_type_id: 'Choose a certification.' }
          : {}),
        ...(!values.issued_on ? { issued_on: 'Enter the issue date.' } : {}),
        ...((type?.requires_expiry ?? record?.certification_type.requires_expiry) &&
        !values.expires_on
          ? { expires_on: 'This certification needs an expiry date.' }
          : {}),
        ...(values.expires_on && values.issued_on && values.expires_on <= values.issued_on
          ? { expires_on: 'The expiry date must be after the issue date.' }
          : {}),
      };
    },
    onDone,
  });
  const { values, setField, errors } = state;
  const type = typeOf(values.certification_type_id);
  const requiresExpiry =
    type?.requires_expiry ?? record?.certification_type.requires_expiry ?? true;

  function chooseType(id: string) {
    setField('certification_type_id', id);
    const chosen = typeOf(id);
    if (chosen?.default_issuing_body && !values.issuing_body) {
      setField('issuing_body', chosen.default_issuing_body);
    }
  }

  function chooseIssued(date: string) {
    setField('issued_on', date);
    const suggestion = suggestedExpiry(date, type?.validity_months ?? null);
    if (suggestion && !values.expires_on) setField('expires_on', suggestion);
  }

  const options = (types.data ?? []).filter((option) => !taken.has(option.id));
  const name = record?.certification_type.name ?? 'certification';

  return (
    <RecordDialogShell
      title={record ? `Edit ${name}` : 'Add a certification'}
      submitLabel={
        record ? 'Save changes' : mode === 'self' ? 'Send for review' : 'Save certification'
      }
      state={state}
      {...(record ? { record } : {})}
      notice={
        mode === 'self'
          ? 'A manager or HR checks your certificate before it counts as verified. Attach a scan or photo to speed this up.'
          : undefined
      }
      evidence={{ hasFile: record?.has_evidence ?? false }}
      onClose={onClose}
    >
      {!record && (
        <Field label="Certification" required error={errors.certification_type_id}>
          {(control) => (
            <select
              {...control}
              value={values.certification_type_id}
              onChange={(event) => chooseType(event.target.value)}
            >
              <option value="">
                {types.isPending ? 'Loading certifications…' : 'Choose a certification'}
              </option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <div className={form.row}>
        <Field label="Issuing body" required error={errors.issuing_body}>
          {(control) => (
            <input
              {...control}
              maxLength={150}
              autoComplete="off"
              value={values.issuing_body}
              onChange={(event) => setField('issuing_body', event.target.value)}
            />
          )}
        </Field>
        <Field label="Credential number" error={errors.credential_no}>
          {(control) => (
            <input
              {...control}
              maxLength={100}
              autoComplete="off"
              value={values.credential_no}
              onChange={(event) => setField('credential_no', event.target.value)}
            />
          )}
        </Field>
      </div>
      <div className={form.row}>
        <Field label="Issued on" required error={errors.issued_on}>
          {(control) => (
            <input
              {...control}
              type="date"
              max={manilaToday()}
              value={values.issued_on}
              onChange={(event) => chooseIssued(event.target.value)}
            />
          )}
        </Field>
        <Field
          label="Expires on"
          required={requiresExpiry}
          error={errors.expires_on}
          hint={
            type?.validity_months
              ? `Usually valid for ${type.validity_months} months.`
              : requiresExpiry
                ? undefined
                : 'This certification does not expire.'
          }
        >
          {(control) => (
            <input
              {...control}
              type="date"
              min={values.issued_on || undefined}
              value={values.expires_on}
              onChange={(event) => setField('expires_on', event.target.value)}
            />
          )}
        </Field>
      </div>
    </RecordDialogShell>
  );
}

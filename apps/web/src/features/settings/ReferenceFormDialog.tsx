import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ReferenceResourceDefinition } from '@mcft/shared';
import { buttonClass, secondaryButtonClass } from '../../components/ui/buttonStyles';
import { Dialog } from '../../components/ui/Dialog';
import { ApiError } from '../../lib/apiClient';
import { FormField } from './FormField';
import {
  changedFields,
  detailsToFieldErrors,
  emptyValues,
  recordToValues,
  validate,
  valuesToPayload,
  type FieldErrors,
  type FormValues,
  type ReferenceRecord,
} from './formValues';
import type { ResourceUi } from './resourceUi';
import { useFetchRecord, useSaveReference, type Lookups } from './useReferenceData';
import styles from '../../components/ui/Form.module.css';

interface ReferenceFormDialogProps {
  resource: ReferenceResourceDefinition;
  ui: ResourceUi;
  lookups: Lookups;
  /** The row being edited, or undefined to create a new one. */
  record?: ReferenceRecord;
  onClose: () => void;
  onSaved: (saved: ReferenceRecord, mode: 'created' | 'updated') => void;
}

export function ReferenceFormDialog({
  resource,
  ui,
  lookups,
  record: initialRecord,
  onClose,
  onSaved,
}: ReferenceFormDialogProps) {
  const [record, setRecord] = useState(initialRecord);
  const [values, setValues] = useState<FormValues>(() =>
    initialRecord ? recordToValues(ui.fields, initialRecord) : emptyValues(ui.fields),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const save = useSaveReference(resource.key);
  const fetchRecord = useFetchRecord(resource.key);
  const formRef = useRef<HTMLFormElement>(null);
  const mode = record ? 'update' : 'create';

  // Start typing straight away: focus the first field rather than the dialog's close button.
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }, []);

  function focusFirstInvalid() {
    requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    });
  }
  const title = record ? `Edit ${resource.singular}` : `Add ${resource.singular}`;

  function handleChange(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors(({ [name]: _removed, ...rest }) => rest);
  }

  async function reloadLatest() {
    if (!record) return;
    try {
      const latest = await fetchRecord(record.id);
      setRecord(latest);
      setValues(recordToValues(ui.fields, latest));
      setConflict(false);
      setFormError(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not reload. Try again.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const found = validate(ui.fields, resource.inputSchema, values, mode);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFormError('Check the highlighted fields.');
      focusFirstInvalid();
      return;
    }

    const payload = valuesToPayload(ui.fields, values);
    const body = record ? changedFields(payload, record) : payload;
    if (record && Object.keys(body).length === 0) {
      onClose();
      return;
    }

    try {
      const saved = await save.mutateAsync(record ? { record, payload: body } : { payload: body });
      onSaved(saved, record ? 'updated' : 'created');
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setFormError('Something went wrong. Try again.');
        return;
      }
      if (err.code === 'VALIDATION_FAILED') {
        setErrors(detailsToFieldErrors(err.details));
        focusFirstInvalid();
      }
      setConflict(Boolean(record) && err.code === 'CONFLICT' && /changed/i.test(err.message));
      setFormError(err.message);
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        ref={formRef}
        className={styles.form}
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        {formError && (
          <div className={styles.formError} role="alert">
            <p>{formError}</p>
            {conflict && (
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => void reloadLatest()}
              >
                Load their changes
              </button>
            )}
          </div>
        )}
        {ui.fields.map((field) => (
          <FormField
            key={field.name}
            field={field}
            value={values[field.name] ?? ''}
            error={errors[field.name]}
            lookups={lookups}
            disabled={save.isPending}
            onChange={handleChange}
          />
        ))}
        <div className={styles.dialogActions}>
          <button type="button" className={secondaryButtonClass} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={buttonClass} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : record ? 'Save changes' : `Add ${resource.singular}`}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

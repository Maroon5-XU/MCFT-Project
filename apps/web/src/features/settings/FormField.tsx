import { useId } from 'react';
import type { FieldDef } from './resourceUi';
import type { Lookups } from './useReferenceData';
import styles from '../../components/ui/Form.module.css';

interface FormFieldProps {
  field: FieldDef;
  value: string | boolean;
  error: string | undefined;
  lookups: Lookups;
  disabled: boolean;
  onChange: (name: string, value: string | boolean) => void;
}

/** One labelled input with its hint and error, wired up for screen readers. */
export function FormField({ field, value, error, lookups, disabled, onChange }: FormFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [field.hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  const required = 'required' in field && field.required;

  if (field.kind === 'checkbox') {
    return (
      <div className={styles.checkboxField}>
        <input
          id={id}
          type="checkbox"
          checked={value === true}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(event) => onChange(field.name, event.target.checked)}
        />
        <label htmlFor={id}>{field.label}</label>
        {field.hint && (
          <p id={hintId} className={styles.hint}>
            {field.hint}
          </p>
        )}
      </div>
    );
  }

  const common = {
    id,
    disabled,
    required,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
  } as const;
  const text = typeof value === 'string' ? value : '';

  let control;
  if (field.kind === 'select') {
    const options = [...(lookups[field.name]?.entries() ?? [])]
      .filter(([optionId, option]) => option.isActive || optionId === text)
      .sort(([, a], [, b]) => a.label.localeCompare(b.label));
    control = (
      <select
        {...common}
        value={text}
        onChange={(event) => onChange(field.name, event.target.value)}
      >
        <option value="">
          {field.required ? `Choose a ${field.label.toLowerCase()}` : (field.emptyLabel ?? 'None')}
        </option>
        {options.map(([optionId, option]) => (
          <option key={optionId} value={optionId}>
            {option.isActive ? option.label : `${option.label} (inactive)`}
          </option>
        ))}
      </select>
    );
  } else if (field.kind === 'textarea') {
    control = (
      <textarea
        {...common}
        rows={3}
        maxLength={field.maxLength}
        value={text}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    );
  } else if (field.kind === 'number') {
    control = (
      <input
        {...common}
        type="number"
        inputMode="numeric"
        min={field.min}
        max={field.max}
        step={1}
        value={text}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    );
  } else {
    control = (
      <input
        {...common}
        type="text"
        maxLength={field.maxLength}
        autoComplete="off"
        className={field.upperCase ? styles.upper : undefined}
        value={text}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    );
  }

  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {field.label}
        {!required && <span className={styles.optional}> (optional)</span>}
      </label>
      {control}
      {field.hint && (
        <p id={hintId} className={styles.hint}>
          {field.hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}

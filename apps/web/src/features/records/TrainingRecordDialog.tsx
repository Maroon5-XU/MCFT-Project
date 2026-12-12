import {
  TRAINING_STATUS_LABELS,
  manilaToday,
  trainingRecordSchema,
  trainingRecordUpdateSchema,
  type TrainingRecord,
  type TrainingStatus,
} from '@mcft/shared';
import { Field } from '../../components/ui/Field';
import form from '../../components/ui/Form.module.css';
import { blankToNull } from '../../lib/forms';
import { useReference } from '../../lib/useReference';
import { RecordDialogShell } from './RecordDialogShell';
import type { RecordDialogProps } from './SkillRecordDialog';
import { useRecordForm } from './useRecordForm';

interface TrainingValues {
  training_program_id: string;
  status: TrainingStatus;
  started_on: string;
  completed_on: string;
  conducting_body: string;
  remarks: string;
}

export function TrainingRecordDialog({
  employeeId,
  mode,
  record,
  taken,
  onClose,
  onDone,
}: RecordDialogProps<TrainingRecord>) {
  const programs = useReference('training');
  const today = manilaToday();

  const state = useRecordForm<TrainingValues>({
    kind: 'training',
    employeeId,
    mode,
    record,
    initial: {
      training_program_id: record?.training_program.id ?? '',
      status: record?.status ?? 'completed',
      started_on: record?.started_on ?? '',
      completed_on: record?.completed_on ?? '',
      conducting_body: record?.conducting_body ?? '',
      remarks: record?.remarks ?? '',
    },
    toPayload: (values) => ({
      ...(record ? {} : { training_program_id: values.training_program_id }),
      status: values.status,
      started_on: values.started_on || null,
      completed_on: values.status === 'completed' ? values.completed_on || null : null,
      conducting_body: blankToNull(values.conducting_body),
      remarks: blankToNull(values.remarks),
    }),
    original: record
      ? {
          status: record.status,
          started_on: record.started_on,
          completed_on: record.completed_on,
          conducting_body: record.conducting_body,
          remarks: record.remarks,
        }
      : undefined,
    createSchema: trainingRecordSchema,
    updateSchema: trainingRecordUpdateSchema,
    validate: (values) => ({
      ...(!record && !values.training_program_id
        ? { training_program_id: 'Choose a training program.' }
        : {}),
      ...(values.status === 'completed' && !values.completed_on
        ? { completed_on: 'Enter the completion date.' }
        : {}),
      ...(values.started_on &&
      values.completed_on &&
      values.status === 'completed' &&
      values.completed_on < values.started_on
        ? { completed_on: 'The completion date cannot be before the start date.' }
        : {}),
    }),
    onDone,
  });
  const { values, setField, errors } = state;

  function chooseProgram(id: string) {
    setField('training_program_id', id);
    const program = programs.data?.find((option) => option.id === id);
    if (program?.provider && !values.conducting_body) setField('conducting_body', program.provider);
  }

  const options = (programs.data ?? []).filter((option) => !taken.has(option.id));

  return (
    <RecordDialogShell
      title={record ? `Edit ${record.training_program.title}` : 'Add training'}
      submitLabel={record ? 'Save changes' : mode === 'self' ? 'Send for review' : 'Save training'}
      state={state}
      {...(record ? { record } : {})}
      notice={
        mode === 'self'
          ? 'A manager or HR confirms your training before it counts toward required training.'
          : undefined
      }
      evidence={{ hasFile: record?.has_evidence ?? false }}
      onClose={onClose}
    >
      {!record && (
        <Field label="Training program" required error={errors.training_program_id}>
          {(control) => (
            <select
              {...control}
              value={values.training_program_id}
              onChange={(event) => chooseProgram(event.target.value)}
            >
              <option value="">
                {programs.isPending ? 'Loading programs…' : 'Choose a training program'}
              </option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <fieldset className={form.choiceGroup}>
        <legend>Status</legend>
        {(['completed', 'in_progress'] as const).map((status) => (
          <label key={status} className={form.choice}>
            <input
              type="radio"
              name="training-status"
              value={status}
              checked={values.status === status}
              onChange={() => setField('status', status)}
            />
            {TRAINING_STATUS_LABELS[status]}
          </label>
        ))}
      </fieldset>
      <div className={form.row}>
        <Field label="Started on" error={errors.started_on}>
          {(control) => (
            <input
              {...control}
              type="date"
              max={today}
              value={values.started_on}
              onChange={(event) => setField('started_on', event.target.value)}
            />
          )}
        </Field>
        {values.status === 'completed' && (
          <Field label="Completed on" required error={errors.completed_on}>
            {(control) => (
              <input
                {...control}
                type="date"
                min={values.started_on || undefined}
                max={today}
                value={values.completed_on}
                onChange={(event) => setField('completed_on', event.target.value)}
              />
            )}
          </Field>
        )}
      </div>
      <Field label="Conducted by" error={errors.conducting_body}>
        {(control) => (
          <input
            {...control}
            maxLength={150}
            autoComplete="off"
            value={values.conducting_body}
            onChange={(event) => setField('conducting_body', event.target.value)}
          />
        )}
      </Field>
      <Field label="Remarks" error={errors.remarks}>
        {(control) => (
          <textarea
            {...control}
            rows={2}
            maxLength={1000}
            value={values.remarks}
            onChange={(event) => setField('remarks', event.target.value)}
          />
        )}
      </Field>
    </RecordDialogShell>
  );
}

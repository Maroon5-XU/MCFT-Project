import { skillRecordFieldsSchema, skillRecordUpdateSchema, type SkillRecord } from '@mcft/shared';
import { Field } from '../../components/ui/Field';
import { blankToNull } from '../../lib/forms';
import { useReference } from '../../lib/useReference';
import { RecordDialogShell } from './RecordDialogShell';
import { useRecordForm } from './useRecordForm';

interface SkillValues {
  skill_id: string;
  competency_level_id: string;
  notes: string;
}

export interface RecordDialogProps<R> {
  employeeId: string;
  mode: 'self' | 'reviewer';
  /** The record being edited, or undefined to add one. */
  record?: R;
  /** Catalogue items that already have a current record, hidden when adding. */
  taken: Set<string>;
  onClose: () => void;
  onDone: (message: string, warning?: string) => void;
}

function toPayload(values: SkillValues) {
  return {
    skill_id: values.skill_id,
    competency_level_id: values.competency_level_id,
    notes: blankToNull(values.notes),
  };
}

export function SkillRecordDialog({
  employeeId,
  mode,
  record,
  taken,
  onClose,
  onDone,
}: RecordDialogProps<SkillRecord>) {
  const skills = useReference('skills');
  const categories = useReference('skill-categories');
  const levels = useReference('competency-levels');

  const initial: SkillValues = {
    skill_id: record?.skill.id ?? '',
    competency_level_id: record?.competency_level.id ?? '',
    notes: record?.notes ?? '',
  };
  const state = useRecordForm({
    kind: 'skills',
    employeeId,
    mode,
    record,
    initial,
    toPayload: (values) => {
      const payload: Record<string, unknown> = toPayload(values);
      // The skill never changes on an existing record.
      if (record) delete payload.skill_id;
      return payload;
    },
    original: record
      ? { competency_level_id: record.competency_level.id, notes: record.notes }
      : undefined,
    createSchema: skillRecordFieldsSchema,
    updateSchema: skillRecordUpdateSchema,
    validate: (values) => ({
      ...(!record && !values.skill_id ? { skill_id: 'Choose a skill.' } : {}),
      ...(!values.competency_level_id ? { competency_level_id: 'Choose a level.' } : {}),
    }),
    onDone,
  });
  const { values, setField, errors } = state;

  const groups = (categories.data ?? [])
    .map((category) => ({
      category,
      skills: (skills.data ?? []).filter(
        (skill) => skill.category_id === category.id && !taken.has(skill.id),
      ),
    }))
    .filter((group) => group.skills.length > 0);

  const notice =
    mode === 'self'
      ? record?.verification_status === 'verified'
        ? 'Your change goes to a manager or HR for review. Your verified level stays on record until it is approved.'
        : 'A manager or HR reviews your submission before it counts as verified.'
      : record
        ? undefined
        : 'Skills you record for someone else are saved as verified.';

  return (
    <RecordDialogShell
      title={
        record ? `Edit ${record.skill.name}` : mode === 'self' ? 'Add a skill' : 'Record a skill'
      }
      submitLabel={record ? 'Save changes' : mode === 'self' ? 'Send for review' : 'Save skill'}
      state={state}
      {...(record ? { record } : {})}
      notice={notice}
      onClose={onClose}
    >
      {!record && (
        <Field label="Skill" required error={errors.skill_id}>
          {(control) => (
            <select
              {...control}
              value={values.skill_id}
              onChange={(event) => setField('skill_id', event.target.value)}
            >
              <option value="">{skills.isPending ? 'Loading skills…' : 'Choose a skill'}</option>
              {groups.map((group) => (
                <optgroup key={group.category.id} label={group.category.name}>
                  {group.skills.map((skill) => (
                    <option key={skill.id} value={skill.id}>
                      {skill.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field
        label="Competency level"
        required
        error={errors.competency_level_id}
        hint={
          levels.data?.find((level) => level.id === values.competency_level_id)?.description ??
          undefined
        }
      >
        {(control) => (
          <select
            {...control}
            value={values.competency_level_id}
            onChange={(event) => setField('competency_level_id', event.target.value)}
          >
            <option value="">Choose a level</option>
            {[...(levels.data ?? [])]
              .sort((a, b) => a.rank - b.rank)
              .map((level) => (
                <option key={level.id} value={level.id}>
                  {level.rank} · {level.name}
                </option>
              ))}
          </select>
        )}
      </Field>
      <Field
        label="Notes"
        error={errors.notes}
        hint="What shows this level: jobs done, assessments passed, who observed."
      >
        {(control) => (
          <textarea
            {...control}
            rows={3}
            maxLength={1000}
            value={values.notes}
            onChange={(event) => setField('notes', event.target.value)}
          />
        )}
      </Field>
    </RecordDialogShell>
  );
}

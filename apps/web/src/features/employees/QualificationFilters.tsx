import { SlidersHorizontal, X } from 'lucide-react';
import { useId, useState } from 'react';
import { secondaryButtonClass } from '../../components/ui/buttonStyles';
import page from '../../components/ui/Page.module.css';
import { cx } from '../../lib/cx';
import { useReference } from '../../lib/useReference';
import {
  CERT_STATUS_OPTIONS,
  QUALIFICATION_PARAMS,
  countQualifications,
  type QualificationValues,
} from './qualifications';
import styles from './QualificationFilters.module.css';

interface QualificationFiltersProps {
  values: QualificationValues;
  onChange: (changes: Partial<QualificationValues>) => void;
}

/**
 * The "who can do this job" finder: verified skill at a minimum level, a certificate in a given
 * state, completed training, or required training still missing. Collapsed until used, and
 * opened on load when the URL already carries one of its filters.
 */
export function QualificationFilters({ values, onChange }: QualificationFiltersProps) {
  const active = countQualifications(values);
  const [open, setOpen] = useState(active > 0);
  const panelId = useId();

  const categories = useReference('skill-categories');
  const skills = useReference('skills');
  const levels = useReference('competency-levels');
  const certificationTypes = useReference('certification-types');
  const programs = useReference('training');

  const groups = (categories.data ?? [])
    .map((category) => ({
      category,
      skills: (skills.data ?? []).filter((skill) => skill.category_id === category.id),
    }))
    .filter((group) => group.skills.length > 0);
  const sortedLevels = [...(levels.data ?? [])].sort((a, b) => a.rank - b.rank);

  const clearAll = () => onChange(Object.fromEntries(QUALIFICATION_PARAMS.map((key) => [key, ''])));

  return (
    <div className={styles.finder}>
      <div className={styles.bar}>
        <button
          type="button"
          className={secondaryButtonClass}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          <SlidersHorizontal aria-hidden="true" focusable="false" />
          Find by qualification
          {active > 0 && (
            <>
              {' '}
              <span className={page.tabCount}>{active}</span>{' '}
              <span className="visually-hidden">active</span>
            </>
          )}
        </button>
        {active > 0 && (
          <button type="button" className={styles.clear} onClick={clearAll}>
            <X aria-hidden="true" focusable="false" />
            Clear qualifications
          </button>
        )}
      </div>

      {open && (
        <fieldset id={panelId} className={cx(page.filters, styles.panel)}>
          <legend className="visually-hidden">Qualifications</legend>
          <label className={page.filter}>
            Skill
            <select
              value={values.skill_id}
              onChange={(event) =>
                onChange({
                  skill_id: event.target.value,
                  ...(event.target.value ? {} : { min_level: '' }),
                })
              }
            >
              <option value="">{skills.isPending ? 'Loading skills…' : 'Any skill'}</option>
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
          </label>
          <label className={page.filter}>
            Minimum level
            <select
              value={values.min_level}
              disabled={!values.skill_id}
              onChange={(event) => onChange({ min_level: event.target.value })}
            >
              <option value="">Any level</option>
              {sortedLevels.map((level) => (
                <option key={level.id} value={String(level.rank)}>
                  {level.rank} · {level.name} or higher
                </option>
              ))}
            </select>
          </label>
          <label className={page.filter}>
            Certification
            <select
              value={values.certification_type_id}
              onChange={(event) => onChange({ certification_type_id: event.target.value })}
            >
              <option value="">
                {certificationTypes.isPending ? 'Loading certifications…' : 'Any certification'}
              </option>
              {certificationTypes.data?.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </label>
          <label className={page.filter}>
            Certificate status
            <select
              value={values.cert_status === 'valid' ? '' : values.cert_status}
              onChange={(event) => onChange({ cert_status: event.target.value })}
            >
              <option value="">{values.certification_type_id ? 'Valid' : 'Any status'}</option>
              {CERT_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className={page.filter}>
            Completed training
            <select
              value={values.training_program_id}
              onChange={(event) => onChange({ training_program_id: event.target.value })}
            >
              <option value="">{programs.isPending ? 'Loading programs…' : 'Any training'}</option>
              {programs.data?.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.title}
                </option>
              ))}
            </select>
          </label>
          <label className={page.filter}>
            Missing required training
            <select
              value={values.missing_training_id}
              onChange={(event) => onChange({ missing_training_id: event.target.value })}
            >
              <option value="">Not filtered</option>
              {programs.data?.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.title}
                </option>
              ))}
            </select>
          </label>
          <p className={styles.note}>
            Only verified records count. A valid certificate is current, expiring soon, or has no
            expiry date.
          </p>
        </fieldset>
      )}
    </div>
  );
}

import { CircleCheck, CircleX, Pencil, Power } from 'lucide-react';
import { fullName, type CompletenessChecks, type EmployeeProfile } from '@mcft/shared';
import { Badge } from '../../components/ui/Badge';
import { secondaryButtonClass } from '../../components/ui/buttonStyles';
import { formatDate, formatPercent, initials } from '../../lib/format';
import styles from './Profile.module.css';

const CHECK_LABELS: Record<keyof CompletenessChecks, string> = {
  has_location: 'Work location set',
  has_verified_skill: 'At least one verified skill',
  required_training_complete: 'Required training completed',
  no_expired_certifications: 'No expired certifications',
};

interface ProfileHeaderProps {
  profile: EmployeeProfile;
  onEdit?: (() => void) | undefined;
  onToggleActive?: (() => void) | undefined;
}

export function ProfileHeader({ profile, onEdit, onToggleActive }: ProfileHeaderProps) {
  const name = fullName(profile);
  const active = profile.employment_status === 'active';

  return (
    <section className={styles.header} aria-labelledby="profile-name">
      <div className={styles.identity}>
        <span className={styles.avatar} aria-hidden="true">
          {initials(name)}
        </span>
        <div className={styles.identityText}>
          <div className={styles.nameRow}>
            <h2 id="profile-name" className={styles.name}>
              {name}
            </h2>
            <Badge tone={active ? 'green' : 'grey'}>{active ? 'Active' : 'Inactive'}</Badge>
          </div>
          <p className={styles.role}>
            {profile.position.title} · {profile.department.name}
          </p>
          <dl className={styles.facts}>
            <div>
              <dt>Employee no.</dt>
              <dd>{profile.employee_no}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{profile.email ?? 'Not set'}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{profile.location?.name ?? 'Not set'}</dd>
            </div>
            <div>
              <dt>Supervisor</dt>
              <dd>{profile.supervisor?.name ?? 'None'}</dd>
            </div>
            <div>
              <dt>Hired</dt>
              <dd>{formatDate(profile.hired_on)}</dd>
            </div>
            {!active && (
              <div>
                <dt>Deactivated</dt>
                <dd>{formatDate(profile.deactivated_at)}</dd>
              </div>
            )}
          </dl>
          {(onEdit ?? onToggleActive) && (
            <div className={styles.headerActions}>
              {onEdit && (
                <button type="button" className={secondaryButtonClass} onClick={onEdit}>
                  <Pencil aria-hidden="true" focusable="false" />
                  Edit details
                </button>
              )}
              {onToggleActive && (
                <button type="button" className={secondaryButtonClass} onClick={onToggleActive}>
                  <Power aria-hidden="true" focusable="false" />
                  {active ? 'Deactivate' : 'Reactivate'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={styles.completeness}>
        <h3 className={styles.completenessTitle}>Profile completeness</h3>
        {profile.completeness ? (
          <>
            <p className={styles.score}>{formatPercent(profile.completeness.score)}</p>
            <div
              className={styles.progress}
              role="progressbar"
              aria-label="Profile completeness"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(profile.completeness.score * 100)}
            >
              <div
                className={styles.progressFill}
                style={{ width: `${profile.completeness.score * 100}%` }}
              />
            </div>
            <ul className={styles.checks}>
              {(Object.keys(CHECK_LABELS) as (keyof CompletenessChecks)[]).map((check) => {
                const passed = profile.completeness?.checks[check] ?? false;
                const Icon = passed ? CircleCheck : CircleX;
                return (
                  <li key={check} className={passed ? styles.passed : styles.failed}>
                    <Icon aria-hidden="true" focusable="false" />
                    {CHECK_LABELS[check]}
                    <span className="visually-hidden">{passed ? ': done' : ': missing'}</span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className={styles.muted}>Inactive employees are not scored.</p>
        )}
      </div>
    </section>
  );
}

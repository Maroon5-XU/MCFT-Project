import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { REFERENCE_RESOURCES } from '@mcft/shared';
import { hasRole, useMe } from '../../auth/authContext';
import { RESOURCE_UI } from './resourceUi';
import styles from './Settings.module.css';

/** /settings — the reference lists this user may manage. */
export function SettingsIndexPage() {
  const me = useMe();
  const resources = REFERENCE_RESOURCES.filter((resource) => hasRole(me, resource.writeRoles));

  return (
    <section className={styles.card} aria-labelledby="settings-heading">
      <h2 id="settings-heading" className={styles.heading}>
        Reference lists
      </h2>
      <p className={styles.description}>
        The lists people choose from when recording skills, certifications and training. Deactivate
        an entry to hide it from new records without changing existing ones.
      </p>
      <ul className={styles.resourceGrid}>
        {resources.map((resource) => (
          <li key={resource.key}>
            <Link to={`/settings/${resource.key}`} className={styles.resourceLink}>
              <span className={styles.resourceName}>{resource.label}</span>
              <span className={styles.resourceDescription}>
                {RESOURCE_UI[resource.key].description}
              </span>
              <ChevronRight aria-hidden="true" focusable="false" className={styles.chevron} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

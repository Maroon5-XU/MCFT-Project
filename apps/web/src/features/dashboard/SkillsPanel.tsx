import { Brain } from 'lucide-react';
import type { DashboardReport } from '@mcft/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { MeterList } from '../../components/ui/MeterList';
import { Panel } from '../../components/ui/Panel';
import styles from './Dashboard.module.css';
import { people } from './format';

/** Which skills the most and fewest people hold, verified, among the employees in view. */
export function SkillsPanel({ report }: { report: DashboardReport }) {
  const { most_covered: most, least_covered: least, verified_records: verified } = report.skills;
  const active = report.employees.active;

  return (
    <Panel
      title="Workforce Skills Overview"
      action={{ to: '/skills-matrix', label: 'View all', srContext: 'skills' }}
    >
      {verified === 0 ? (
        <EmptyState
          icon={Brain}
          title="No verified skills yet"
          description="Coverage by skill appears once skills are recorded and verified."
        />
      ) : (
        <>
          <p className={styles.panelNote}>Most held skills, out of {people(active)} in view</p>
          <MeterList
            label="Most held skills"
            max={active}
            rows={most.map((skill) => ({
              key: skill.skill_id,
              label: skill.name,
              value: skill.employees,
              figure: people(skill.employees),
            }))}
          />
          {least.length > 0 && (
            <div className={styles.gaps}>
              <h3 className={styles.gapsTitle}>Least covered</h3>
              <ul className={styles.gapList}>
                {least.map((skill) => (
                  <li key={skill.skill_id}>
                    {skill.name}
                    <span className={styles.gapCount}>{people(skill.employees)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

import {
  Archive,
  Award,
  Brain,
  GraduationCap,
  Pencil,
  Plus,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  TRAINING_STATUS_LABELS,
  type CertificationRecord,
  type EmployeeProfile,
  type RecordKind,
  type SkillRecord,
  type TrainingRecord,
} from '@mcft/shared';
import { secondaryButtonClass } from '../../components/ui/buttonStyles';
import { EmptyState } from '../../components/ui/EmptyState';
import page from '../../components/ui/Page.module.css';
import table from '../../components/ui/Table.module.css';
import { cx } from '../../lib/cx';
import { formatDate, relativeDays } from '../../lib/format';
import styles from '../employees/Profile.module.css';
import { ValidityBadge, VerificationBadge } from './badges';
import { EvidenceControls } from './EvidenceControls';
import { recordActions, type RecordActions } from './recordRules';

export type RecordIntent =
  | { type: 'add'; kind: RecordKind }
  | { type: 'edit'; kind: 'skills'; record: SkillRecord }
  | { type: 'edit'; kind: 'certifications'; record: CertificationRecord }
  | { type: 'edit'; kind: 'training'; record: TrainingRecord }
  | { type: 'withdraw' | 'archive'; kind: RecordKind; recordId: string; name: string };

interface SectionProps {
  profile: EmployeeProfile;
  onIntent: (intent: RecordIntent) => void;
  onMessage: (message: string, isError?: boolean) => void;
}

interface SectionFrameProps {
  title: string;
  count: number;
  icon: LucideIcon;
  addLabel: string;
  canAdd: boolean;
  emptyTitle: string;
  emptyDescription: string;
  onAdd: () => void;
  children: ReactNode;
}

function SectionFrame({
  title,
  count,
  icon,
  addLabel,
  canAdd,
  emptyTitle,
  emptyDescription,
  onAdd,
  children,
}: SectionFrameProps) {
  const headingId = `section-${title.toLowerCase().replace(/\W+/g, '-')}`;
  const addButton = canAdd ? (
    <button type="button" className={secondaryButtonClass} onClick={onAdd}>
      <Plus aria-hidden="true" focusable="false" />
      {addLabel}
    </button>
  ) : null;
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.sectionHeader}>
        <h3 id={headingId} className={styles.sectionTitle}>
          {title} <span className={styles.muted}>({count})</span>
        </h3>
        {addButton}
      </div>
      {count === 0 ? (
        <EmptyState icon={icon} title={emptyTitle} description={emptyDescription} />
      ) : (
        <div
          className={table.tableWrap}
          role="region"
          aria-label={`${title} table`}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
        >
          {children}
        </div>
      )}
    </section>
  );
}

function RowActions({
  actions,
  label,
  onEdit,
  onWithdraw,
  onArchive,
}: {
  actions: RecordActions;
  label: string;
  onEdit: () => void;
  onWithdraw: () => void;
  onArchive: () => void;
}) {
  if (!actions.edit && !actions.withdraw && !actions.archive) return null;
  return (
    <div className={table.rowActions}>
      {actions.edit && (
        <button type="button" className={table.rowAction} onClick={onEdit}>
          <Pencil aria-hidden="true" focusable="false" />
          Edit <span className="visually-hidden">{label}</span>
        </button>
      )}
      {actions.withdraw && (
        <button type="button" className={table.rowAction} onClick={onWithdraw}>
          <Undo2 aria-hidden="true" focusable="false" />
          Withdraw <span className="visually-hidden">{label}</span>
        </button>
      )}
      {actions.archive && (
        <button
          type="button"
          className={cx(table.rowAction, table.rowActionDanger)}
          onClick={onArchive}
        >
          <Archive aria-hidden="true" focusable="false" />
          Archive <span className="visually-hidden">{label}</span>
        </button>
      )}
    </div>
  );
}

/** The review state, with the reviewer's remarks when they asked for changes or rejected. */
function ReviewCell({ record }: { record: SkillRecord | CertificationRecord | TrainingRecord }) {
  const showRemarks =
    record.review_remarks &&
    (record.verification_status === 'changes_requested' ||
      record.verification_status === 'rejected');
  return (
    <td>
      <VerificationBadge status={record.verification_status} />
      {showRemarks && <span className={styles.remarks}>“{record.review_remarks}”</span>}
      <span className={page.cellSub}>
        {record.verification_status === 'verified' && record.reviewed_by
          ? `by ${record.reviewed_by.name}, ${formatDate(record.reviewed_at)}`
          : record.submitted_by
            ? `sent by ${record.submitted_by.name}, ${formatDate(record.submitted_at)}`
            : null}
      </span>
    </td>
  );
}

const inactiveRow = (status: string) =>
  ['superseded', 'archived', 'rejected'].includes(status) ? table.inactiveRow : undefined;

export function SkillsSection({ profile, onIntent }: SectionProps) {
  const records = profile.skills;
  const self = profile.permissions.record_write === 'self';
  return (
    <SectionFrame
      title="Skills"
      count={records.length}
      icon={Brain}
      addLabel={self ? 'Add a skill' : 'Record a skill'}
      canAdd={profile.permissions.record_write !== null}
      emptyTitle="No skills recorded yet"
      emptyDescription={
        self
          ? 'Add the skills you use on the job. A manager or HR verifies each one.'
          : 'Skills appear here once they are recorded and verified.'
      }
      onAdd={() => onIntent({ type: 'add', kind: 'skills' })}
    >
      <table className={cx(table.table, table.wide)}>
        <thead>
          <tr>
            <th scope="col">Skill</th>
            <th scope="col">Level</th>
            <th scope="col">Review</th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const actions = recordActions('skills', record, records, profile.permissions);
            const label = record.skill.name;
            return (
              <tr key={record.id} className={inactiveRow(record.verification_status)}>
                <th scope="row">
                  {label}
                  <span className={page.cellSub}>{record.skill.category}</span>
                </th>
                <td>
                  {record.competency_level.rank} · {record.competency_level.name}
                </td>
                <ReviewCell record={record} />
                <td>
                  <RowActions
                    actions={actions}
                    label={label}
                    onEdit={() => onIntent({ type: 'edit', kind: 'skills', record })}
                    onWithdraw={() =>
                      onIntent({
                        type: 'withdraw',
                        kind: 'skills',
                        recordId: record.id,
                        name: label,
                      })
                    }
                    onArchive={() =>
                      onIntent({
                        type: 'archive',
                        kind: 'skills',
                        recordId: record.id,
                        name: label,
                      })
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </SectionFrame>
  );
}

export function CertificationsSection({ profile, onIntent, onMessage }: SectionProps) {
  const records = profile.certifications;
  return (
    <SectionFrame
      title="Certifications"
      count={records.length}
      icon={Award}
      addLabel="Add a certification"
      canAdd={profile.permissions.record_write !== null}
      emptyTitle="No certifications recorded yet"
      emptyDescription="Licences and certificates appear here with their expiry status."
      onAdd={() => onIntent({ type: 'add', kind: 'certifications' })}
    >
      <table className={cx(table.table, table.wide)}>
        <thead>
          <tr>
            <th scope="col">Certification</th>
            <th scope="col">Issued</th>
            <th scope="col">Expires</th>
            <th scope="col">Validity</th>
            <th scope="col">Review</th>
            <th scope="col">Evidence</th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const actions = recordActions('certifications', record, records, profile.permissions);
            const label = record.certification_type.name;
            return (
              <tr key={record.id} className={inactiveRow(record.verification_status)}>
                <th scope="row">
                  {label}
                  <span className={page.cellSub}>
                    {record.issuing_body}
                    {record.credential_no ? ` · ${record.credential_no}` : ''}
                  </span>
                </th>
                <td>{formatDate(record.issued_on)}</td>
                <td>
                  {record.expires_on ? formatDate(record.expires_on) : 'No expiry'}
                  {record.days_until_expiry !== null && (
                    <span className={page.cellSub}>{relativeDays(record.days_until_expiry)}</span>
                  )}
                </td>
                <td>
                  <ValidityBadge status={record.validity_status} />
                </td>
                <ReviewCell record={record} />
                <td>
                  <EvidenceControls
                    kind="certifications"
                    employeeId={profile.id}
                    recordId={record.id}
                    label={label}
                    hasEvidence={record.has_evidence}
                    canAttach={actions.attachEvidence}
                    onMessage={onMessage}
                  />
                </td>
                <td>
                  <RowActions
                    actions={actions}
                    label={label}
                    onEdit={() => onIntent({ type: 'edit', kind: 'certifications', record })}
                    onWithdraw={() =>
                      onIntent({
                        type: 'withdraw',
                        kind: 'certifications',
                        recordId: record.id,
                        name: label,
                      })
                    }
                    onArchive={() =>
                      onIntent({
                        type: 'archive',
                        kind: 'certifications',
                        recordId: record.id,
                        name: label,
                      })
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </SectionFrame>
  );
}

export function TrainingSection({ profile, onIntent, onMessage }: SectionProps) {
  const records = profile.training;
  return (
    <SectionFrame
      title="Training"
      count={records.length}
      icon={GraduationCap}
      addLabel="Add training"
      canAdd={profile.permissions.record_write !== null}
      emptyTitle="No training recorded yet"
      emptyDescription="Completed and in-progress training appears here."
      onAdd={() => onIntent({ type: 'add', kind: 'training' })}
    >
      <table className={cx(table.table, table.wide)}>
        <thead>
          <tr>
            <th scope="col">Program</th>
            <th scope="col">Status</th>
            <th scope="col">Dates</th>
            <th scope="col">Review</th>
            <th scope="col">Evidence</th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const actions = recordActions('training', record, records, profile.permissions);
            const label = record.training_program.title;
            return (
              <tr key={record.id} className={inactiveRow(record.verification_status)}>
                <th scope="row">
                  {label}
                  {record.conducting_body && (
                    <span className={page.cellSub}>{record.conducting_body}</span>
                  )}
                </th>
                <td>{TRAINING_STATUS_LABELS[record.status]}</td>
                <td>
                  {record.status === 'completed'
                    ? `Completed ${formatDate(record.completed_on)}`
                    : record.started_on
                      ? `Started ${formatDate(record.started_on)}`
                      : '—'}
                </td>
                <ReviewCell record={record} />
                <td>
                  <EvidenceControls
                    kind="training"
                    employeeId={profile.id}
                    recordId={record.id}
                    label={label}
                    hasEvidence={record.has_evidence}
                    canAttach={actions.attachEvidence}
                    onMessage={onMessage}
                  />
                </td>
                <td>
                  <RowActions
                    actions={actions}
                    label={label}
                    onEdit={() => onIntent({ type: 'edit', kind: 'training', record })}
                    onWithdraw={() =>
                      onIntent({
                        type: 'withdraw',
                        kind: 'training',
                        recordId: record.id,
                        name: label,
                      })
                    }
                    onArchive={() =>
                      onIntent({
                        type: 'archive',
                        kind: 'training',
                        recordId: record.id,
                        name: label,
                      })
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </SectionFrame>
  );
}

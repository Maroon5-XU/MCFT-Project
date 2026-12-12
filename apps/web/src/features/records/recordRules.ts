import {
  OPEN_STATUSES,
  type ProfilePermissions,
  type RecordByKind,
  type RecordKind,
  type VerificationStatus,
} from '@mcft/shared';

/*
 * Which actions to offer on a record. These mirror the API's rules so people are not shown
 * buttons that would only fail; the API still decides on every request.
 */

export function isOpen(status: VerificationStatus): boolean {
  return (OPEN_STATUSES as readonly VerificationStatus[]).includes(status);
}

type AnyRecord = RecordByKind[RecordKind];

function identityOf(kind: RecordKind, record: AnyRecord): string {
  switch (kind) {
    case 'skills':
      return (record as RecordByKind['skills']).skill.id;
    case 'certifications':
      return (record as RecordByKind['certifications']).certification_type.id;
    default:
      return (record as RecordByKind['training']).training_program.id;
  }
}

/** True when a submission already proposes a change to this verified record. */
export function hasOpenChange(kind: RecordKind, record: AnyRecord, all: readonly AnyRecord[]) {
  return all.some(
    (other) =>
      other.id !== record.id &&
      isOpen(other.verification_status) &&
      (other.supersedes_id === record.id ||
        (kind !== 'training' && identityOf(kind, other) === identityOf(kind, record))),
  );
}

export interface RecordActions {
  edit: boolean;
  withdraw: boolean;
  archive: boolean;
  attachEvidence: boolean;
}

export function recordActions(
  kind: RecordKind,
  record: AnyRecord,
  all: readonly AnyRecord[],
  permissions: ProfilePermissions,
): RecordActions {
  const mode = permissions.record_write;
  const open = isOpen(record.verification_status);
  const verified = record.verification_status === 'verified';
  const changePending = verified && hasOpenChange(kind, record, all);
  return {
    edit:
      (mode === 'self' && (open || (verified && !changePending))) ||
      (mode === 'reviewer' && verified),
    withdraw: mode === 'self' && open,
    archive: permissions.archive_records && verified,
    attachEvidence:
      kind !== 'skills' &&
      ((mode === 'self' && open) || (mode === 'reviewer' && (open || verified))),
  };
}

/** Ids of catalogue items that already have a current record, to keep them out of "Add". */
export function takenIdentities(kind: RecordKind, all: readonly AnyRecord[]): Set<string> {
  if (kind === 'training') {
    return new Set(
      all.filter((record) => isOpen(record.verification_status)).map((r) => identityOf(kind, r)),
    );
  }
  return new Set(all.map((record) => identityOf(kind, record)));
}

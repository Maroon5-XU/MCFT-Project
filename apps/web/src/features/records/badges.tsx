import {
  VALIDITY_LABELS,
  VERIFICATION_LABELS,
  type ValidityStatus,
  type VerificationStatus,
} from '@mcft/shared';
import { Badge, type BadgeTone } from '../../components/ui/Badge';

const VERIFICATION_TONES: Record<VerificationStatus, BadgeTone> = {
  verified: 'green',
  pending: 'blue',
  changes_requested: 'amber',
  rejected: 'red',
  superseded: 'grey',
  archived: 'grey',
};

const VALIDITY_TONES: Record<ValidityStatus, BadgeTone> = {
  active: 'green',
  expiring: 'amber',
  expired: 'red',
  no_expiry: 'grey',
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  return <Badge tone={VERIFICATION_TONES[status]}>{VERIFICATION_LABELS[status]}</Badge>;
}

export function ValidityBadge({ status }: { status: ValidityStatus }) {
  return <Badge tone={VALIDITY_TONES[status]}>{VALIDITY_LABELS[status]}</Badge>;
}

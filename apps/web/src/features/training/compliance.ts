import { COMPLIANCE_LABELS, COMPLIANCE_STATUSES, type ComplianceCounts } from '@mcft/shared';
import type { ProgramCompliance } from '@mcft/shared';
import type { BadgeTone } from '../../components/ui/Badge';
import type { Segment } from '../../components/ui/SegmentedBar';

/** Bar order and fills: the same status set as certification monitoring, checked for CVD. */
const FILLS = {
  completed: { color: 'var(--green)', ink: 'light' },
  in_progress: { color: 'var(--chart-blue)', ink: 'light' },
  pending_verification: { color: 'var(--amber)', ink: 'dark' },
  missing: { color: 'var(--red)', ink: 'light' },
} as const satisfies Record<keyof ComplianceCounts, Pick<Segment, 'color' | 'ink'>>;

export const COMPLIANCE_TONES: Record<keyof ComplianceCounts, BadgeTone> = {
  completed: 'green',
  in_progress: 'blue',
  pending_verification: 'amber',
  missing: 'red',
};

export function complianceSegments(counts: ComplianceCounts): Segment[] {
  return COMPLIANCE_STATUSES.map((status) => ({
    key: status,
    label: COMPLIANCE_LABELS[status],
    value: counts[status],
    ...FILLS[status],
  }));
}

/** "Everyone", "Technical", "Service Technician in any department", "Technical · Team Leader". */
export function describeRequirements(requirements: ProgramCompliance['requirements']): string {
  if (requirements.length === 0) return 'Optional';
  return requirements
    .map(({ department, position }) => {
      if (department && position) return `${department} · ${position}`;
      if (department) return department;
      if (position) return `${position} in any department`;
      return 'Everyone';
    })
    .join('; ');
}

/** Status tabs on a program's page, in the order the API sorts rows. */
export const STATUS_TABS = [
  'all',
  'missing',
  'in_progress',
  'pending_verification',
  'completed',
] as const;

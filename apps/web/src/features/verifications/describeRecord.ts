import { TRAINING_STATUS_LABELS, type QueueItem, type RecordKind } from '@mcft/shared';
import { formatDate } from '../../lib/format';

export interface DescribedField {
  label: string;
  value: string;
  /** The verified value this submission would replace, when it differs. */
  previous?: string;
}

export interface DescribedRecord {
  /** What the record is about: the skill, certification or training program. */
  title: string;
  fields: DescribedField[];
}

type Row = readonly [label: string, value: string | null | undefined];

const text = (value: string | null | undefined) => value?.trim() || '—';

function rows(item: QueueItem): { title: string; now: Row[]; before: Row[] | null } {
  switch (item.kind) {
    case 'skills': {
      const describe = (r: typeof item.record): Row[] => [
        ['Level', `${r.competency_level.rank} · ${r.competency_level.name}`],
        ['Notes', r.notes],
      ];
      return {
        title: item.record.skill.name,
        now: [['Category', item.record.skill.category], ...describe(item.record)],
        before: item.current
          ? [['Category', item.current.skill.category], ...describe(item.current)]
          : null,
      };
    }
    case 'certifications': {
      const describe = (r: typeof item.record): Row[] => [
        ['Credential no.', r.credential_no],
        ['Issued by', r.issuing_body],
        ['Issued', formatDate(r.issued_on)],
        ['Expires', r.expires_on ? formatDate(r.expires_on) : 'Does not expire'],
        ['Evidence', r.has_evidence ? 'Attached' : 'None'],
      ];
      return {
        title: item.record.certification_type.name,
        now: describe(item.record),
        before: item.current ? describe(item.current) : null,
      };
    }
    default: {
      const describe = (r: typeof item.record): Row[] => [
        ['Status', TRAINING_STATUS_LABELS[r.status]],
        ['Started', r.started_on ? formatDate(r.started_on) : null],
        ['Completed', r.completed_on ? formatDate(r.completed_on) : null],
        ['Conducted by', r.conducting_body],
        ['Remarks', r.remarks],
        ['Evidence', r.has_evidence ? 'Attached' : 'None'],
      ];
      return {
        title: item.record.training_program.title,
        now: describe(item.record),
        before: item.current ? describe(item.current) : null,
      };
    }
  }
}

/** The submission's fields in reading order, each with the verified value it would replace. */
export function describeRecord(item: QueueItem): DescribedRecord {
  const { title, now, before } = rows(item);
  return {
    title,
    fields: now.map(([label, value], index) => {
      const previous = before?.[index]?.[1];
      const field: DescribedField = { label, value: text(value) };
      if (before && text(previous) !== field.value) field.previous = text(previous);
      return field;
    }),
  };
}

/** "New" for a first submission, "Update" for a change to a verified record. */
export function submissionType(item: QueueItem): 'New' | 'Update' {
  return item.current ? 'Update' : 'New';
}

export const KIND_TITLES: Record<RecordKind, string> = {
  skills: 'Skill',
  certifications: 'Certification',
  training: 'Training',
};

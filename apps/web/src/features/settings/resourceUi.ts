import type { ReferenceResourceKey } from '@mcft/shared';

interface BaseField {
  name: string;
  label: string;
  hint?: string;
  /** Shown as a table column. */
  inTable?: boolean;
}

export interface TextFieldDef extends BaseField {
  kind: 'text' | 'textarea';
  required: boolean;
  maxLength: number;
  /** Converts input to upper case, e.g. department codes. */
  upperCase?: boolean;
}

export interface NumberFieldDef extends BaseField {
  kind: 'number';
  required: boolean;
  min: number;
  max: number;
  defaultValue?: number;
}

export interface CheckboxFieldDef extends BaseField {
  kind: 'checkbox';
  defaultValue: boolean;
}

export interface SelectFieldDef extends BaseField {
  kind: 'select';
  required: boolean;
  source: ReferenceResourceKey;
  /** Label shown for "no value" on optional selects, e.g. "All departments". */
  emptyLabel?: string;
}

export type FieldDef = TextFieldDef | NumberFieldDef | CheckboxFieldDef | SelectFieldDef;

export interface ResourceUi {
  description: string;
  fields: readonly FieldDef[];
  /** Field that names a row in messages ("Edit Technical Services"). */
  labelField: string;
}

/** The column each list uses to label its rows when another screen points at them. */
export const OPTION_LABEL_FIELD: Record<ReferenceResourceKey, string> = {
  departments: 'name',
  positions: 'title',
  locations: 'name',
  'skill-categories': 'name',
  skills: 'name',
  'competency-levels': 'name',
  'certification-types': 'name',
  'training-types': 'name',
  training: 'title',
  'training-requirements': 'id',
};

const NAME_100: TextFieldDef = {
  kind: 'text',
  name: 'name',
  label: 'Name',
  required: true,
  maxLength: 100,
  inTable: true,
};

const DESCRIPTION_500: TextFieldDef = {
  kind: 'textarea',
  name: 'description',
  label: 'Description',
  required: false,
  maxLength: 500,
  inTable: true,
};

export const RESOURCE_UI: Record<ReferenceResourceKey, ResourceUi> = {
  departments: {
    description: 'Organisational units. Managers see only the departments assigned to them.',
    labelField: 'name',
    fields: [
      {
        kind: 'text',
        name: 'code',
        label: 'Code',
        required: true,
        maxLength: 20,
        upperCase: true,
        hint: '2 to 20 letters, digits, dashes or underscores, e.g. TECH.',
        inTable: true,
      },
      NAME_100,
    ],
  },
  positions: {
    description: 'Job titles used on employee records and training requirements.',
    labelField: 'title',
    fields: [
      {
        kind: 'text',
        name: 'title',
        label: 'Title',
        required: true,
        maxLength: 100,
        inTable: true,
      },
    ],
  },
  locations: {
    description: 'Offices and service areas employees are based in.',
    labelField: 'name',
    fields: [NAME_100],
  },
  'skill-categories': {
    description: 'Groups that keep the skills list easy to browse.',
    labelField: 'name',
    fields: [NAME_100, DESCRIPTION_500],
  },
  skills: {
    description: 'Skills employees can submit and managers verify.',
    labelField: 'name',
    fields: [
      NAME_100,
      {
        kind: 'select',
        name: 'category_id',
        label: 'Category',
        required: true,
        source: 'skill-categories',
        inTable: true,
      },
      DESCRIPTION_500,
    ],
  },
  'competency-levels': {
    description: 'The five-step scale used to rate every skill.',
    labelField: 'name',
    fields: [
      {
        kind: 'number',
        name: 'rank',
        label: 'Rank',
        required: true,
        min: 1,
        max: 5,
        inTable: true,
      },
      { ...NAME_100, maxLength: 50 },
      DESCRIPTION_500,
    ],
  },
  'certification-types': {
    description: 'Licences and certificates, with their expiry rules.',
    labelField: 'name',
    fields: [
      { ...NAME_100, maxLength: 150 },
      {
        kind: 'text',
        name: 'default_issuing_body',
        label: 'Usual issuing body',
        required: false,
        maxLength: 150,
        inTable: true,
      },
      {
        kind: 'checkbox',
        name: 'requires_expiry',
        label: 'Has an expiry date',
        defaultValue: true,
        inTable: true,
      },
      {
        kind: 'number',
        name: 'validity_months',
        label: 'Typical validity (months)',
        required: false,
        min: 1,
        max: 120,
        inTable: true,
      },
      {
        kind: 'number',
        name: 'expiry_warning_days',
        label: 'Warn before expiry (days)',
        required: true,
        min: 1,
        max: 365,
        defaultValue: 30,
        hint: 'Certificates show as "expiring" this many days before their expiry date.',
        inTable: true,
      },
    ],
  },
  'training-types': {
    description: 'Kinds of training, such as safety, technical or soft skills.',
    labelField: 'name',
    fields: [NAME_100],
  },
  training: {
    description: 'Courses and programs employees can complete.',
    labelField: 'title',
    fields: [
      {
        kind: 'text',
        name: 'title',
        label: 'Title',
        required: true,
        maxLength: 150,
        inTable: true,
      },
      {
        kind: 'select',
        name: 'training_type_id',
        label: 'Type',
        required: true,
        source: 'training-types',
        inTable: true,
      },
      {
        kind: 'text',
        name: 'provider',
        label: 'Provider',
        required: false,
        maxLength: 150,
        inTable: true,
      },
      { ...DESCRIPTION_500, maxLength: 1000, inTable: false },
    ],
  },
  'training-requirements': {
    description: 'Training that a department, a position, or everyone must complete.',
    labelField: 'training_program_id',
    fields: [
      {
        kind: 'select',
        name: 'training_program_id',
        label: 'Training program',
        required: true,
        source: 'training',
        inTable: true,
      },
      {
        kind: 'select',
        name: 'department_id',
        label: 'Department',
        required: false,
        source: 'departments',
        emptyLabel: 'All departments',
        inTable: true,
      },
      {
        kind: 'select',
        name: 'position_id',
        label: 'Position',
        required: false,
        source: 'positions',
        emptyLabel: 'All positions',
        inTable: true,
      },
    ],
  },
};

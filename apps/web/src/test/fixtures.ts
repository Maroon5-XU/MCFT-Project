import type {
  CertificationRecord,
  DashboardReport,
  EmployeeProfile,
  EmployeeSummary,
  SkillRecord,
} from '@mcft/shared';

/** Synthetic data for web tests. Ids are UUID-shaped because routes validate them. */
export const IDS = {
  employee: '11111111-1111-4111-8111-111111111111',
  colleague: '22222222-2222-4222-8222-222222222222',
  department: '33333333-3333-4333-8333-333333333333',
  position: '44444444-4444-4444-8444-444444444444',
  skill: '55555555-5555-4555-8555-555555555555',
  skillCategory: '66666666-6666-4666-8666-666666666666',
  level: '77777777-7777-4777-8777-777777777777',
  certType: '88888888-8888-4888-8888-888888888888',
  skillRecord: '99999999-9999-4999-8999-999999999999',
  certRecord: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  program: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
} as const;

const meta = { created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', version: 1 };

export function sampleSummary(overrides: Partial<EmployeeSummary> = {}): EmployeeSummary {
  return {
    id: IDS.employee,
    employee_no: 'T-1010',
    first_name: 'Emmanuel',
    middle_name: null,
    last_name: 'Tolentino',
    email: 'emmanuel.tolentino@example.com',
    department: { id: IDS.department, name: 'Technical Services', code: 'TECH' },
    position: { id: IDS.position, title: 'Senior Service Technician' },
    location: null,
    employment_status: 'active',
    completeness: 0.5,
    ...overrides,
  };
}

export function sampleSkill(overrides: Partial<SkillRecord> = {}): SkillRecord {
  return {
    id: IDS.skillRecord,
    employee_id: IDS.employee,
    skill: { id: IDS.skill, name: 'Refrigeration repair', category: 'Technical' },
    competency_level: { id: IDS.level, rank: 3, name: 'Proficient' },
    notes: null,
    verification_status: 'verified',
    supersedes_id: null,
    submitted_at: '2026-12-01T00:00:00Z',
    submitted_by: { id: 'u-hr', name: 'Maricel Gatchalian' },
    reviewed_at: '2026-12-01T00:00:00Z',
    reviewed_by: { id: 'u-hr', name: 'Maricel Gatchalian' },
    review_remarks: null,
    ...meta,
    ...overrides,
  };
}

export function sampleCertification(
  overrides: Partial<CertificationRecord> = {},
): CertificationRecord {
  return {
    id: IDS.certRecord,
    employee_id: IDS.employee,
    certification_type: { id: IDS.certType, name: 'TESDA NC II', requires_expiry: true },
    credential_no: 'NC2-0001',
    issuing_body: 'TESDA',
    issued_on: '2024-01-15',
    expires_on: '2026-12-30',
    validity_status: 'expiring',
    days_until_expiry: 18,
    has_evidence: false,
    verification_status: 'verified',
    supersedes_id: null,
    submitted_at: '2026-12-01T00:00:00Z',
    submitted_by: null,
    reviewed_at: '2026-12-01T00:00:00Z',
    reviewed_by: { id: 'u-hr', name: 'Maricel Gatchalian' },
    review_remarks: null,
    ...meta,
    ...overrides,
  };
}

export function sampleProfile(overrides: Partial<EmployeeProfile> = {}): EmployeeProfile {
  const { completeness: _score, ...summary } = sampleSummary();
  return {
    ...summary,
    hired_on: '2020-06-01',
    deactivated_at: null,
    supervisor: { id: IDS.colleague, name: 'Paolo Dimaculangan' },
    ...meta,
    completeness: {
      score: 0.5,
      checks: {
        has_location: false,
        has_verified_skill: true,
        required_training_complete: false,
        no_expired_certifications: true,
      },
    },
    skills: [sampleSkill()],
    certifications: [sampleCertification()],
    training: [],
    permissions: { edit_employee: false, record_write: 'self', archive_records: false },
    ...overrides,
  };
}

export function sampleReport(overrides: Partial<DashboardReport> = {}): DashboardReport {
  return {
    scope: 'organization',
    employees: { active: 135 },
    certifications: { active: 40, expiring: 6, expired: 3, no_expiry: 11 },
    pending_verifications: 4,
    training: {
      required: 200,
      completed: 150,
      in_progress: 20,
      pending_verification: 10,
      missing: 20,
      completion_rate: 0.75,
    },
    skills: {
      verified_records: 90,
      most_covered: [{ skill_id: IDS.skill, name: 'Refrigeration repair', employees: 42 }],
      least_covered: [{ skill_id: 's-2', name: 'Fleet telematics', employees: 0 }],
    },
    completeness: {
      average: 0.68,
      missing_location: 12,
      missing_verified_skill: 30,
      missing_required_training: 25,
      with_expired_certification: 3,
    },
    upcoming_expiries: [
      {
        record_id: IDS.certRecord,
        employee_id: IDS.employee,
        employee_name: 'Emmanuel Tolentino',
        certification: 'TESDA NC II',
        expires_on: '2026-12-30',
        days_until_expiry: 18,
      },
    ],
    ...overrides,
  };
}

export const EMPTY_REPORT: DashboardReport = sampleReport({
  employees: { active: 0 },
  certifications: { active: 0, expiring: 0, expired: 0, no_expiry: 0 },
  pending_verifications: 0,
  training: {
    required: 0,
    completed: 0,
    in_progress: 0,
    pending_verification: 0,
    missing: 0,
    completion_rate: null,
  },
  skills: { verified_records: 0, most_covered: [], least_covered: [] },
  completeness: {
    average: null,
    missing_location: 0,
    missing_verified_skill: 0,
    missing_required_training: 0,
    with_expired_certification: 0,
  },
  upcoming_expiries: [],
});

const reference = { ...meta, is_active: true };

/** GET responses for the reference lists the record forms and filters use. */
export const REFERENCE_LISTS: Record<string, unknown[]> = {
  '/departments': [{ ...reference, id: IDS.department, code: 'TECH', name: 'Technical Services' }],
  '/positions': [{ ...reference, id: IDS.position, title: 'Senior Service Technician' }],
  '/locations': [],
  '/skill-categories': [
    { ...reference, id: IDS.skillCategory, name: 'Technical', description: null },
  ],
  '/skills': [
    {
      ...reference,
      id: IDS.skill,
      category_id: IDS.skillCategory,
      name: 'Refrigeration repair',
      description: null,
    },
    {
      ...reference,
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      category_id: IDS.skillCategory,
      name: 'Forklift operation',
      description: null,
    },
  ],
  '/competency-levels': [
    { ...meta, id: IDS.level, rank: 3, name: 'Proficient', description: null },
    {
      ...meta,
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      rank: 1,
      name: 'Beginner',
      description: null,
    },
  ],
  '/certification-types': [
    {
      ...reference,
      id: IDS.certType,
      name: 'TESDA NC II',
      default_issuing_body: 'TESDA',
      requires_expiry: true,
      validity_months: 60,
      expiry_warning_days: 60,
    },
  ],
  '/training': [
    {
      ...reference,
      id: IDS.program,
      title: 'Lockout/Tagout Safety',
      training_type_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      provider: null,
      description: null,
    },
  ],
};

/** Answers GET requests for reference lists, or undefined for anything else. */
export function referenceHandler(request: { method: string; path: string }) {
  const list = request.method === 'GET' ? REFERENCE_LISTS[request.path] : undefined;
  return list ? { status: 200, body: { data: list } } : undefined;
}

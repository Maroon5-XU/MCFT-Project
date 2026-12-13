// Qualification filters of the employee directory, read from and written to the URL.

/** URL parameters that narrow the directory by what people can do, not who they are. */
export const QUALIFICATION_PARAMS = [
  'skill_id',
  'min_level',
  'certification_type_id',
  'cert_status',
  'training_program_id',
  'missing_training_id',
] as const;
export type QualificationParam = (typeof QUALIFICATION_PARAMS)[number];
export type QualificationValues = Record<QualificationParam, string>;

export const CERT_STATUS_OPTIONS = [
  { value: 'expiring', label: 'Expiring soon' },
  { value: 'expired', label: 'Expired' },
  { value: 'no_expiry', label: 'No expiry date' },
] as const;

export function readQualifications(params: URLSearchParams): QualificationValues {
  const values = {} as QualificationValues;
  for (const key of QUALIFICATION_PARAMS) values[key] = params.get(key) ?? '';
  if (!/^[1-5]$/.test(values.min_level)) values.min_level = '';
  if (!CERT_STATUS_OPTIONS.some((option) => option.value === values.cert_status)) {
    values.cert_status = values.cert_status === 'valid' ? 'valid' : '';
  }
  return values;
}

export function countQualifications(values: QualificationValues): number {
  return [
    values.skill_id,
    values.certification_type_id || values.cert_status,
    values.training_program_id,
    values.missing_training_id,
  ].filter(Boolean).length;
}

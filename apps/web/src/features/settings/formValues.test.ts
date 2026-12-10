import { describe, expect, it } from 'vitest';
import { certificationTypeInputSchema, departmentInputSchema } from '@mcft/shared';
import {
  changedFields,
  detailsToFieldErrors,
  emptyValues,
  recordToValues,
  validate,
  valuesToPayload,
} from './formValues';
import { RESOURCE_UI } from './resourceUi';

const departmentFields = RESOURCE_UI.departments.fields;
const certificationFields = RESOURCE_UI['certification-types'].fields;

describe('form values', () => {
  it('starts with defaults', () => {
    expect(emptyValues(certificationFields)).toEqual({
      name: '',
      default_issuing_body: '',
      requires_expiry: true,
      validity_months: '',
      expiry_warning_days: '30',
    });
  });

  it('builds a payload with trimmed text, numbers and nulls', () => {
    const payload = valuesToPayload(certificationFields, {
      name: '  First Aid ',
      default_issuing_body: '',
      requires_expiry: false,
      validity_months: '',
      expiry_warning_days: '45',
    });
    expect(payload).toEqual({
      name: 'First Aid',
      default_issuing_body: '',
      requires_expiry: false,
      validity_months: null,
      expiry_warning_days: 45,
    });
    expect(certificationTypeInputSchema.parse(payload).default_issuing_body).toBeNull();
  });

  it('upper-cases department codes', () => {
    expect(valuesToPayload(departmentFields, { code: 'qa-1', name: 'Quality' }).code).toBe('QA-1');
  });

  it('sends only changed fields when editing', () => {
    const record = { id: 'a', version: 2, code: 'OPS', name: 'Operations', is_active: true };
    const payload = valuesToPayload(departmentFields, { code: 'OPS', name: 'Field Operations' });
    expect(changedFields(payload, record)).toEqual({ name: 'Field Operations' });
    expect(recordToValues(departmentFields, record)).toEqual({ code: 'OPS', name: 'Operations' });
  });

  it('validates with the shared schema and names required fields', () => {
    expect(
      validate(departmentFields, departmentInputSchema, { code: 'bad code', name: '' }, 'create'),
    ).toEqual({
      code: 'Use 2 to 20 letters, digits, dashes or underscores.',
      name: 'Enter a name.',
    });
    expect(
      validate(departmentFields, departmentInputSchema, { code: 'OPS', name: 'Ops' }, 'create'),
    ).toEqual({});
  });

  it('maps API details to fields and ignores root issues', () => {
    expect(
      detailsToFieldErrors([
        { field: 'category_id', issue: 'Does not match an existing record.' },
        { field: '(root)', issue: 'Unknown key' },
      ]),
    ).toEqual({ category_id: 'Does not match an existing record.' });
  });
});

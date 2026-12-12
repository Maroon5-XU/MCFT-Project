import { describe, expect, it } from 'vitest';
import { daysBetween, manilaToday } from './dates';
import { employeeCreateSchema, employeeListQuerySchema } from './employees';
import { certificationRecordSchema, trainingRecordSchema } from './records';

const ID = '11111111-1111-4111-8111-111111111111';

describe('Manila dates', () => {
  it('uses the Philippine date, not UTC', () => {
    // 17:30 UTC on 16 Dec is already 01:30 on 17 Dec in Manila.
    expect(manilaToday(new Date('2026-12-16T17:30:00Z'))).toBe('2026-12-17');
    expect(manilaToday(new Date('2026-12-16T15:59:00Z'))).toBe('2026-12-16');
  });

  it('counts whole days between dates', () => {
    expect(daysBetween('2026-12-12', '2026-12-17')).toBe(5);
    expect(daysBetween('2026-12-17', '2026-12-12')).toBe(-5);
  });
});

describe('certification rules', () => {
  const base = { certification_type_id: ID, issuing_body: 'TESDA', issued_on: '2025-01-10' };

  it('needs the expiry after the issue date', () => {
    const result = certificationRecordSchema.safeParse({ ...base, expires_on: '2025-01-10' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['expires_on']);
  });

  it('refuses an issue date in the future', () => {
    const result = certificationRecordSchema.safeParse({ ...base, issued_on: '2999-01-01' });
    expect(result.error?.issues[0]?.path).toEqual(['issued_on']);
  });

  it('turns a blank credential number into null', () => {
    const result = certificationRecordSchema.parse({ ...base, credential_no: '  ' });
    expect(result.credential_no).toBeNull();
  });
});

describe('training rules', () => {
  const base = { training_program_id: ID };

  it('ties completion dates to the status', () => {
    expect(trainingRecordSchema.safeParse({ ...base, status: 'completed' }).success).toBe(false);
    expect(
      trainingRecordSchema.safeParse({ ...base, status: 'in_progress', completed_on: '2026-01-01' })
        .success,
    ).toBe(false);
    expect(
      trainingRecordSchema.safeParse({
        ...base,
        status: 'completed',
        started_on: '2026-02-01',
        completed_on: '2026-01-01',
      }).success,
    ).toBe(false);
    expect(
      trainingRecordSchema.safeParse({ ...base, status: 'completed', completed_on: '2026-01-01' })
        .success,
    ).toBe(true);
  });
});

describe('employee schemas', () => {
  it('normalises email and blanks', () => {
    const parsed = employeeCreateSchema.parse({
      employee_no: 'T-2001',
      first_name: ' Ana ',
      last_name: 'Reyes',
      middle_name: '',
      email: ' Ana.Reyes@Example.com ',
      department_id: ID,
      position_id: ID,
    });
    expect(parsed).toMatchObject({
      first_name: 'Ana',
      middle_name: null,
      email: 'ana.reyes@example.com',
    });
    expect(employeeCreateSchema.parse({ ...parsed, email: '' }).email).toBeNull();
  });

  it('reads list filters from query strings, taking the last of repeated keys', () => {
    const query = employeeListQuerySchema.parse({ page: ['1', '3'], min_level: '4' });
    expect(query).toMatchObject({ page: 3, min_level: 4, page_size: 25, status: 'active' });
  });
});

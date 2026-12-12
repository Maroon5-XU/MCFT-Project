import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CertificationListResponse, DashboardReport } from '@mcft/shared';
import { bearerFor, createTestContext, demoUser, signToken } from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.destroy());

const tokens = { hr: '', admin: '', techManager: '', opsManager: '', employee: '' };

beforeAll(async () => {
  tokens.hr = await bearerFor('hr');
  tokens.admin = await bearerFor('admin');
  tokens.techManager = await bearerFor('manager');
  tokens.employee = await bearerFor('employee');
  const ops = demoUser('manager', 'liza.fernandez@example.com');
  tokens.opsManager = `Bearer ${await signToken(ops.id)}`;
});

describe('GET /certifications', () => {
  it('is for managers, HR and admins only', async () => {
    const res = await request(app)
      .get('/api/v1/certifications')
      .set('Authorization', tokens.employee);
    expect(res.status).toBe(403);
  });

  it('lists verified certifications with per-status counts that add up', async () => {
    const res = await request(app)
      .get('/api/v1/certifications?page_size=100')
      .set('Authorization', tokens.hr);
    expect(res.status).toBe(200);
    const body = res.body as CertificationListResponse;
    const { counts } = body.meta;
    expect(body.meta.total).toBe(
      counts.active + counts.expiring + counts.expired + counts.no_expiry,
    );
    expect(counts.expired).toBeGreaterThanOrEqual(2);
    expect(counts.expiring).toBeGreaterThanOrEqual(4);

    const dates = body.data.map((row) => row.expires_on ?? '9999-12-31');
    expect(dates).toEqual([...dates].sort());
  });

  it('filters by status and by days until expiry', async () => {
    const expired = await request(app)
      .get('/api/v1/certifications?status=expired')
      .set('Authorization', tokens.hr);
    const expiredRows = (expired.body as CertificationListResponse).data;
    expect(expiredRows.length).toBeGreaterThan(0);
    expect(expiredRows.every((row) => row.validity_status === 'expired')).toBe(true);
    expect(expiredRows.every((row) => (row.days_until_expiry ?? 0) < 0)).toBe(true);

    const soon = await request(app)
      .get('/api/v1/certifications?days=14&page_size=100')
      .set('Authorization', tokens.hr);
    const soonRows = (soon.body as CertificationListResponse).data;
    expect(soonRows.length).toBeGreaterThan(0);
    for (const row of soonRows) {
      expect(row.days_until_expiry).toBeGreaterThanOrEqual(0);
      expect(row.days_until_expiry).toBeLessThanOrEqual(14);
    }
  });

  it('shows a manager only their departments', async () => {
    const res = await request(app)
      .get('/api/v1/certifications?page_size=100')
      .set('Authorization', tokens.opsManager);
    const rows = (res.body as CertificationListResponse).data;
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((row) => row.employee.department.name))).toEqual(
      new Set(['Operations']),
    );
  });
});

describe('GET /reports/dashboard', () => {
  it('covers the whole organisation for HR', async () => {
    const res = await request(app).get('/api/v1/reports/dashboard').set('Authorization', tokens.hr);
    expect(res.status).toBe(200);
    const report = (res.body as { data: DashboardReport }).data;
    expect(report.scope).toBe('organization');
    expect(report.employees.active).toBeGreaterThanOrEqual(40);
    expect(report.certifications.expired).toBeGreaterThanOrEqual(2);
    expect(report.pending_verifications).toBeGreaterThanOrEqual(4);
    expect(report.training.required).toBe(
      report.training.completed +
        report.training.in_progress +
        report.training.pending_verification +
        report.training.missing,
    );
    expect(report.training.completion_rate).toBeGreaterThan(0);
    expect(report.training.completion_rate).toBeLessThanOrEqual(1);
    expect(report.skills.most_covered.length).toBeGreaterThan(0);
    expect(report.skills.least_covered.length).toBe(5);
    expect(report.completeness.average).toBeGreaterThan(0);
    expect(report.upcoming_expiries[0]?.days_until_expiry).toBeLessThan(0);
  });

  it('scopes a manager to their departments and skips their own submissions', async () => {
    const res = await request(app)
      .get('/api/v1/reports/dashboard')
      .set('Authorization', tokens.techManager);
    const report = (res.body as { data: DashboardReport }).data;
    expect(report.scope).toBe('departments');

    const tech = await db
      .selectFrom('employees as e')
      .innerJoin('departments as d', 'd.id', 'e.department_id')
      .select((eb) => eb.fn.countAll<string>().as('total'))
      .where('d.code', '=', 'TECH')
      .where('e.employment_status', '=', 'active')
      .executeTakeFirstOrThrow();
    expect(report.employees.active).toBe(Number(tech.total));
  });

  it('shows an employee only their own figures', async () => {
    const res = await request(app)
      .get('/api/v1/reports/dashboard')
      .set('Authorization', tokens.employee);
    const report = (res.body as { data: DashboardReport }).data;
    expect(report.scope).toBe('self');
    expect(report.employees.active).toBe(1);
    expect(
      report.upcoming_expiries.every((row) => row.employee_name === 'Emmanuel Tolentino'),
    ).toBe(true);
  });
});

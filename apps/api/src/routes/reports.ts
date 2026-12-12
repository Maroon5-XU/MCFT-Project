import { Router } from 'express';
import { sql, type Expression, type SqlBool } from 'kysely';
import {
  VALIDITY_STATUSES,
  certificationListQuerySchema,
  type CertificationListQuery,
  type CertificationListResponse,
  type DashboardReport,
  type MonitoredCertification,
  type SkillCoverage,
  type UpcomingExpiry,
  type ValidityCounts,
  type ValidityStatus,
} from '@mcft/shared';
import { getAuth, type AuthContext } from '../auth/context';
import { requireRole } from '../auth/middleware';
import { employeeScope, seesEveryone } from '../auth/scope';
import type { Database } from '../db';

function emptyCounts(): ValidityCounts {
  return { active: 0, expiring: 0, expired: 0, no_expiry: 0 };
}

function likePattern(text: string): string {
  return `%${text.toLowerCase().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** Filters shared by the monitoring rows and the per-status counts. Status is applied separately. */
function certificationConditions(
  auth: AuthContext,
  query: CertificationListQuery,
): Expression<SqlBool> {
  const parts = [
    employeeScope(auth, 'e'),
    sql<boolean>`e.employment_status = 'active'`,
    sql<boolean>`cs.verification_status = 'verified'`,
  ];
  if (query.department_id) parts.push(sql<boolean>`e.department_id = ${query.department_id}`);
  if (query.certification_type_id) {
    parts.push(sql<boolean>`cs.certification_type_id = ${query.certification_type_id}`);
  }
  if (query.days) {
    parts.push(
      sql<boolean>`cs.expires_on between public.manila_today() and public.manila_today() + ${query.days}::int`,
    );
  }
  if (query.q) {
    const pattern = likePattern(query.q);
    parts.push(sql<boolean>`(lower(e.first_name || ' ' || e.last_name) like ${pattern}
      or lower(e.employee_no) like ${pattern}
      or lower(coalesce(cs.credential_no, '')) like ${pattern})`);
  }
  return sql<SqlBool>`${sql.join(parts, sql` and `)}`;
}

const CERT_SORTS: Record<CertificationListQuery['sort'], ReturnType<typeof sql>> = {
  expires_on: sql`cs.expires_on asc nulls last, e.last_name asc`,
  '-expires_on': sql`cs.expires_on desc nulls last, e.last_name asc`,
  employee: sql`e.last_name asc, e.first_name asc, cs.certification_type_name asc`,
  '-employee': sql`e.last_name desc, e.first_name desc, cs.certification_type_name asc`,
  type: sql`cs.certification_type_name asc, cs.expires_on asc nulls last`,
  '-type': sql`cs.certification_type_name desc, cs.expires_on asc nulls last`,
};

export function reportsRouter({ db }: { db: Database }): Router {
  const router = Router();
  const staffOnly = requireRole('manager', 'hr', 'admin');

  function monitoredCertifications() {
    return db
      .selectFrom('v_certification_status as cs')
      .innerJoin('employees as e', 'e.id', 'cs.employee_id')
      .innerJoin('departments as d', 'd.id', 'e.department_id');
  }

  router.get('/certifications', staffOnly, async (req, res) => {
    const auth = getAuth(res);
    const query = certificationListQuerySchema.parse(req.query);
    const where = certificationConditions(auth, query);
    const statusFilter =
      query.status === 'all'
        ? sql<SqlBool>`true`
        : sql<SqlBool>`cs.validity_status = ${query.status}`;

    const [rows, countRows] = await Promise.all([
      monitoredCertifications()
        .select([
          'cs.id',
          'cs.credential_no',
          'cs.issuing_body',
          'cs.issued_on',
          'cs.expires_on',
          'cs.validity_status',
          'cs.days_until_expiry',
          sql<boolean>`cs.evidence_path is not null`.as('has_evidence'),
          sql<MonitoredCertification['employee']>`json_build_object(
            'id', e.id, 'employee_no', e.employee_no,
            'name', e.first_name || ' ' || e.last_name,
            'department', json_build_object('id', d.id, 'name', d.name))`.as('employee'),
          sql<MonitoredCertification['certification_type']>`json_build_object(
            'id', cs.certification_type_id, 'name', cs.certification_type_name)`.as(
            'certification_type',
          ),
        ])
        .where(where)
        .where(statusFilter)
        .orderBy(CERT_SORTS[query.sort])
        .orderBy('cs.id')
        .limit(query.page_size)
        .offset((query.page - 1) * query.page_size)
        .$castTo<MonitoredCertification>()
        .execute(),
      monitoredCertifications()
        .select(['cs.validity_status', sql<string>`count(*)`.as('total')])
        .where(where)
        .groupBy('cs.validity_status')
        .execute(),
    ]);

    const counts = emptyCounts();
    for (const row of countRows) {
      if (VALIDITY_STATUSES.includes(row.validity_status as ValidityStatus)) {
        counts[row.validity_status as ValidityStatus] = Number(row.total);
      }
    }
    const total =
      query.status === 'all'
        ? Object.values(counts).reduce((sum, value) => sum + value, 0)
        : counts[query.status];

    const body: CertificationListResponse = {
      data: rows,
      meta: { total, page: query.page, page_size: query.page_size, counts },
    };
    res.json(body);
  });

  router.get('/reports/dashboard', async (req, res) => {
    const auth = getAuth(res);
    const scope: DashboardReport['scope'] = seesEveryone(auth)
      ? 'organization'
      : auth.role === 'manager'
        ? 'departments'
        : 'self';
    // The set of active employees this dashboard covers, reused by every figure below.
    const inScope = sql`(select e.id from public.employees e
      where e.employment_status = 'active' and ${employeeScope(auth, 'e')})`;

    // Staff never review their own submissions, so their queue excludes them; an employee's
    // dashboard counts only their own.
    const excludeOwn =
      scope === 'self' || !auth.employeeId ? sql`` : sql`and employee_id <> ${auth.employeeId}`;

    const [employees, certs, pending, training, coverage, completeness, upcoming] =
      await Promise.all([
        sql<{ active: string }>`select count(*) as active from ${inScope} s`.execute(db),
        sql<{ validity_status: ValidityStatus; total: string }>`
          select validity_status, count(*) as total from public.v_certification_status
          where verification_status = 'verified' and employee_id in ${inScope}
          group by validity_status`.execute(db),
        sql<{ total: string }>`
          select count(*) as total from (
            select employee_id from public.employee_skills where verification_status = 'pending'
            union all
            select employee_id from public.employee_certifications where verification_status = 'pending'
            union all
            select employee_id from public.employee_trainings where verification_status = 'pending'
          ) p where employee_id in ${inScope} ${excludeOwn}`.execute(db),
        sql<{ compliance_status: string; total: string }>`
          select compliance_status, count(*) as total from public.v_training_compliance
          where employee_id in ${inScope} group by compliance_status`.execute(db),
        sql<SkillCoverage & { employees: string }>`
          select s.id as skill_id, s.name, count(distinct es.employee_id) as employees
          from public.skills s
          left join public.employee_skills es
            on es.skill_id = s.id and es.verification_status = 'verified'
           and es.employee_id in ${inScope}
          where s.is_active
          group by s.id, s.name`.execute(db),
        sql<{
          average: number | null;
          missing_location: string;
          missing_verified_skill: string;
          missing_required_training: string;
          with_expired_certification: string;
        }>`
          select avg(score)::float8 as average,
            count(*) filter (where not has_location) as missing_location,
            count(*) filter (where not has_verified_skill) as missing_verified_skill,
            count(*) filter (where not required_training_complete) as missing_required_training,
            count(*) filter (where not no_expired_certifications) as with_expired_certification
          from public.v_profile_completeness where employee_id in ${inScope}`.execute(db),
        sql<UpcomingExpiry>`
          select cs.id as record_id, e.id as employee_id,
            e.first_name || ' ' || e.last_name as employee_name,
            cs.certification_type_name as certification, cs.expires_on, cs.days_until_expiry
          from public.v_certification_status cs
          join public.employees e on e.id = cs.employee_id
          where cs.verification_status = 'verified'
            and cs.validity_status in ('expiring', 'expired')
            and cs.employee_id in ${inScope}
          order by cs.expires_on asc, e.last_name asc
          limit 6`.execute(db),
      ]);

    const certCounts = emptyCounts();
    for (const row of certs.rows) certCounts[row.validity_status] = Number(row.total);

    const trainingCounts = { completed: 0, in_progress: 0, pending_verification: 0, missing: 0 };
    for (const row of training.rows) {
      if (row.compliance_status in trainingCounts) {
        trainingCounts[row.compliance_status as keyof typeof trainingCounts] = Number(row.total);
      }
    }
    const required = Object.values(trainingCounts).reduce((sum, value) => sum + value, 0);

    const skills = coverage.rows.map((row) => ({ ...row, employees: Number(row.employees) }));
    const covered = skills
      .filter((skill) => skill.employees > 0)
      .sort((a, b) => b.employees - a.employees || a.name.localeCompare(b.name));
    const leastCovered = [...skills]
      .sort((a, b) => a.employees - b.employees || a.name.localeCompare(b.name))
      .slice(0, 5);
    const quality = completeness.rows[0];

    const report: DashboardReport = {
      scope,
      employees: { active: Number(employees.rows[0]?.active ?? 0) },
      certifications: certCounts,
      pending_verifications: Number(pending.rows[0]?.total ?? 0),
      training: {
        required,
        ...trainingCounts,
        completion_rate: required === 0 ? null : trainingCounts.completed / required,
      },
      skills: {
        verified_records: skills.reduce((sum, skill) => sum + skill.employees, 0),
        most_covered: covered.slice(0, 5),
        least_covered: leastCovered,
      },
      completeness: {
        average: quality?.average ?? null,
        missing_location: Number(quality?.missing_location ?? 0),
        missing_verified_skill: Number(quality?.missing_verified_skill ?? 0),
        missing_required_training: Number(quality?.missing_required_training ?? 0),
        with_expired_certification: Number(quality?.with_expired_certification ?? 0),
      },
      upcoming_expiries: upcoming.rows,
    };
    res.json({ data: report });
  });

  return router;
}

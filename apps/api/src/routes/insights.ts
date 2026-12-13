import { Router } from 'express';
import { sql, type RawBuilder } from 'kysely';
import {
  COMPLETENESS_CHECKS,
  COMPLIANCE_STATUSES,
  profileCompletenessQuerySchema,
  programComplianceQuerySchema,
  skillsMatrixQuerySchema,
  trainingComplianceQuerySchema,
  type CompletenessCheck,
  type CompletenessRow,
  type ComplianceCounts,
  type ComplianceStatus,
  type MatrixRow,
  type MatrixSkill,
  type ProfileCompletenessResponse,
  type ProgramCompliance,
  type ProgramComplianceResponse,
  type ProgramComplianceRow,
  type SkillsMatrixResponse,
  type TrainingComplianceReport,
} from '@mcft/shared';
import { getAuth, type AuthContext } from '../auth/context';
import { requireRole } from '../auth/middleware';
import { employeeScope } from '../auth/scope';
import type { Database } from '../db';
import { likePattern } from '../db/search';
import { AppError } from '../errors';
import { parseIdParam } from '../http';

/*
 * Workforce reports for managers, HR and admins: the skills matrix, required-training
 * compliance and profile completeness. Every figure covers active employees in the caller's
 * scope only (a manager's departments, everyone for HR and admins), and only verified records.
 */

type Fragment = RawBuilder<unknown>;

/** JSON for the employee on a report row; expects employees `e`, departments `d`, positions `p`. */
const REPORT_EMPLOYEE = sql`json_build_object(
  'id', e.id, 'employee_no', e.employee_no,
  'name', e.first_name || ' ' || e.last_name,
  'department', json_build_object('id', d.id, 'name', d.name),
  'position', p.title)`;

const EMPLOYEE_JOINS = sql`join public.departments d on d.id = e.department_id
  join public.positions p on p.id = e.position_id`;

interface EmployeeFilters {
  department_id?: string | undefined;
  location_id?: string | undefined;
  q?: string | undefined;
}

/** Active employees in scope, narrowed by the common filters, as a condition on `e`. */
function employeeConditions(auth: AuthContext, filters: EmployeeFilters): Fragment {
  const parts: Fragment[] = [employeeScope(auth, 'e'), sql`e.employment_status = 'active'`];
  if (filters.department_id) parts.push(sql`e.department_id = ${filters.department_id}`);
  if (filters.location_id) parts.push(sql`e.location_id = ${filters.location_id}`);
  if (filters.q) {
    const pattern = likePattern(filters.q);
    parts.push(sql`(lower(e.first_name || ' ' || e.last_name) like ${pattern}
      or lower(e.employee_no) like ${pattern})`);
  }
  return sql`${sql.join(parts, sql` and `)}`;
}

function emptyComplianceCounts(): ComplianceCounts {
  return { completed: 0, in_progress: 0, pending_verification: 0, missing: 0 };
}

function isComplianceStatus(value: string): value is ComplianceStatus {
  return (COMPLIANCE_STATUSES as readonly string[]).includes(value);
}

export function insightsRouter({ db }: { db: Database }): Router {
  const router = Router();
  const staffOnly = requireRole('manager', 'hr', 'admin');

  router.get('/reports/skills-matrix', staffOnly, async (req, res) => {
    const auth = getAuth(res);
    const query = skillsMatrixQuerySchema.parse(req.query);
    const where = employeeConditions(auth, query);
    const category = query.skill_category_id
      ? sql`and s.category_id = ${query.skill_category_id}`
      : sql``;

    const [skills, levels, rows, count] = await Promise.all([
      sql<MatrixSkill & { holders: string; proficient: string }>`
        select s.id, s.name,
          json_build_object('id', sc.id, 'name', sc.name) as category,
          count(distinct es.employee_id) as holders,
          count(distinct es.employee_id) filter (where cl.rank >= 3) as proficient
        from public.skills s
        join public.skill_categories sc on sc.id = s.category_id
        left join (
          public.employee_skills es
          join public.competency_levels cl on cl.id = es.competency_level_id
          join public.employees e on e.id = es.employee_id and ${where}
        ) on es.skill_id = s.id and es.verification_status = 'verified'
        where s.is_active ${category}
        group by s.id, s.name, sc.id, sc.name
        order by sc.name, s.name`.execute(db),
      db.selectFrom('competency_levels').select(['rank', 'name']).orderBy('rank').execute(),
      sql<MatrixRow>`
        select ${REPORT_EMPLOYEE} as employee,
          coalesce((
            select json_object_agg(es.skill_id, cl.rank)
            from public.employee_skills es
            join public.competency_levels cl on cl.id = es.competency_level_id
            join public.skills s on s.id = es.skill_id
            where es.employee_id = e.id and es.verification_status = 'verified'
              and s.is_active ${category}
          ), '{}'::json) as levels
        from public.employees e ${EMPLOYEE_JOINS}
        where ${where}
        order by e.last_name, e.first_name, e.id
        limit ${query.page_size} offset ${(query.page - 1) * query.page_size}`.execute(db),
      sql<{ total: string }>`
        select count(*) as total from public.employees e where ${where}`.execute(db),
    ]);

    const body: SkillsMatrixResponse = {
      skills: skills.rows.map((skill) => ({
        ...skill,
        holders: Number(skill.holders),
        proficient: Number(skill.proficient),
      })),
      levels,
      data: rows.rows,
      meta: {
        total: Number(count.rows[0]?.total ?? 0),
        page: query.page,
        page_size: query.page_size,
      },
    };
    res.json(body);
  });

  router.get('/reports/training-compliance', staffOnly, async (req, res) => {
    const auth = getAuth(res);
    const query = trainingComplianceQuerySchema.parse(req.query);
    const where = employeeConditions(auth, query);

    const [programs, statuses, completions] = await Promise.all([
      sql<Pick<ProgramCompliance, 'program' | 'requirements'>>`
        select json_build_object('id', tp.id, 'title', tp.title, 'provider', tp.provider,
            'training_type', tt.name) as program,
          coalesce((
            select json_agg(json_build_object('department', rd.name, 'position', rp.title)
              order by rd.name nulls first, rp.title nulls first)
            from public.training_requirements tr
            left join public.departments rd on rd.id = tr.department_id
            left join public.positions rp on rp.id = tr.position_id
            where tr.training_program_id = tp.id
          ), '[]'::json) as requirements
        from public.training_programs tp
        join public.training_types tt on tt.id = tp.training_type_id
        where tp.is_active
        order by tp.title`.execute(db),
      sql<{ training_program_id: string; compliance_status: string; total: string }>`
        select tc.training_program_id, tc.compliance_status, count(*) as total
        from public.v_training_compliance tc
        join public.employees e on e.id = tc.employee_id
        where ${where}
        group by tc.training_program_id, tc.compliance_status`.execute(db),
      sql<{ training_program_id: string; total: string }>`
        select et.training_program_id, count(distinct et.employee_id) as total
        from public.employee_trainings et
        join public.employees e on e.id = et.employee_id
        where et.verification_status = 'verified' and et.status = 'completed' and ${where}
        group by et.training_program_id`.execute(db),
    ]);

    const countsByProgram = new Map<string, ComplianceCounts>();
    for (const row of statuses.rows) {
      if (!isComplianceStatus(row.compliance_status)) continue;
      const counts = countsByProgram.get(row.training_program_id) ?? emptyComplianceCounts();
      counts[row.compliance_status] = Number(row.total);
      countsByProgram.set(row.training_program_id, counts);
    }
    const completedBy = new Map(
      completions.rows.map((row) => [row.training_program_id, Number(row.total)]),
    );

    const data: ProgramCompliance[] = programs.rows.map(({ program, requirements }) => {
      const counts = countsByProgram.get(program.id) ?? emptyComplianceCounts();
      const required = Object.values(counts).reduce((sum, value) => sum + value, 0);
      return {
        program,
        requirements,
        required,
        counts,
        completion_rate: required === 0 ? null : counts.completed / required,
        completed_by: completedBy.get(program.id) ?? 0,
      };
    });
    // Required programs first, the furthest behind at the top; optional ones after, by title.
    data.sort((a, b) => {
      if ((a.completion_rate === null) !== (b.completion_rate === null)) {
        return a.completion_rate === null ? 1 : -1;
      }
      const byRate = (a.completion_rate ?? 0) - (b.completion_rate ?? 0);
      return byRate !== 0 ? byRate : a.program.title.localeCompare(b.program.title);
    });

    const body: TrainingComplianceReport = { data };
    res.json(body);
  });

  router.get('/training/:programId/compliance', staffOnly, async (req, res) => {
    const auth = getAuth(res);
    const programId = parseIdParam(req, 'programId', 'training program');
    const query = programComplianceQuerySchema.parse(req.query);

    const program = await sql<
      ProgramComplianceResponse['program'] & {
        requirements: ProgramComplianceResponse['requirements'];
      }
    >`
      select tp.id, tp.title, tp.provider, tp.description, tt.name as training_type,
        coalesce((
          select json_agg(json_build_object('department', rd.name, 'position', rp.title)
            order by rd.name nulls first, rp.title nulls first)
          from public.training_requirements tr
          left join public.departments rd on rd.id = tr.department_id
          left join public.positions rp on rp.id = tr.position_id
          where tr.training_program_id = tp.id
        ), '[]'::json) as requirements
      from public.training_programs tp
      join public.training_types tt on tt.id = tp.training_type_id
      where tp.id = ${programId}`.execute(db);
    const found = program.rows[0];
    if (!found) throw new AppError('NOT_FOUND', 'The requested training program was not found.');

    const where = sql`tc.training_program_id = ${programId} and ${employeeConditions(auth, query)}`;
    const statusFilter =
      query.status === 'all' ? sql`` : sql`and tc.compliance_status = ${query.status}`;

    const [rows, statusCounts] = await Promise.all([
      sql<ProgramComplianceRow>`
        select ${REPORT_EMPLOYEE} as employee, tc.compliance_status as status,
          (
            select json_build_object('id', t.id, 'status', t.status, 'started_on', t.started_on,
              'completed_on', t.completed_on, 'verification_status', t.verification_status)
            from public.employee_trainings t
            where t.employee_id = e.id and t.training_program_id = tc.training_program_id
              and t.verification_status in ('verified', 'pending', 'changes_requested')
            order by
              case when t.verification_status = 'verified' and t.status = 'completed' then 0
                when t.verification_status <> 'verified' then 1 else 2 end,
              t.completed_on desc nulls last, t.submitted_at desc
            limit 1
          ) as record
        from public.v_training_compliance tc
        join public.employees e on e.id = tc.employee_id
        ${EMPLOYEE_JOINS}
        where ${where} ${statusFilter}
        order by
          case tc.compliance_status when 'missing' then 0 when 'in_progress' then 1
            when 'pending_verification' then 2 else 3 end,
          e.last_name, e.first_name, e.id
        limit ${query.page_size} offset ${(query.page - 1) * query.page_size}`.execute(db),
      sql<{ compliance_status: string; total: string }>`
        select tc.compliance_status, count(*) as total
        from public.v_training_compliance tc
        join public.employees e on e.id = tc.employee_id
        where ${where}
        group by tc.compliance_status`.execute(db),
    ]);

    const counts = emptyComplianceCounts();
    for (const row of statusCounts.rows) {
      if (isComplianceStatus(row.compliance_status))
        counts[row.compliance_status] = Number(row.total);
    }
    const total =
      query.status === 'all'
        ? Object.values(counts).reduce((sum, value) => sum + value, 0)
        : counts[query.status];

    const { requirements, ...programFields } = found;
    const body: ProgramComplianceResponse = {
      program: programFields,
      requirements,
      data: rows.rows,
      meta: { total, page: query.page, page_size: query.page_size, counts },
    };
    res.json(body);
  });

  router.get('/reports/profile-completeness', staffOnly, async (req, res) => {
    const auth = getAuth(res);
    const query = profileCompletenessQuerySchema.parse(req.query);
    const where = employeeConditions(auth, query);
    const narrow: Fragment[] = [];
    if (query.failing) narrow.push(sql`and not ${sql.ref(`pc.${query.failing}`)}`);
    if (query.incomplete) narrow.push(sql`and pc.score < 1`);
    const order = {
      score: sql`pc.score asc, e.last_name asc, e.first_name asc`,
      '-score': sql`pc.score desc, e.last_name asc, e.first_name asc`,
      name: sql`e.last_name asc, e.first_name asc`,
      '-name': sql`e.last_name desc, e.first_name desc`,
    }[query.sort];

    const [rows, count, summary] = await Promise.all([
      sql<CompletenessRow & { score: string | number }>`
        select ${REPORT_EMPLOYEE} as employee, pc.score,
          json_build_object('has_location', pc.has_location,
            'has_verified_skill', pc.has_verified_skill,
            'required_training_complete', pc.required_training_complete,
            'no_expired_certifications', pc.no_expired_certifications) as checks
        from public.v_profile_completeness pc
        join public.employees e on e.id = pc.employee_id
        ${EMPLOYEE_JOINS}
        where ${where} ${sql.join(narrow, sql` `)}
        order by ${order}, e.id
        limit ${query.page_size} offset ${(query.page - 1) * query.page_size}`.execute(db),
      sql<{ total: string }>`
        select count(*) as total
        from public.v_profile_completeness pc
        join public.employees e on e.id = pc.employee_id
        where ${where} ${sql.join(narrow, sql` `)}`.execute(db),
      sql<{
        employees: string;
        complete: string;
        average: number | null;
        has_location: string;
        has_verified_skill: string;
        required_training_complete: string;
        no_expired_certifications: string;
      }>`
        select count(*) as employees,
          count(*) filter (where pc.score = 1) as complete,
          avg(pc.score)::float8 as average,
          count(*) filter (where not pc.has_location) as has_location,
          count(*) filter (where not pc.has_verified_skill) as has_verified_skill,
          count(*) filter (where not pc.required_training_complete) as required_training_complete,
          count(*) filter (where not pc.no_expired_certifications) as no_expired_certifications
        from public.v_profile_completeness pc
        join public.employees e on e.id = pc.employee_id
        where ${where}`.execute(db),
    ]);

    const totals = summary.rows[0];
    const failing = Object.fromEntries(
      COMPLETENESS_CHECKS.map((check) => [check, Number(totals?.[check] ?? 0)]),
    ) as Record<CompletenessCheck, number>;

    const body: ProfileCompletenessResponse = {
      data: rows.rows.map((row) => ({ ...row, score: Number(row.score) })),
      meta: {
        total: Number(count.rows[0]?.total ?? 0),
        page: query.page,
        page_size: query.page_size,
        summary: {
          employees: Number(totals?.employees ?? 0),
          complete: Number(totals?.complete ?? 0),
          average: totals?.average ?? null,
          failing,
        },
      },
    };
    res.json(body);
  });

  return router;
}

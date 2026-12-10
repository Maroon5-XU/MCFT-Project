-- Computed views. Status is derived from dates at query time, so nothing goes stale and no
-- scheduled job is needed. security_invoker makes the views respect the caller's permissions.

create view public.v_certification_status
with (security_invoker = true)
as
select
  c.*,
  ct.name as certification_type_name,
  ct.expiry_warning_days,
  case
    when c.expires_on is null then 'no_expiry'
    when c.expires_on < d.today then 'expired'
    when c.expires_on <= d.today + ct.expiry_warning_days then 'expiring'
    else 'active'
  end as validity_status,
  (c.expires_on - d.today) as days_until_expiry
from public.employee_certifications c
join public.certification_types ct on ct.id = c.certification_type_id
cross join lateral (select public.manila_today() as today) d;

-- Every active employee against every training program that applies to their department
-- or position. Only verified records count as completed.
create view public.v_training_compliance
with (security_invoker = true)
as
with applicable as (
  select distinct e.id as employee_id, tr.training_program_id
  from public.employees e
  join public.training_requirements tr
    on (tr.department_id is null or tr.department_id = e.department_id)
   and (tr.position_id is null or tr.position_id = e.position_id)
  where e.employment_status = 'active'
)
select
  a.employee_id,
  a.training_program_id,
  case
    when exists (
      select 1 from public.employee_trainings t
      where t.employee_id = a.employee_id
        and t.training_program_id = a.training_program_id
        and t.verification_status = 'verified'
        and t.status = 'completed'
    ) then 'completed'
    when exists (
      select 1 from public.employee_trainings t
      where t.employee_id = a.employee_id
        and t.training_program_id = a.training_program_id
        and t.verification_status in ('pending', 'changes_requested')
    ) then 'pending_verification'
    when exists (
      select 1 from public.employee_trainings t
      where t.employee_id = a.employee_id
        and t.training_program_id = a.training_program_id
        and t.verification_status = 'verified'
        and t.status = 'in_progress'
    ) then 'in_progress'
    else 'missing'
  end as compliance_status
from applicable a;

-- Four equal checks per active employee. The score is the share of checks passed (0 to 1).
create view public.v_profile_completeness
with (security_invoker = true)
as
select
  e.id as employee_id,
  checks.has_location,
  checks.has_verified_skill,
  checks.required_training_complete,
  checks.no_expired_certifications,
  round(
    (
      checks.has_location::int
      + checks.has_verified_skill::int
      + checks.required_training_complete::int
      + checks.no_expired_certifications::int
    ) / 4.0,
    2
  ) as score
from public.employees e
cross join lateral (
  select
    e.location_id is not null as has_location,
    exists (
      select 1 from public.employee_skills s
      where s.employee_id = e.id and s.verification_status = 'verified'
    ) as has_verified_skill,
    not exists (
      select 1 from public.v_training_compliance tc
      where tc.employee_id = e.id and tc.compliance_status <> 'completed'
    ) as required_training_complete,
    not exists (
      select 1 from public.v_certification_status cs
      where cs.employee_id = e.id
        and cs.verification_status = 'verified'
        and cs.validity_status = 'expired'
    ) as no_expired_certifications
) checks
where e.employment_status = 'active';

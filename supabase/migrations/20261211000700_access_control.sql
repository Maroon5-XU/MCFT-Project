-- Access control. The Express API is the only path to data:
--   * Row-level security is on for every table, with no policies for Supabase's `anon` and
--     `authenticated` roles, so the public anon key cannot read anything through Supabase's
--     auto-generated REST API.
--   * The API connects as `mcft_api`, which gets explicit table grants and allow-all policies.
--     The role is created without a password; enable it once per environment with
--       alter role mcft_api with login password '<generated secret>';
--   * The audit log is read-only for the API. Rows are written only by the audit trigger.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'mcft_api') then
    create role mcft_api nologin;
  end if;
end;
$$;

grant usage on schema public to mcft_api;
grant usage on schema extensions to mcft_api;
grant execute on function public.manila_today() to mcft_api;

do $$
declare
  t text;
begin
  foreach t in array array[
    'departments', 'positions', 'locations', 'employees', 'app_users', 'manager_scopes',
    'skill_categories', 'skills', 'competency_levels', 'certification_types', 'training_types',
    'training_programs', 'training_requirements',
    'employee_skills', 'employee_certifications', 'employee_trainings', 'audit_log'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);

    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on public.%I from authenticated', t);
    end if;

    if t = 'audit_log' then
      execute format('grant select on public.%I to mcft_api', t);
      execute format(
        'create policy mcft_api_read on public.%I for select to mcft_api using (true)', t
      );
    else
      execute format('grant select, insert, update, delete on public.%I to mcft_api', t);
      execute format(
        'create policy mcft_api_all on public.%I for all to mcft_api using (true) with check (true)',
        t
      );
    end if;
  end loop;
end;
$$;

grant select on public.v_certification_status, public.v_training_compliance,
  public.v_profile_completeness to mcft_api;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.v_certification_status, public.v_training_compliance,
      public.v_profile_completeness from anon;
    alter default privileges in schema public revoke all on tables from anon;
    alter default privileges in schema public revoke all on functions from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.v_certification_status, public.v_training_compliance,
      public.v_profile_completeness from authenticated;
    alter default privileges in schema public revoke all on tables from authenticated;
    alter default privileges in schema public revoke all on functions from authenticated;
  end if;
end;
$$;

revoke execute on function public.audit_row_change() from public;

-- Phase 3 support: display names for the people who submit and review records, and the private
-- storage bucket that holds certification and training evidence.

-- Who an app user is, for "submitted by" and "reviewed by". Users linked to an employee show the
-- employee's name; accounts without one (the system administrator) show their role.
create view public.v_app_user_names
with (security_invoker = true)
as
select
  u.id,
  coalesce(
    e.first_name || ' ' || e.last_name,
    case u.role
      when 'admin' then 'System administrator'
      when 'hr' then 'HR'
      when 'manager' then 'Manager'
      else 'Employee'
    end
  ) as name
from public.app_users u
left join public.employees e on e.id = u.employee_id;

grant select on public.v_app_user_names to mcft_api;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.v_app_user_names from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.v_app_user_names from authenticated;
  end if;
end;
$$;

-- Evidence files. The bucket is private and has no storage policies, so only the API (with the
-- project's secret key) can sign upload and download URLs. Supabase enforces the size limit and
-- file types on upload; the API checks the file's first bytes again before accepting it.
-- Local and CI databases have no storage schema: the bucket is created only on Supabase.
do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('evidence', 'evidence', false, 5242880,
            array['application/pdf', 'image/jpeg', 'image/png'])
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;
end;
$$;

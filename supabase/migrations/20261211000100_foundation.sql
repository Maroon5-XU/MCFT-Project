-- Foundation: extensions, enums and shared trigger helpers.
-- Extensions live in the `extensions` schema, as on Supabase.

create schema if not exists extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create type public.app_role as enum ('employee', 'manager', 'hr', 'admin');
create type public.employment_status as enum ('active', 'inactive');
create type public.verification_status as enum (
  'pending',
  'changes_requested',
  'verified',
  'rejected',
  'superseded',
  'archived'
);
create type public.training_status as enum ('in_progress', 'completed');
create type public.audit_action as enum ('insert', 'update', 'delete');

-- Today's date in the Philippines. Certification and training dates are evaluated against
-- this, never against the server's UTC date.
create or replace function public.manila_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Manila')::date;
$$;

-- Keeps updated_at current and increments version on every real update. The version
-- backs optimistic locking: the API only updates a row whose version matches If-Match.
create or replace function public.touch_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := old.created_at;
  -- A write that changes nothing but bookkeeping (e.g. app_users.last_seen_at) is not an edit:
  -- bumping the version would make an admin's open form fail its If-Match check for no reason.
  if (to_jsonb(new) - 'updated_at' - 'version' - 'last_seen_at')
     = (to_jsonb(old) - 'updated_at' - 'version' - 'last_seen_at') then
    new.updated_at := old.updated_at;
    new.version := old.version;
    return new;
  end if;
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;

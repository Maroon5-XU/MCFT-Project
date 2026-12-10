-- Append-only audit log. Every insert, update and delete on application tables is recorded by
-- trigger, with the acting user and optional reason taken from transaction settings that the
-- API sets on every write:  set_config('app.actor_id', <user id>, true)
--                           set_config('app.reason', <reason>, true)

create table public.audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  -- No foreign key: the trail must survive the user being removed.
  actor_user_id uuid,
  action public.audit_action not null,
  table_name text not null,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  reason text
);
create index audit_log_record_idx on public.audit_log (table_name, record_id, occurred_at desc);
create index audit_log_actor_idx on public.audit_log (actor_user_id, occurred_at desc);
create index audit_log_occurred_at_idx on public.audit_log (occurred_at desc);

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := nullif(current_setting('app.actor_id', true), '')::uuid;
  v_reason text := nullif(current_setting('app.reason', true), '');
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    insert into public.audit_log (actor_user_id, action, table_name, record_id, new_data, reason)
    values (v_actor, 'insert', tg_table_name, (v_new ->> 'id')::uuid, v_new, v_reason);
    return new;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    -- Skip no-op updates that only touched bookkeeping columns.
    if (v_old - 'updated_at' - 'version' - 'last_seen_at')
       = (v_new - 'updated_at' - 'version' - 'last_seen_at') then
      return new;
    end if;
    insert into public.audit_log (actor_user_id, action, table_name, record_id, old_data, new_data, reason)
    values (v_actor, 'update', tg_table_name, (v_new ->> 'id')::uuid, v_old, v_new, v_reason);
    return new;
  else
    v_old := to_jsonb(old);
    insert into public.audit_log (actor_user_id, action, table_name, record_id, old_data, reason)
    values (v_actor, 'delete', tg_table_name, (v_old ->> 'id')::uuid, v_old, v_reason);
    return old;
  end if;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'departments', 'positions', 'locations', 'employees', 'app_users', 'manager_scopes',
    'skill_categories', 'skills', 'competency_levels', 'certification_types', 'training_types',
    'training_programs', 'training_requirements',
    'employee_skills', 'employee_certifications', 'employee_trainings'
  ]
  loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.audit_row_change()',
      t || '_audit', t
    );
  end loop;
end;
$$;

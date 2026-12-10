-- Organisation: departments, positions, locations, employees, app users and manager scope.

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint departments_code_format check (code ~ '^[A-Z0-9_-]{2,20}$'),
  constraint departments_name_length check (char_length(btrim(name)) between 2 and 100)
);
create unique index departments_code_key on public.departments (code);
create unique index departments_name_key on public.departments (lower(name));

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint positions_title_length check (char_length(btrim(title)) between 2 and 100)
);
create unique index positions_title_key on public.positions (lower(title));

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint locations_name_length check (char_length(btrim(name)) between 2 and 100)
);
create unique index locations_name_key on public.locations (lower(name));

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_no text not null,
  first_name text not null,
  middle_name text,
  last_name text not null,
  email extensions.citext,
  department_id uuid not null references public.departments (id) on delete restrict,
  position_id uuid not null references public.positions (id) on delete restrict,
  location_id uuid references public.locations (id) on delete restrict,
  supervisor_id uuid references public.employees (id) on delete set null,
  employment_status public.employment_status not null default 'active',
  hired_on date,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint employees_employee_no_format check (employee_no ~ '^[A-Za-z0-9-]{1,20}$'),
  constraint employees_first_name_length check (char_length(btrim(first_name)) between 1 and 80),
  constraint employees_middle_name_length check (
    middle_name is null or char_length(btrim(middle_name)) between 1 and 80
  ),
  constraint employees_last_name_length check (char_length(btrim(last_name)) between 1 and 80),
  constraint employees_email_format check (
    email is null or email::text ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  constraint employees_not_own_supervisor check (supervisor_id is null or supervisor_id <> id),
  constraint employees_deactivation_consistent check (
    (employment_status = 'inactive') = (deactivated_at is not null)
  )
);
create unique index employees_employee_no_key on public.employees (lower(employee_no));
create unique index employees_email_key on public.employees (email) where email is not null;
create index employees_department_id_idx on public.employees (department_id);
create index employees_position_id_idx on public.employees (position_id);
create index employees_location_id_idx on public.employees (location_id);
create index employees_supervisor_id_idx on public.employees (supervisor_id);
create index employees_status_idx on public.employees (employment_status);
-- Fuzzy name search for the directory and qualified-employee finder.
create index employees_full_name_trgm_idx on public.employees using gin (
  (lower(first_name || ' ' || coalesce(middle_name || ' ', '') || last_name))
  extensions.gin_trgm_ops
);

-- One row per person who can sign in. The id is the Supabase Auth user id.
-- The role lives here, never in the token, so a user cannot change their own role.
create table public.app_users (
  id uuid primary key references auth.users (id) on delete cascade,
  employee_id uuid references public.employees (id) on delete set null,
  role public.app_role not null default 'employee',
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint app_users_employee_role_needs_employee check (
    role <> 'employee' or employee_id is not null
  )
);
create unique index app_users_employee_id_key on public.app_users (employee_id)
  where employee_id is not null;

-- Departments a manager may see. HR and admins see every department.
create table public.manager_scopes (
  user_id uuid not null references public.app_users (id) on delete cascade,
  department_id uuid not null references public.departments (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, department_id)
);
create index manager_scopes_department_id_idx on public.manager_scopes (department_id);

create trigger departments_touch before update on public.departments
  for each row execute function public.touch_row();
create trigger positions_touch before update on public.positions
  for each row execute function public.touch_row();
create trigger locations_touch before update on public.locations
  for each row execute function public.touch_row();
create trigger employees_touch before update on public.employees
  for each row execute function public.touch_row();
create trigger app_users_touch before update on public.app_users
  for each row execute function public.touch_row();

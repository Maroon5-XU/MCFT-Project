-- Competency catalogue: skills, levels, certification types and training programs.

create table public.skill_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint skill_categories_name_length check (char_length(btrim(name)) between 2 and 100),
  constraint skill_categories_description_length check (
    description is null or char_length(description) <= 500
  )
);
create unique index skill_categories_name_key on public.skill_categories (lower(name));

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.skill_categories (id) on delete restrict,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint skills_name_length check (char_length(btrim(name)) between 2 and 100),
  constraint skills_description_length check (
    description is null or char_length(description) <= 500
  )
);
create unique index skills_category_name_key on public.skills (category_id, lower(name));
create index skills_category_id_idx on public.skills (category_id);

create table public.competency_levels (
  id uuid primary key default gen_random_uuid(),
  rank smallint not null,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint competency_levels_rank_range check (rank between 1 and 5),
  constraint competency_levels_name_length check (char_length(btrim(name)) between 2 and 50),
  constraint competency_levels_description_length check (
    description is null or char_length(description) <= 500
  )
);
create unique index competency_levels_rank_key on public.competency_levels (rank);
create unique index competency_levels_name_key on public.competency_levels (lower(name));

create table public.certification_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_issuing_body text,
  requires_expiry boolean not null default true,
  validity_months smallint,
  expiry_warning_days smallint not null default 30,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint certification_types_name_length check (char_length(btrim(name)) between 2 and 150),
  constraint certification_types_issuer_length check (
    default_issuing_body is null or char_length(btrim(default_issuing_body)) between 2 and 150
  ),
  constraint certification_types_validity_range check (
    validity_months is null or validity_months between 1 and 120
  ),
  constraint certification_types_warning_range check (expiry_warning_days between 1 and 365)
);
create unique index certification_types_name_key on public.certification_types (lower(name));

create table public.training_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint training_types_name_length check (char_length(btrim(name)) between 2 and 100)
);
create unique index training_types_name_key on public.training_types (lower(name));

create table public.training_programs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  training_type_id uuid not null references public.training_types (id) on delete restrict,
  provider text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint training_programs_title_length check (char_length(btrim(title)) between 2 and 150),
  constraint training_programs_provider_length check (
    provider is null or char_length(btrim(provider)) between 2 and 150
  ),
  constraint training_programs_description_length check (
    description is null or char_length(description) <= 1000
  )
);
create unique index training_programs_title_key on public.training_programs (lower(title));
create index training_programs_training_type_id_idx on public.training_programs (training_type_id);

-- Who must complete a program. Empty department and position means everyone.
create table public.training_requirements (
  id uuid primary key default gen_random_uuid(),
  training_program_id uuid not null references public.training_programs (id) on delete cascade,
  department_id uuid references public.departments (id) on delete cascade,
  position_id uuid references public.positions (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint training_requirements_scope_key unique nulls not distinct (
    training_program_id, department_id, position_id
  )
);
create index training_requirements_department_id_idx on public.training_requirements (department_id);
create index training_requirements_position_id_idx on public.training_requirements (position_id);

create trigger skill_categories_touch before update on public.skill_categories
  for each row execute function public.touch_row();
create trigger skills_touch before update on public.skills
  for each row execute function public.touch_row();
create trigger competency_levels_touch before update on public.competency_levels
  for each row execute function public.touch_row();
create trigger certification_types_touch before update on public.certification_types
  for each row execute function public.touch_row();
create trigger training_types_touch before update on public.training_types
  for each row execute function public.touch_row();
create trigger training_programs_touch before update on public.training_programs
  for each row execute function public.touch_row();
create trigger training_requirements_touch before update on public.training_requirements
  for each row execute function public.touch_row();

-- Employee skills, certifications and training, stored as versioned records with a
-- verification status. A pending change never overwrites the verified value people search on:
-- approving it marks the old row `superseded` and the new row `verified` in one transaction.
--
-- Partial unique indexes allow at most one verified row and one open (pending or
-- changes_requested) row per employee and skill/certification type.

create table public.employee_skills (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  skill_id uuid not null references public.skills (id) on delete restrict,
  competency_level_id uuid not null references public.competency_levels (id) on delete restrict,
  notes text,
  verification_status public.verification_status not null default 'pending',
  supersedes_id uuid references public.employee_skills (id) on delete set null,
  submitted_by uuid references public.app_users (id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users (id) on delete set null,
  reviewed_at timestamptz,
  review_remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint employee_skills_notes_length check (notes is null or char_length(notes) <= 1000),
  constraint employee_skills_remarks_length check (
    review_remarks is null or char_length(review_remarks) <= 1000
  ),
  constraint employee_skills_reviewed check (
    verification_status = 'pending' or reviewed_at is not null
  ),
  constraint employee_skills_remarks_required check (
    verification_status not in ('rejected', 'changes_requested') or review_remarks is not null
  ),
  constraint employee_skills_not_self_superseding check (supersedes_id is null or supersedes_id <> id)
);
create unique index employee_skills_one_verified_key on public.employee_skills (employee_id, skill_id)
  where verification_status = 'verified';
create unique index employee_skills_one_open_key on public.employee_skills (employee_id, skill_id)
  where verification_status in ('pending', 'changes_requested');
create index employee_skills_employee_id_idx on public.employee_skills (employee_id);
create index employee_skills_search_idx on public.employee_skills (skill_id, competency_level_id)
  where verification_status = 'verified';
create index employee_skills_queue_idx on public.employee_skills (submitted_at)
  where verification_status = 'pending';
create index employee_skills_supersedes_id_idx on public.employee_skills (supersedes_id);

create table public.employee_certifications (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  certification_type_id uuid not null references public.certification_types (id) on delete restrict,
  credential_no text,
  issuing_body text not null,
  issued_on date not null,
  expires_on date,
  evidence_path text,
  verification_status public.verification_status not null default 'pending',
  supersedes_id uuid references public.employee_certifications (id) on delete set null,
  submitted_by uuid references public.app_users (id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users (id) on delete set null,
  reviewed_at timestamptz,
  review_remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint employee_certifications_credential_length check (
    credential_no is null or char_length(btrim(credential_no)) between 1 and 100
  ),
  constraint employee_certifications_issuer_length check (
    char_length(btrim(issuing_body)) between 2 and 150
  ),
  constraint employee_certifications_dates check (expires_on is null or expires_on > issued_on),
  constraint employee_certifications_evidence_length check (
    evidence_path is null or char_length(evidence_path) <= 300
  ),
  constraint employee_certifications_remarks_length check (
    review_remarks is null or char_length(review_remarks) <= 1000
  ),
  constraint employee_certifications_reviewed check (
    verification_status = 'pending' or reviewed_at is not null
  ),
  constraint employee_certifications_remarks_required check (
    verification_status not in ('rejected', 'changes_requested') or review_remarks is not null
  ),
  constraint employee_certifications_not_self_superseding check (
    supersedes_id is null or supersedes_id <> id
  )
);
create unique index employee_certifications_one_verified_key
  on public.employee_certifications (employee_id, certification_type_id)
  where verification_status = 'verified';
create unique index employee_certifications_one_open_key
  on public.employee_certifications (employee_id, certification_type_id)
  where verification_status in ('pending', 'changes_requested');
create index employee_certifications_employee_id_idx on public.employee_certifications (employee_id);
create index employee_certifications_type_idx on public.employee_certifications (certification_type_id);
create index employee_certifications_expiry_idx on public.employee_certifications (expires_on)
  where verification_status = 'verified';
create index employee_certifications_queue_idx on public.employee_certifications (submitted_at)
  where verification_status = 'pending';
create index employee_certifications_supersedes_id_idx
  on public.employee_certifications (supersedes_id);

-- A certification type that requires an expiry date must get one. This spans two tables,
-- so it is a trigger rather than a CHECK constraint.
create or replace function public.check_certification_expiry()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_requires_expiry boolean;
begin
  select requires_expiry into v_requires_expiry
  from public.certification_types
  where id = new.certification_type_id;

  if v_requires_expiry and new.expires_on is null then
    raise exception 'expires_on is required for this certification type'
      using errcode = '23514', constraint = 'employee_certifications_expiry_required';
  end if;
  return new;
end;
$$;

create trigger employee_certifications_expiry_required
  before insert or update of certification_type_id, expires_on on public.employee_certifications
  for each row execute function public.check_certification_expiry();

create table public.employee_trainings (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  training_program_id uuid not null references public.training_programs (id) on delete restrict,
  status public.training_status not null,
  started_on date,
  completed_on date,
  conducting_body text,
  remarks text,
  evidence_path text,
  verification_status public.verification_status not null default 'pending',
  supersedes_id uuid references public.employee_trainings (id) on delete set null,
  submitted_by uuid references public.app_users (id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users (id) on delete set null,
  reviewed_at timestamptz,
  review_remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint employee_trainings_completed_date check (
    status <> 'completed' or completed_on is not null
  ),
  constraint employee_trainings_in_progress_date check (
    status <> 'in_progress' or completed_on is null
  ),
  constraint employee_trainings_date_order check (
    completed_on is null or started_on is null or completed_on >= started_on
  ),
  constraint employee_trainings_body_length check (
    conducting_body is null or char_length(btrim(conducting_body)) between 2 and 150
  ),
  constraint employee_trainings_remarks_length check (remarks is null or char_length(remarks) <= 1000),
  constraint employee_trainings_evidence_length check (
    evidence_path is null or char_length(evidence_path) <= 300
  ),
  constraint employee_trainings_review_remarks_length check (
    review_remarks is null or char_length(review_remarks) <= 1000
  ),
  constraint employee_trainings_reviewed check (
    verification_status = 'pending' or reviewed_at is not null
  ),
  constraint employee_trainings_remarks_required check (
    verification_status not in ('rejected', 'changes_requested') or review_remarks is not null
  ),
  constraint employee_trainings_not_self_superseding check (
    supersedes_id is null or supersedes_id <> id
  )
);
create unique index employee_trainings_one_open_key
  on public.employee_trainings (employee_id, training_program_id)
  where verification_status in ('pending', 'changes_requested');
create index employee_trainings_employee_id_idx on public.employee_trainings (employee_id);
create index employee_trainings_program_idx on public.employee_trainings (training_program_id, status)
  where verification_status = 'verified';
create index employee_trainings_queue_idx on public.employee_trainings (submitted_at)
  where verification_status = 'pending';
create index employee_trainings_supersedes_id_idx on public.employee_trainings (supersedes_id);

create trigger employee_skills_touch before update on public.employee_skills
  for each row execute function public.touch_row();
create trigger employee_certifications_touch before update on public.employee_certifications
  for each row execute function public.touch_row();
create trigger employee_trainings_touch before update on public.employee_trainings
  for each row execute function public.touch_row();

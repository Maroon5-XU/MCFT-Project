-- Synthetic demo data. Every name here is invented; no real MCFT employee data belongs in the
-- repository. Dates are relative to today (Manila), so expiring and expired certifications stay
-- realistic whenever the seed runs. Safe to run only on an empty database.

-- Reference data -----------------------------------------------------------------------------

insert into public.departments (code, name) values
  ('TECH', 'Technical'),
  ('OPS', 'Operations'),
  ('HR', 'Human Resources'),
  ('TRAIN', 'Technical Training'),
  ('FIN', 'Finance'),
  ('SALES', 'Sales'),
  ('PROC', 'Procurement');

insert into public.positions (title) values
  ('Service Technician'),
  ('Senior Service Technician'),
  ('Team Leader'),
  ('Deputy Team Leader'),
  ('Technical Supervisor'),
  ('Technical Manager'),
  ('Service Desk Coordinator'),
  ('Operations Supervisor'),
  ('Operations Manager'),
  ('HR Officer'),
  ('HR Supervisor'),
  ('Technical Trainer'),
  ('Training Assistant'),
  ('Finance Assistant'),
  ('Accounts Payable Supervisor'),
  ('Business Development Executive'),
  ('Supply Chain Assistant');

insert into public.locations (name) values
  ('Head Office'),
  ('Luzon'),
  ('Visayas-Mindanao');

insert into public.competency_levels (rank, name, description) values
  (1, 'Awareness', 'Understands the basics; works only under close supervision.'),
  (2, 'Basic', 'Handles routine tasks with guidance.'),
  (3, 'Proficient', 'Works independently on standard jobs.'),
  (4, 'Advanced', 'Handles complex faults and guides others.'),
  (5, 'Expert', 'Recognised authority; trains and certifies others.');

insert into public.skill_categories (name, description) values
  ('Refrigeration', 'Cold rooms, chillers, freezers and ice machines.'),
  ('Cooking Equipment', 'Combi ovens, fryers, ranges and steam equipment.'),
  ('Electrical', 'Power, controls and electrical safety.'),
  ('Warewashing', 'Commercial dishwashers and glasswashers.'),
  ('Safety', 'Safe work practices on site.'),
  ('Customer Service', 'Communication and service reporting.');

insert into public.skills (category_id, name)
select c.id, s.name
from (values
  ('Refrigeration', 'Refrigerant Handling'),
  ('Refrigeration', 'Cold Room Maintenance'),
  ('Refrigeration', 'Compressor Diagnostics'),
  ('Refrigeration', 'Ice Machine Servicing'),
  ('Cooking Equipment', 'Combi Oven Servicing'),
  ('Cooking Equipment', 'Fryer Maintenance'),
  ('Cooking Equipment', 'Steam Oven Repair'),
  ('Cooking Equipment', 'Gas Range Servicing'),
  ('Electrical', 'Electrical Troubleshooting'),
  ('Electrical', 'Control Board Diagnostics'),
  ('Electrical', 'Electrical Installation'),
  ('Warewashing', 'Commercial Dishwasher Servicing'),
  ('Safety', 'Lockout/Tagout'),
  ('Safety', 'Gas Safety'),
  ('Customer Service', 'Customer Communication'),
  ('Customer Service', 'Service Reporting')
) as s (category, name)
join public.skill_categories c on c.name = s.category;

insert into public.certification_types
  (name, default_issuing_body, requires_expiry, validity_months, expiry_warning_days)
values
  ('EPA Universal Refrigerant Handling', 'EPA', true, 36, 30),
  ('RAC Servicing NC II', 'TESDA', true, 60, 60),
  ('Electrical Installation and Maintenance NC II', 'TESDA', true, 60, 60),
  ('Combi Oven Certified Technician', 'Equipment Manufacturer', true, 24, 30),
  ('Standard First Aid', 'Philippine Red Cross', true, 24, 30),
  ('Basic Occupational Safety and Health', 'DOLE-accredited provider', false, null, 30);

insert into public.training_types (name) values
  ('Technical'), ('Safety'), ('Product'), ('Soft Skills');

insert into public.training_programs (title, training_type_id, provider)
select p.title, t.id, p.provider
from (values
  ('Advanced Commercial Steam Oven Repair', 'Technical', 'Manufacturer Technical Academy'),
  ('Refrigerant Recovery and Recycling', 'Technical', 'MCFT Technical Training'),
  ('Lockout/Tagout Safety', 'Safety', 'MCFT Technical Training'),
  ('Combi Oven Fundamentals', 'Product', 'Manufacturer Technical Academy'),
  ('Customer Service Excellence', 'Soft Skills', 'MCFT Human Resources')
) as p (title, type_name, provider)
join public.training_types t on t.name = p.type_name;

-- Lockout/Tagout for everyone in Technical; refrigerant recovery for every service technician;
-- customer service for everyone.
insert into public.training_requirements (training_program_id, department_id, position_id)
select tp.id, d.id, null
from public.training_programs tp, public.departments d
where tp.title = 'Lockout/Tagout Safety' and d.code = 'TECH';

insert into public.training_requirements (training_program_id, department_id, position_id)
select tp.id, null, p.id
from public.training_programs tp, public.positions p
where tp.title = 'Refrigerant Recovery and Recycling' and p.title = 'Service Technician';

insert into public.training_requirements (training_program_id, department_id, position_id)
select tp.id, null, null
from public.training_programs tp
where tp.title = 'Customer Service Excellence';

-- Employees (40, invented) -----------------------------------------------------------------

insert into public.employees
  (employee_no, first_name, last_name, email, department_id, position_id, location_id, hired_on)
select
  e.employee_no,
  e.first_name,
  e.last_name,
  lower(replace(e.first_name, ' ', '') || '.' || e.last_name || '@example.com'),
  d.id,
  p.id,
  l.id,
  public.manila_today() - e.tenure_days
from (values
  ('T-1001', 'Paolo', 'Dimaculangan', 'TECH', 'Technical Manager', 'Head Office', 4200),
  ('T-1002', 'Ramon', 'Villareal', 'TECH', 'Technical Supervisor', 'Luzon', 3300),
  ('T-1003', 'Lorna', 'Bautista', 'TECH', 'Technical Supervisor', 'Visayas-Mindanao', 2900),
  ('T-1004', 'Jericho', 'Manalastas', 'TECH', 'Team Leader', 'Luzon', 2600),
  ('T-1005', 'Arnel', 'Pascual', 'TECH', 'Team Leader', 'Luzon', 2400),
  ('T-1006', 'Mylene', 'Ocampo', 'TECH', 'Team Leader', 'Visayas-Mindanao', 2100),
  ('T-1007', 'Dennis', 'Lacson', 'TECH', 'Deputy Team Leader', 'Luzon', 1900),
  ('T-1008', 'Gilbert', 'Soriano', 'TECH', 'Deputy Team Leader', 'Visayas-Mindanao', 1700),
  ('T-1009', 'Kristoffer', 'Agbayani', 'TECH', 'Senior Service Technician', 'Luzon', 2200),
  ('T-1010', 'Emmanuel', 'Tolentino', 'TECH', 'Senior Service Technician', 'Luzon', 2000),
  ('T-1011', 'Rhea', 'Magbanua', 'TECH', 'Service Technician', 'Luzon', 1500),
  ('T-1012', 'Joven', 'Esguerra', 'TECH', 'Service Technician', 'Luzon', 1400),
  ('T-1013', 'Mark Anthony', 'Ilagan', 'TECH', 'Service Technician', 'Luzon', 1300),
  ('T-1014', 'Rodel', 'Catapang', 'TECH', 'Service Technician', 'Luzon', 1200),
  ('T-1015', 'Jayson', 'Buenaventura', 'TECH', 'Service Technician', 'Luzon', 1100),
  ('T-1016', 'Noel', 'Sarmiento', 'TECH', 'Service Technician', 'Luzon', 1000),
  ('T-1017', 'Christian', 'Lagman', 'TECH', 'Service Technician', 'Luzon', 900),
  ('T-1018', 'Ariel', 'Mendiola', 'TECH', 'Service Technician', 'Luzon', 800),
  ('T-1019', 'Bryan', 'Quiambao', 'TECH', 'Service Technician', 'Luzon', 700),
  ('T-1020', 'Ronald', 'Dizon', 'TECH', 'Service Technician', 'Visayas-Mindanao', 650),
  ('T-1021', 'Alvin', 'Cabrera', 'TECH', 'Service Technician', 'Visayas-Mindanao', 600),
  ('T-1022', 'Jomar', 'Velasco', 'TECH', 'Service Technician', 'Visayas-Mindanao', 500),
  ('T-1023', 'Ian', 'Panganiban', 'TECH', 'Service Technician', 'Visayas-Mindanao', 400),
  ('T-1024', 'Marvin', 'Salvador', 'TECH', 'Service Technician', 'Visayas-Mindanao', 300),
  ('O-2001', 'Liza', 'Fernandez', 'OPS', 'Operations Manager', 'Head Office', 3800),
  ('O-2002', 'Carmela', 'Aquino', 'OPS', 'Operations Supervisor', 'Head Office', 2500),
  ('O-2003', 'Princess', 'Navarro', 'OPS', 'Service Desk Coordinator', 'Head Office', 900),
  ('O-2004', 'Kevin', 'Alcantara', 'OPS', 'Service Desk Coordinator', 'Head Office', 600),
  ('H-3001', 'Maricel', 'Gatchalian', 'HR', 'HR Supervisor', 'Head Office', 3100),
  ('H-3002', 'Joanna', 'Valdez', 'HR', 'HR Officer', 'Head Office', 1200),
  ('R-3501', 'Ernesto', 'Villanueva', 'TRAIN', 'Technical Trainer', 'Luzon', 3600),
  ('R-3502', 'Abigail', 'Santiago', 'TRAIN', 'Training Assistant', 'Head Office', 700),
  ('F-4001', 'Teresita', 'Mercado', 'FIN', 'Accounts Payable Supervisor', 'Head Office', 2800),
  ('F-4002', 'Janelle', 'Robles', 'FIN', 'Finance Assistant', 'Head Office', 800),
  ('F-4003', 'Vincent', 'Galang', 'FIN', 'Finance Assistant', 'Head Office', 450),
  ('S-5001', 'Patricia', 'Lim', 'SALES', 'Business Development Executive', 'Head Office', 1600),
  ('S-5002', 'Gerald', 'Tan', 'SALES', 'Business Development Executive', 'Visayas-Mindanao', 1000),
  ('P-6001', 'Rowena', 'Castillo', 'PROC', 'Supply Chain Assistant', 'Head Office', 1500),
  ('P-6002', 'Edgar', 'Samonte', 'PROC', 'Supply Chain Assistant', null, 350),
  ('T-1025', 'Romeo', 'Garcia', 'TECH', 'Service Technician', 'Luzon', 200)
) as e (employee_no, first_name, last_name, dept_code, position_title, location_name, tenure_days)
join public.departments d on d.code = e.dept_code
join public.positions p on p.title = e.position_title
left join public.locations l on l.name = e.location_name;

-- Supervisors: technicians report to the team leader at their location; leaders report to
-- their location's supervisor; supervisors report to the technical manager.
update public.employees e set supervisor_id = s.id
from public.employees s
where e.employee_no in ('T-1002', 'T-1003') and s.employee_no = 'T-1001';

update public.employees e set supervisor_id = s.id
from public.employees s
where e.employee_no in ('T-1004', 'T-1005', 'T-1007', 'T-1009', 'T-1010') and s.employee_no = 'T-1002';

update public.employees e set supervisor_id = s.id
from public.employees s
where e.employee_no in ('T-1006', 'T-1008') and s.employee_no = 'T-1003';

update public.employees e set supervisor_id = s.id
from public.employees s
where e.employee_no between 'T-1011' and 'T-1019' and s.employee_no = 'T-1004';

update public.employees e set supervisor_id = s.id
from public.employees s
where e.employee_no between 'T-1020' and 'T-1024' and s.employee_no = 'T-1006';

-- Skills ------------------------------------------------------------------------------------
-- Technical staff get a deterministic spread of skills and levels. hashtext() keeps the data
-- stable between runs without hand-writing hundreds of rows.

insert into public.employee_skills
  (employee_id, skill_id, competency_level_id, verification_status, submitted_at, reviewed_at)
select
  e.id,
  s.id,
  cl.id,
  'verified',
  now() - interval '120 days',
  now() - interval '110 days'
from public.employees e
join public.departments d on d.id = e.department_id and d.code in ('TECH', 'TRAIN')
cross join public.skills s
join public.skill_categories c on c.id = s.category_id
join public.competency_levels cl
  on cl.rank = 1 + abs(hashtext(e.employee_no || ':' || s.name || ':level')) % 5
where c.name <> 'Customer Service'
  and abs(hashtext(e.employee_no || ':' || s.name)) % 3 = 0;

-- Customer-facing skills for operations and sales.
insert into public.employee_skills
  (employee_id, skill_id, competency_level_id, verification_status, submitted_at, reviewed_at)
select e.id, s.id, cl.id, 'verified', now() - interval '90 days', now() - interval '85 days'
from public.employees e
join public.departments d on d.id = e.department_id and d.code in ('OPS', 'SALES')
join public.skills s on s.name in ('Customer Communication', 'Service Reporting')
join public.competency_levels cl
  on cl.rank = 2 + abs(hashtext(e.employee_no || ':' || s.name)) % 3;

-- Pending self-submissions waiting in the review queue.
insert into public.employee_skills
  (employee_id, skill_id, competency_level_id, notes, verification_status, submitted_at)
select e.id, s.id, cl.id, x.notes, 'pending', now() - x.age
from (values
  ('T-1011', 'Combi Oven Servicing', 3, 'Completed 12 combi oven services since June.', interval '2 days'),
  ('T-1020', 'Ice Machine Servicing', 2, 'Shadowed the team leader on six ice machine jobs.', interval '1 day'),
  ('T-1025', 'Refrigerant Handling', 2, 'Passed the in-house refrigerant handling assessment.', interval '5 hours')
) as x (employee_no, skill_name, level_rank, notes, age)
join public.employees e on e.employee_no = x.employee_no
join public.skills s on s.name = x.skill_name
join public.competency_levels cl on cl.rank = x.level_rank
where not exists (
  select 1 from public.employee_skills es
  where es.employee_id = e.id and es.skill_id = s.id and es.verification_status = 'pending'
);

-- Certifications ----------------------------------------------------------------------------
-- Every technician holds the refrigerant certification; issue dates are spread so that most are
-- active, a few are expiring within 30 days and a few have expired.

insert into public.employee_certifications
  (employee_id, certification_type_id, credential_no, issuing_body, issued_on, expires_on,
   verification_status, submitted_at, reviewed_at)
select
  e.id,
  ct.id,
  'EPA-' || replace(e.employee_no, '-', ''),
  'EPA',
  x.expires_on - (ct.validity_months * interval '1 month')::interval,
  x.expires_on,
  'verified',
  now() - interval '200 days',
  now() - interval '195 days'
from public.employees e
join public.positions p on p.id = e.position_id
join public.certification_types ct on ct.name = 'EPA Universal Refrigerant Handling'
cross join lateral (
  select (public.manila_today() + case
    when e.employee_no in ('T-1012', 'T-1021') then -20
    when e.employee_no in ('T-1014', 'T-1018', 'T-1023') then 12
    else 90 + abs(hashtext(e.employee_no || ':epa')) % 700
  end)::date as expires_on
) x
where p.title in ('Service Technician', 'Senior Service Technician', 'Team Leader', 'Deputy Team Leader')
  and e.employee_no <> 'T-1025';

insert into public.employee_certifications
  (employee_id, certification_type_id, issuing_body, issued_on, expires_on,
   verification_status, submitted_at, reviewed_at)
select
  e.id, ct.id, 'TESDA',
  (public.manila_today() - 400 - abs(hashtext(e.employee_no || ':eim')) % 900)::date,
  (public.manila_today() - 400 - abs(hashtext(e.employee_no || ':eim')) % 900 + 1826)::date,
  'verified', now() - interval '150 days', now() - interval '140 days'
from public.employees e
join public.certification_types ct on ct.name = 'Electrical Installation and Maintenance NC II'
where e.employee_no in ('T-1002', 'T-1004', 'T-1005', 'T-1009', 'T-1010', 'T-1013', 'T-1016');

insert into public.employee_certifications
  (employee_id, certification_type_id, issuing_body, issued_on, expires_on,
   verification_status, submitted_at, reviewed_at)
select
  e.id, ct.id, 'Philippine Red Cross',
  (public.manila_today() - 700)::date,
  (public.manila_today() + case when e.employee_no = 'O-2003' then 25 else 30 + abs(hashtext(e.employee_no)) % 200 end)::date,
  'verified', now() - interval '300 days', now() - interval '290 days'
from public.employees e
join public.certification_types ct on ct.name = 'Standard First Aid'
where e.employee_no in ('T-1001', 'T-1002', 'T-1003', 'O-2002', 'O-2003', 'R-3501');

insert into public.employee_certifications
  (employee_id, certification_type_id, issuing_body, issued_on, expires_on,
   verification_status, submitted_at, reviewed_at)
select e.id, ct.id, 'DOLE-accredited provider', (public.manila_today() - 500)::date, null,
  'verified', now() - interval '480 days', now() - interval '470 days'
from public.employees e
join public.certification_types ct on ct.name = 'Basic Occupational Safety and Health'
where e.employee_no in ('T-1001', 'T-1002', 'T-1003', 'R-3501');

-- A pending certification upload for the newest technician.
insert into public.employee_certifications
  (employee_id, certification_type_id, credential_no, issuing_body, issued_on, expires_on,
   verification_status, submitted_at)
select e.id, ct.id, 'EPA-T1025', 'EPA', (public.manila_today() - 10)::date,
  (public.manila_today() - 10 + interval '36 months')::date, 'pending', now() - interval '3 hours'
from public.employees e
join public.certification_types ct on ct.name = 'EPA Universal Refrigerant Handling'
where e.employee_no = 'T-1025';

-- Training ----------------------------------------------------------------------------------

insert into public.employee_trainings
  (employee_id, training_program_id, status, started_on, completed_on, conducting_body,
   verification_status, submitted_at, reviewed_at)
select
  e.id, tp.id, 'completed',
  (public.manila_today() - 200 - abs(hashtext(e.employee_no || tp.title)) % 300)::date,
  (public.manila_today() - 199 - abs(hashtext(e.employee_no || tp.title)) % 300)::date,
  tp.provider, 'verified', now() - interval '100 days', now() - interval '95 days'
from public.employees e
join public.departments d on d.id = e.department_id
join public.training_programs tp on tp.title in ('Lockout/Tagout Safety', 'Refrigerant Recovery and Recycling')
where d.code = 'TECH'
  and e.employee_no not in ('T-1019', 'T-1022', 'T-1024', 'T-1025');

insert into public.employee_trainings
  (employee_id, training_program_id, status, started_on, conducting_body,
   verification_status, submitted_at, reviewed_at)
select e.id, tp.id, 'in_progress', (public.manila_today() - 14)::date, tp.provider,
  'verified', now() - interval '10 days', now() - interval '9 days'
from public.employees e
join public.training_programs tp on tp.title = 'Lockout/Tagout Safety'
where e.employee_no in ('T-1019', 'T-1022');

insert into public.employee_trainings
  (employee_id, training_program_id, status, started_on, completed_on, conducting_body,
   verification_status, submitted_at, reviewed_at)
select e.id, tp.id, 'completed', (public.manila_today() - 60)::date,
  (public.manila_today() - 59)::date, tp.provider, 'verified',
  now() - interval '50 days', now() - interval '48 days'
from public.employees e
join public.training_programs tp on tp.title = 'Customer Service Excellence'
where abs(hashtext(e.employee_no || ':cse')) % 3 <> 0;

insert into public.employee_trainings
  (employee_id, training_program_id, status, started_on, completed_on, conducting_body,
   remarks, verification_status, submitted_at)
select e.id, tp.id, 'completed', (public.manila_today() - 6)::date,
  (public.manila_today() - 4)::date, 'Manufacturer Technical Academy',
  'Passed the practical assessment on the steam oven rig.', 'pending', now() - interval '20 hours'
from public.employees e
join public.training_programs tp on tp.title = 'Advanced Commercial Steam Oven Repair'
where e.employee_no = 'T-1009';

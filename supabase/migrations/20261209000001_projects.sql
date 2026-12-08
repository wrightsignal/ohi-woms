-- Phase 3a: commercial projects, their 6 stages, inspections, crew and GC contacts.
-- Daily logs and files now belong to either a service call or a project.
--
-- Access in short:
--   Admin/Office ("staff"): everything.
--   Field: projects where they're the foreman or on the crew. They see the project,
--          its stages, inspections, GC contacts, logs and files; they can update a
--          stage's status/%/notes, add and edit inspections, log work and upload
--          files. They can't change the project itself.
--   No money lives in any table here (that's Phase 3b, in staff-only tables).

-- Types --------------------------------------------------------------------------------

create type public.project_status as enum ('upcoming', 'active', 'on_hold', 'complete');
create type public.stage_status as enum ('not_started', 'in_progress', 'complete', 'blocked');
create type public.inspection_result as enum ('scheduled', 'passed', 'failed');

-- Tables -------------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  -- Always set by the projects_00_assign_number trigger.
  project_year int not null default 0,
  project_seq int not null default 0,
  project_number text not null default '' unique,
  name text not null check (length(trim(name)) > 0),
  status public.project_status not null default 'upcoming',
  customer_id uuid not null references public.customers (id) on delete restrict, -- the GC
  site_id uuid not null references public.sites (id) on delete restrict,         -- the job address
  job_type text,
  square_feet int check (square_feet > 0),
  permit_obtained boolean not null default false,
  start_date date,
  end_date date,
  foreman_id uuid references public.profiles (id),
  pm_id uuid references public.profiles (id),
  notes text,
  opportunity_id uuid references public.opportunities (id) on delete set null,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_year, project_seq),
  check (end_date is null or start_date is null or end_date >= start_date)
);

comment on column public.projects.project_number is 'YY-P-NNN, restarting each year. Assigned by trigger; never set by hand.';

create table public.project_crew (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  primary key (project_id, user_id)
);

comment on table public.project_crew is 'Field people (besides the foreman) who can see and work a project.';

create table public.project_contacts (
  project_id uuid not null references public.projects (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  primary key (project_id, contact_id)
);

comment on table public.project_contacts is 'Which of the GC''s contacts are on this project.';

create table public.stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  position smallint not null check (position between 1 and 6),
  name text not null,
  status public.stage_status not null default 'not_started',
  percent_complete smallint check (percent_complete between 0 and 100),
  start_date date,
  finish_date date,
  notes text,
  updated_at timestamptz not null default now(),
  unique (project_id, position),
  check (finish_date is null or start_date is null or finish_date >= start_date)
);

comment on table public.stages is 'The 6 fixed stages of every project, created with it.';

create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  stage_id uuid references public.stages (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  scheduled_at timestamptz,
  result public.inspection_result not null default 'scheduled',
  notes text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_customer_id_idx on public.projects (customer_id);
create index projects_site_id_idx on public.projects (site_id);
create index projects_foreman_id_idx on public.projects (foreman_id);
create index projects_pm_id_idx on public.projects (pm_id);
create index projects_opportunity_id_idx on public.projects (opportunity_id);
create index project_crew_user_id_idx on public.project_crew (user_id);
create index project_contacts_contact_id_idx on public.project_contacts (contact_id);
create index inspections_project_id_idx on public.inspections (project_id);
create index inspections_stage_id_idx on public.inspections (stage_id);
create index inspections_scheduled_at_idx on public.inspections (scheduled_at);

alter table public.opportunities
  add column converted_project_id uuid references public.projects (id) on delete set null;
create index opportunities_converted_project_id_idx on public.opportunities (converted_project_id);

-- Daily logs and files: a service call's or a project's, never both.
alter table public.daily_logs
  alter column service_call_id drop not null,
  add column project_id uuid references public.projects (id) on delete cascade,
  add constraint daily_logs_one_owner check (num_nonnulls(service_call_id, project_id) = 1);
alter table public.attachments
  alter column service_call_id drop not null,
  add column project_id uuid references public.projects (id) on delete cascade,
  add constraint attachments_one_owner check (num_nonnulls(service_call_id, project_id) = 1);

create index daily_logs_project_id_idx on public.daily_logs (project_id, log_date desc);
create index attachments_project_id_idx on public.attachments (project_id);

-- Triggers -----------------------------------------------------------------------------

create trigger projects_set_updated_at before update on public.projects
  for each row execute function private.set_updated_at();
create trigger stages_set_updated_at before update on public.stages
  for each row execute function private.set_updated_at();
create trigger inspections_set_updated_at before update on public.inspections
  for each row execute function private.set_updated_at();

-- Project numbers: 26-P-001, 26-P-002, ... restarting each January.
create function private.assign_project_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.project_year := extract(year from private.ohi_today())::int;
  new.project_seq := private.next_counter('project', new.project_year);
  new.project_number := lpad((new.project_year % 100)::text, 2, '0') || '-P-' || lpad(new.project_seq::text, 3, '0');
  return new;
end;
$$;

create trigger projects_00_assign_number
before insert on public.projects
for each row execute function private.assign_project_number();

-- The number never changes once given.
create function private.guard_project_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.project_number is distinct from old.project_number
     or new.project_year is distinct from old.project_year
     or new.project_seq is distinct from old.project_seq
     or new.created_by is distinct from old.created_by then
    raise exception 'A project''s number can''t change' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger projects_10_guard_update
before update on public.projects
for each row execute function private.guard_project_update();

-- Every project gets the same 6 stages. Keep in step with STAGE_NAMES in
-- src/lib/rules/project-progress.ts.
create function private.create_project_stages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stages (project_id, position, name)
  select new.id, s.position, s.name
  from (values
    (1, 'Temp Power and Lighting'),
    (2, 'Rough In'),
    (3, 'Above Ceiling'),
    (4, 'Finish'),
    (5, 'Final Inspection'),
    (6, 'Punch')
  ) as s (position, name);
  return new;
end;
$$;

create trigger projects_20_create_stages
after insert on public.projects
for each row execute function private.create_project_stages();

-- Field users may move a stage's status, % and notes. Names, order, dates and which
-- project it belongs to are the office's.
create function private.guard_stage_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.project_id is distinct from old.project_id
     or new.position is distinct from old.position
     or new.name is distinct from old.name then
    raise exception 'Stages are fixed' using errcode = '42501';
  end if;

  if (select auth.uid()) is null or private.is_staff() then
    return new;
  end if;

  if new.start_date is distinct from old.start_date
     or new.finish_date is distinct from old.finish_date then
    raise exception 'Only the office can change stage dates' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger stages_10_guard_update
before update on public.stages
for each row execute function private.guard_stage_update();

-- Access checks ------------------------------------------------------------------------

-- Is the current user the foreman or on the crew? security definer: reads projects
-- and crew without recursing through their RLS.
create function private.is_on_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.foreman_id = (select auth.uid())
  ) or exists (
    select 1 from public.project_crew c
    where c.project_id = p_project_id and c.user_id = (select auth.uid())
  )
$$;

create function private.can_access_project(p_project_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_staff()
    or (private.is_active_user() and private.is_on_project(p_project_id))
$$;

-- A daily log or file belongs to a service call or a project.
create function private.can_access_job_or_project(p_service_call_id uuid, p_project_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_service_call_id is not null then private.can_access_service_call(p_service_call_id)
    when p_project_id is not null then private.can_access_project(p_project_id)
    else false
  end
$$;

-- Field users also see the GC and job site of their projects.
create or replace function private.can_access_customer(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() or (
    private.is_active_user() and (
      exists (
        select 1 from public.service_calls sc
        where sc.customer_id = p_customer_id
          and private.is_assigned_to_service_call(sc.id)
      ) or exists (
        select 1 from public.projects p
        where p.customer_id = p_customer_id
          and private.is_on_project(p.id)
      )
    )
  )
$$;

create or replace function private.can_access_site(p_site_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() or (
    private.is_active_user() and (
      exists (
        select 1 from public.service_calls sc
        where sc.site_id = p_site_id
          and private.is_assigned_to_service_call(sc.id)
      ) or exists (
        select 1 from public.projects p
        where p.site_id = p_site_id
          and private.is_on_project(p.id)
      )
    )
  )
$$;

-- Storage paths look like service-calls/<id>/<file> or projects/<id>/<file>.
create or replace function private.can_access_job_file(p_object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  parts text[] := string_to_array(p_object_name, '/');
begin
  if array_length(parts, 1) >= 3
     and parts[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if parts[1] = 'service-calls' then
      return private.can_access_service_call(parts[2]::uuid);
    elsif parts[1] = 'projects' then
      return private.can_access_project(parts[2]::uuid);
    end if;
  end if;
  return false;
end;
$$;

grant execute on function
  private.is_on_project(uuid),
  private.can_access_project(uuid),
  private.can_access_job_or_project(uuid, uuid)
to authenticated;

-- Grants -------------------------------------------------------------------------------

revoke all on
  public.projects, public.project_crew, public.project_contacts, public.stages, public.inspections
from anon;

grant select, insert, update, delete on
  public.projects, public.project_crew, public.project_contacts, public.stages, public.inspections
to authenticated, service_role;

-- Row-level security -------------------------------------------------------------------

alter table public.projects enable row level security;
alter table public.project_crew enable row level security;
alter table public.project_contacts enable row level security;
alter table public.stages enable row level security;
alter table public.inspections enable row level security;

-- Projects: everyone on it sees it; only the office creates and edits; admins delete.
create policy "View projects" on public.projects for select to authenticated
  using ((select private.can_access_project(id)));
create policy "Staff add projects" on public.projects for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff edit projects" on public.projects for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Admins delete projects" on public.projects for delete to authenticated
  using ((select private.is_admin()));

create policy "View project crew" on public.project_crew for select to authenticated
  using ((select private.can_access_project(project_id)));
create policy "Staff add crew" on public.project_crew for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff remove crew" on public.project_crew for delete to authenticated
  using ((select private.is_staff()));

create policy "View project contacts" on public.project_contacts for select to authenticated
  using ((select private.can_access_project(project_id)));
create policy "Staff add project contacts" on public.project_contacts for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff remove project contacts" on public.project_contacts for delete to authenticated
  using ((select private.is_staff()));

-- The foreman needs the GC super's phone number on site.
create policy "Field view contacts on their projects" on public.contacts for select to authenticated
  using (exists (
    select 1 from public.project_contacts pc
    where pc.contact_id = contacts.id and (select private.can_access_project(pc.project_id))
  ));

-- Stages: created by trigger, never added or removed by hand. A trigger limits what
-- field users can change.
create policy "View stages" on public.stages for select to authenticated
  using ((select private.can_access_project(project_id)));
create policy "Edit stages on your projects" on public.stages for update to authenticated
  using ((select private.can_access_project(project_id)))
  with check ((select private.can_access_project(project_id)));

-- Inspections: anyone on the project schedules and records them.
create policy "View inspections" on public.inspections for select to authenticated
  using ((select private.can_access_project(project_id)));
create policy "Add inspections on your projects" on public.inspections for insert to authenticated
  with check ((select private.can_access_project(project_id)));
create policy "Edit inspections on your projects" on public.inspections for update to authenticated
  using ((select private.can_access_project(project_id)))
  with check ((select private.can_access_project(project_id)));
create policy "Creators and staff delete inspections" on public.inspections for delete to authenticated
  using (
    (created_by = (select auth.uid()) and (select private.can_access_project(project_id)))
    or (select private.is_staff())
  );

-- Daily logs, mentions and files: same rules as before, for a job or a project.
drop policy "View daily logs" on public.daily_logs;
drop policy "Add daily logs on your jobs" on public.daily_logs;
drop policy "Authors and staff edit daily logs" on public.daily_logs;
drop policy "Authors and staff delete daily logs" on public.daily_logs;
drop policy "View mentions" on public.daily_log_mentions;
drop policy "View attachments" on public.attachments;
drop policy "Add attachments on your jobs" on public.attachments;
drop policy "Uploaders and staff delete attachments" on public.attachments;

create policy "View daily logs" on public.daily_logs for select to authenticated
  using ((select private.can_access_job_or_project(service_call_id, project_id)));
create policy "Add daily logs on your work" on public.daily_logs for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_access_job_or_project(service_call_id, project_id))
  );
create policy "Authors and staff edit daily logs" on public.daily_logs for update to authenticated
  using (
    (author_id = (select auth.uid()) and (select private.can_access_job_or_project(service_call_id, project_id)))
    or (select private.is_staff())
  )
  with check (
    (author_id = (select auth.uid()) and (select private.can_access_job_or_project(service_call_id, project_id)))
    or (select private.is_staff())
  );
create policy "Authors and staff delete daily logs" on public.daily_logs for delete to authenticated
  using (
    (author_id = (select auth.uid()) and (select private.can_access_job_or_project(service_call_id, project_id)))
    or (select private.is_staff())
  );

create policy "View mentions" on public.daily_log_mentions for select to authenticated
  using (exists (
    select 1 from public.daily_logs l
    where l.id = daily_log_id
      and (select private.can_access_job_or_project(l.service_call_id, l.project_id))
  ));

create policy "View attachments" on public.attachments for select to authenticated
  using ((select private.can_access_job_or_project(service_call_id, project_id)));
create policy "Add attachments on your work" on public.attachments for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (select private.can_access_job_or_project(service_call_id, project_id))
  );
create policy "Uploaders and staff delete attachments" on public.attachments for delete to authenticated
  using (
    (uploaded_by = (select auth.uid()) and (select private.can_access_job_or_project(service_call_id, project_id)))
    or (select private.is_staff())
  );

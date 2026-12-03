-- Phase 1: customers and sites, opportunities, service calls, visits, daily logs,
-- @mentions, files, and saved dashboard views.
--
-- Access in short:
--   Admin/Office ("staff"): everything in this migration.
--   Field: only service calls they're assigned to (lead tech on the job, or lead or
--          helper on any of its visits), plus the customer/site of those jobs.
--          They can edit non-financial job fields, log work, and upload files.
--          No opportunities, contacts list, or saved views.

-- Helpers ------------------------------------------------------------------------------

-- "Today" in Cincinnati, not UTC (a 9pm log is still today's log).
create function private.ohi_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/New_York')::date
$$;

grant execute on function private.ohi_today() to authenticated;

-- One counter per scope per year. Hands out numbers atomically, so two people
-- creating jobs at once never get the same number.
create table private.counters (
  scope text not null,
  year int not null,
  last_value int not null default 0,
  primary key (scope, year)
);

create function private.next_counter(p_scope text, p_year int)
returns int
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.counters as c (scope, year, last_value)
  values (p_scope, p_year, 1)
  on conflict (scope, year) do update set last_value = c.last_value + 1
  returning last_value
$$;

-- Customers, sites, contacts --------------------------------------------------------

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  phone text,
  email text,
  billing_address text,
  notes text,
  qbo_customer_id text unique,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.customers is 'Who OHI bills. Links to a QuickBooks Online customer in Phase 2.';

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete restrict,
  name text, -- e.g. "Surgery Center"; optional
  address_line1 text not null check (length(trim(address_line1)) > 0),
  address_line2 text,
  city text not null,
  state text not null default 'OH',
  zip text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.sites is 'Where the work happens. One customer can have many sites.';

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  site_id uuid references public.sites (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  title text,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sites_customer_id_idx on public.sites (customer_id);
create index contacts_customer_id_idx on public.contacts (customer_id);
create index contacts_site_id_idx on public.contacts (site_id);

-- Opportunities ------------------------------------------------------------------------

create type public.opportunity_status as enum ('new', 'quoted', 'approved', 'lost');

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete set null,
  customer_name text not null check (length(trim(customer_name)) > 0),
  contact_name text,
  contact_phone text,
  contact_email text,
  site_id uuid references public.sites (id) on delete set null,
  job_address text,
  description text not null check (length(trim(description)) > 0),
  estimated_value_cents bigint check (estimated_value_cents >= 0),
  lead_source text,
  received_on date not null default private.ohi_today(),
  status public.opportunity_status not null default 'new',
  converted_at timestamptz,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index opportunities_status_idx on public.opportunities (status);
create index opportunities_customer_id_idx on public.opportunities (customer_id);

-- Service calls ------------------------------------------------------------------------

create type public.completion_status as enum ('open', 'in_progress', 'on_hold', 'complete');
create type public.quote_status as enum ('no_quote', 'quote_needed', 'quote_in_draft', 'quote_approved');
create type public.invoicing_status as enum ('not_invoiced', 'ready_to_invoice', 'partially_invoiced', 'fully_invoiced');

create table public.service_calls (
  id uuid primary key default gen_random_uuid(),
  -- Always set by the service_calls_00_assign_number trigger; the defaults only make
  -- these optional for inserts.
  job_year int not null default 0,
  job_seq int not null default 0,
  job_number text not null default '' unique,
  customer_id uuid not null references public.customers (id) on delete restrict,
  site_id uuid not null references public.sites (id) on delete restrict,
  onsite_contact_name text,
  onsite_contact_phone text,
  onsite_contact_email text,
  issue_description text not null check (length(trim(issue_description)) > 0),
  details text,
  lead_tech_id uuid references public.profiles (id),
  completion_status public.completion_status not null default 'open',
  quote_status public.quote_status not null default 'no_quote',
  invoicing_status public.invoicing_status not null default 'not_invoiced',
  flagged boolean not null default false,
  flag_reason text,
  opportunity_id uuid references public.opportunities (id) on delete set null,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_year, job_seq)
);

comment on column public.service_calls.job_number is 'YY-NNNN, restarting each year. Assigned by trigger; never set by hand.';

create index service_calls_customer_id_idx on public.service_calls (customer_id);
create index service_calls_site_id_idx on public.service_calls (site_id);
create index service_calls_lead_tech_id_idx on public.service_calls (lead_tech_id);
create index service_calls_opportunity_id_idx on public.service_calls (opportunity_id);

alter table public.opportunities
  add column converted_service_call_id uuid references public.service_calls (id) on delete set null;

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  service_call_id uuid not null references public.service_calls (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  lead_tech_id uuid not null references public.profiles (id),
  notes text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

comment on table public.visits is 'A scheduled trip to a service call. The dashboard''s Visits column counts these.';

create table public.visit_helpers (
  visit_id uuid not null references public.visits (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  primary key (visit_id, user_id)
);

create index visits_service_call_id_idx on public.visits (service_call_id);
create index visits_lead_tech_id_idx on public.visits (lead_tech_id);
create index visits_starts_at_idx on public.visits (starts_at);
create index visit_helpers_user_id_idx on public.visit_helpers (user_id);

-- Daily logs, mentions, files ----------------------------------------------------------

create table public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  -- Phase 3 adds project_id; exactly one of the two will be required.
  service_call_id uuid not null references public.service_calls (id) on delete cascade,
  log_date date not null default private.ohi_today(),
  body text not null default '',
  author_id uuid not null references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.daily_log_mentions (
  daily_log_id uuid not null references public.daily_logs (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  notified_at timestamptz,
  primary key (daily_log_id, user_id)
);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  service_call_id uuid not null references public.service_calls (id) on delete cascade,
  daily_log_id uuid references public.daily_logs (id) on delete set null,
  storage_path text not null unique,
  file_name text not null,
  content_type text,
  size_bytes bigint,
  uploaded_by uuid not null references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create index daily_logs_service_call_id_idx on public.daily_logs (service_call_id, log_date desc);
create index daily_logs_author_id_idx on public.daily_logs (author_id);
create index daily_log_mentions_user_id_idx on public.daily_log_mentions (user_id);
create index attachments_service_call_id_idx on public.attachments (service_call_id);
create index attachments_daily_log_id_idx on public.attachments (daily_log_id);
create index attachments_uploaded_by_idx on public.attachments (uploaded_by);

-- Saved dashboard views ----------------------------------------------------------------

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  page text not null,
  name text not null check (length(trim(name)) > 0),
  owner_id uuid not null references public.profiles (id) default auth.uid(),
  shared boolean not null default false,
  config jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index saved_views_owner_id_idx on public.saved_views (owner_id);

-- Triggers -----------------------------------------------------------------------------

create trigger customers_set_updated_at before update on public.customers
  for each row execute function private.set_updated_at();
create trigger sites_set_updated_at before update on public.sites
  for each row execute function private.set_updated_at();
create trigger contacts_set_updated_at before update on public.contacts
  for each row execute function private.set_updated_at();
create trigger opportunities_set_updated_at before update on public.opportunities
  for each row execute function private.set_updated_at();
create trigger service_calls_set_updated_at before update on public.service_calls
  for each row execute function private.set_updated_at();
create trigger visits_set_updated_at before update on public.visits
  for each row execute function private.set_updated_at();
create trigger daily_logs_set_updated_at before update on public.daily_logs
  for each row execute function private.set_updated_at();
create trigger saved_views_set_updated_at before update on public.saved_views
  for each row execute function private.set_updated_at();

-- Job numbers: 26-0001, 26-0002, ... restarting each January.
create function private.assign_service_call_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.job_year := extract(year from private.ohi_today())::int;
  new.job_seq := private.next_counter('service_call', new.job_year);
  new.job_number := lpad((new.job_year % 100)::text, 2, '0') || '-' || lpad(new.job_seq::text, 4, '0');
  return new;
end;
$$;

-- Triggers fire in name order: number, then field guard, then invoicing rule.
create trigger service_calls_00_assign_number
before insert on public.service_calls
for each row execute function private.assign_service_call_number();

-- Field users may edit job details, status and the flag, but not who's assigned,
-- which customer/site it is, or anything about billing. They may move the quote
-- status only from "No Quote" to "Quote Needed".
create function private.guard_field_service_call_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or private.is_staff() then
    return new; -- staff, or a server-side task using the secret key
  end if;

  if new.customer_id is distinct from old.customer_id
     or new.site_id is distinct from old.site_id
     or new.lead_tech_id is distinct from old.lead_tech_id
     or new.invoicing_status is distinct from old.invoicing_status
     or new.job_number is distinct from old.job_number
     or new.job_year is distinct from old.job_year
     or new.job_seq is distinct from old.job_seq
     or new.opportunity_id is distinct from old.opportunity_id
     or new.created_by is distinct from old.created_by then
    raise exception 'Only the office can change that on a service call'
      using errcode = '42501';
  end if;

  if new.quote_status is distinct from old.quote_status
     and not (old.quote_status = 'no_quote' and new.quote_status = 'quote_needed') then
    raise exception 'Field users can only mark a job as Quote Needed'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger service_calls_10_guard_field_edits
before update on public.service_calls
for each row execute function private.guard_field_service_call_update();

-- When a job is marked Complete and nothing has been invoiced yet, it's Ready to Invoice.
create function private.mark_ready_to_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.completion_status = 'complete'
     and old.completion_status is distinct from 'complete'
     and new.invoicing_status = 'not_invoiced' then
    new.invoicing_status := 'ready_to_invoice';
  end if;
  return new;
end;
$$;

create trigger service_calls_20_ready_to_invoice
before update on public.service_calls
for each row execute function private.mark_ready_to_invoice();

-- Access checks ------------------------------------------------------------------------

-- Is the current user on this service call (lead on the job, or lead/helper on a visit)?
-- security definer: reads visits and service_calls without recursing through their RLS.
create function private.is_assigned_to_service_call(p_service_call_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.service_calls sc
    where sc.id = p_service_call_id and sc.lead_tech_id = (select auth.uid())
  ) or exists (
    select 1 from public.visits v
    where v.service_call_id = p_service_call_id and v.lead_tech_id = (select auth.uid())
  ) or exists (
    select 1 from public.visit_helpers h
    join public.visits v on v.id = h.visit_id
    where v.service_call_id = p_service_call_id and h.user_id = (select auth.uid())
  )
$$;

create function private.can_access_service_call(p_service_call_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_staff()
    or (private.is_active_user() and private.is_assigned_to_service_call(p_service_call_id))
$$;

-- Field users can see a customer or site only through a job they're assigned to.
create function private.can_access_customer(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() or (
    private.is_active_user() and exists (
      select 1 from public.service_calls sc
      where sc.customer_id = p_customer_id
        and private.is_assigned_to_service_call(sc.id)
    )
  )
$$;

create function private.can_access_site(p_site_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() or (
    private.is_active_user() and exists (
      select 1 from public.service_calls sc
      where sc.site_id = p_site_id
        and private.is_assigned_to_service_call(sc.id)
    )
  )
$$;

-- Storage paths look like service-calls/<service call id>/<file>.
create function private.can_access_job_file(p_object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  parts text[] := string_to_array(p_object_name, '/');
begin
  if array_length(parts, 1) >= 3
     and parts[1] = 'service-calls'
     and parts[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return private.can_access_service_call(parts[2]::uuid);
  end if;
  return false;
end;
$$;

grant execute on function
  private.is_assigned_to_service_call(uuid),
  private.can_access_service_call(uuid),
  private.can_access_customer(uuid),
  private.can_access_site(uuid),
  private.can_access_job_file(text)
to authenticated;

-- Grants -------------------------------------------------------------------------------
-- Supabase doesn't grant new tables to the API roles, so grant explicitly. RLS then
-- decides which rows each signed-in user can touch.

revoke all on
  public.customers, public.sites, public.contacts, public.opportunities,
  public.service_calls, public.visits, public.visit_helpers, public.daily_logs,
  public.daily_log_mentions, public.attachments, public.saved_views
from anon;

grant select, insert, update, delete on
  public.customers, public.sites, public.contacts, public.opportunities,
  public.service_calls, public.visits, public.visit_helpers, public.daily_logs,
  public.daily_log_mentions, public.attachments, public.saved_views
to authenticated, service_role;

-- Row-level security -------------------------------------------------------------------

alter table public.customers enable row level security;
alter table public.sites enable row level security;
alter table public.contacts enable row level security;
alter table public.opportunities enable row level security;
alter table public.service_calls enable row level security;
alter table public.visits enable row level security;
alter table public.visit_helpers enable row level security;
alter table public.daily_logs enable row level security;
alter table public.daily_log_mentions enable row level security;
alter table public.attachments enable row level security;
alter table public.saved_views enable row level security;

-- Customers and sites: staff manage; field see the ones on their jobs.
create policy "View customers" on public.customers for select to authenticated
  using ((select private.can_access_customer(id)));
create policy "Staff add customers" on public.customers for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff edit customers" on public.customers for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff delete customers" on public.customers for delete to authenticated
  using ((select private.is_staff()));

create policy "View sites" on public.sites for select to authenticated
  using ((select private.can_access_site(id)));
create policy "Staff add sites" on public.sites for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff edit sites" on public.sites for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff delete sites" on public.sites for delete to authenticated
  using ((select private.is_staff()));

-- Contacts and opportunities: staff only.
create policy "Staff manage contacts" on public.contacts for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff manage opportunities" on public.opportunities for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- Service calls: staff create; anyone on the job can view and edit (a trigger limits
-- which columns field users may change). Only admins can delete.
create policy "View service calls" on public.service_calls for select to authenticated
  using ((select private.can_access_service_call(id)));
create policy "Staff add service calls" on public.service_calls for insert to authenticated
  with check ((select private.is_staff()));
create policy "Edit service calls on your jobs" on public.service_calls for update to authenticated
  using ((select private.can_access_service_call(id)))
  with check ((select private.can_access_service_call(id)));
create policy "Admins delete service calls" on public.service_calls for delete to authenticated
  using ((select private.is_admin()));

-- Visits: everyone on the job sees them; only the office schedules.
create policy "View visits" on public.visits for select to authenticated
  using ((select private.can_access_service_call(service_call_id)));
create policy "Staff schedule visits" on public.visits for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff edit visits" on public.visits for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff delete visits" on public.visits for delete to authenticated
  using ((select private.is_staff()));

create policy "View visit helpers" on public.visit_helpers for select to authenticated
  using (exists (
    select 1 from public.visits v
    where v.id = visit_id and (select private.can_access_service_call(v.service_call_id))
  ));
create policy "Staff manage visit helpers" on public.visit_helpers for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff remove visit helpers" on public.visit_helpers for delete to authenticated
  using ((select private.is_staff()));

-- Daily logs: anyone on the job reads and writes them, as themselves. Authors (and
-- staff) can fix or remove their own entries.
create policy "View daily logs" on public.daily_logs for select to authenticated
  using ((select private.can_access_service_call(service_call_id)));
create policy "Add daily logs on your jobs" on public.daily_logs for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_access_service_call(service_call_id))
  );
create policy "Authors and staff edit daily logs" on public.daily_logs for update to authenticated
  using (
    (author_id = (select auth.uid()) and (select private.can_access_service_call(service_call_id)))
    or (select private.is_staff())
  )
  with check (
    (author_id = (select auth.uid()) and (select private.can_access_service_call(service_call_id)))
    or (select private.is_staff())
  );
create policy "Authors and staff delete daily logs" on public.daily_logs for delete to authenticated
  using (
    (author_id = (select auth.uid()) and (select private.can_access_service_call(service_call_id)))
    or (select private.is_staff())
  );

create policy "View mentions" on public.daily_log_mentions for select to authenticated
  using (exists (
    select 1 from public.daily_logs l
    where l.id = daily_log_id and (select private.can_access_service_call(l.service_call_id))
  ));
create policy "Log authors add mentions" on public.daily_log_mentions for insert to authenticated
  with check (exists (
    select 1 from public.daily_logs l
    where l.id = daily_log_id and l.author_id = (select auth.uid())
  ));

-- Files: anyone on the job sees and adds them; uploaders and staff remove them.
create policy "View attachments" on public.attachments for select to authenticated
  using ((select private.can_access_service_call(service_call_id)));
create policy "Add attachments on your jobs" on public.attachments for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (select private.can_access_service_call(service_call_id))
  );
create policy "Uploaders and staff delete attachments" on public.attachments for delete to authenticated
  using (
    (uploaded_by = (select auth.uid()) and (select private.can_access_service_call(service_call_id)))
    or (select private.is_staff())
  );

-- Saved views: your own plus shared ones. Only staff use the dashboard.
create policy "View own and shared views" on public.saved_views for select to authenticated
  using ((select private.is_staff()) and (owner_id = (select auth.uid()) or shared));
create policy "Staff save views" on public.saved_views for insert to authenticated
  with check ((select private.is_staff()) and owner_id = (select auth.uid()));
create policy "Owners edit views" on public.saved_views for update to authenticated
  using ((select private.is_staff()) and (owner_id = (select auth.uid()) or (select private.is_admin())))
  with check ((select private.is_staff()) and (owner_id = (select auth.uid()) or (select private.is_admin())));
create policy "Owners delete views" on public.saved_views for delete to authenticated
  using ((select private.is_staff()) and (owner_id = (select auth.uid()) or (select private.is_admin())));

-- Dashboard list ----------------------------------------------------------------------
-- One row per service call with what the Jobs dashboard shows. security_invoker makes
-- it obey the caller's RLS, so field users only ever see their own jobs here too.

create view public.service_call_list
with (security_invoker = true)
as
select
  sc.id,
  sc.job_number,
  sc.job_year,
  sc.job_seq,
  sc.customer_id,
  c.name as customer_name,
  sc.site_id,
  coalesce(nullif(trim(s.name), ''), s.address_line1) as site_label,
  s.address_line1,
  s.city,
  sc.issue_description,
  sc.lead_tech_id,
  p.full_name as lead_tech_name,
  sc.completion_status,
  sc.quote_status,
  sc.invoicing_status,
  sc.flagged,
  sc.flag_reason,
  sc.created_at,
  (select count(*) from public.visits v where v.service_call_id = sc.id)::int as visit_count,
  coalesce(
    (select min(v.starts_at) from public.visits v
      where v.service_call_id = sc.id and v.ends_at >= now()),
    (select max(v.starts_at) from public.visits v
      where v.service_call_id = sc.id)
  ) as scheduled_at
from public.service_calls sc
join public.customers c on c.id = sc.customer_id
join public.sites s on s.id = sc.site_id
left join public.profiles p on p.id = sc.lead_tech_id;

revoke all on public.service_call_list from anon;
grant select on public.service_call_list to authenticated, service_role;

-- File storage -------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('job-files', 'job-files', false, 52428800) -- 50 MB per file
on conflict (id) do nothing;

create policy "View job files" on storage.objects for select to authenticated
  using (bucket_id = 'job-files' and (select private.can_access_job_file(name)));

create policy "Upload job files" on storage.objects for insert to authenticated
  with check (bucket_id = 'job-files' and (select private.can_access_job_file(name)));

create policy "Uploaders and staff delete job files" on storage.objects for delete to authenticated
  using (
    bucket_id = 'job-files'
    and (select private.can_access_job_file(name))
    and (owner_id = (select auth.uid())::text or (select private.is_staff()))
  );

-- Phase 3b: change orders and project finance. Office only.
--
-- Access in short:
--   Admin/Office ("staff"): everything here.
--   Field: nothing. No policies at all on these tables or the bucket. The one thing
--          field users get is the project's % complete (budget-weighted), through
--          public.project_percent_complete(), which returns a single number per
--          project they're on and never a dollar amount.

-- Types --------------------------------------------------------------------------------

create type public.change_order_status as enum ('draft', 'sent', 'approved', 'rejected');

-- Tables -------------------------------------------------------------------------------

-- One row per project, created the first time the office saves it.
create table public.project_financials (
  project_id uuid primary key references public.projects (id) on delete cascade,
  original_contract_cents bigint not null default 0 check (original_contract_cents >= 0),
  billed_to_date_cents bigint not null default 0 check (billed_to_date_cents >= 0),
  open_ar_cents bigint not null default 0 check (open_ar_cents >= 0),
  -- Actual cost spent on approved change orders: the Costs table's CO row.
  co_actual_cost_cents bigint not null default 0 check (co_actual_cost_cents >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.project_financials is 'Office-entered contract, billing and AR numbers for a project. Staff only.';

-- One row per stage, created the first time the office enters a budget.
create table public.stage_budgets (
  stage_id uuid primary key references public.stages (id) on delete cascade,
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  actual_cents bigint not null default 0 check (actual_cents >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.stage_budgets is 'Starting budget and actual cost per stage. Staff only. Budgets weight % complete.';

create table public.change_orders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  -- Always set by the change_orders_00_assign_number trigger.
  seq int not null default 0,
  co_number text not null default '',
  description text not null check (length(trim(description)) > 0),
  gc_co_number text,
  -- Negative for a deduct change order.
  amount_cents bigint not null,
  -- OHI's estimated cost to do the work.
  cost_cents bigint check (cost_cents >= 0),
  due_date date,
  status public.change_order_status not null default 'draft',
  -- The signed PDF (or whatever the GC sent), in the change-order-files bucket.
  file_path text,
  file_name text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, seq)
);

comment on column public.change_orders.co_number is 'CO-001, CO-002, ... per project. Assigned by trigger; never set by hand.';

create index change_orders_project_id_idx on public.change_orders (project_id);

-- Triggers -----------------------------------------------------------------------------

create trigger project_financials_set_updated_at before update on public.project_financials
  for each row execute function private.set_updated_at();
create trigger stage_budgets_set_updated_at before update on public.stage_budgets
  for each row execute function private.set_updated_at();
create trigger change_orders_set_updated_at before update on public.change_orders
  for each row execute function private.set_updated_at();

create function private.assign_change_order_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.seq := private.next_counter('change_order:' || new.project_id::text, 0);
  new.co_number := 'CO-' || lpad(new.seq::text, 3, '0');
  return new;
end;
$$;

create trigger change_orders_00_assign_number
before insert on public.change_orders
for each row execute function private.assign_change_order_number();

create function private.guard_change_order_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.co_number is distinct from old.co_number
     or new.seq is distinct from old.seq
     or new.project_id is distinct from old.project_id then
    raise exception 'A change order''s number and project can''t change' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger change_orders_10_guard_update
before update on public.change_orders
for each row execute function private.guard_change_order_update();

-- % complete ---------------------------------------------------------------------------

-- Each stage counts by its budget; with no budgets entered, every stage counts the same.
-- Not Started = 0, Complete = 100, In Progress/Blocked = the entered %.
-- Keep in step with projectPercentComplete() in src/lib/rules/project-progress.ts.
-- security definer so field users get the % without reading any budget. Only projects
-- the caller can see come back.
create function public.project_percent_complete(p_project_ids uuid[])
returns table (project_id uuid, percent int)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select
      st.project_id,
      case st.status
        when 'complete' then 1.0
        when 'not_started' then 0.0
        else least(1.0, greatest(0.0, coalesce(st.percent_complete, 0) / 100.0))
      end as frac,
      greatest(coalesce(b.budget_cents, 0), 0)::numeric as budget
    from public.stages st
    left join public.stage_budgets b on b.stage_id = st.id
    where st.project_id = any (p_project_ids)
      and private.can_access_project(st.project_id)
  )
  select
    s.project_id,
    round(100 * case
      when sum(s.budget) = 0 then avg(s.frac)
      else sum(s.frac * s.budget) / sum(s.budget)
    end)::int
  from s
  group by s.project_id
$$;

revoke execute on function public.project_percent_complete(uuid[]) from public, anon;
grant execute on function public.project_percent_complete(uuid[]) to authenticated;

-- Grants -------------------------------------------------------------------------------

revoke all on public.project_financials, public.stage_budgets, public.change_orders from anon;

grant select, insert, update, delete on
  public.project_financials, public.stage_budgets, public.change_orders
to authenticated, service_role;

-- Row-level security: staff only, no field policies --------------------------------------

alter table public.project_financials enable row level security;
alter table public.stage_budgets enable row level security;
alter table public.change_orders enable row level security;

create policy "Staff manage project financials" on public.project_financials for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff manage stage budgets" on public.stage_budgets for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff manage change orders" on public.change_orders for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- Storage: change order PDFs, staff only. Paths: <project_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('change-order-files', 'change-order-files', false, 26214400) -- 25 MB per file
on conflict (id) do nothing;

create policy "Staff view change order files" on storage.objects for select to authenticated
  using (bucket_id = 'change-order-files' and (select private.is_staff()));
create policy "Staff upload change order files" on storage.objects for insert to authenticated
  with check (bucket_id = 'change-order-files' and (select private.is_staff()));
create policy "Staff delete change order files" on storage.objects for delete to authenticated
  using (bucket_id = 'change-order-files' and (select private.is_staff()));

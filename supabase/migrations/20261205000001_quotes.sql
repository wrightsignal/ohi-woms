-- Phase 2a: quotes on service calls.
--
-- Access in short:
--   Admin/Office ("staff"): everything here.
--   Field: nothing. These tables hold dollar amounts, so field users have no policy at all.
--
-- Lines are free text (description, quantity, rate). No item catalog.
-- Only draft quotes can be edited. Sent, approved and rejected quotes are kept as they
-- were; "Revise" copies one into a new draft and marks the original Revised.

create type public.quote_state as enum ('draft', 'sent', 'approved', 'rejected', 'revised');

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  service_call_id uuid not null references public.service_calls (id) on delete cascade,
  -- Always set by the quotes_00_assign_number trigger; the defaults only make these
  -- optional for inserts.
  seq int not null default 0,
  quote_number text not null default '' unique,
  status public.quote_state not null default 'draft',
  scope text,
  notes text,
  valid_until date,
  subtotal_cents bigint not null default 0,
  revises_quote_id uuid references public.quotes (id) on delete set null,
  sent_at timestamptz,
  approved_at timestamptz,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (service_call_id, seq)
);

comment on table public.quotes is 'Quotes for a service call. Staff only: field users never see dollar amounts.';
comment on column public.quotes.quote_number is '<job number>-Q<n>, e.g. 26-0042-Q1. Assigned by trigger.';
comment on column public.quotes.subtotal_cents is 'Sum of line amounts, kept in sync by trigger. Sales tax is added by QuickBooks at invoicing.';

-- A job can have only one approved quote: it's the price invoices are measured against.
create unique index quotes_one_approved_per_service_call
  on public.quotes (service_call_id) where status = 'approved';
create index quotes_revises_quote_id_idx on public.quotes (revises_quote_id);
create index quotes_created_by_idx on public.quotes (created_by);

create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  position int not null,
  description text not null check (length(trim(description)) > 0),
  quantity numeric(12, 3) not null check (quantity > 0),
  rate_cents bigint not null,
  -- Same rule as lineAmount() in src/lib/rules/money.ts: quantity x rate, to the cent.
  amount_cents bigint generated always as (round(quantity * rate_cents)::bigint) stored,
  created_at timestamptz not null default now()
);

create index quote_lines_quote_id_idx on public.quote_lines (quote_id, position);

create table public.quote_sends (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  sent_by uuid not null references public.profiles (id) default auth.uid(),
  sent_at timestamptz not null default now(),
  recipients jsonb not null,
  subject text
);

comment on table public.quote_sends is 'Each time a quote PDF was emailed from the system, and to whom.';

create index quote_sends_quote_id_idx on public.quote_sends (quote_id);
create index quote_sends_sent_by_idx on public.quote_sends (sent_by);

-- Triggers -----------------------------------------------------------------------------

create trigger quotes_set_updated_at before update on public.quotes
  for each row execute function private.set_updated_at();

-- Quote numbers: the job's number plus Q1, Q2, ... per job.
create function private.assign_quote_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_number text;
begin
  select sc.job_number into v_job_number
  from public.service_calls sc
  where sc.id = new.service_call_id;

  new.seq := private.next_counter('quote:' || new.service_call_id::text, 0);
  new.quote_number := v_job_number || '-Q' || new.seq;
  return new;
end;
$$;

create trigger quotes_00_assign_number
before insert on public.quotes
for each row execute function private.assign_quote_number();

-- Only drafts can be edited, and status moves one way:
--   draft -> sent | approved | rejected
--   sent  -> approved | rejected | revised
--   approved | rejected -> revised
-- Keep in step with nextQuoteStates() in src/lib/rules/quotes.ts.
create function private.guard_quote_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.service_call_id is distinct from old.service_call_id
     or new.seq is distinct from old.seq
     or new.quote_number is distinct from old.quote_number
     or new.created_by is distinct from old.created_by then
    raise exception 'A quote''s job and number can''t change';
  end if;

  if old.status <> 'draft' and (
       new.scope is distinct from old.scope
       or new.notes is distinct from old.notes
       or new.valid_until is distinct from old.valid_until
       or new.subtotal_cents is distinct from old.subtotal_cents) then
    raise exception 'Only draft quotes can be edited. Revise it instead.';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft' and new.status in ('sent', 'approved', 'rejected'))
      or (old.status = 'sent' and new.status in ('approved', 'rejected', 'revised'))
      or (old.status in ('approved', 'rejected') and new.status = 'revised')
    ) then
      raise exception 'A % quote can''t be marked %', old.status, new.status;
    end if;

    if new.status = 'sent' then
      new.sent_at := coalesce(new.sent_at, now());
    elsif new.status = 'approved' then
      new.approved_at := now();
    end if;
  end if;

  return new;
end;
$$;

create trigger quotes_10_guard_update
before update on public.quotes
for each row execute function private.guard_quote_update();

-- Lines can only change while their quote is a draft. (When a quote or its job is
-- deleted, the parent row is already gone, so the cascade is allowed.)
create function private.guard_quote_line_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.quote_state;
begin
  select q.status into v_status
  from public.quotes q
  where q.id = coalesce(new.quote_id, old.quote_id);

  if v_status is not null and v_status <> 'draft' then
    raise exception 'Only draft quotes can be edited. Revise it instead.';
  end if;

  if tg_op = 'UPDATE' and new.quote_id is distinct from old.quote_id then
    raise exception 'A line can''t move to another quote';
  end if;

  return coalesce(new, old);
end;
$$;

create trigger quote_lines_10_guard
before insert or update or delete on public.quote_lines
for each row execute function private.guard_quote_line_change();

-- Keep quotes.subtotal_cents equal to the sum of its lines.
create function private.sync_quote_subtotal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_quote_id uuid := coalesce(new.quote_id, old.quote_id);
begin
  update public.quotes q
  set subtotal_cents = (
    select coalesce(sum(l.amount_cents), 0)
    from public.quote_lines l
    where l.quote_id = v_quote_id
  )
  where q.id = v_quote_id;
  return null;
end;
$$;

create trigger quote_lines_20_sync_subtotal
after insert or update or delete on public.quote_lines
for each row execute function private.sync_quote_subtotal();

-- The job's Quote status follows its quotes:
--   any approved          -> Quote Approved
--   any draft or sent     -> Quote in Draft
--   only declined/revised -> No Quote (the customer said no)
--   none left             -> Quote Needed (someone started one, so it was needed)
-- Keep in step with jobQuoteStatus() in src/lib/rules/quotes.ts.
-- security definer: updates the job without tripping the field-edit guard or RLS.
create function private.sync_service_call_quote_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job uuid := coalesce(new.service_call_id, old.service_call_id);
  v_status public.quote_status;
begin
  select case
    when coalesce(bool_or(q.status = 'approved'), false) then 'quote_approved'
    when coalesce(bool_or(q.status in ('draft', 'sent')), false) then 'quote_in_draft'
    when count(*) > 0 then 'no_quote'
    else 'quote_needed'
  end::public.quote_status
  into v_status
  from public.quotes q
  where q.service_call_id = v_job;

  update public.service_calls sc
  set quote_status = v_status
  where sc.id = v_job and sc.quote_status is distinct from v_status;

  return null;
end;
$$;

create trigger quotes_20_sync_job_quote_status
after insert or delete or update of status on public.quotes
for each row execute function private.sync_service_call_quote_status();

-- Saving and revising --------------------------------------------------------------------
-- One call each, so a quote and its lines always save together.
-- security invoker: the caller's RLS applies, plus an explicit staff check.

-- p_lines: [{"description": "...", "quantity": 1.5, "rate_cents": 9500}, ...]
-- Leave p_quote_id out to create a new quote.
create function public.save_quote(
  p_service_call_id uuid,
  p_lines jsonb,
  p_quote_id uuid default null,
  p_scope text default null,
  p_notes text default null,
  p_valid_until date default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_staff() then
    raise exception 'Only the office can edit quotes' using errcode = '42501';
  end if;

  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'A quote needs at least one line';
  end if;

  if p_quote_id is null then
    insert into public.quotes (service_call_id, scope, notes, valid_until)
    values (p_service_call_id, p_scope, p_notes, p_valid_until)
    returning id into v_id;
  else
    update public.quotes
    set scope = p_scope, notes = p_notes, valid_until = p_valid_until
    where id = p_quote_id and service_call_id = p_service_call_id and status = 'draft'
    returning id into v_id;

    if v_id is null then
      raise exception 'Only draft quotes can be edited. Revise it instead.';
    end if;

    delete from public.quote_lines where quote_id = v_id;
  end if;

  insert into public.quote_lines (quote_id, position, description, quantity, rate_cents)
  select v_id, l.ord::int, l.value ->> 'description', (l.value ->> 'quantity')::numeric,
         (l.value ->> 'rate_cents')::bigint
  from jsonb_array_elements(p_lines) with ordinality as l (value, ord);

  return v_id;
end;
$$;

-- Copy a sent, approved or declined quote into a new draft and mark the original Revised.
create function public.revise_quote(p_quote_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_new uuid;
begin
  if not private.is_staff() then
    raise exception 'Only the office can revise quotes' using errcode = '42501';
  end if;

  insert into public.quotes (service_call_id, scope, notes, valid_until, revises_quote_id)
  select q.service_call_id, q.scope, q.notes, q.valid_until, q.id
  from public.quotes q
  where q.id = p_quote_id and q.status in ('sent', 'approved', 'rejected')
  returning id into v_new;

  if v_new is null then
    raise exception 'Only sent, approved or declined quotes can be revised';
  end if;

  insert into public.quote_lines (quote_id, position, description, quantity, rate_cents)
  select v_new, l.position, l.description, l.quantity, l.rate_cents
  from public.quote_lines l
  where l.quote_id = p_quote_id;

  update public.quotes set status = 'revised' where id = p_quote_id;

  return v_new;
end;
$$;

revoke execute on function
  public.save_quote(uuid, jsonb, uuid, text, text, date),
  public.revise_quote(uuid)
from public, anon;
grant execute on function
  public.save_quote(uuid, jsonb, uuid, text, text, date),
  public.revise_quote(uuid)
to authenticated, service_role;

-- Grants + row-level security -----------------------------------------------------------

revoke all on public.quotes, public.quote_lines, public.quote_sends from anon;
grant select, insert, update, delete on public.quotes, public.quote_lines, public.quote_sends
  to authenticated, service_role;

alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;
alter table public.quote_sends enable row level security;

-- Staff only. Field users have no policy, so they see no rows at all.
create policy "Staff view quotes" on public.quotes for select to authenticated
  using ((select private.is_staff()));
create policy "Staff add quotes" on public.quotes for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff edit quotes" on public.quotes for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff delete draft quotes" on public.quotes for delete to authenticated
  using ((select private.is_staff()) and status = 'draft');

create policy "Staff manage quote lines" on public.quote_lines for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff view quote sends" on public.quote_sends for select to authenticated
  using ((select private.is_staff()));
create policy "Staff record quote sends" on public.quote_sends for insert to authenticated
  with check ((select private.is_staff()) and sent_by = (select auth.uid()));

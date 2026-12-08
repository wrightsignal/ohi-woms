-- Change orders are built like quotes: scope, free-text lines (description, qty, rate),
-- notes, a PDF, and an optional email to the GC. The CO's amount is the total of its
-- lines. Office only, like the rest of project money.
--
-- Editing: the document (description, scope, lines, notes, due date, GC CO #) can change
-- while the CO is a draft or sent. Approved and rejected COs are locked until the office
-- moves them back to draft. Our cost and the signed copy can change at any time.

alter table public.change_orders
  alter column amount_cents set default 0,
  add column scope text,
  add column notes text,
  add column sent_at timestamptz,
  add column approved_at timestamptz;

comment on column public.change_orders.amount_cents is 'Total of the CO''s lines, kept in sync by trigger. Negative for a deduct.';

create table public.change_order_lines (
  id uuid primary key default gen_random_uuid(),
  change_order_id uuid not null references public.change_orders (id) on delete cascade,
  position int not null,
  description text not null check (length(trim(description)) > 0),
  quantity numeric(12, 3) not null check (quantity > 0),
  rate_cents bigint not null,
  -- Same rule as lineAmount() in src/lib/rules/money.ts.
  amount_cents bigint generated always as (round(quantity * rate_cents)::bigint) stored,
  created_at timestamptz not null default now()
);

create index change_order_lines_change_order_id_idx on public.change_order_lines (change_order_id, position);

create table public.change_order_sends (
  id uuid primary key default gen_random_uuid(),
  change_order_id uuid not null references public.change_orders (id) on delete cascade,
  sent_by uuid not null references public.profiles (id) default auth.uid(),
  sent_at timestamptz not null default now(),
  recipients jsonb not null,
  subject text
);

comment on table public.change_order_sends is 'Each time a change order PDF was emailed from the system, and to whom.';

create index change_order_sends_change_order_id_idx on public.change_order_sends (change_order_id);
create index change_order_sends_sent_by_idx on public.change_order_sends (sent_by);

-- Existing change orders (entered as a single amount) become one line each.
insert into public.change_order_lines (change_order_id, position, description, quantity, rate_cents)
select co.id, 1, co.description, 1, co.amount_cents
from public.change_orders co;

-- Triggers -----------------------------------------------------------------------------

-- Record when a CO was first sent and when it was approved.
create function private.stamp_change_order_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'sent' then
      new.sent_at := coalesce(new.sent_at, now());
    elsif new.status = 'approved' then
      new.approved_at := now();
    elsif new.status = 'draft' then
      new.approved_at := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger change_orders_20_stamp_status
before update on public.change_orders
for each row execute function private.stamp_change_order_status();

-- Lines are locked once the CO is approved or rejected. (When a CO or its project is
-- deleted, the parent row is already gone, so the cascade is allowed.)
create function private.guard_change_order_line_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.change_order_status;
begin
  select co.status into v_status
  from public.change_orders co
  where co.id = coalesce(new.change_order_id, old.change_order_id);

  if v_status in ('approved', 'rejected') then
    raise exception 'Move the change order back to draft to edit it';
  end if;

  if tg_op = 'UPDATE' and new.change_order_id is distinct from old.change_order_id then
    raise exception 'A line can''t move to another change order';
  end if;

  return coalesce(new, old);
end;
$$;

create trigger change_order_lines_10_guard
before insert or update or delete on public.change_order_lines
for each row execute function private.guard_change_order_line_change();

-- Keep change_orders.amount_cents equal to the sum of its lines.
create function private.sync_change_order_amount()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := coalesce(new.change_order_id, old.change_order_id);
begin
  update public.change_orders co
  set amount_cents = (
    select coalesce(sum(l.amount_cents), 0)
    from public.change_order_lines l
    where l.change_order_id = v_id
  )
  where co.id = v_id;
  return null;
end;
$$;

create trigger change_order_lines_20_sync_amount
after insert or update or delete on public.change_order_lines
for each row execute function private.sync_change_order_amount();

-- Saving -------------------------------------------------------------------------------
-- One call, so a change order and its lines always save together.
-- security invoker: the caller's RLS applies, plus an explicit staff check.

-- p_lines: [{"description": "...", "quantity": 1.5, "rate_cents": 9500}, ...]
-- Leave p_change_order_id out to create a new change order.
create function public.save_change_order(
  p_project_id uuid,
  p_description text,
  p_lines jsonb,
  p_change_order_id uuid default null,
  p_gc_co_number text default null,
  p_due_date date default null,
  p_scope text default null,
  p_notes text default null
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
    raise exception 'Only the office can edit change orders' using errcode = '42501';
  end if;

  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'A change order needs at least one line';
  end if;

  if p_change_order_id is null then
    insert into public.change_orders (project_id, description, gc_co_number, due_date, scope, notes)
    values (p_project_id, p_description, p_gc_co_number, p_due_date, p_scope, p_notes)
    returning id into v_id;
  else
    update public.change_orders
    set description = p_description, gc_co_number = p_gc_co_number, due_date = p_due_date,
        scope = p_scope, notes = p_notes
    where id = p_change_order_id and project_id = p_project_id and status in ('draft', 'sent')
    returning id into v_id;

    if v_id is null then
      raise exception 'Move the change order back to draft to edit it';
    end if;

    delete from public.change_order_lines where change_order_id = v_id;
  end if;

  insert into public.change_order_lines (change_order_id, position, description, quantity, rate_cents)
  select v_id, l.ord::int, l.value ->> 'description', (l.value ->> 'quantity')::numeric,
         (l.value ->> 'rate_cents')::bigint
  from jsonb_array_elements(p_lines) with ordinality as l (value, ord);

  return v_id;
end;
$$;

revoke execute on function
  public.save_change_order(uuid, text, jsonb, uuid, text, date, text, text)
from public, anon;
grant execute on function
  public.save_change_order(uuid, text, jsonb, uuid, text, date, text, text)
to authenticated, service_role;

-- Grants + row-level security: staff only, no field policies ------------------------------

revoke all on public.change_order_lines, public.change_order_sends from anon;
grant select, insert, update, delete on public.change_order_lines, public.change_order_sends
  to authenticated, service_role;

alter table public.change_order_lines enable row level security;
alter table public.change_order_sends enable row level security;

create policy "Staff manage change order lines" on public.change_order_lines for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff view change order sends" on public.change_order_sends for select to authenticated
  using ((select private.is_staff()));
create policy "Staff record change order sends" on public.change_order_sends for insert to authenticated
  with check ((select private.is_staff()) and sent_by = (select auth.uid()));

-- Change orders and project finance: numbering, % complete, and that field users
-- never see a dollar.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

-- Fixtures (as postgres, bypassing RLS). Everything rolls back at the end.
truncate public.profiles cascade;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'office@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'foreman@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'other@test.local');

insert into public.profiles (id, full_name, email, position, role) values
  ('00000000-0000-0000-0000-0000000000c1', 'Olive Office',  'office@test.local',  'office',     'office'),
  ('00000000-0000-0000-0000-0000000000c2', 'Frank Foreman', 'foreman@test.local', 'foreman',    'field'),
  ('00000000-0000-0000-0000-0000000000c3', 'Otto Other',    'other@test.local',   'technician', 'field');

insert into public.customers (id, name) values ('00000000-0000-0000-0000-00000000c301', 'Big GC Inc');
insert into public.sites (id, customer_id, address_line1, city) values
  ('00000000-0000-0000-0000-00000000d301', '00000000-0000-0000-0000-00000000c301', '500 Vine St', 'Cincinnati');
insert into public.projects (id, name, customer_id, site_id, foreman_id) values
  ('00000000-0000-0000-0000-00000000e301', 'Vine St Fit-Out',
   '00000000-0000-0000-0000-00000000c301', '00000000-0000-0000-0000-00000000d301',
   '00000000-0000-0000-0000-0000000000c2'),
  ('00000000-0000-0000-0000-00000000e302', 'Main St Office',
   '00000000-0000-0000-0000-00000000c301', '00000000-0000-0000-0000-00000000d301', null);

-- Stage 1 complete, stage 2 at 50%, the rest not started.
update public.stages set status = 'complete' where project_id = '00000000-0000-0000-0000-00000000e301' and position = 1;
update public.stages set status = 'in_progress', percent_complete = 50
  where project_id = '00000000-0000-0000-0000-00000000e301' and position = 2;

-- Office ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);

select is(
  (select percent from public.project_percent_complete(array['00000000-0000-0000-0000-00000000e301'::uuid])),
  25,
  'with no budgets every stage counts the same: (100 + 50) / 6 = 25%'
);

select lives_ok(
  $$insert into public.change_orders (project_id, description, amount_cents)
    values ('00000000-0000-0000-0000-00000000e301', 'Add 4 circuits', 250000),
           ('00000000-0000-0000-0000-00000000e301', 'Delete 2 fixtures', -40000),
           ('00000000-0000-0000-0000-00000000e302', 'Extra panel', 900000)$$,
  'office can add change orders, including deducts'
);
select is(
  (select string_agg(co_number, ',' order by seq) from public.change_orders
    where project_id = '00000000-0000-0000-0000-00000000e301'),
  'CO-001,CO-002',
  'change orders are numbered CO-001, CO-002 within a project'
);
select is(
  (select co_number from public.change_orders where project_id = '00000000-0000-0000-0000-00000000e302'),
  'CO-001',
  'and each project starts at CO-001'
);
select throws_ok(
  $$update public.change_orders set co_number = 'CO-999'
    where project_id = '00000000-0000-0000-0000-00000000e302'$$,
  '42501', null,
  'a change order number never changes'
);
select lives_ok(
  $$update public.change_orders set status = 'approved'
    where project_id = '00000000-0000-0000-0000-00000000e301' and seq = 1$$,
  'office can approve a change order'
);

-- Built like a quote: lines, total kept in sync.
select lives_ok(
  $$select public.save_change_order(
    '00000000-0000-0000-0000-00000000e301', 'Owner changes',
    '[{"description": "Add receptacles", "quantity": 2, "rate_cents": 10000},
      {"description": "Credit: delete fixture", "quantity": 1, "rate_cents": -5000}]'::jsonb)$$,
  'office can build a change order with lines'
);
select is(
  (select amount_cents from public.change_orders
    where project_id = '00000000-0000-0000-0000-00000000e301' and description = 'Owner changes'),
  15000::bigint,
  'a change order''s amount is the total of its lines, deducts included'
);
select throws_ok(
  $$insert into public.change_order_lines (change_order_id, position, description, quantity, rate_cents)
    select id, 9, 'Sneaky add', 1, 100 from public.change_orders
    where project_id = '00000000-0000-0000-0000-00000000e301' and status = 'approved'$$,
  'P0001', null,
  'an approved change order''s lines are locked'
);
select lives_ok(
  $$update public.change_orders set status = 'sent'
    where project_id = '00000000-0000-0000-0000-00000000e301' and description = 'Owner changes'$$,
  'office can mark a change order sent'
);
select isnt(
  (select sent_at from public.change_orders
    where project_id = '00000000-0000-0000-0000-00000000e301' and description = 'Owner changes'),
  null,
  'and the send date is recorded'
);

select lives_ok(
  $$insert into public.project_financials (project_id, original_contract_cents, billed_to_date_cents, open_ar_cents)
    values ('00000000-0000-0000-0000-00000000e301', 10000000, 3000000, 1200000)$$,
  'office can enter the contract, billed to date and AR'
);
select throws_ok(
  $$insert into public.project_financials (project_id, original_contract_cents)
    values ('00000000-0000-0000-0000-00000000e302', -5)$$,
  '23514', null,
  'contract amounts cannot be negative'
);

-- Budgets: stage 1 (complete) $1,000, stage 2 (50%) $3,000, the rest $0 -> (1000 + 1500) / 4000 = 62.5% -> 63
select lives_ok(
  $$insert into public.stage_budgets (stage_id, budget_cents, actual_cents)
    select id, case position when 1 then 100000 when 2 then 300000 else 0 end, 0
    from public.stages where project_id = '00000000-0000-0000-0000-00000000e301'$$,
  'office can enter stage budgets'
);
select is(
  (select percent from public.project_percent_complete(array['00000000-0000-0000-0000-00000000e301'::uuid])),
  63,
  'with budgets, % complete is weighted by budget'
);

-- Foreman --------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.change_orders) + (select count(*)::int from public.project_financials)
    + (select count(*)::int from public.stage_budgets) + (select count(*)::int from public.change_order_lines)
    + (select count(*)::int from public.change_order_sends),
  0,
  'the foreman sees no change orders, lines, sends, financials or budgets'
);
select is(
  (select percent from public.project_percent_complete(array['00000000-0000-0000-0000-00000000e301'::uuid])),
  63,
  'but gets the same budget-weighted % complete as the office'
);
select is(
  (select count(*)::int from public.project_percent_complete(array['00000000-0000-0000-0000-00000000e302'::uuid])),
  0,
  'and nothing for a project he is not on'
);
select throws_ok(
  $$insert into public.change_orders (project_id, description, amount_cents)
    values ('00000000-0000-0000-0000-00000000e301', 'Field CO', 100)$$,
  '42501', null,
  'field users cannot add change orders'
);
select throws_ok(
  $$insert into public.stage_budgets (stage_id, budget_cents)
    select id, 1 from public.stages where project_id = '00000000-0000-0000-0000-00000000e301' and position = 3$$,
  '42501', null,
  'or stage budgets'
);
update public.project_financials set open_ar_cents = 0;
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('change-order-files', '00000000-0000-0000-0000-00000000e301/co.pdf', '00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null,
  'or upload change order files'
);

-- Someone not on the project --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.project_percent_complete(array['00000000-0000-0000-0000-00000000e301'::uuid])),
  0,
  'other field users get no % for projects they are not on'
);

reset role;
select is(
  (select open_ar_cents from public.project_financials where project_id = '00000000-0000-0000-0000-00000000e301'),
  1200000::bigint,
  'the foreman''s attempt to change AR did nothing'
);
select ok(
  (select count(*) from storage.buckets where id = 'change-order-files' and not public) = 1,
  'change order files go in a private bucket'
);

-- Anonymous ------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.change_orders$$, '42501', null, 'signed-out visitors cannot read change orders');
reset role;

select * from finish();
rollback;

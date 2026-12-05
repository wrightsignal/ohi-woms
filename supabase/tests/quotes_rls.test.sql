-- Quotes: staff only, drafts-only editing, numbering, and the job's Quote status.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- Fixtures (as postgres, bypassing RLS). Everything rolls back at the end.
truncate public.profiles cascade;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'office@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'tech@test.local');

insert into public.profiles (id, full_name, email, position, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Olive Office', 'office@test.local', 'office',     'office'),
  ('00000000-0000-0000-0000-0000000000a2', 'Tia Tech',     'tech@test.local',   'technician', 'field');

insert into public.customers (id, name) values
  ('00000000-0000-0000-0000-00000000c101', 'Surgery Center LLC');
insert into public.sites (id, customer_id, address_line1, city) values
  ('00000000-0000-0000-0000-00000000d101', '00000000-0000-0000-0000-00000000c101', '1 Main St', 'Cincinnati');

-- Tia is the lead tech on this job, so she can see the job itself, but never its quotes.
insert into public.service_calls (id, customer_id, site_id, issue_description, lead_tech_id, quote_status) values
  ('00000000-0000-0000-0000-00000000e101', '00000000-0000-0000-0000-00000000c101',
   '00000000-0000-0000-0000-00000000d101', 'Panel upgrade', '00000000-0000-0000-0000-0000000000a2', 'quote_needed');

-- Office ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select lives_ok(
  $$select public.save_quote('00000000-0000-0000-0000-00000000e101',
    '[{"description":"Labor","quantity":1.5,"rate_cents":9500},{"description":"Breakers","quantity":2,"rate_cents":4250}]',
    p_scope => 'Replace main panel')$$,
  'office can create a quote with lines'
);
select is(
  (select quote_number from public.quotes where seq = 1),
  (select job_number || '-Q1' from public.service_calls where id = '00000000-0000-0000-0000-00000000e101'),
  'quote numbers are the job number plus Q1'
);
select is((select subtotal_cents from public.quotes where seq = 1), 22750::bigint, 'subtotal = 1.5 x 95.00 + 2 x 42.50');
select is(
  (select quote_status::text from public.service_calls where id = '00000000-0000-0000-0000-00000000e101'),
  'quote_in_draft',
  'a draft quote makes the job Quote in Draft'
);

select lives_ok(
  $$select public.save_quote('00000000-0000-0000-0000-00000000e101',
    '[{"description":"Panel swap, all in","quantity":1,"rate_cents":100000}]',
    p_quote_id => (select id from public.quotes where seq = 1),
    p_scope => 'Replace main panel', p_notes => 'Price good for 30 days')$$,
  'office can edit a draft and replace its lines'
);
select is((select count(*)::int from public.quote_lines l join public.quotes q on q.id = l.quote_id where q.seq = 1), 1, 'old lines are replaced');
select is((select subtotal_cents from public.quotes where seq = 1), 100000::bigint, 'subtotal follows the new lines');

select throws_ok(
  $$select public.save_quote('00000000-0000-0000-0000-00000000e101', '[]')$$,
  'P0001', 'A quote needs at least one line',
  'a quote needs at least one line'
);

select lives_ok(
  $$update public.quotes set status = 'sent' where seq = 1$$,
  'office can mark a draft sent'
);
select isnt((select sent_at from public.quotes where seq = 1), null, 'marking sent records when');
select lives_ok(
  $$update public.quotes set status = 'approved' where seq = 1$$,
  'office can approve a sent quote'
);
select isnt((select approved_at from public.quotes where seq = 1), null, 'approving records when');
select is(
  (select quote_status::text from public.service_calls where id = '00000000-0000-0000-0000-00000000e101'),
  'quote_approved',
  'an approved quote makes the job Quote Approved'
);

select throws_ok(
  $$update public.quotes set scope = 'Changed after approval' where seq = 1$$,
  'P0001', null,
  'an approved quote cannot be edited'
);
select throws_ok(
  $$insert into public.quote_lines (quote_id, position, description, quantity, rate_cents)
    values ((select id from public.quotes where seq = 1), 2, 'Sneaky extra', 1, 100)$$,
  'P0001', null,
  'lines cannot be added to an approved quote'
);
select throws_ok(
  $$update public.quotes set status = 'draft' where seq = 1$$,
  'P0001', null,
  'an approved quote cannot go back to draft'
);

select lives_ok(
  $$select public.save_quote('00000000-0000-0000-0000-00000000e101',
    '[{"description":"Subpanel","quantity":1,"rate_cents":50000}]', p_scope => 'Option B')$$,
  'office can add a second quote to the job'
);
select matches((select quote_number from public.quotes where seq = 2), '-Q2$', 'the second quote is Q2');
select throws_ok(
  $$update public.quotes set status = 'approved' where seq = 2$$,
  '23505', null,
  'a job cannot have two approved quotes'
);

select lives_ok(
  $$select public.revise_quote((select id from public.quotes where seq = 1))$$,
  'office can revise an approved quote'
);
select is((select status::text from public.quotes where seq = 1), 'revised', 'the original is marked Revised');
select is(
  (select subtotal_cents from public.quotes where revises_quote_id = (select id from public.quotes where seq = 1)),
  100000::bigint,
  'the revision copies the lines'
);
select is(
  (select quote_status::text from public.service_calls where id = '00000000-0000-0000-0000-00000000e101'),
  'quote_in_draft',
  'with nothing approved any more, the job is back to Quote in Draft'
);

delete from public.quotes where seq = 1;
select is((select count(*)::int from public.quotes where seq = 1), 1, 'only drafts can be deleted');

delete from public.quotes where status = 'draft';
select is(
  (select quote_status::text from public.service_calls where id = '00000000-0000-0000-0000-00000000e101'),
  'no_quote',
  'with only a revised quote left, the job shows No Quote'
);

-- Field (lead tech on the job) -------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

select is((select count(*)::int from public.service_calls), 1, 'the tech still sees the job');
select is(
  (select count(*)::int from public.quotes) + (select count(*)::int from public.quote_lines)
    + (select count(*)::int from public.quote_sends),
  0,
  'field users see no quotes, lines or sends'
);
select throws_ok(
  $$select public.save_quote('00000000-0000-0000-0000-00000000e101',
    '[{"description":"Labor","quantity":1,"rate_cents":100}]')$$,
  '42501', null,
  'field users cannot create quotes'
);
select throws_ok(
  $$insert into public.quotes (service_call_id) values ('00000000-0000-0000-0000-00000000e101')$$,
  '42501', null,
  'field users cannot insert quotes directly'
);

reset role;

-- Anonymous ------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.quotes$$, '42501', null, 'signed-out visitors cannot read quotes');
reset role;

select * from finish();
rollback;

-- Access rules for customers, opportunities, service calls, visits, logs and files.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- Fixtures (as postgres, bypassing RLS). Everything rolls back at the end.
truncate public.profiles cascade;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'office@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'lead@test.local'),
  ('00000000-0000-0000-0000-0000000000b4', 'helper@test.local'),
  ('00000000-0000-0000-0000-0000000000b5', 'idle@test.local');

insert into public.profiles (id, full_name, email, position, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'Ada Admin',   'admin@test.local',  'owner',      'admin'),
  ('00000000-0000-0000-0000-0000000000b2', 'Olive Office','office@test.local', 'office',     'office'),
  ('00000000-0000-0000-0000-0000000000b3', 'Lee Lead',    'lead@test.local',   'technician', 'field'),
  ('00000000-0000-0000-0000-0000000000b4', 'Hal Helper',  'helper@test.local', 'technician', 'field'),
  ('00000000-0000-0000-0000-0000000000b5', 'Ida Idle',    'idle@test.local',   'technician', 'field');

insert into public.customers (id, name) values
  ('00000000-0000-0000-0000-00000000c001', 'Surgery Center LLC'),
  ('00000000-0000-0000-0000-00000000c002', 'Enterprise Holdings');

insert into public.sites (id, customer_id, name, address_line1, city) values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', 'Surgery Center', '1 Main St', 'Cincinnati'),
  ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c002', null, '9 Enterprise Dr', 'Mason');

insert into public.contacts (customer_id, name) values
  ('00000000-0000-0000-0000-00000000c001', 'Fran Facilities');

insert into public.opportunities (customer_name, description, estimated_value_cents) values
  ('New Lead Co', 'Panel upgrade', 850000);

-- Job 1: Lee is the lead tech on the job itself.
insert into public.service_calls (id, customer_id, site_id, issue_description, lead_tech_id) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000c001',
   '00000000-0000-0000-0000-00000000d001', 'No AC on lower lobby', '00000000-0000-0000-0000-0000000000b3');

-- Job 2: no lead on the job; Hal is a helper on one of its visits.
insert into public.service_calls (id, customer_id, site_id, issue_description) values
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-00000000c002',
   '00000000-0000-0000-0000-00000000d002', 'Replace router');

insert into public.visits (id, service_call_id, starts_at, ends_at, lead_tech_id) values
  ('00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000e002',
   now() + interval '1 day', now() + interval '1 day 2 hours', '00000000-0000-0000-0000-0000000000b1');
insert into public.visit_helpers (visit_id, user_id) values
  ('00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-0000000000b4');

-- Numbering ----------------------------------------------------------------------------
select matches(
  (select job_number from public.service_calls where id = '00000000-0000-0000-0000-00000000e001'),
  '^\d{2}-\d{4}$',
  'job numbers look like 26-0001'
);
select is(
  (select job_seq from public.service_calls where id = '00000000-0000-0000-0000-00000000e002'),
  (select job_seq + 1 from public.service_calls where id = '00000000-0000-0000-0000-00000000e001'),
  'job numbers count up by one'
);

-- Lead tech on the job ----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}', true);

select results_eq(
  $$select id from public.service_calls$$,
  $$values ('00000000-0000-0000-0000-00000000e001'::uuid)$$,
  'lead tech sees only the job they lead'
);
select results_eq(
  $$select id from public.customers$$,
  $$values ('00000000-0000-0000-0000-00000000c001'::uuid)$$,
  'lead tech sees only the customer on their job'
);
select results_eq(
  $$select id from public.sites$$,
  $$values ('00000000-0000-0000-0000-00000000d001'::uuid)$$,
  'lead tech sees only the site on their job'
);
select is((select count(*)::int from public.opportunities), 0, 'field users see no opportunities');
select is((select count(*)::int from public.contacts), 0, 'field users see no contact list');
select is((select count(*)::int from public.service_call_list), 1, 'dashboard list obeys the same rules');

select lives_ok(
  $$update public.service_calls set completion_status = 'in_progress', details = 'Compressor tripped'
    where id = '00000000-0000-0000-0000-00000000e001'$$,
  'lead tech can update status and details'
);
select lives_ok(
  $$update public.service_calls set quote_status = 'quote_needed'
    where id = '00000000-0000-0000-0000-00000000e001'$$,
  'lead tech can mark Quote Needed'
);
select throws_ok(
  $$update public.service_calls set quote_status = 'quote_approved'
    where id = '00000000-0000-0000-0000-00000000e001'$$,
  '42501', null,
  'lead tech cannot approve a quote'
);
select throws_ok(
  $$update public.service_calls set lead_tech_id = '00000000-0000-0000-0000-0000000000b5'
    where id = '00000000-0000-0000-0000-00000000e001'$$,
  '42501', null,
  'lead tech cannot reassign the job'
);
select throws_ok(
  $$update public.service_calls set invoicing_status = 'fully_invoiced'
    where id = '00000000-0000-0000-0000-00000000e001'$$,
  '42501', null,
  'lead tech cannot change invoicing status'
);
select lives_ok(
  $$update public.service_calls set flagged = true, flag_reason = 'Panel blocked'
    where id = '00000000-0000-0000-0000-00000000e001'$$,
  'lead tech can flag a job'
);
select lives_ok(
  $$update public.service_calls set completion_status = 'complete'
    where id = '00000000-0000-0000-0000-00000000e001'$$,
  'lead tech can mark the job complete'
);
select is(
  (select invoicing_status::text from public.service_calls where id = '00000000-0000-0000-0000-00000000e001'),
  'ready_to_invoice',
  'marking a job complete makes it Ready to Invoice'
);

update public.service_calls set issue_description = 'hijacked' where id = '00000000-0000-0000-0000-00000000e002';

select lives_ok(
  $$insert into public.daily_logs (service_call_id, body)
    values ('00000000-0000-0000-0000-00000000e001', 'Reset breaker, AC running')$$,
  'lead tech can log work on their job'
);
select throws_ok(
  $$insert into public.daily_logs (service_call_id, body)
    values ('00000000-0000-0000-0000-00000000e002', 'Not my job')$$,
  '42501', null,
  'field users cannot log work on other jobs'
);
select throws_ok(
  $$insert into public.daily_logs (service_call_id, body, author_id)
    values ('00000000-0000-0000-0000-00000000e001', 'Pretending', '00000000-0000-0000-0000-0000000000b4')$$,
  '42501', null,
  'nobody can write a log as someone else'
);
select throws_ok(
  $$insert into public.visits (service_call_id, starts_at, ends_at, lead_tech_id)
    values ('00000000-0000-0000-0000-00000000e001', now(), now() + interval '1 hour',
            '00000000-0000-0000-0000-0000000000b3')$$,
  '42501', null,
  'field users cannot schedule visits'
);
select throws_ok(
  $$insert into public.service_calls (customer_id, site_id, issue_description)
    values ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000d001', 'New')$$,
  '42501', null,
  'field users cannot create service calls'
);
select ok(
  private.can_access_job_file('service-calls/00000000-0000-0000-0000-00000000e001/photo.jpg'),
  'lead tech can open files on their job'
);
select ok(
  not private.can_access_job_file('service-calls/00000000-0000-0000-0000-00000000e002/photo.jpg'),
  'lead tech cannot open files on other jobs'
);
select ok(
  not private.can_access_job_file('../etc/passwd'),
  'malformed file paths are refused'
);
select is((select count(*)::int from public.saved_views), 0, 'field users see no saved views');

reset role;
select is(
  (select issue_description from public.service_calls where id = '00000000-0000-0000-0000-00000000e002'),
  'Replace router',
  'field users cannot edit jobs they are not on'
);

-- Helper on a visit --------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}', true);

select results_eq(
  $$select id from public.service_calls$$,
  $$values ('00000000-0000-0000-0000-00000000e002'::uuid)$$,
  'a helper on a visit sees that job'
);
select is((select count(*)::int from public.visits), 1, 'a helper sees the job''s visits');

-- Unassigned tech ----------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}', true);

select is((select count(*)::int from public.service_calls), 0, 'an unassigned tech sees no jobs');
select is((select count(*)::int from public.customers), 0, 'an unassigned tech sees no customers');

-- Office ---------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

select is((select count(*)::int from public.service_calls), 2, 'office sees every job');
select is((select count(*)::int from public.opportunities), 1, 'office sees opportunities');
select lives_ok(
  $$insert into public.visits (service_call_id, starts_at, ends_at, lead_tech_id)
    values ('00000000-0000-0000-0000-00000000e001', now(), now() + interval '1 hour',
            '00000000-0000-0000-0000-0000000000b5')$$,
  'office can schedule visits'
);
select lives_ok(
  $$insert into public.saved_views (page, name, config) values ('jobs', 'Ready to Invoice', '{}')$$,
  'office can save a view'
);
delete from public.service_calls where id = '00000000-0000-0000-0000-00000000e002';
select is((select count(*)::int from public.service_calls), 2, 'office cannot delete service calls');

reset role;

-- Anonymous ------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.service_calls$$, '42501', null, 'signed-out visitors cannot read jobs');
reset role;

select * from finish();
rollback;

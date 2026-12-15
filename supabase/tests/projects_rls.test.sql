-- Projects: numbering, stages, and who can see and change what.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

-- Fixtures (as postgres, bypassing RLS). Everything rolls back at the end.
truncate public.profiles cascade;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'office@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'foreman@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'crew@test.local'),
  ('00000000-0000-0000-0000-0000000000b4', 'other@test.local');

insert into public.profiles (id, full_name, email, position, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'Olive Office', 'office@test.local',  'office',     'office'),
  ('00000000-0000-0000-0000-0000000000b2', 'Frank Foreman', 'foreman@test.local', 'foreman',    'field'),
  ('00000000-0000-0000-0000-0000000000b3', 'Cal Crew',     'crew@test.local',    'technician', 'field'),
  ('00000000-0000-0000-0000-0000000000b4', 'Otto Other',   'other@test.local',   'technician', 'field');

insert into public.customers (id, name) values
  ('00000000-0000-0000-0000-00000000c201', 'Big GC Inc');
insert into public.sites (id, customer_id, address_line1, city) values
  ('00000000-0000-0000-0000-00000000d201', '00000000-0000-0000-0000-00000000c201', '500 Vine St', 'Cincinnati');
insert into public.contacts (id, customer_id, name, phone) values
  ('00000000-0000-0000-0000-00000000f201', '00000000-0000-0000-0000-00000000c201', 'Sue Super', '513-555-0100'),
  ('00000000-0000-0000-0000-00000000f202', '00000000-0000-0000-0000-00000000c201', 'Al Accounting', '513-555-0199');

-- Office ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.projects (id, name, customer_id, site_id, foreman_id)
    values ('00000000-0000-0000-0000-00000000e201', 'Vine St Fit-Out',
            '00000000-0000-0000-0000-00000000c201', '00000000-0000-0000-0000-00000000d201',
            '00000000-0000-0000-0000-0000000000b2')$$,
  'office can create a project'
);
select matches(
  (select project_number from public.projects where id = '00000000-0000-0000-0000-00000000e201'),
  '^\d{2}-P-\d{3}$',
  'project numbers look like 26-P-001'
);
select is(
  (select string_agg(name, ' / ' order by position) from public.stages
    where project_id = '00000000-0000-0000-0000-00000000e201'),
  'Temp Power and Lighting / Rough In / Above Ceiling / Finish / Final Inspection / Punch',
  'every project gets the 6 stages in order'
);
select lives_ok(
  $$insert into public.project_crew (project_id, user_id)
    values ('00000000-0000-0000-0000-00000000e201', '00000000-0000-0000-0000-0000000000b3');
    insert into public.project_contacts (project_id, contact_id)
    values ('00000000-0000-0000-0000-00000000e201', '00000000-0000-0000-0000-00000000f201')$$,
  'office can add crew and GC contacts'
);
select lives_ok(
  $$update public.stages set finish_date = '2026-01-15'
    where project_id = '00000000-0000-0000-0000-00000000e201' and position = 1$$,
  'office can set stage dates'
);
select lives_ok(
  $$update public.stages set name = 'Temp Power'
    where project_id = '00000000-0000-0000-0000-00000000e201' and position = 1$$,
  'office can rename a stage'
);
select lives_ok(
  $$insert into public.stages (project_id, position, name)
    values ('00000000-0000-0000-0000-00000000e201', 7, 'Low Voltage')$$,
  'office can add a stage'
);
select throws_ok(
  $$insert into public.stages (project_id, position, name)
    values ('00000000-0000-0000-0000-00000000e201', 8, '  ')$$,
  '23514', null,
  'a stage needs a name'
);
select throws_ok(
  $$update public.projects set project_number = '99-P-999'
    where id = '00000000-0000-0000-0000-00000000e201'$$,
  '42501', null,
  'a project number never changes'
);

-- Foreman --------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

select is((select count(*)::int from public.projects), 1, 'the foreman sees his project');
select is((select count(*)::int from public.stages), 7, 'and its stages, including added ones');
select is(
  (select count(*)::int from public.customers) + (select count(*)::int from public.sites),
  2,
  'and its GC and job site'
);
select is(
  (select string_agg(name, ',') from public.contacts),
  'Sue Super',
  'he sees the GC contacts on the project, not the rest of the GC''s contacts'
);

select lives_ok(
  $$update public.stages set status = 'in_progress', percent_complete = 40, notes = 'Panels set'
    where project_id = '00000000-0000-0000-0000-00000000e201' and position = 2$$,
  'the foreman can update a stage''s status, % and notes'
);
select is(
  (select percent_complete::int from public.stages
    where project_id = '00000000-0000-0000-0000-00000000e201' and position = 2),
  40,
  'the % is saved'
);
select throws_ok(
  $$update public.stages set finish_date = '2026-03-01'
    where project_id = '00000000-0000-0000-0000-00000000e201' and position = 2$$,
  '42501', null,
  'the foreman cannot move stage dates'
);select throws_ok(
  $$update public.stages set name = 'Mine now'
    where project_id = '00000000-0000-0000-0000-00000000e201' and position = 2$$,
  '42501', null,
  'or rename stages'
);
select throws_ok(
  $$insert into public.stages (project_id, position, name)
    values ('00000000-0000-0000-0000-00000000e201', 9, 'Extra')$$,
  '42501', null,
  'or add them'
);
delete from public.stages where project_id = '00000000-0000-0000-0000-00000000e201' and position = 7;
select is((select count(*)::int from public.stages), 7, 'or remove them');

update public.projects set name = 'Renamed by field' where id = '00000000-0000-0000-0000-00000000e201';
select is(
  (select name from public.projects where id = '00000000-0000-0000-0000-00000000e201'),
  'Vine St Fit-Out',
  'the foreman cannot edit the project itself'
);

select lives_ok(
  $$insert into public.inspections (project_id, name, scheduled_at)
    values ('00000000-0000-0000-0000-00000000e201', 'Rough-in inspection', '2026-02-01 09:00-05')$$,
  'the foreman can schedule an inspection'
);
select lives_ok(
  $$update public.inspections set result = 'passed'
    where project_id = '00000000-0000-0000-0000-00000000e201'$$,
  'and record its result'
);

select lives_ok(
  $$insert into public.daily_logs (project_id, body, author_id)
    values ('00000000-0000-0000-0000-00000000e201', 'Pulled wire on 3', '00000000-0000-0000-0000-0000000000b2')$$,
  'the foreman can log work on the project'
);
select lives_ok(
  $$insert into public.attachments (project_id, storage_path, file_name, uploaded_by)
    values ('00000000-0000-0000-0000-00000000e201',
            'projects/00000000-0000-0000-0000-00000000e201/a-photo.jpg', 'photo.jpg',
            '00000000-0000-0000-0000-0000000000b2')$$,
  'and add files to it'
);
select ok(
  private.can_access_job_file('projects/00000000-0000-0000-0000-00000000e201/a-photo.jpg'),
  'he can open the project''s stored files'
);

-- Crew -----------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}', true);

select is((select count(*)::int from public.projects), 1, 'crew members see the project too');
select is((select count(*)::int from public.daily_logs), 1, 'and its logs');

-- Someone not on the project --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.projects) + (select count(*)::int from public.stages)
    + (select count(*)::int from public.inspections) + (select count(*)::int from public.daily_logs)
    + (select count(*)::int from public.attachments) + (select count(*)::int from public.contacts),
  0,
  'other field users see nothing of the project'
);
select ok(
  not private.can_access_job_file('projects/00000000-0000-0000-0000-00000000e201/a-photo.jpg'),
  'or its files'
);
select throws_ok(
  $$insert into public.daily_logs (project_id, body, author_id)
    values ('00000000-0000-0000-0000-00000000e201', 'Sneaky', '00000000-0000-0000-0000-0000000000b4')$$,
  '42501', null,
  'and cannot log on it'
);
select throws_ok(
  $$insert into public.projects (name, customer_id, site_id)
    values ('Field-made project', '00000000-0000-0000-0000-00000000c201', '00000000-0000-0000-0000-00000000d201')$$,
  '42501', null,
  'field users cannot create projects'
);

-- Office removes a stage the project doesn't need.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select lives_ok(
  $$delete from public.stages where project_id = '00000000-0000-0000-0000-00000000e201' and position = 7$$,
  'office can remove a stage'
);
select is(
  (select count(*)::int from public.stages where project_id = '00000000-0000-0000-0000-00000000e201'),
  6,
  'and it''s gone'
);

reset role;

-- Anonymous ------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.projects$$, '42501', null, 'signed-out visitors cannot read projects');
reset role;

-- The table itself (row-level security would refuse these first anyway).
select throws_ok(
  $$insert into public.daily_logs (body, author_id)
    values ('Lost log', '00000000-0000-0000-0000-0000000000b2')$$,
  '23514', null,
  'a log must belong to a service call or a project'
);

select * from finish();
rollback;

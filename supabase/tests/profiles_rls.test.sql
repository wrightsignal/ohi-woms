-- Access rules for user profiles. Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- The API roles must have explicit grants (Supabase doesn't add them for new tables).
select ok(
  has_table_privilege('service_role', 'public.profiles', 'select, insert, update'),
  'secret-key server tasks can manage profiles'
);
select ok(
  has_table_privilege('authenticated', 'public.profiles', 'select, insert, update'),
  'signed-in users have table access (RLS then narrows it)'
);

-- Fixtures (run as the postgres superuser, which bypasses RLS). Start from an empty
-- people list so local data can't change the counts; everything rolls back at the end.
truncate public.profiles cascade;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'office@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'tech@test.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'gone@test.local');

insert into public.profiles (id, full_name, email, position, role, active) values
  ('00000000-0000-0000-0000-0000000000a1', 'Ada Admin',  'admin@test.local',  'owner',      'admin',  true),
  ('00000000-0000-0000-0000-0000000000a2', 'Olive Office', 'office@test.local', 'office',   'office', true),
  ('00000000-0000-0000-0000-0000000000a3', 'Terry Tech', 'tech@test.local',   'technician', 'field',  true),
  ('00000000-0000-0000-0000-0000000000a4', 'Gary Gone',  'gone@test.local',   'technician', 'field',  false);

-- Field user -------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.profiles), 4,
  'field user can see the full people list (including inactive, for history)'
);

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a3';
update public.profiles set full_name = 'Hacked' where id = '00000000-0000-0000-0000-0000000000a2';

select throws_ok(
  $$insert into public.profiles (id, full_name, email, position, role)
    values ('00000000-0000-0000-0000-0000000000a4', 'X', 'x@test.local', 'technician', 'field')$$,
  '42501', null,
  'field user cannot add users'
);

select throws_ok(
  $$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000a4'$$,
  '42501', null,
  'nobody can delete users through the API'
);

reset role;
select is(
  (select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a3'), 'field',
  'field user cannot promote themselves'
);
select is(
  (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'), 'Olive Office',
  'field user cannot edit other users'
);

-- Office user ------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a2';
reset role;
select is(
  (select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'), 'office',
  'office user cannot promote themselves'
);

-- Inactive user ----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.profiles), 0,
  'deactivated user sees nothing'
);
reset role;

-- Anonymous --------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$select * from public.profiles$$,
  '42501', null,
  'signed-out visitors cannot read profiles'
);
reset role;

-- Admin ------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

update public.profiles set phone = '513-555-0100' where id = '00000000-0000-0000-0000-0000000000a3';
select is(
  (select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000a3'), '513-555-0100',
  'admin can edit users'
);

select throws_ok(
  $$update public.profiles set active = false where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'OHI needs at least one active admin',
  'the last active admin cannot be deactivated'
);

select throws_ok(
  $$update public.profiles set role = 'office' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'OHI needs at least one active admin',
  'the last active admin cannot be demoted'
);

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a2';
update public.profiles set role = 'office' where id = '00000000-0000-0000-0000-0000000000a1';
reset role;
select is(
  (select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'office',
  'an admin can step down once another active admin exists'
);

select * from finish();
rollback;

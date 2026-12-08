-- The QuickBooks connection: admins connect, office reads and refreshes, field sees nothing.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

truncate public.profiles cascade;
delete from public.qbo_connection;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'office@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'tech@test.local');

insert into public.profiles (id, full_name, email, position, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'Ada Admin',    'admin@test.local',  'owner',      'admin'),
  ('00000000-0000-0000-0000-0000000000f2', 'Olive Office', 'office@test.local', 'office',     'office'),
  ('00000000-0000-0000-0000-0000000000f3', 'Tia Tech',     'tech@test.local',   'technician', 'field');

set local role authenticated;

-- Office cannot connect.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.qbo_connection (environment, realm_id, access_token_enc, refresh_token_enc, access_expires_at)
    values ('sandbox', '123', 'a', 'r', now() + interval '1 hour')$$,
  '42501', null,
  'office cannot connect QuickBooks'
);

-- Admin connects.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.qbo_connection (environment, realm_id, access_token_enc, refresh_token_enc, access_expires_at)
    values ('sandbox', '123', 'a', 'r', now() + interval '1 hour')$$,
  'admin can connect QuickBooks'
);
select throws_ok(
  $$insert into public.qbo_connection (environment, realm_id, access_token_enc, refresh_token_enc, access_expires_at)
    values ('sandbox', '456', 'a', 'r', now() + interval '1 hour')$$,
  '23505', null,
  'there is only ever one connection'
);

-- Office reads and refreshes, but can't switch companies or disconnect.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select is((select realm_id from public.qbo_connection), '123', 'office can see the connection');
select lives_ok(
  $$update public.qbo_connection set access_token_enc = 'a2', refresh_token_enc = 'r2', last_refreshed_at = now()$$,
  'office can save refreshed tokens'
);
select throws_ok(
  $$update public.qbo_connection set realm_id = '999'$$,
  '42501', null,
  'office cannot switch the connected company'
);
delete from public.qbo_connection;
select is((select count(*)::int from public.qbo_connection), 1, 'office cannot disconnect');

-- Field sees and changes nothing.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated"}', true);
select is((select count(*)::int from public.qbo_connection), 0, 'field users cannot see the connection');
update public.qbo_connection set access_token_enc = 'hijack';

-- Admin disconnects.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select is((select access_token_enc from public.qbo_connection), 'a2', 'field users cannot change tokens');
select lives_ok($$delete from public.qbo_connection$$, 'admin can disconnect');

reset role;

set local role anon;
select throws_ok($$select * from public.qbo_connection$$, '42501', null, 'signed-out visitors cannot read it');
reset role;

select * from finish();
rollback;

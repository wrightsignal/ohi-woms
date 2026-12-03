-- Foundation: user profiles, roles, and the access-check helpers every later table's
-- row-level security (RLS) policies build on.
--
-- Access levels (from the requirements doc):
--   admin  - everything
--   office - create/edit opportunities, service calls, projects, change orders
--   field  - assigned work only, no financials
--
-- Users are never deleted, only deactivated, so their history stays intact.

create extension if not exists citext with schema extensions;

-- Helpers live in a schema the API does not expose, so they can't be called as RPCs.
create schema if not exists private;
grant usage on schema private to authenticated;

create type public.app_role as enum ('admin', 'office', 'field');
create type public.user_position as enum ('owner', 'office', 'foreman', 'technician');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null check (length(trim(full_name)) > 0),
  email extensions.citext not null unique,
  phone text,
  position public.user_position not null,
  role public.app_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per OHI user. Linked 1:1 to auth.users. Deactivate instead of deleting.';

-- updated_at maintenance, reused by later tables.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

-- The current user's role, or null if they have no profile or are inactive.
-- security definer so policies on profiles can call it without recursing into RLS.
create function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.active
$$;

create function private.is_active_user()
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.current_app_role() is not null
$$;

create function private.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false)
$$;

-- Admin or Office: the people who can see and edit money and all jobs.
create function private.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.current_app_role() in ('admin', 'office'), false)
$$;

grant execute on function
  private.current_app_role(),
  private.is_active_user(),
  private.is_admin(),
  private.is_staff()
to authenticated;

-- Never leave OHI without an active admin (for example by demoting or deactivating the last one).
create function private.keep_one_active_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active) then
    if not exists (
      select 1 from public.profiles p
      where p.role = 'admin' and p.active and p.id <> old.id
    ) then
      raise exception 'OHI needs at least one active admin';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_keep_one_active_admin
before update on public.profiles
for each row execute function private.keep_one_active_admin();

-- Row-level security ------------------------------------------------------------------

alter table public.profiles enable row level security;

-- Supabase no longer grants new tables to API roles automatically, so grant explicitly.
revoke all on public.profiles from anon;
revoke all on public.profiles from authenticated;
grant select, insert, update on public.profiles to authenticated;
-- The secret key (server-side admin tasks such as creating the first admin) bypasses RLS.
grant select, insert, update on public.profiles to service_role;

-- Every active user can see the people list: needed for tech pickers, @mentions,
-- and showing who wrote a log (including people who have since left).
create policy "Active users can view profiles"
on public.profiles for select
to authenticated
using ((select private.is_active_user()));

create policy "Admins can add users"
on public.profiles for insert
to authenticated
with check ((select private.is_admin()));

create policy "Admins can edit users"
on public.profiles for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

-- No delete policy: users are deactivated, never deleted.

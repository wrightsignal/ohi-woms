-- Phase 2b: the QuickBooks Online connection.
--
-- One row: which QBO company OHI is connected to, plus its OAuth tokens. The tokens
-- are encrypted by the app (AES-256-GCM, key in QBO_TOKEN_KEY) before they get here,
-- so the database only ever holds ciphertext.
--
-- Access in short:
--   Admin: connect, reconnect, disconnect.
--   Office: read the row and save refreshed tokens (invoicing in 2c calls QuickBooks).
--   Field: nothing.

create table public.qbo_connection (
  id boolean primary key default true check (id), -- only ever one row
  environment text not null check (environment in ('sandbox', 'production')),
  realm_id text not null check (length(trim(realm_id)) > 0),
  company_name text,
  access_token_enc text not null,
  refresh_token_enc text not null,
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz,
  connected_by uuid references public.profiles (id) default auth.uid(),
  connected_by_intuit_email text,
  connected_at timestamptz not null default now(),
  last_refreshed_at timestamptz,
  -- Set when QuickBooks refuses our tokens (e.g. revoked); an admin must reconnect.
  last_error text,
  updated_at timestamptz not null default now()
);

comment on table public.qbo_connection is 'The QuickBooks Online company OHI is connected to. Tokens are encrypted by the app before storage.';

create index qbo_connection_connected_by_idx on public.qbo_connection (connected_by);

create trigger qbo_connection_set_updated_at before update on public.qbo_connection
  for each row execute function private.set_updated_at();

revoke all on public.qbo_connection from anon;
grant select, insert, update, delete on public.qbo_connection to authenticated, service_role;

alter table public.qbo_connection enable row level security;

create policy "Staff view the QuickBooks connection" on public.qbo_connection for select to authenticated
  using ((select private.is_staff()));
create policy "Admins connect QuickBooks" on public.qbo_connection for insert to authenticated
  with check ((select private.is_admin()));
create policy "Staff save refreshed QuickBooks tokens" on public.qbo_connection for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Admins disconnect QuickBooks" on public.qbo_connection for delete to authenticated
  using ((select private.is_admin()));

-- Office users may save refreshed tokens and errors, but not switch companies.
create function private.guard_qbo_connection_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or private.is_admin() then
    return new;
  end if;
  if new.realm_id is distinct from old.realm_id
     or new.environment is distinct from old.environment
     or new.connected_by is distinct from old.connected_by
     or new.connected_at is distinct from old.connected_at then
    raise exception 'Only an admin can change which QuickBooks company is connected'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger qbo_connection_10_guard_update
before update on public.qbo_connection
for each row execute function private.guard_qbo_connection_update();

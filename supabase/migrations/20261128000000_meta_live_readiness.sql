-- Meta OAuth / Live readiness — security hardening (2026-11-28)
-- Aditivo: não altera dados de lojas já conectadas nem tokens existentes.
-- Planilha de aplicação: supabase/fixes/20261128_meta_live_readiness.sql

-- ============================================================
-- 1. Estado OAuth de uso único (somente service_role)
-- ============================================================
create table if not exists public.meta_oauth_states (
  state_hash text primary key,
  catalog_id uuid not null references public.catalogs (id) on delete cascade,
  user_id uuid not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists meta_oauth_states_expires_at_idx
  on public.meta_oauth_states (expires_at);

alter table public.meta_oauth_states enable row level security;

revoke all on table public.meta_oauth_states from anon, authenticated;
grant all on table public.meta_oauth_states to service_role;

create or replace function public.consume_meta_oauth_state(p_state_hash text)
returns table (catalog_id uuid, user_id uuid)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
    update public.meta_oauth_states s
       set consumed_at = now()
     where s.state_hash = p_state_hash
       and s.consumed_at is null
       and s.expires_at > now()
       and exists (
         select 1 from public.catalogs c
          where c.id = s.catalog_id and c.user_id = s.user_id
       )
    returning s.catalog_id, s.user_id;
end;
$$;

revoke execute on function public.consume_meta_oauth_state(text) from public, anon, authenticated;
grant execute on function public.consume_meta_oauth_state(text) to service_role;

create or replace function public.cleanup_meta_oauth_states()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from public.meta_oauth_states
   where expires_at < now() - interval '1 day';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke execute on function public.cleanup_meta_oauth_states() from public, anon, authenticated;
grant execute on function public.cleanup_meta_oauth_states() to service_role;

-- ============================================================
-- 2. Um catálogo Meta só pode pertencer a uma loja ativa
-- ============================================================
create unique index if not exists meta_connections_active_catalog_meta_uidx
  on public.meta_catalog_connections (catalog_id_meta)
  where catalog_id_meta <> '' and sync_status <> 'disconnected';

-- ============================================================
-- 3. RLS / grants: nada de token no navegador nem escrita direta
-- ============================================================
drop policy if exists meta_conn_owner_all on public.meta_catalog_connections;
create policy meta_conn_owner_all on public.meta_catalog_connections
  for all to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.catalogs c
       where c.id = meta_catalog_connections.catalog_id
         and c.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.catalogs c
       where c.id = meta_catalog_connections.catalog_id
         and c.user_id = auth.uid()
    )
  );

revoke all on table public.meta_catalog_connections from anon, authenticated;
grant select (
  id, catalog_id, user_id, phone_number, business_id, business_name,
  catalog_id_meta, catalog_name, whatsapp_business_id, sync_status,
  last_synced_at, last_sync_error, created_at, updated_at
) on table public.meta_catalog_connections to authenticated;

revoke insert, update, delete on table public.meta_product_mapping from anon, authenticated;
revoke insert, update, delete on table public.meta_sync_logs from anon, authenticated;

grant all on table public.meta_catalog_connections to service_role;
grant all on table public.meta_product_mapping to service_role;
grant all on table public.meta_sync_logs to service_role;

-- Defesa em profundidade: o user_id da conexão precisa ser o dono da loja.
create or replace function public.enforce_meta_connection_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.catalogs c
     where c.id = new.catalog_id and c.user_id = new.user_id
  ) then
    raise exception 'meta connection owner does not match catalog owner';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_meta_connection_owner on public.meta_catalog_connections;
create trigger enforce_meta_connection_owner
  before insert or update of catalog_id, user_id
  on public.meta_catalog_connections
  for each row execute function public.enforce_meta_connection_owner();

notify pgrst, 'reload schema';

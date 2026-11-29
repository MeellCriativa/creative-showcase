-- Meta Live readiness — bloco 3/3: tokens e logs fora do navegador + dono da loja.
-- Rode no SQL Editor de PRODUÇÃO. Não altera dados nem desconecta lojas.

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

-- Conferência: colunas sensíveis NÃO devem aparecer para authenticated.
-- select column_name from information_schema.column_privileges
--  where table_schema = 'public' and table_name = 'meta_catalog_connections'
--    and grantee = 'authenticated' and privilege_type = 'SELECT';

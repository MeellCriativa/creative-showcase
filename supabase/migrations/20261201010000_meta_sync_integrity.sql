-- Preserva o mapeamento durável necessário para enviar DELETE à Meta.
-- Idempotente: pode ser reaplicada em homologação sem efeitos colaterais.
alter table public.meta_product_mapping
  add column if not exists catalog_id_meta text;

alter table public.meta_product_mapping
  alter column product_id drop not null;

alter table public.meta_product_mapping
  drop constraint if exists meta_product_mapping_product_id_fkey;

alter table public.meta_product_mapping
  add constraint meta_product_mapping_product_id_fkey foreign key (product_id)
    references public.products(id) on delete set null;

-- Mapeamentos existentes herdam o catálogo Meta da conexão ativa da loja.
update public.meta_product_mapping m set catalog_id_meta = c.catalog_id_meta
from public.meta_catalog_connections c
where m.catalog_id = c.catalog_id and m.catalog_id_meta is null
  and c.catalog_id_meta <> '' and c.sync_status <> 'disconnected';

-- A sincronização lê o catálogo em páginas por (catalog_id, id).
create index if not exists meta_product_mapping_catalog_id_idx
  on public.meta_product_mapping (catalog_id, id);

-- Rejeita upsert legado que tentaria apagar o token de uma conexão ativa.
-- Durante a janela de publicação, a função antiga falha em vez de destruir o token.
create or replace function public.protect_meta_active_token()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.sync_status <> 'disconnected' and btrim(old.facebook_access_token) <> ''
     and coalesce(btrim(new.facebook_access_token), '') = '' then
    raise exception 'incomplete Meta authorization';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_meta_active_token on public.meta_catalog_connections;
create trigger protect_meta_active_token before update of facebook_access_token
on public.meta_catalog_connections for each row execute function public.protect_meta_active_token();

-- Função de trigger não precisa ser chamável pelo navegador.
revoke all on function public.protect_meta_active_token() from public, anon, authenticated;
grant execute on function public.protect_meta_active_token() to service_role;

-- Grava a conexão somente com uma troca completa. Telefone nunca é escrito aqui
-- (preserva o número salvo antes da autorização) e um `p_version` desatualizado
-- (telefone alterado, reconexão ou sync em andamento) invalida a gravação.
create or replace function public.save_meta_oauth_connection(
  p_catalog_id uuid, p_user_id uuid, p_version timestamptz, p_facebook_user text,
  p_token text, p_expires_at timestamptz, p_business text, p_business_name text,
  p_catalog_meta text, p_catalog_name text
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_token is null or p_token not like 'v1:%:%' or p_expires_at is null or p_expires_at <= now()
     or coalesce(p_facebook_user,'') = '' or coalesce(p_business,'') = ''
     or coalesce(p_catalog_meta,'') = '' then
    raise exception 'incomplete Meta authorization';
  end if;
  insert into public.meta_catalog_connections as c
    (catalog_id,user_id,facebook_user_id,facebook_access_token,refresh_token,token_expires_at,
     business_id,business_name,catalog_id_meta,catalog_name,sync_status)
  values (p_catalog_id,p_user_id,p_facebook_user,p_token,p_token,p_expires_at,
          p_business,p_business_name,p_catalog_meta,p_catalog_name,'connected')
  on conflict (catalog_id) do update set
    facebook_user_id=excluded.facebook_user_id, facebook_access_token=excluded.facebook_access_token,
    refresh_token=excluded.refresh_token, token_expires_at=excluded.token_expires_at,
    business_id=excluded.business_id, business_name=excluded.business_name,
    catalog_id_meta=excluded.catalog_id_meta, catalog_name=excluded.catalog_name,
    sync_status='connected', last_sync_error=null, remote_revocation_status=null,
    remote_revocation_attempted_at=null
  where c.user_id=p_user_id and c.updated_at=p_version and c.sync_status <> 'syncing'
    and (c.catalog_id_meta='' or c.catalog_id_meta=p_catalog_meta or c.sync_status='disconnected');
  if not found then return false; end if;
  update public.catalogs set meta_catalog_connected=true where id=p_catalog_id and user_id=p_user_id;
  if not found then raise exception 'catalog owner changed'; end if;
  return true;
end;
$$;

revoke all on function public.save_meta_oauth_connection(uuid,uuid,timestamptz,text,text,timestamptz,text,text,text,text) from public, anon, authenticated;
grant execute on function public.save_meta_oauth_connection(uuid,uuid,timestamptz,text,text,timestamptz,text,text,text,text) to service_role;

notify pgrst, 'reload schema';

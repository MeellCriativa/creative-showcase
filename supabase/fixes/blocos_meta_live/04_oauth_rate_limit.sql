-- Meta App Review (Etapa 18) ó aplicar em HOMOLOGA«√O (ardpqimdllzbbdvwamkh).
-- N„o aplicar em produÁ„o sem autorizaÁ„o explÌcita. Original: supabase\migrations\20261130000000_meta_oauth_rate_limit.sql

-- Meta App Review ‚Äî rate limit persistente do callback OAuth (30/11/2026)
-- Aditivo: n√£o altera conex√µes nem tokens existentes.
-- Aplicar em homologa√ß√£o antes de publicar o callback atualizado.

create table if not exists public.meta_oauth_attempts (
  id bigint generated always as identity primary key,
  scope text not null check (scope in ('user', 'catalog', 'ip')),
  scope_key text not null,
  catalog_id uuid,
  user_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists meta_oauth_attempts_scope_created_idx
  on public.meta_oauth_attempts (scope, scope_key, created_at);

alter table public.meta_oauth_attempts enable row level security;

revoke all on table public.meta_oauth_attempts from anon, authenticated;
grant all on table public.meta_oauth_attempts to service_role;

-- Contagem at√¥mica por usu√°rio, loja e IP (quando a origem √© confi√°vel).
-- O lock transacional serializa tentativas simult√¢neas do mesmo ator.
create or replace function public.check_meta_oauth_rate_limit(
  p_user_id uuid,
  p_catalog_id uuid,
  p_ip_hash text default null,
  p_limit integer default 5,
  p_window_seconds integer default 600
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_scope record;
  v_count integer;
  v_oldest timestamptz;
  v_blocked_scope text;
  v_retry integer;
  v_window interval;
begin
  if p_user_id is null or p_catalog_id is null then
    return jsonb_build_object('allowed', false, 'scope', 'invalid', 'retry_after_seconds', 60);
  end if;

  v_window := (greatest(1, least(p_window_seconds, 86400)) || ' seconds')::interval;

  perform pg_advisory_xact_lock(
    hashtext('meta-oauth-user:' || p_user_id::text),
    hashtext('meta-oauth-catalog:' || p_catalog_id::text)
  );
  perform pg_advisory_xact_lock(
    hashtext('meta-oauth-ip:' || coalesce(p_ip_hash, 'none'))
  );

  for v_scope in
    select s.scope, s.scope_key
      from (values
        ('user', p_user_id::text),
        ('catalog', p_catalog_id::text),
        ('ip', p_ip_hash)
      ) as s(scope, scope_key)
      where s.scope_key is not null
  loop
    delete from public.meta_oauth_attempts a
     where a.scope = v_scope.scope
       and a.scope_key = v_scope.scope_key
       and a.created_at < now() - v_window;

    select count(*), min(a.created_at)
      into v_count, v_oldest
      from public.meta_oauth_attempts a
     where a.scope = v_scope.scope
       and a.scope_key = v_scope.scope_key;

    if v_count >= greatest(1, least(p_limit, 100)) then
      v_blocked_scope := v_scope.scope;
      v_retry := greatest(
        1,
        ceil(extract(epoch from (v_oldest + v_window - now())))
      );
      return jsonb_build_object(
        'allowed', false,
        'scope', v_blocked_scope,
        'retry_after_seconds', v_retry
      );
    end if;
  end loop;

  insert into public.meta_oauth_attempts (scope, scope_key, catalog_id, user_id, created_at)
  values
    ('user', p_user_id::text, p_catalog_id, p_user_id, now()),
    ('catalog', p_catalog_id::text, p_catalog_id, p_user_id, now());

  if p_ip_hash is not null then
    insert into public.meta_oauth_attempts (scope, scope_key, catalog_id, user_id, created_at)
    values ('ip', p_ip_hash, p_catalog_id, p_user_id, now());
  end if;

  return jsonb_build_object('allowed', true, 'scope', null, 'retry_after_seconds', 0);
end;
$$;

revoke execute on function public.check_meta_oauth_rate_limit(uuid, uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.check_meta_oauth_rate_limit(uuid, uuid, text, integer, integer)
  to service_role;

create or replace function public.cleanup_meta_oauth_attempts()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from public.meta_oauth_attempts
   where created_at < now() - interval '1 day';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke execute on function public.cleanup_meta_oauth_attempts() from public, anon, authenticated;
grant execute on function public.cleanup_meta_oauth_attempts() to service_role;

notify pgrst, 'reload schema';

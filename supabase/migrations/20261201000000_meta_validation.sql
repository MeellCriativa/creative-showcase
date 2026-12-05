-- Serialize each rate-limit bucket independently, in a stable order.
create or replace function public.check_meta_oauth_rate_limit(
  p_user_id uuid, p_catalog_id uuid, p_ip_hash text default null,
  p_limit integer default 5, p_window_seconds integer default 600
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_now timestamptz;
  v_window interval := make_interval(secs => greatest(1, least(p_window_seconds, 86400)));
  v_retry integer;
begin
  if p_user_id is null or p_catalog_id is null then
    return jsonb_build_object('allowed', false, 'retry_after_seconds', 60);
  end if;
  perform pg_advisory_xact_lock(19831, hashtext(p_user_id::text));
  perform pg_advisory_xact_lock(19832, hashtext(p_catalog_id::text));
  if p_ip_hash is not null then
    perform pg_advisory_xact_lock(19833, hashtext(p_ip_hash));
  end if;
  v_now := clock_timestamp();
  delete from public.meta_oauth_attempts
   where created_at <= v_now - v_window and (scope, scope_key) in
     (('user', p_user_id::text), ('catalog', p_catalog_id::text), ('ip', p_ip_hash));
  select max(wait_seconds) into v_retry from (
    select ceil(extract(epoch from min(created_at) + v_window - v_now)) as wait_seconds
      from public.meta_oauth_attempts
     where created_at > v_now - v_window and (scope, scope_key) in
       (('user', p_user_id::text), ('catalog', p_catalog_id::text), ('ip', p_ip_hash))
     group by scope, scope_key
    having count(*) >= greatest(1, least(p_limit, 100))
  ) as blocked;
  if v_retry is not null then
    return jsonb_build_object('allowed', false, 'retry_after_seconds', greatest(1, v_retry));
  end if;
  insert into public.meta_oauth_attempts(scope, scope_key, user_id, catalog_id, created_at)
    select scope, scope_key, p_user_id, p_catalog_id, v_now from
      (values ('user', p_user_id::text), ('catalog', p_catalog_id::text), ('ip', p_ip_hash))
      as buckets(scope, scope_key) where scope_key is not null;
  return jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$$;
revoke all on function public.check_meta_oauth_rate_limit(uuid,uuid,text,integer,integer) from public, anon, authenticated;
grant execute on function public.check_meta_oauth_rate_limit(uuid,uuid,text,integer,integer) to service_role;

-- Commit local disconnection, catalog flag and audit together. Never pass a token to SQL.
create or replace function public.finish_meta_disconnect(
  p_catalog_id uuid, p_user_id uuid, p_version timestamptz, p_revocation text
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  conn public.meta_catalog_connections%rowtype;
begin
  if p_revocation is null or p_revocation not in ('revoked','failed','skipped') then
    raise exception 'invalid revocation status';
  end if;
  select * into strict conn from public.meta_catalog_connections
   where catalog_id = p_catalog_id and user_id = p_user_id for update;
  if conn.sync_status = 'disconnected' then
    return coalesce(conn.remote_revocation_status, 'skipped');
  end if;
  if conn.updated_at is distinct from p_version or conn.sync_status = 'syncing' then
    return 'changed';
  end if;
  update public.meta_catalog_connections set
    facebook_access_token = '', refresh_token = null, facebook_user_id = 'pending',
    business_id = '', business_name = null, catalog_id_meta = '', catalog_name = null,
    whatsapp_business_id = null, token_expires_at = to_timestamp(0), sync_status = 'disconnected',
    last_sync_error = null, remote_revocation_status = p_revocation,
    remote_revocation_attempted_at = case when p_revocation <> 'skipped' then now() end
   where id = conn.id;
  update public.catalogs set meta_catalog_connected = false where id = p_catalog_id and user_id = p_user_id;
  if not found then raise exception 'catalog owner changed'; end if;
  insert into public.meta_sync_logs(catalog_id, operation, status, error_details, completed_at)
  values (p_catalog_id, 'disconnect', 'completed',
    case when p_revocation = 'failed' then '[{"code":"remote_revocation_failed"}]'::jsonb else '[]'::jsonb end, now());
  return p_revocation;
end;
$$;
revoke all on function public.finish_meta_disconnect(uuid,uuid,timestamptz,text) from public, anon, authenticated;
grant execute on function public.finish_meta_disconnect(uuid,uuid,timestamptz,text) to service_role;
notify pgrst, 'reload schema';

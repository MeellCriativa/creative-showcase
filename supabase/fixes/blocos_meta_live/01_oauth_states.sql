-- Meta Live readiness — bloco 1/3: estado OAuth opaco e de uso único.
-- Rode no SQL Editor de PRODUÇÃO (wdcufpvlbisnqtvmbyso). Aditivo: não toca conexões existentes.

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

-- Conferência: deve devolver uma linha com a RPC.
-- select public.consume_meta_oauth_state('hash-inexistente');

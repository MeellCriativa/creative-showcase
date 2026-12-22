-- Meta Pixel / Conversions API: preserve click attribution, record the
-- activation cutoff and deduplicate server-side Purchase events by order.
begin;

alter table public.orders
  add column if not exists meta_attribution jsonb not null default '{}'::jsonb,
  add column if not exists payment_approved_at timestamptz;

-- Fonte auditável do corte: toda compra aprovada antes do instante em que a
-- ativação for registrada fica marcada como 'skipped_pre_activation', nunca
-- como 'sent'. Nenhuma linha é inserida automaticamente aqui.
create table if not exists public.meta_pixel_activation (
  id boolean primary key default true check (id),
  activated_at timestamptz not null,
  mode text not null check (mode in ('test', 'live')),
  reason text not null default '',
  recorded_at timestamptz not null default now()
);

create table if not exists public.meta_pixel_events (
  order_id uuid primary key references public.orders(id) on delete cascade,
  event_id text not null unique,
  status text not null default 'sending'
    check (status in ('sending', 'sent', 'failed', 'skipped_pre_activation')),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts integer not null default 1 check (attempts > 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.orders_record_payment_approved_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.payment_status in ('approved', 'captured') then
      new.payment_approved_at = coalesce(new.payment_approved_at, now());
    end if;
    return new;
  end if;

  if new.payment_status in ('approved', 'captured')
     and (old.payment_status is distinct from new.payment_status
          or new.payment_approved_at is null) then
    new.payment_approved_at = coalesce(old.payment_approved_at, now());
  end if;
  return new;
end $$;

drop trigger if exists orders_record_payment_approved_at on public.orders;
create trigger orders_record_payment_approved_at
  before insert or update on public.orders
  for each row execute function public.orders_record_payment_approved_at();

-- Pedidos já aprovados antes da migration recebem a data mais conservadora
-- possível para a aprovação: a própria criação do pedido. Assim, qualquer
-- compra anterior ao corte de ativação permanece abaixo dele; o instante real
-- da aprovação pode ser conferido em payment_events/payment_transactions.
update public.orders
set payment_approved_at = created_at
where payment_status in ('approved', 'captured')
  and payment_approved_at is null;

-- A ordem de execução importa: primeiro o backfill de payment_approved_at e
-- depois a criação do índice, para que ele já inclua os pedidos antigos.
create index if not exists orders_meta_approved_idx
  on public.orders (payment_approved_at, id)
  where payment_status in ('approved', 'captured');

create index if not exists meta_pixel_events_retry_idx
  on public.meta_pixel_events (status, claimed_at)
  where status in ('sending', 'failed');

-- Reivindicação atômica: cria a linha 'sending' ou recupera somente uma linha
-- 'failed' com lease expirado (5 min), incrementando attempts. Nunca altera
-- linhas 'sent' nem 'skipped_pre_activation'.
create or replace function public.claim_meta_pixel_event(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_reclaimed boolean;
begin
  insert into public.meta_pixel_events (order_id, event_id, status, claimed_at, attempts)
  values (p_order_id, p_order_id::text, 'sending', v_now, 1)
  on conflict (order_id) do nothing;
  if found then
    return true;
  end if;

  update public.meta_pixel_events
  set status = 'sending',
      claimed_at = v_now,
      attempts = attempts + 1,
      updated_at = v_now
  where order_id = p_order_id
    and status = 'failed'
    and (claimed_at is null or claimed_at < v_now - interval '5 minutes')
  returning true into v_reclaimed;
  return coalesce(v_reclaimed, false);
end $$;

-- Registra o corte sem sobrescrever um evento já enviado ou em andamento.
create or replace function public.record_meta_pixel_pre_activation_skip(
  p_order_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.meta_pixel_events (order_id, event_id, status, last_error)
  values (
    p_order_id,
    p_order_id::text,
    'skipped_pre_activation',
    left(coalesce(p_reason, ''), 500)
  )
  on conflict (order_id) do nothing;
end $$;

alter table public.meta_pixel_events enable row level security;
revoke all on public.meta_pixel_events from anon, authenticated;

alter table public.meta_pixel_activation enable row level security;
revoke all on public.meta_pixel_activation from anon, authenticated;

revoke all on function public.claim_meta_pixel_event(uuid) from public, anon, authenticated;
grant execute on function public.claim_meta_pixel_event(uuid) to service_role;
revoke all on function public.record_meta_pixel_pre_activation_skip(uuid, text)
  from public, anon, authenticated;
grant execute on function public.record_meta_pixel_pre_activation_skip(uuid, text)
  to service_role;

-- Registra o corte de ativação explicitamente, com justificativa auditável.
-- A data é o instante da própria ativação; não marca eventos como enviados.
insert into public.meta_pixel_activation (id, activated_at, mode, reason)
select true, now(), 'test', 'Explicit CAPI test activation'
where not exists (select 1 from public.meta_pixel_activation);

comment on column public.orders.meta_attribution is
  'First-touch Meta click/cookie/UTM values used only for server-side conversion attribution.';
comment on column public.orders.payment_approved_at is
  'First time the order reached an officially approved/captured payment status; pre-activation orders use created_at as a conservative lower bound.';
comment on table public.meta_pixel_activation is
  'Auditable activation cutoff for Meta Conversions API; only approvals at or after activated_at may emit Purchase.';
comment on table public.meta_pixel_events is
  'Idempotency/outbox ledger for the Meta Conversions API Purchase event, including auditable pre-activation skips.';

commit;

-- Meta Pixel / Conversions API: preserve click attribution and deduplicate
-- server-side Purchase events by order.
begin;

alter table public.orders
  add column if not exists meta_attribution jsonb not null default '{}'::jsonb;

create table if not exists public.meta_pixel_events (
  order_id uuid primary key references public.orders(id) on delete cascade,
  event_id text not null unique,
  status text not null default 'sending'
    check (status in ('sending', 'sent', 'failed')),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts integer not null default 1 check (attempts > 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists meta_pixel_events_retry_idx
  on public.meta_pixel_events (status, claimed_at)
  where status <> 'sent';

alter table public.meta_pixel_events enable row level security;
revoke all on public.meta_pixel_events from anon, authenticated;

comment on column public.orders.meta_attribution is
  'First-touch Meta click/cookie/UTM values used only for server-side conversion attribution.';
comment on table public.meta_pixel_events is
  'Idempotency/outbox ledger for the Meta Conversions API Purchase event.';

commit;

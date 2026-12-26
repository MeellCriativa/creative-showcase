-- Afiliados nativos: Schema, tabelas e constraints; executar em ordem.
begin;

alter table public.catalogs
  add column if not exists affiliates_enabled boolean not null default false,
  add column if not exists affiliate_approval_mode text not null default 'manual';

alter table public.catalogs
  drop constraint if exists catalogs_affiliate_approval_mode_check;
alter table public.catalogs
  add constraint catalogs_affiliate_approval_mode_check
  check (affiliate_approval_mode in ('manual', 'automatic'));

alter table public.products
  add column if not exists affiliate_enabled boolean not null default false,
  add column if not exists affiliate_commission_percent numeric(5,2) not null default 0;

alter table public.products
  drop constraint if exists products_affiliate_commission_percent_check;
alter table public.products
  add constraint products_affiliate_commission_percent_check
  check (
    affiliate_commission_percent between 0 and 90
    and (not affiliate_enabled or affiliate_commission_percent > 0)
  );

create table if not exists public.affiliate_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  email text not null,
  phone text not null check (length(trim(phone)) between 8 and 40),
  pix_key text not null check (length(trim(pix_key)) between 2 and 160),
  updated_at timestamptz not null default now()
);

create table if not exists public.catalog_affiliates (
  id uuid primary key default gen_random_uuid(),
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  affiliate_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'suspended')),
  applied_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (catalog_id, affiliate_user_id)
);

create index if not exists catalog_affiliates_catalog_status_idx
  on public.catalog_affiliates (catalog_id, status, applied_at desc);
create index if not exists catalog_affiliates_user_idx
  on public.catalog_affiliates (affiliate_user_id, status);

create table if not exists public.affiliate_product_links (
  id uuid primary key default gen_random_uuid(),
  catalog_affiliate_id uuid not null references public.catalog_affiliates(id) on delete cascade,
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  code text not null unique default lower(replace(gen_random_uuid()::text, '-', '')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (catalog_affiliate_id, product_id),
  check (code ~ '^[a-f0-9]{32}$')
);

create index if not exists affiliate_product_links_catalog_product_idx
  on public.affiliate_product_links (catalog_id, product_id)
  where is_active;

create table if not exists public.affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_item_index integer not null check (order_item_index >= 0),
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  catalog_affiliate_id uuid not null references public.catalog_affiliates(id) on delete restrict,
  affiliate_link_id uuid references public.affiliate_product_links(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  currency text not null default 'BRL',
  product_amount numeric(20,6) not null check (product_amount >= 0),
  commission_percent numeric(5,2) not null check (commission_percent between 0 and 90),
  commission_amount numeric(20,6) not null check (commission_amount >= 0),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'payable', 'paid', 'void', 'review')),
  created_at timestamptz not null default now(),
  payable_at timestamptz,
  paid_at timestamptz,
  payout_reference text,
  unique (order_id, order_item_index)
);

create index if not exists affiliate_commissions_catalog_status_idx
  on public.affiliate_commissions (catalog_id, status, created_at desc);
create index if not exists affiliate_commissions_affiliate_status_idx
  on public.affiliate_commissions (catalog_affiliate_id, status, created_at desc);

commit;

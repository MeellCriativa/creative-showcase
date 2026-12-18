begin;

alter table public.products
  add column if not exists checkout_link_overrides jsonb not null default '{}'::jsonb;

comment on column public.products.checkout_link_overrides is
  'Seller-managed checkout URLs keyed by product or price option; only used by the product editor link copier.';

commit;

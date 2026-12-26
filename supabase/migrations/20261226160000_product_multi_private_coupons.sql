begin;

alter table public.catalogs
  add column if not exists product_coupons_enabled boolean not null default true;

create table if not exists public.product_coupons (
  id uuid primary key default gen_random_uuid(),
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{3,32}$'),
  discount_percent smallint not null check (discount_percent between 1 and 90),
  price_option_id text,
  active boolean not null default true,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (catalog_id, product_id, code)
);

create index if not exists product_coupons_catalog_product_active_idx
  on public.product_coupons (catalog_id, product_id, active);
create index if not exists product_coupons_catalog_code_active_idx
  on public.product_coupons (catalog_id, upper(code), active);

create table if not exists public.product_coupon_customers (
  coupon_id uuid not null references public.product_coupons(id) on delete cascade,
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  phone_normalized text not null check (phone_normalized ~ '^[0-9]{8,15}$'),
  created_at timestamptz not null default now(),
  primary key (coupon_id, phone_normalized)
);

create index if not exists product_coupon_customers_catalog_phone_idx
  on public.product_coupon_customers (catalog_id, phone_normalized);

-- Preserve existing one-coupon-per-product settings as public coupons.
insert into public.product_coupons (
  catalog_id,
  product_id,
  code,
  discount_percent,
  price_option_id,
  active,
  hidden
)
select
  p.catalog_id,
  p.id,
  upper(trim(p.coupon_code)),
  p.coupon_discount_percent,
  p.coupon_price_option_id,
  p.coupon_active,
  false
from public.products p
where nullif(trim(p.coupon_code), '') is not null
  and p.coupon_discount_percent between 1 and 90
on conflict (catalog_id, product_id, code) do nothing;

alter table public.product_coupons enable row level security;
alter table public.product_coupon_customers enable row level security;

revoke all on public.product_coupons from anon, authenticated;
revoke all on public.product_coupon_customers from anon, authenticated;
grant select, insert, update, delete on public.product_coupons to authenticated;
grant select, insert, update, delete on public.product_coupon_customers to authenticated;
grant all on public.product_coupons to service_role;
grant all on public.product_coupon_customers to service_role;

drop policy if exists product_coupons_owner_all on public.product_coupons;
create policy product_coupons_owner_all on public.product_coupons
  for all to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = product_coupons.catalog_id and c.user_id = auth.uid()
  ))
  with check (
    exists (
      select 1 from public.catalogs c
      where c.id = product_coupons.catalog_id and c.user_id = auth.uid()
    )
    and exists (
      select 1 from public.products p
      where p.id = product_coupons.product_id
        and p.catalog_id = product_coupons.catalog_id
    )
  );

drop policy if exists product_coupon_customers_owner_all on public.product_coupon_customers;
create policy product_coupon_customers_owner_all on public.product_coupon_customers
  for all to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = product_coupon_customers.catalog_id and c.user_id = auth.uid()
  ))
  with check (exists (
    select 1
    from public.product_coupons pc
    join public.catalogs c on c.id = pc.catalog_id
    where pc.id = product_coupon_customers.coupon_id
      and pc.catalog_id = product_coupon_customers.catalog_id
      and c.user_id = auth.uid()
  ));

create or replace function public.normalize_coupon_phone(p_phone text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when left(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 2) = '55'
      and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) in (12, 13)
    then substr(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 3)
    else regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')
  end;
$$;
revoke all on function public.normalize_coupon_phone(text) from public, anon, authenticated;
grant execute on function public.normalize_coupon_phone(text) to service_role;

create or replace function public.save_product_coupon(
  p_catalog_id uuid,
  p_product_id uuid,
  p_code text,
  p_discount_percent integer,
  p_coupon_id uuid default null,
  p_price_option_id text default null,
  p_active boolean default true,
  p_hidden boolean default false,
  p_customer_phones text[] default array[]::text[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_coupon_id uuid;
  normalized_code text := upper(trim(coalesce(p_code, '')));
  previous_code text;
  normalized_phones text[];
begin
  if auth.uid() is null or not exists (
    select 1 from public.catalogs c
    where c.id = p_catalog_id and c.user_id = auth.uid()
  ) then
    raise exception 'not_authorized';
  end if;

  if not exists (
    select 1 from public.products p
    where p.id = p_product_id and p.catalog_id = p_catalog_id
  ) then
    raise exception 'product_not_found';
  end if;

  if normalized_code !~ '^[A-Z0-9_-]{3,32}$'
    or p_discount_percent not between 1 and 90 then
    raise exception 'invalid_coupon';
  end if;

  if p_price_option_id is not null and not exists (
    select 1
    from public.products p,
         lateral jsonb_array_elements(coalesce(p.price_options, '[]'::jsonb)) as price_option(value)
    where p.id = p_product_id
      and price_option.value ->> 'id' = p_price_option_id
  ) then
    raise exception 'invalid_coupon_price_option';
  end if;

  select coalesce(array_agg(distinct phone), array[]::text[])
  into normalized_phones
  from (
    select public.normalize_coupon_phone(input.phone) as phone
    from unnest(coalesce(p_customer_phones, array[]::text[])) as input(phone)
  ) normalized
  where length(phone) between 8 and 15;

  if p_hidden and cardinality(normalized_phones) = 0 then
    raise exception 'hidden_coupon_requires_customers';
  end if;

  if p_coupon_id is null then
    insert into public.product_coupons (
      catalog_id, product_id, code, discount_percent,
      price_option_id, active, hidden
    ) values (
      p_catalog_id, p_product_id, normalized_code, p_discount_percent,
      p_price_option_id, p_active, p_hidden
    )
    returning id into saved_coupon_id;
  else
    select upper(code) into previous_code
    from public.product_coupons
    where id = p_coupon_id
      and catalog_id = p_catalog_id
      and product_id = p_product_id
    for update;

    if previous_code is null then
      raise exception 'coupon_not_found';
    end if;

    update public.product_coupons
    set code = normalized_code,
        discount_percent = p_discount_percent,
        price_option_id = p_price_option_id,
        active = p_active,
        hidden = p_hidden,
        updated_at = now()
    where id = p_coupon_id
      and catalog_id = p_catalog_id
      and product_id = p_product_id
    returning id into saved_coupon_id;

    -- Keep the old public product coupon in sync only when editing its
    -- backfilled copy. Other coupons on this product are left untouched.
    update public.products
    set coupon_active = p_active and not p_hidden,
        coupon_code = case when p_hidden then null else normalized_code end,
        coupon_discount_percent = case when p_hidden then null else p_discount_percent end,
        coupon_price_option_id = case when p_hidden then null else p_price_option_id end
    where id = p_product_id
      and catalog_id = p_catalog_id
      and upper(trim(coalesce(coupon_code, ''))) = previous_code;
  end if;

  delete from public.product_coupon_customers
  where coupon_id = saved_coupon_id;

  if p_hidden then
    insert into public.product_coupon_customers (coupon_id, catalog_id, phone_normalized)
    select saved_coupon_id, p_catalog_id, phone
    from unnest(normalized_phones) as phone;
  end if;

  return saved_coupon_id;
end;
$$;
revoke all on function public.save_product_coupon(
  uuid, uuid, text, integer, uuid, text, boolean, boolean, text[]
) from public, anon;
grant execute on function public.save_product_coupon(
  uuid, uuid, text, integer, uuid, text, boolean, boolean, text[]
) to authenticated;

create or replace function public.delete_product_coupon(p_coupon_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  coupon_row public.product_coupons%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  select pc.* into coupon_row
  from public.product_coupons pc
  join public.catalogs c on c.id = pc.catalog_id
  where pc.id = p_coupon_id and c.user_id = auth.uid()
  for update of pc;

  if coupon_row.id is null then
    return false;
  end if;

  update public.products
  set coupon_active = false,
      coupon_code = null,
      coupon_discount_percent = null,
      coupon_price_option_id = null
  where id = coupon_row.product_id
    and catalog_id = coupon_row.catalog_id
    and upper(trim(coalesce(coupon_code, ''))) = coupon_row.code;

  delete from public.product_coupons where id = p_coupon_id;
  return true;
end;
$$;
revoke all on function public.delete_product_coupon(uuid) from public, anon;
grant execute on function public.delete_product_coupon(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

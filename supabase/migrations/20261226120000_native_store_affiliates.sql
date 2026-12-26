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

alter table public.affiliate_profiles enable row level security;
alter table public.catalog_affiliates enable row level security;
alter table public.affiliate_product_links enable row level security;
alter table public.affiliate_commissions enable row level security;

revoke all on public.affiliate_profiles from anon, authenticated;
revoke all on public.catalog_affiliates from anon, authenticated;
revoke all on public.affiliate_product_links from anon, authenticated;
revoke all on public.affiliate_commissions from anon, authenticated;

grant select, insert, update on public.affiliate_profiles to authenticated;
grant select, update on public.catalog_affiliates to authenticated;
grant select on public.affiliate_product_links to authenticated;
grant select on public.affiliate_commissions to authenticated;
grant all on public.affiliate_profiles to service_role;
grant all on public.catalog_affiliates to service_role;
grant all on public.affiliate_product_links to service_role;
grant all on public.affiliate_commissions to service_role;

drop policy if exists affiliate_profiles_self_read on public.affiliate_profiles;
create policy affiliate_profiles_self_read on public.affiliate_profiles
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists affiliate_profiles_self_insert on public.affiliate_profiles;
create policy affiliate_profiles_self_insert on public.affiliate_profiles
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists affiliate_profiles_self_update on public.affiliate_profiles;
create policy affiliate_profiles_self_update on public.affiliate_profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists affiliate_profiles_store_owner_read on public.affiliate_profiles;
create policy affiliate_profiles_store_owner_read on public.affiliate_profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.catalog_affiliates ca
      join public.catalogs c on c.id = ca.catalog_id
      where ca.affiliate_user_id = affiliate_profiles.user_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists catalog_affiliates_self_read on public.catalog_affiliates;
create policy catalog_affiliates_self_read on public.catalog_affiliates
  for select to authenticated
  using (affiliate_user_id = auth.uid());

drop policy if exists catalog_affiliates_store_owner_read on public.catalog_affiliates;
create policy catalog_affiliates_store_owner_read on public.catalog_affiliates
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = catalog_affiliates.catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists catalog_affiliates_self_join on public.catalog_affiliates;

drop policy if exists catalog_affiliates_store_owner_update on public.catalog_affiliates;
create policy catalog_affiliates_store_owner_update on public.catalog_affiliates
  for update to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = catalog_affiliates.catalog_id and c.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.catalogs c
    where c.id = catalog_affiliates.catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists affiliate_product_links_affiliate_read on public.affiliate_product_links;
create policy affiliate_product_links_affiliate_read on public.affiliate_product_links
  for select to authenticated
  using (exists (
    select 1 from public.catalog_affiliates ca
    where ca.id = affiliate_product_links.catalog_affiliate_id
      and ca.affiliate_user_id = auth.uid()
  ));

drop policy if exists affiliate_product_links_store_owner_read on public.affiliate_product_links;
create policy affiliate_product_links_store_owner_read on public.affiliate_product_links
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = affiliate_product_links.catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists affiliate_commissions_affiliate_read on public.affiliate_commissions;
create policy affiliate_commissions_affiliate_read on public.affiliate_commissions
  for select to authenticated
  using (exists (
    select 1 from public.catalog_affiliates ca
    where ca.id = affiliate_commissions.catalog_affiliate_id
      and ca.affiliate_user_id = auth.uid()
  ));

drop policy if exists affiliate_commissions_store_owner_read on public.affiliate_commissions;
create policy affiliate_commissions_store_owner_read on public.affiliate_commissions
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = affiliate_commissions.catalog_id and c.user_id = auth.uid()
  ));

create or replace function public.list_affiliate_products()
returns table (
  catalog_id uuid,
  store_slug text,
  store_name text,
  affiliate_approval_mode text,
  currency text,
  product_id uuid,
  category_id uuid,
  category_name text,
  product_name text,
  description text,
  product_created_at timestamptz,
  product_type text,
  price numeric,
  sale_price numeric,
  price_options jsonb,
  variations jsonb,
  images text[],
  commission_percent numeric
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    c.id,
    c.slug,
    c.store_name,
    c.affiliate_approval_mode,
    coalesce(c.currency, 'BRL'),
    p.id,
    p.category_id,
    cat.name,
    p.name,
    p.description,
    p.created_at,
    p.product_type,
    p.price,
    p.sale_price,
    p.price_options,
    p.variations,
    p.images,
    p.affiliate_commission_percent
  from public.products p
  join public.catalogs c on c.id = p.catalog_id
  left join public.categories cat on cat.id = p.category_id
  where c.affiliates_enabled = true
    and p.affiliate_enabled = true
    and p.available = true
  order by p.created_at desc;
$$;
revoke all on function public.list_affiliate_products() from public;
grant execute on function public.list_affiliate_products() to anon, authenticated;

create or replace function public.request_catalog_affiliation(p_catalog_id uuid)
returns table (affiliate_id uuid, affiliate_status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_status text;
  affiliate_row public.catalog_affiliates%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  if not exists (
    select 1 from public.affiliate_profiles ap where ap.user_id = auth.uid()
  ) then
    raise exception 'affiliate_profile_required';
  end if;

  select case c.affiliate_approval_mode
    when 'automatic' then 'approved'
    else 'pending'
  end
  into target_status
  from public.catalogs c
  where c.id = p_catalog_id
    and c.affiliates_enabled
    and c.user_id <> auth.uid();

  if target_status is null then
    raise exception 'affiliate_program_unavailable';
  end if;

  insert into public.catalog_affiliates (catalog_id, affiliate_user_id, status)
  values (p_catalog_id, auth.uid(), target_status)
  on conflict (catalog_id, affiliate_user_id) do update
    set status = case
          when public.catalog_affiliates.status = 'rejected' then excluded.status
          else public.catalog_affiliates.status
        end,
        applied_at = case
          when public.catalog_affiliates.status = 'rejected' then now()
          else public.catalog_affiliates.applied_at
        end,
        reviewed_at = case
          when public.catalog_affiliates.status = 'rejected' then null
          else public.catalog_affiliates.reviewed_at
        end
  returning * into affiliate_row;

  return query select affiliate_row.id, affiliate_row.status;
end;
$$;
revoke all on function public.request_catalog_affiliation(uuid) from public, anon;
grant execute on function public.request_catalog_affiliation(uuid) to authenticated;

create or replace function public.create_affiliate_product_link(
  p_catalog_affiliate_id uuid,
  p_product_id uuid
)
returns table (link_id uuid, link_code text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  link_row public.affiliate_product_links%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  if not exists (
    select 1
    from public.catalog_affiliates ca
    join public.catalogs c on c.id = ca.catalog_id
    join public.products p on p.catalog_id = ca.catalog_id
    where ca.id = p_catalog_affiliate_id
      and ca.affiliate_user_id = auth.uid()
      and ca.status = 'approved'
      and c.affiliates_enabled
      and p.id = p_product_id
      and p.available
      and p.affiliate_enabled
      and p.affiliate_commission_percent > 0
  ) then
    raise exception 'affiliate_product_unavailable';
  end if;

  insert into public.affiliate_product_links (
    catalog_affiliate_id, catalog_id, product_id, is_active
  )
  select p_catalog_affiliate_id, ca.catalog_id, p_product_id, true
  from public.catalog_affiliates ca
  where ca.id = p_catalog_affiliate_id
  on conflict (catalog_affiliate_id, product_id) do update
    set is_active = true
  returning * into link_row;

  return query select link_row.id, link_row.code;
end;
$$;
revoke all on function public.create_affiliate_product_link(uuid, uuid) from public, anon;
grant execute on function public.create_affiliate_product_link(uuid, uuid) to authenticated;

create or replace function public.mark_affiliate_commissions_paid(
  p_catalog_id uuid,
  p_commission_ids uuid[],
  p_reference text default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  eligible_count integer;
  eligible_affiliate_count integer;
  updated_count integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.catalogs c
    where c.id = p_catalog_id and c.user_id = auth.uid()
  ) then
    raise exception 'not_authorized';
  end if;

  if coalesce(array_length(p_commission_ids, 1), 0) = 0 then
    raise exception 'empty_commission_list';
  end if;

  select count(*), count(distinct ac.catalog_affiliate_id)
  into eligible_count, eligible_affiliate_count
  from public.affiliate_commissions ac
  where ac.catalog_id = p_catalog_id
    and ac.id = any(p_commission_ids)
    and ac.status = 'payable';

  if eligible_count <> cardinality(p_commission_ids) or eligible_affiliate_count <> 1 then
    raise exception 'commission_not_payable';
  end if;

  update public.affiliate_commissions ac
  set status = 'paid',
      paid_at = now(),
      payout_reference = nullif(left(trim(coalesce(p_reference, '')), 120), '')
  where ac.catalog_id = p_catalog_id
    and ac.id = any(p_commission_ids)
    and ac.status = 'payable';

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;
revoke all on function public.mark_affiliate_commissions_paid(uuid, uuid[], text) from public, anon;
grant execute on function public.mark_affiliate_commissions_paid(uuid, uuid[], text) to authenticated;

create or replace function public.confirm_affiliate_offline_sale_received(
  p_commission_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_count integer;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  update public.affiliate_commissions ac
  set status = 'payable',
      payable_at = coalesce(ac.payable_at, now())
  from public.orders o, public.catalogs c
  where ac.id = p_commission_id
    and ac.order_id = o.id
    and c.id = ac.catalog_id
    and c.user_id = auth.uid()
    and ac.status = 'pending_payment'
    and coalesce(o.payment_status, 'pending') = 'pending'
    and o.payment_method is null
    and o.payment_provider is null
    and o.status <> 'cancelado';

  get diagnostics updated_count = row_count;
  return updated_count = 1;
end;
$$;
revoke all on function public.confirm_affiliate_offline_sale_received(uuid) from public, anon;
grant execute on function public.confirm_affiliate_offline_sale_received(uuid) to authenticated;

create or replace function public.capture_affiliate_order_commissions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  item jsonb;
  item_index integer;
  line_count integer := 0;
  gross_total numeric(20,6) := 0;
  eligible_gross_total numeric(20,6) := 0;
  line_gross numeric(20,6);
  discount_share numeric(20,6);
  product_base numeric(20,6);
  affiliate_clicked_at timestamptz;
  link_row record;
  order_items jsonb;
begin
  if tg_op = 'INSERT' then
    -- Only the trusted checkout service may seed commissions. The legacy
    -- anonymous fallback can still register an order, but cannot forge an
    -- amount for a future affiliate payout.
    if coalesce(auth.role(), '') <> 'service_role' then
      return new;
    end if;

    order_items := coalesce(new.items, '[]'::jsonb);

    select
      coalesce(sum(
        greatest(coalesce((x.item ->> 'unitPrice')::numeric, 0), 0)
        * greatest(coalesce((x.item ->> 'quantity')::numeric, 0), 0)
      ), 0),
      coalesce(sum(
        case when coalesce((x.item ->> 'coupon_eligible')::boolean, false) then
          greatest(coalesce((x.item ->> 'unitPrice')::numeric, 0), 0)
          * greatest(coalesce((x.item ->> 'quantity')::numeric, 0), 0)
        else 0 end
      ), 0),
      count(*)
    into gross_total, eligible_gross_total, line_count
    from jsonb_array_elements(order_items) as x(item);

    if line_count = 0 or gross_total <= 0 then
      return new;
    end if;

    for item, item_index in
      select x.item, (x.ordinality - 1)::integer
      from jsonb_array_elements(order_items) with ordinality as x(item, ordinality)
    loop
      -- The Agenda Creator Pro product keeps its existing external affiliate
      -- referral when the legacy ref field is present; never pay twice.
      if new.affiliate_ref is not null
        and coalesce(item ->> 'product_id', '') = '687ad9e5-6fca-431d-ba4d-aa3bfac6771b' then
        continue;
      end if;

      if coalesce(item ->> 'affiliate_link_code', '') = '' then
        continue;
      end if;

      begin
        affiliate_clicked_at := nullif(item ->> 'affiliate_link_clicked_at', '')::timestamptz;
      exception when others then
        continue;
      end;

      if affiliate_clicked_at is null
        or affiliate_clicked_at > now() + interval '5 minutes'
        or affiliate_clicked_at < now() - interval '30 days' then
        continue;
      end if;

      line_gross :=
        greatest(coalesce((item ->> 'unitPrice')::numeric, 0), 0)
        * greatest(coalesce((item ->> 'quantity')::numeric, 0), 0);
      if line_gross <= 0 then
        continue;
      end if;

      select
        l.id as link_id,
        l.catalog_affiliate_id,
        p.id as product_id,
        p.name as product_name,
        p.affiliate_commission_percent
      into link_row
      from public.affiliate_product_links l
      join public.catalog_affiliates ca on ca.id = l.catalog_affiliate_id
      join public.catalogs c on c.id = l.catalog_id
      join public.products p on p.id = l.product_id
      where lower(l.code) = lower(item ->> 'affiliate_link_code')
        and l.catalog_id = new.catalog_id
        and l.product_id::text = coalesce(item ->> 'product_id', '')
        and l.is_active
        and ca.status = 'approved'
        and c.affiliates_enabled
        and p.affiliate_enabled
      limit 1;

      if link_row.link_id is null or link_row.affiliate_commission_percent <= 0 then
        continue;
      end if;

      discount_share := case
        when coalesce((item ->> 'coupon_eligible')::boolean, false)
          and eligible_gross_total > 0
        then least(
          line_gross,
          greatest(coalesce(new.discount_amount, 0), 0)
            * line_gross / eligible_gross_total
        )
        else 0
      end;
      product_base := greatest(line_gross - discount_share, 0);

      insert into public.affiliate_commissions (
        order_id,
        order_item_index,
        catalog_id,
        catalog_affiliate_id,
        affiliate_link_id,
        product_id,
        product_name,
        currency,
        product_amount,
        commission_percent,
        commission_amount,
        status
      ) values (
        new.id,
        item_index,
        new.catalog_id,
        link_row.catalog_affiliate_id,
        link_row.link_id,
        link_row.product_id,
        left(coalesce(item ->> 'name', link_row.product_name), 160),
        coalesce(new.currency, 'BRL'),
        product_base,
        link_row.affiliate_commission_percent,
        round(product_base * link_row.affiliate_commission_percent / 100, 6),
        'pending_payment'
      )
      on conflict (order_id, order_item_index) do nothing;
    end loop;

    return new;
  end if;

  if new.status = 'cancelado' or new.payment_status = 'refunded' then
    update public.affiliate_commissions
    set status = case when paid_at is not null then 'review' else 'void' end
    where order_id = new.id
      and status in ('pending_payment', 'payable', 'paid', 'review');
  elsif new.payment_status = 'partially_refunded' then
    update public.affiliate_commissions
    set status = 'review'
    where order_id = new.id and status in ('pending_payment', 'payable', 'paid');
  elsif new.payment_status in ('approved', 'captured') then
    update public.affiliate_commissions
    set status = 'payable',
        payable_at = coalesce(payable_at, now())
    where order_id = new.id and status = 'pending_payment';
  end if;

  return new;
end;
$$;
revoke all on function public.capture_affiliate_order_commissions() from public, anon, authenticated;

drop trigger if exists orders_capture_affiliate_commissions on public.orders;
create trigger orders_capture_affiliate_commissions
  after insert or update of status, payment_status
  on public.orders
  for each row
  execute function public.capture_affiliate_order_commissions();

notify pgrst, 'reload schema';

commit;

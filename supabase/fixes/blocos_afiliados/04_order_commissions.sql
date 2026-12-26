-- Afiliados nativos: Comissões de pedidos e trigger; executar em ordem.
begin;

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

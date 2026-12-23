begin;

-- Pedidos antigos ainda não pagos deixam de aparecer como nova notificação.
update public.seller_order_notifications n
   set read_at = coalesce(n.read_at, now())
  from public.orders o
 where o.id = n.order_id
   and n.read_at is null
   and coalesce(o.payment_status, '') not in ('approved', 'captured')
   and exists (
     select 1
       from jsonb_array_elements(
         case
           when jsonb_typeof(o.items) = 'array' then o.items
           else '[]'::jsonb
         end
       ) as item(value)
      where coalesce(item.value ->> 'product_id', item.value ->> 'productId') =
        '687ad9e5-6fca-431d-ba4d-aa3bfac6771b'
   );

-- Os planos anual e vitalício aguardam pagamento; os demais produtos mantêm
-- o aviso imediato ao criar o pedido.
create or replace function public.register_seller_order_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agenda_creator_plan boolean;
begin
  select exists (
    select 1
      from jsonb_array_elements(
        case
          when jsonb_typeof(new.items) = 'array' then new.items
          else '[]'::jsonb
        end
      ) as item(value)
     where coalesce(item.value ->> 'product_id', item.value ->> 'productId') =
       '687ad9e5-6fca-431d-ba4d-aa3bfac6771b'
  )
  into v_agenda_creator_plan;

  if tg_op = 'UPDATE' and not v_agenda_creator_plan then
    return new;
  end if;

  if v_agenda_creator_plan
     and coalesce(new.payment_status, '') not in ('approved', 'captured') then
    return new;
  end if;

  insert into public.seller_order_notifications
    (order_id, catalog_id, customer_name, total, currency, payment_method)
  values
    (new.id, new.catalog_id, new.customer_name, new.total, new.currency, new.payment_method)
  on conflict (order_id) do nothing;

  return new;
end $$;

drop trigger if exists orders_register_seller_notification on public.orders;
create trigger orders_register_seller_notification
  after insert on public.orders
  for each row execute function public.register_seller_order_notification();

drop trigger if exists orders_register_paid_plan_notification on public.orders;
create trigger orders_register_paid_plan_notification
  after update of payment_status on public.orders
  for each row execute function public.register_seller_order_notification();

notify pgrst, 'reload schema';
commit;

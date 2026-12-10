-- Controle de estoque opcional por produto.
-- O saldo permanece privado; o catálogo público só recebe estado seguro e,
-- quando autorizado pelo lojista, a quantidade disponível.

create table if not exists public.product_inventory (
  product_id uuid primary key references public.products(id) on delete cascade,
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  manage_stock boolean not null default true,
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
  minimum_quantity integer not null default 0 check (minimum_quantity >= 0),
  show_quantity boolean not null default false,
  ready_for_delivery boolean not null default false,
  allow_oversell boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists product_inventory_catalog_idx
  on public.product_inventory (catalog_id, manage_stock, product_id);

create table if not exists public.order_stock_reservations (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  product_name text not null,
  requested_quantity integer not null check (requested_quantity > 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  backordered_quantity integer not null default 0 check (backordered_quantity >= 0),
  status text not null default 'reserved'
    check (status in ('reserved', 'consumed', 'released', 'refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, product_id)
);

create index if not exists order_stock_reservations_catalog_active_idx
  on public.order_stock_reservations (catalog_id, status, product_id)
  where status = 'reserved';

create table if not exists public.product_stock_movements (
  id bigint generated always as identity primary key,
  product_id uuid references public.products(id) on delete set null,
  catalog_id uuid not null references public.catalogs(id) on delete cascade,
  product_name text not null,
  order_id uuid references public.orders(id) on delete set null,
  movement_type text not null
    check (movement_type in ('entry', 'sale', 'cancellation', 'refund', 'adjustment')),
  quantity integer not null check (quantity > 0),
  delta integer not null,
  quantity_before integer not null check (quantity_before >= 0),
  quantity_after integer not null check (quantity_after >= 0),
  operation_key text not null unique,
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists product_stock_movements_catalog_created_idx
  on public.product_stock_movements (catalog_id, created_at desc);
create index if not exists product_stock_movements_product_created_idx
  on public.product_stock_movements (product_id, created_at desc);

alter table public.product_inventory enable row level security;
alter table public.order_stock_reservations enable row level security;
alter table public.product_stock_movements enable row level security;

revoke all on public.product_inventory from anon, authenticated;
revoke all on public.order_stock_reservations from anon, authenticated;
revoke all on public.product_stock_movements from anon, authenticated;
grant select on public.product_inventory to authenticated;
grant select on public.order_stock_reservations to authenticated;
grant select on public.product_stock_movements to authenticated;
grant all on public.product_inventory to service_role;
grant all on public.order_stock_reservations to service_role;
grant all on public.product_stock_movements to service_role;
grant usage, select on sequence public.order_stock_reservations_id_seq to service_role;
grant usage, select on sequence public.product_stock_movements_id_seq to service_role;

drop policy if exists product_inventory_owner_read on public.product_inventory;
create policy product_inventory_owner_read on public.product_inventory
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists order_stock_reservations_owner_read on public.order_stock_reservations;
create policy order_stock_reservations_owner_read on public.order_stock_reservations
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = catalog_id and c.user_id = auth.uid()
  ));

drop policy if exists product_stock_movements_owner_read on public.product_stock_movements;
create policy product_stock_movements_owner_read on public.product_stock_movements
  for select to authenticated
  using (exists (
    select 1 from public.catalogs c
    where c.id = catalog_id and c.user_id = auth.uid()
  ));

-- A função pública nunca revela saldo oculto, apenas status e possibilidade de
-- compra. Ela só retorna linhas para produtos que ativaram o gerenciamento.
create or replace function public.get_public_product_inventory(p_catalog_id uuid)
returns table (
  product_id uuid,
  status text,
  displayed_quantity integer,
  can_purchase boolean,
  ready_for_delivery boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    case
      when not p.available or available_qty <= 0 then 'out_of_stock'
      when available_qty <= i.minimum_quantity then 'low_stock'
      when i.ready_for_delivery then 'ready_for_delivery'
      else 'in_stock'
    end,
    case when p.available and i.show_quantity then available_qty else null end,
    p.available and (available_qty > 0 or i.allow_oversell),
    i.ready_for_delivery and available_qty > 0
  from public.products p
  join public.product_inventory i on i.product_id = p.id
  cross join lateral (
    select greatest(
      i.quantity_on_hand - coalesce((
        select sum(r.reserved_quantity)
        from public.order_stock_reservations r
        where r.product_id = p.id and r.status = 'reserved'
      ), 0),
      0
    )::integer as available_qty
  ) stock
  where p.catalog_id = p_catalog_id and i.manage_stock;
$$;

revoke all on function public.get_public_product_inventory(uuid) from public;
grant execute on function public.get_public_product_inventory(uuid) to anon, authenticated, service_role;

-- Cria uma reserva ao inserir qualquer pedido, inclusive os antigos caminhos
-- de fallback. A reserva não reduz o saldo físico; só impede corridas simultâneas.
create or replace function public.reserve_order_inventory_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item record;
  v_product public.products%rowtype;
  v_inventory public.product_inventory%rowtype;
  v_active_reserved integer;
  v_available integer;
  v_reserved integer;
  v_backordered integer;
begin
  if jsonb_typeof(coalesce(new.items, '[]'::jsonb)) <> 'array' then
    raise exception using errcode = 'P0001', message = 'VC_STOCK_ITEMS_INVALID';
  end if;

  for v_item in
    select
      (entry.value ->> 'product_id')::uuid as product_id,
      sum((entry.value ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) as entry(value)
    where nullif(entry.value ->> 'product_id', '') is not null
    group by (entry.value ->> 'product_id')::uuid
    order by (entry.value ->> 'product_id')::uuid
  loop
    if v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 999 then
      raise exception using errcode = 'P0001', message = 'VC_STOCK_QUANTITY_INVALID';
    end if;

    select * into v_product
    from public.products p
    where p.id = v_item.product_id and p.catalog_id = new.catalog_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'VC_STOCK_PRODUCT_INVALID';
    end if;
    if not v_product.available then
      raise exception using errcode = 'P0001', message = 'VC_PRODUCT_UNAVAILABLE';
    end if;

    select * into v_inventory
    from public.product_inventory i
    where i.product_id = v_product.id and i.catalog_id = new.catalog_id
    for update;
    if not found or not v_inventory.manage_stock then
      continue;
    end if;

    select coalesce(sum(r.reserved_quantity), 0)::integer into v_active_reserved
    from public.order_stock_reservations r
    where r.product_id = v_product.id and r.status = 'reserved';

    v_available := greatest(v_inventory.quantity_on_hand - v_active_reserved, 0);
    if not v_inventory.allow_oversell and v_item.quantity > v_available then
      raise exception using
        errcode = 'P0001',
        message = 'VC_STOCK_INSUFFICIENT',
        detail = format('product=%s available=%s', v_product.name, v_available);
    end if;

    v_reserved := least(v_item.quantity, v_available);
    v_backordered := v_item.quantity - v_reserved;
    insert into public.order_stock_reservations (
      order_id, product_id, catalog_id, product_name,
      requested_quantity, reserved_quantity, backordered_quantity
    ) values (
      new.id, v_product.id, new.catalog_id, v_product.name,
      v_item.quantity, v_reserved, v_backordered
    );
  end loop;

  return new;
end $$;

revoke all on function public.reserve_order_inventory_on_insert() from public, anon, authenticated;
grant execute on function public.reserve_order_inventory_on_insert() to service_role, postgres;

drop trigger if exists orders_reserve_product_inventory on public.orders;
create trigger orders_reserve_product_inventory
  after insert on public.orders
  for each row execute function public.reserve_order_inventory_on_insert();

-- A venda só reduz o saldo no estado financeiro aprovado/capturado. Repetições
-- de webhooks não repetem a movimentação porque a reserva muda de estado uma vez.
create or replace function public.apply_order_inventory_transition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reservation record;
  v_inventory public.product_inventory%rowtype;
  v_before integer;
  v_after integer;
  v_reason text;
begin
  if new.payment_status in ('approved', 'captured')
     and old.payment_status is distinct from new.payment_status then
    for v_reservation in
      select * from public.order_stock_reservations r
      where r.order_id = new.id and r.status = 'reserved'
      order by r.product_id
      for update
    loop
      if v_reservation.product_id is null then
        continue;
      end if;
      select * into v_inventory
      from public.product_inventory i
      where i.product_id = v_reservation.product_id
      for update;
      if not found or not v_inventory.manage_stock then
        update public.order_stock_reservations
          set status = 'released', updated_at = now()
          where id = v_reservation.id;
        continue;
      end if;

      v_before := v_inventory.quantity_on_hand;
      if v_reservation.reserved_quantity > v_before then
        raise exception using errcode = 'P0001', message = 'VC_STOCK_RESERVATION_CORRUPT';
      end if;
      v_after := v_before - v_reservation.reserved_quantity;
      update public.product_inventory
        set quantity_on_hand = v_after, updated_at = now()
        where product_id = v_reservation.product_id;

      v_reason := case
        when v_reservation.backordered_quantity > 0
          then format('%s unidade(s) sob encomenda', v_reservation.backordered_quantity)
        else null
      end;
      insert into public.product_stock_movements (
        product_id, catalog_id, product_name, order_id, movement_type,
        quantity, delta, quantity_before, quantity_after, operation_key, note
      ) values (
        v_reservation.product_id, v_reservation.catalog_id, v_reservation.product_name,
        new.id, 'sale', v_reservation.requested_quantity, -v_reservation.reserved_quantity,
        v_before, v_after, 'sale:' || new.id::text || ':' || v_reservation.product_id::text, v_reason
      ) on conflict (operation_key) do nothing;

      update public.order_stock_reservations
        set status = 'consumed', updated_at = now()
        where id = v_reservation.id;
    end loop;
    return new;
  end if;

  if new.payment_status = 'refunded' and old.payment_status is distinct from 'refunded' then
    for v_reservation in
      select * from public.order_stock_reservations r
      where r.order_id = new.id and r.status in ('consumed', 'reserved')
      order by r.product_id
      for update
    loop
      if v_reservation.product_id is null then
        update public.order_stock_reservations
          set status = 'refunded', updated_at = now()
          where id = v_reservation.id;
        continue;
      end if;
      select * into v_inventory
      from public.product_inventory i
      where i.product_id = v_reservation.product_id
      for update;
      if not found then
        continue;
      end if;

      v_before := v_inventory.quantity_on_hand;
      v_after := case
        when v_reservation.status = 'consumed'
          then v_before + v_reservation.reserved_quantity
        else v_before
      end;
      if v_after <> v_before then
        update public.product_inventory
          set quantity_on_hand = v_after, updated_at = now()
          where product_id = v_reservation.product_id;
      end if;
      insert into public.product_stock_movements (
        product_id, catalog_id, product_name, order_id, movement_type,
        quantity, delta, quantity_before, quantity_after, operation_key, note
      ) values (
        v_reservation.product_id, v_reservation.catalog_id, v_reservation.product_name,
        new.id, 'refund', v_reservation.requested_quantity, v_after - v_before,
        v_before, v_after, 'refund:' || new.id::text || ':' || v_reservation.product_id::text,
        'Reposição após estorno integral'
      ) on conflict (operation_key) do nothing;
      update public.order_stock_reservations
        set status = 'refunded', updated_at = now()
        where id = v_reservation.id;
    end loop;
    return new;
  end if;

  if new.payment_status in ('failed', 'cancelled') then
    v_reason := 'Pagamento encerrado';
    for v_reservation in
      select * from public.order_stock_reservations r
      where r.order_id = new.id and r.status = 'reserved'
      order by r.product_id
      for update
    loop
      if v_reservation.product_id is not null then
        select * into v_inventory
        from public.product_inventory i
        where i.product_id = v_reservation.product_id
        for update;
        if found then
          insert into public.product_stock_movements (
            product_id, catalog_id, product_name, order_id, movement_type,
            quantity, delta, quantity_before, quantity_after, operation_key, note
          ) values (
            v_reservation.product_id, v_reservation.catalog_id, v_reservation.product_name,
            new.id, 'cancellation', v_reservation.requested_quantity, 0,
            v_inventory.quantity_on_hand, v_inventory.quantity_on_hand,
            'cancel:' || new.id::text || ':' || v_reservation.product_id::text, v_reason
          ) on conflict (operation_key) do nothing;
        end if;
      end if;
      update public.order_stock_reservations
        set status = 'released', updated_at = now()
        where id = v_reservation.id;
    end loop;
  end if;

  -- Cancelamento offline/manual encerra a venda e devolve ao saldo as unidades
  -- já baixadas. Um cancelamento de pagamento externo não faz isso: a cobrança
  -- ainda pode ser aprovada e o lojista não executou um estorno no provedor.
  if new.status = 'cancelado'
     and old.status is distinct from 'cancelado'
     and new.payment_provider is null then
    for v_reservation in
      select * from public.order_stock_reservations r
      where r.order_id = new.id and r.status in ('reserved', 'consumed')
      order by r.product_id
      for update
    loop
      if v_reservation.product_id is not null then
        select * into v_inventory
        from public.product_inventory i
        where i.product_id = v_reservation.product_id
        for update;
        if found then
          v_before := v_inventory.quantity_on_hand;
          v_after := case
            when v_reservation.status = 'consumed'
              then v_before + v_reservation.reserved_quantity
            else v_before
          end;
          if v_after <> v_before then
            update public.product_inventory
              set quantity_on_hand = v_after, updated_at = now()
              where product_id = v_reservation.product_id;
          end if;
          insert into public.product_stock_movements (
            product_id, catalog_id, product_name, order_id, movement_type,
            quantity, delta, quantity_before, quantity_after, operation_key, note
          ) values (
            v_reservation.product_id, v_reservation.catalog_id, v_reservation.product_name,
            new.id, 'cancellation', v_reservation.requested_quantity, v_after - v_before,
            v_before, v_after, 'cancel:' || new.id::text || ':' || v_reservation.product_id::text,
            'Pedido cancelado pelo lojista'
          ) on conflict (operation_key) do nothing;
        end if;
      end if;
      update public.order_stock_reservations
        set status = 'released', updated_at = now()
        where id = v_reservation.id;
    end loop;
  end if;

  return new;
end $$;

revoke all on function public.apply_order_inventory_transition() from public, anon, authenticated;
grant execute on function public.apply_order_inventory_transition() to service_role, postgres;

drop trigger if exists orders_apply_product_inventory on public.orders;
create trigger orders_apply_product_inventory
  after update of payment_status, status on public.orders
  for each row execute function public.apply_order_inventory_transition();

-- Não permite desativar/apagar o estoque de um produto com pedidos ainda
-- reservados; isso evita perder a proteção de uma cobrança externa pendente.
create or replace function public.guard_product_inventory_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.order_stock_reservations r
    where r.product_id = old.id and r.status = 'reserved'
  ) then
    raise exception using errcode = 'P0001', message = 'VC_STOCK_HAS_ACTIVE_RESERVATIONS';
  end if;
  return old;
end $$;

revoke all on function public.guard_product_inventory_delete() from public, anon, authenticated;
grant execute on function public.guard_product_inventory_delete() to service_role, postgres;

drop trigger if exists products_guard_inventory_delete on public.products;
create trigger products_guard_inventory_delete
  before delete on public.products
  for each row execute function public.guard_product_inventory_delete();

-- Exclusão de pedido de teste é um recurso existente do painel. Se ele já
-- consumiu/reservou estoque, recompõe/libera o saldo antes do cascade.
create or replace function public.restore_stock_before_test_order_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reservation record;
  v_inventory public.product_inventory%rowtype;
  v_before integer;
  v_after integer;
  v_delta integer;
  v_type text;
begin
  if not old.is_test_order then
    return old;
  end if;
  for v_reservation in
    select * from public.order_stock_reservations r
    where r.order_id = old.id and r.status in ('reserved', 'consumed')
    order by r.product_id
    for update
  loop
    if v_reservation.product_id is null then
      continue;
    end if;
    select * into v_inventory
    from public.product_inventory i
    where i.product_id = v_reservation.product_id
    for update;
    if not found then
      continue;
    end if;
    v_before := v_inventory.quantity_on_hand;
    v_delta := case
      when v_reservation.status = 'consumed' then v_reservation.reserved_quantity
      else 0
    end;
    v_after := v_before + v_delta;
    v_type := case when v_delta > 0 then 'adjustment' else 'cancellation' end;
    if v_after <> v_before then
      update public.product_inventory
        set quantity_on_hand = v_after, updated_at = now()
        where product_id = v_reservation.product_id;
    end if;
    insert into public.product_stock_movements (
      product_id, catalog_id, product_name, order_id, movement_type,
      quantity, delta, quantity_before, quantity_after, operation_key, note
    ) values (
      v_reservation.product_id, v_reservation.catalog_id, v_reservation.product_name,
      old.id, v_type, v_reservation.requested_quantity, v_delta,
      v_before, v_after,
      'test-delete:' || old.id::text || ':' || v_reservation.product_id::text,
      'Liberação de estoque ao excluir pedido de teste'
    ) on conflict (operation_key) do nothing;
  end loop;
  return old;
end $$;

revoke all on function public.restore_stock_before_test_order_delete() from public, anon, authenticated;
grant execute on function public.restore_stock_before_test_order_delete() to service_role, postgres;

drop trigger if exists orders_restore_test_stock_before_delete on public.orders;
create trigger orders_restore_test_stock_before_delete
  before delete on public.orders
  for each row execute function public.restore_stock_before_test_order_delete();

create or replace function public.save_product_inventory_settings(
  p_product_id uuid,
  p_enabled boolean,
  p_quantity_on_hand integer,
  p_minimum_quantity integer,
  p_show_quantity boolean,
  p_ready_for_delivery boolean,
  p_allow_oversell boolean,
  p_operation_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_catalog_id uuid;
  v_product_name text;
  v_inventory public.product_inventory%rowtype;
  v_exists boolean;
  v_active_reserved integer;
  v_before integer;
  v_after integer;
  v_delta integer;
  v_operation_key text := 'settings:' || p_operation_id::text;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Não autorizado.';
  end if;
  if p_operation_id is null
     or p_quantity_on_hand is null or p_quantity_on_hand < 0
     or p_minimum_quantity is null or p_minimum_quantity < 0 then
    raise exception using errcode = '22023', message = 'Quantidade de estoque inválida.';
  end if;

  select p.catalog_id, p.name into v_catalog_id, v_product_name
  from public.products p
  join public.catalogs c on c.id = p.catalog_id
  where p.id = p_product_id and c.user_id = auth.uid();
  if not found then
    raise exception using errcode = '42501', message = 'Produto não encontrado nesta loja.';
  end if;

  select * into v_inventory from public.product_inventory i
  where i.product_id = p_product_id for update;
  v_exists := found;
  if not v_exists and not p_enabled then
    return;
  end if;

  if exists (
    select 1 from public.product_stock_movements m
    where m.operation_key = v_operation_key
  ) then
    return;
  end if;

  if p_enabled and exists (
    select 1
    from public.orders o
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(o.items) = 'array' then o.items else '[]'::jsonb end
    ) item(value)
    where o.catalog_id = v_catalog_id
      and coalesce(o.payment_status, 'pending') = 'pending'
      and (
        o.status in ('novo', 'confirmado', 'em_preparacao', 'pronto')
        or (o.status = 'cancelado' and o.payment_provider is not null)
      )
      and item.value ->> 'product_id' = p_product_id::text
      and not exists (
        select 1 from public.order_stock_reservations r
        where r.order_id = o.id and r.product_id = p_product_id
      )
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'Há pedidos pendentes deste produto. Resolva-os antes de ativar o estoque.';
  end if;

  select coalesce(sum(r.reserved_quantity), 0)::integer into v_active_reserved
  from public.order_stock_reservations r
  where r.product_id = p_product_id and r.status = 'reserved';

  if v_exists and not p_enabled and v_active_reserved > 0 then
    raise exception using
      errcode = 'P0001',
      message = 'Não é possível desativar o estoque enquanto houver pedidos reservados.';
  end if;

  if not v_exists then
    insert into public.product_inventory (
      product_id, catalog_id, manage_stock, quantity_on_hand, minimum_quantity,
      show_quantity, ready_for_delivery, allow_oversell
    ) values (
      p_product_id, v_catalog_id, true, p_quantity_on_hand, p_minimum_quantity,
      p_show_quantity, p_ready_for_delivery, p_allow_oversell
    );
    if p_quantity_on_hand > 0 then
      insert into public.product_stock_movements (
        product_id, catalog_id, product_name, movement_type, quantity, delta,
        quantity_before, quantity_after, operation_key, note, created_by
      ) values (
        p_product_id, v_catalog_id, v_product_name, 'entry', p_quantity_on_hand,
        p_quantity_on_hand, 0, p_quantity_on_hand, v_operation_key,
        'Saldo inicial informado no cadastro do produto', auth.uid()
      ) on conflict (operation_key) do nothing;
    end if;
    return;
  end if;

  v_before := v_inventory.quantity_on_hand;
  v_after := case when p_enabled then p_quantity_on_hand else v_before end;
  if v_after < v_active_reserved then
    raise exception using
      errcode = 'P0001',
      message = 'A quantidade não pode ficar abaixo das unidades reservadas para pedidos pendentes.';
  end if;

  update public.product_inventory
  set manage_stock = p_enabled,
      quantity_on_hand = v_after,
      minimum_quantity = p_minimum_quantity,
      show_quantity = p_show_quantity,
      ready_for_delivery = p_ready_for_delivery,
      allow_oversell = p_allow_oversell,
      updated_at = now()
  where product_id = p_product_id;

  v_delta := v_after - v_before;
  if v_delta <> 0 then
    insert into public.product_stock_movements (
      product_id, catalog_id, product_name, movement_type, quantity, delta,
      quantity_before, quantity_after, operation_key, note, created_by
    ) values (
      p_product_id, v_catalog_id, v_product_name, 'adjustment', abs(v_delta), v_delta,
      v_before, v_after, v_operation_key, 'Ajuste de quantidade pelo cadastro do produto',
      auth.uid()
    ) on conflict (operation_key) do nothing;
  end if;
end $$;

revoke all on function public.save_product_inventory_settings(uuid,boolean,integer,integer,boolean,boolean,boolean,uuid)
  from public, anon;
grant execute on function public.save_product_inventory_settings(uuid,boolean,integer,integer,boolean,boolean,boolean,uuid)
  to authenticated, service_role;

create or replace function public.adjust_product_inventory(
  p_product_id uuid,
  p_operation text,
  p_quantity integer,
  p_note text,
  p_operation_id uuid
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inventory public.product_inventory%rowtype;
  v_product_name text;
  v_before integer;
  v_after integer;
  v_delta integer;
  v_reserved integer;
  v_movement_type text;
  v_operation_key text := 'manual:' || p_operation_id::text;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Não autorizado.';
  end if;
  if p_operation_id is null
     or p_operation not in ('entry', 'exit', 'adjustment')
     or p_quantity is null or p_quantity < 0
     or (p_operation in ('entry', 'exit') and p_quantity = 0) then
    raise exception using errcode = '22023', message = 'Movimentação inválida.';
  end if;

  select i.* into v_inventory
  from public.product_inventory i
  join public.catalogs c on c.id = i.catalog_id
  where i.product_id = p_product_id and c.user_id = auth.uid()
  for update of i;
  if not found or not v_inventory.manage_stock then
    raise exception using errcode = '42501', message = 'Estoque gerenciado não encontrado.';
  end if;
  select p.name into v_product_name from public.products p where p.id = p_product_id;

  if exists (select 1 from public.product_stock_movements where operation_key = v_operation_key) then
    return v_inventory.quantity_on_hand;
  end if;

  select coalesce(sum(r.reserved_quantity), 0)::integer into v_reserved
  from public.order_stock_reservations r
  where r.product_id = p_product_id and r.status = 'reserved';
  v_before := v_inventory.quantity_on_hand;
  if p_operation = 'entry' then
    v_after := v_before + p_quantity;
    v_movement_type := 'entry';
  elsif p_operation = 'exit' then
    v_after := v_before - p_quantity;
    v_movement_type := 'adjustment';
  else
    v_after := p_quantity;
    v_movement_type := 'adjustment';
  end if;
  if v_after < 0 or v_after < v_reserved then
    raise exception using errcode = 'P0001', message = 'O ajuste não pode ficar abaixo do estoque reservado.';
  end if;
  v_delta := v_after - v_before;
  if v_delta = 0 then
    return v_after;
  end if;

  update public.product_inventory
  set quantity_on_hand = v_after, updated_at = now()
  where product_id = p_product_id;
  insert into public.product_stock_movements (
    product_id, catalog_id, product_name, movement_type, quantity, delta,
    quantity_before, quantity_after, operation_key, note, created_by
  ) values (
    p_product_id, v_inventory.catalog_id, v_product_name, v_movement_type,
    abs(v_delta), v_delta, v_before, v_after, v_operation_key,
    nullif(left(trim(coalesce(p_note, '')), 500), ''), auth.uid()
  );
  return v_after;
end $$;

revoke all on function public.adjust_product_inventory(uuid,text,integer,text,uuid)
  from public, anon;
grant execute on function public.adjust_product_inventory(uuid,text,integer,text,uuid)
  to authenticated, service_role;

create or replace function public.confirm_offline_order_payment(
  p_order_id uuid,
  p_actor uuid
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if p_actor is null or not exists (
    select 1 from public.orders o
    join public.catalogs c on c.id = o.catalog_id
    where o.id = p_order_id and c.user_id = p_actor
  ) then
    raise exception using errcode = '42501', message = 'Pedido não encontrado nesta loja.';
  end if;

  update public.orders o
  set payment_status = 'approved',
      payment_method = 'whatsapp'
  where o.id = p_order_id
    and o.payment_status = 'pending'
    and o.payment_provider is null
    and coalesce(o.payment_method, 'whatsapp') = 'whatsapp'
    and o.status <> 'cancelado'
    and not exists (
      select 1 from public.payment_transactions pt where pt.order_id = o.id
    )
  returning o.* into v_order;
  return found;
end $$;

revoke all on function public.confirm_offline_order_payment(uuid,uuid) from public, anon, authenticated;
grant execute on function public.confirm_offline_order_payment(uuid,uuid) to service_role;

notify pgrst, 'reload schema';

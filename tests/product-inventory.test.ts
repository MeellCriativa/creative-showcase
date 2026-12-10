import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  canPurchaseFromInventory,
  deriveInventoryStatus,
  planInventoryReservation,
} from "../src/lib/inventoryPure.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("status de estoque segue saldo disponível, limite mínimo e pronta entrega", () => {
  assert.equal(
    deriveInventoryStatus({
      quantityAvailable: 0,
      minimumQuantity: 2,
      readyForDelivery: true,
    }),
    "out_of_stock",
  );
  assert.equal(
    deriveInventoryStatus({
      quantityAvailable: 2,
      minimumQuantity: 2,
      readyForDelivery: true,
    }),
    "low_stock",
  );
  assert.equal(
    deriveInventoryStatus({
      quantityAvailable: 5,
      minimumQuantity: 2,
      readyForDelivery: true,
    }),
    "ready_for_delivery",
  );
  assert.equal(
    deriveInventoryStatus({
      quantityAvailable: 5,
      minimumQuantity: 2,
      readyForDelivery: false,
    }),
    "in_stock",
  );
  assert.equal(
    deriveInventoryStatus({
      quantityAvailable: 5,
      minimumQuantity: 2,
      readyForDelivery: true,
      productAvailable: false,
    }),
    "out_of_stock",
  );
});

test("permite zerado apenas quando vendedor habilitou venda sem estoque", () => {
  assert.equal(
    canPurchaseFromInventory({
      quantityAvailable: 0,
      minimumQuantity: 0,
      readyForDelivery: false,
      allowOversell: false,
    }),
    false,
  );
  assert.equal(
    canPurchaseFromInventory({
      quantityAvailable: 0,
      minimumQuantity: 0,
      readyForDelivery: false,
      allowOversell: true,
    }),
    true,
  );
  assert.equal(
    canPurchaseFromInventory({
      quantityAvailable: 10,
      minimumQuantity: 0,
      readyForDelivery: false,
      productAvailable: false,
      allowOversell: true,
    }),
    false,
  );
});

test("reserva simultânea consome só unidades não reservadas e rejeita excesso", () => {
  const first = planInventoryReservation({
    quantityOnHand: 5,
    currentlyReserved: 0,
    requestedQuantity: 3,
    allowOversell: false,
  });
  assert.deepEqual(first, {
    allowed: true,
    availableQuantity: 5,
    reservedQuantity: 3,
    backorderedQuantity: 0,
  });

  const second = planInventoryReservation({
    quantityOnHand: 5,
    currentlyReserved: first.reservedQuantity,
    requestedQuantity: 3,
    allowOversell: false,
  });
  assert.equal(second.allowed, false);
  assert.equal(second.availableQuantity, 2);
  assert.equal(second.reservedQuantity, 0);
});

test("venda sem estoque autorizada cria apenas a parcela sob encomenda", () => {
  const plan = planInventoryReservation({
    quantityOnHand: 2,
    currentlyReserved: 1,
    requestedQuantity: 4,
    allowOversell: true,
  });
  assert.deepEqual(plan, {
    allowed: true,
    availableQuantity: 1,
    reservedQuantity: 1,
    backorderedQuantity: 3,
  });
});

test("migration mantém saldo privado e restringe escrita à RPC", () => {
  const sql = read("supabase/migrations/20261210000000_product_inventory.sql");
  assert.match(sql, /alter table public\.product_inventory enable row level security/i);
  assert.match(sql, /revoke all on public\.product_inventory from anon, authenticated/i);
  assert.match(sql, /create policy product_inventory_owner_read[\s\S]*c\.user_id = auth\.uid\(\)/i);
  assert.match(sql, /displayed_quantity[\s\S]*case when p\.available and i\.show_quantity then available_qty else null end/i);
  assert.match(sql, /security definer[\s\S]*set search_path = public/i);
});

test("reserva com lock e operation keys protege venda repetida, aprovação, cancelamento e estorno", () => {
  const sql = read("supabase/migrations/20261210000000_product_inventory.sql");
  assert.match(sql, /for update;/i);
  assert.match(sql, /unique \(order_id, product_id\)/i);
  assert.match(sql, /orders_reserve_product_inventory[\s\S]*after insert on public\.orders/i);
  assert.match(sql, /new\.payment_status in \('approved', 'captured'\)/i);
  assert.match(sql, /new\.payment_status = 'refunded'/i);
  assert.match(sql, /'sale:' \|\| new\.id::text/i);
  assert.match(sql, /'refund:' \|\| new\.id::text/i);
  assert.match(sql, /'cancel:' \|\| new\.id::text/i);
});

test("checkout e gatilhos compartilham stock guard, sem confiar na quantidade do navegador", () => {
  const orders = read("supabase/functions/_shared/payments/orders.ts");
  const payments = read("supabase/functions/payments/index.ts");
  const checkout = read("src/routes/c.$slug.tsx");
  assert.match(orders, /VC_STOCK_INSUFFICIENT/);
  assert.match(checkout, /canPurchaseProduct\(product\)/);
  assert.match(payments, /confirmOfflinePaymentAction/);
});

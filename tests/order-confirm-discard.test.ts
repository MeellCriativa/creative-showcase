import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

const panel = read("src/routes/painel.pedidos.tsx");
const pixFunction = read("supabase/functions/pix-manual/index.ts");
const pixClient = read("src/lib/pixManual.ts");
const sqlFix = read("supabase/fixes/20261204_orders_confirm_or_discard.sql");
const sqlMigration = read("supabase/migrations/20261204000000_orders_confirm_or_discard.sql");
const ordersTranslations = read("src/i18n/namespaces/orders.ts");
const catalogTranslations = read("src/i18n/namespaces/catalog.ts");
const catalogPage = read("src/routes/c.$slug.tsx");

test("pedido novo oferece confirmar ou descartar, preservando o andamento depois", () => {
  assert.match(panel, /order\.status === "novo" \|\| pendingManualPix/);
  assert.match(panel, /orders\.actions\.confirmOrder/);
  assert.match(panel, /orders\.actions\.discardOrder/);
  assert.match(panel, /order\.status !== "cancelado" \? \(/);
  assert.match(panel, /onDiscardOrder\(order\.id\)/);
  assert.match(panel, /discardOrderRequest/);
  assert.match(panel, /orders\.actions\.confirmDiscard/);
});

test("pedidos antigos com Pix manual pendente também oferecem confirmar ou descartar", () => {
  assert.match(panel, /const pendingManualPix =\s*order\.payment_method === "pix_manual"/);
  assert.match(panel, /order\.payment_status === "pending"/);
  assert.match(panel, /const showDecisionActions = order\.status === "novo" \|\| pendingManualPix/);
  const discard = pixFunction.slice(pixFunction.indexOf('if (action === "discard")'));
  assert.match(discard, /order\.status !== "novo" && !pendingManualPix/);
  assert.match(discard, /\.eq\("status", order\.status\)/);
});

test("confirmar Pix não depende da declaração do comprador e marca pagamento aprovado", () => {
  const confirmation = pixFunction.slice(pixFunction.indexOf('if (action === "confirm")'));
  assert.doesNotMatch(confirmation, /if \(!order\.pix_declared_at\)/);
  assert.match(confirmation, /confirm_manual_payment/);
  assert.match(confirmation, /await deliverDigitalOrder/);
  assert.match(sqlFix, /o\.status is distinct from 'cancelado'/);
  assert.doesNotMatch(sqlFix, /o\.pix_declared_at is not null/);
  assert.match(sqlMigration, /payment_status = 'approved'/);
});

test("descartar encerra Pix manual pendente e bloqueia declaração/confirmacão posterior", () => {
  const discard = pixFunction.slice(pixFunction.indexOf('if (action === "discard")'));
  const declare = pixFunction.slice(pixFunction.indexOf('if (action === "declare_paid")'));
  assert.match(discard, /status: "cancelado", payment_status: "cancelled"/);
  assert.match(discard, /payment_method === "pix_manual"/);
  assert.match(declare, /order\.status === "cancelado"/);
  assert.match(pixClient, /"discard", \{ order_id: orderId \}, true/);
});

test("Pix fica verde quando confirmado e não mantém aviso após descarte", () => {
  assert.match(panel, /orders\.pix\.paymentConfirmed/);
  assert.match(panel, /orders\.pix\.orderDiscarded/);
  assert.doesNotMatch(panel, /Aguardando o comprador declarar o pagamento/);
  assert.match(catalogPage, /status\.payment_status === "cancelled"/);
  assert.match(catalogPage, /catalog\.pix\.cancelled/);
});

test("novas ações e mensagens estão traduzidas em pt/en/es", () => {
  for (const key of [
    "confirmOrder:",
    "discardOrder:",
    "confirmDiscard:",
    "buyerDeclared:",
    "verifyBeforeConfirm:",
    "paymentConfirmed:",
    "orderDiscarded:",
  ]) {
    assert.equal((ordersTranslations.match(new RegExp(key, "g")) ?? []).length, 3, key);
  }
  assert.equal((catalogTranslations.match(/cancelled:/g) ?? []).length, 3);
});

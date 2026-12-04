import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

const checkout = read("src/routes/c.$slug.tsx");
const catalog = read("src/lib/catalog.ts");
const orders = read("supabase/functions/_shared/payments/orders.ts");
const ordersPanel = read("src/routes/painel.pedidos.tsx");
const catalogTranslations = read("src/i18n/namespaces/catalog.ts");
const ordersTranslations = read("src/i18n/namespaces/orders.ts");

test("carrinho só com produtos digitais oferece receber o produto por e-mail", () => {
  assert.match(catalog, /export const DIGITAL_DELIVERY_METHOD = \{/);
  assert.match(catalog, /key: "digital_email"/);

  const sheet = checkout.slice(checkout.indexOf("function CartSheet("));
  assert.match(sheet, /const allDigital = items\.length > 0 && items\.every\(/);
  assert.match(sheet, /if \(allDigital\) \{\s*setDeliveryMethod\(DIGITAL_DELIVERY_METHOD\.key\)/);
  assert.match(sheet, /!\s*deliveryMethods\.includes\(DIGITAL_DELIVERY_METHOD\.key\)/);
  assert.match(sheet, /\[\.\.\.deliveryMethods, DIGITAL_DELIVERY_METHOD\.key\]/);
  assert.match(sheet, /\{availableDeliveryMethods\.length > 1 && \(/);
  assert.match(sheet, /\{availableDeliveryMethods\.map\(\(m\) => \{/);
  assert.match(sheet, /deliveryMethod === DIGITAL_DELIVERY_METHOD\.key && hasDigital/);
  assert.match(sheet, /catalog\.cart\.digitalDeliveryHint/);

  // Um carrinho misto (físico + digital) não pode oferecer só o e-mail.
  assert.match(sheet, /availableDeliveryMethods\.length === 1/);
  assert.match(sheet, /!availableDeliveryMethods\.includes\(deliveryMethod\)/);
});

test("backend aceita entrega digital por e-mail sem a loja configurar a modalidade", () => {
  assert.match(orders, /const orderAllDigital =/);
  assert.match(orders, /deliveryMethod === "digital_email" && orderAllDigital/);
  assert.match(orders, /if \(!meEnabled && !digitalEmailEnabled\) \{/);
  // Entrega por e-mail nunca cobra frete.
  assert.match(orders, /if \(deliveryMethod === "melhor_envio"\) \{/);
});

test("pedido mostra a entrega por e-mail e os textos existem em pt/en/es", () => {
  assert.match(ordersPanel, /order\.delivery_method === "digital_email"/);
  assert.match(ordersPanel, /orders\.shipping\.digitalEmail/);

  assert.equal((catalogTranslations.match(/digitalEmail:/g) ?? []).length, 3);
  assert.equal((catalogTranslations.match(/digitalDeliveryHint:/g) ?? []).length, 3);
  assert.equal((ordersTranslations.match(/digitalEmail:/g) ?? []).length, 3);
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("checkout WhatsApp help link includes cart, total, delivery and optional customer details", () => {
  const route = read("src/routes/c.$slug.tsx");

  assert.match(route, /if \(!whatsappPhone \|\| items\.length === 0\) return null/);
  assert.match(route, /buildWhatsappMessage\(\s*\{[\s\S]*items: items\.map/);
  assert.match(route, /subtotal,\s*total: grandTotal/);
  assert.match(route, /deliveryMethod[\s\S]*serviceName: selected\.name[\s\S]*cost: shippingCost/);
  assert.match(
    route,
    /deliveryMethod === "melhor_envio" && !selected[\s\S]*catalog\.cart\.whatsappShippingPending/,
  );
  assert.match(route, /customerName\.trim\(\)[\s\S]*customerPhone\.trim\(\)/);
  assert.match(route, /return whatsappLink\(whatsappPhone, message\)/);
});

test("checkout WhatsApp button is a direct link and does not submit or create an order", () => {
  const route = read("src/routes/c.$slug.tsx");
  const button = route.match(
    /<a\s+href=\{whatsappPaymentHelpUrl\}[\s\S]*?<\/a>/,
  )?.[0];

  assert.ok(button, "the payment-help WhatsApp link should be present");
  assert.match(button, /target="_blank"/);
  assert.match(button, /catalog\.cart\.whatsappPaymentHelp/);
  assert.doesNotMatch(button, /onFinish|createSecureOrder|createPixOrder/);
  assert.match(route, /catalog\.cart\.whatsappPaymentHelpHint/);
});

test("Mercado Pago option explicitly tells buyers to choose Pix or credit card", () => {
  const route = read("src/routes/c.$slug.tsx");
  const translations = read("src/i18n/namespaces/catalog.ts");

  assert.match(route, /method\.provider === "mercadopago"[\s\S]*catalog\.cart\.mercadoPagoPixOrCard/);
  assert.match(translations, /mercadoPagoPixOrCard: "Mercado Pago — Pix ou cartão de crédito"/);
  assert.match(translations, /mercadoPagoPixOrCard: "Mercado Pago — Pix or credit card"/);
  assert.match(translations, /mercadoPagoPixOrCard: "Mercado Pago — Pix o tarjeta de crédito"/);
});

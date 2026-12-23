import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("checkout keeps WhatsApp help as a secondary, optional link", () => {
  const route = read("src/routes/c.$slug.tsx");
  const button = route.match(/<a\s+href=\{whatsappPaymentHelpUrl\}[\s\S]*?<\/a>/)?.[0];

  assert.ok(button, "the optional WhatsApp help link should be available");
  assert.match(button, /target="_blank"/);
  assert.match(button, /text-xs[\s\S]*text-muted-foreground/);
  assert.doesNotMatch(button, /onFinish|createSecureOrder|createPixOrder/);
  assert.match(route, /directCheckout && allDigital[\s\S]*directCheckoutWhatsappOptional/);
  assert.match(route, /directCheckoutWhatsappHint/);
  assert.match(route, /whatsappPaymentHelpHint/);
  assert.match(route, /!directCheckoutActive && !directCheckoutError/);
});

test("Mercado Pago option explicitly tells buyers to choose Pix or credit card", () => {
  const route = read("src/routes/c.$slug.tsx");
  const translations = read("src/i18n/namespaces/catalog.ts");

  assert.match(
    route,
    /method\.provider === "mercadopago"[\s\S]*catalog\.cart\.mercadoPagoPixOrCard/,
  );
  assert.match(translations, /mercadoPagoPixOrCard: "Mercado Pago — Pix ou cartão de crédito"/);
  assert.match(translations, /mercadoPagoPixOrCard: "Mercado Pago — Pix or credit card"/);
  assert.match(translations, /mercadoPagoPixOrCard: "Mercado Pago — Pix o tarjeta de crédito"/);
});

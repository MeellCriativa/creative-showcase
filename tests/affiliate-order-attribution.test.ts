import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

test("ref and aff_click flow through secure and manual Pix checkout", () => {
  const storefront = read("src/routes/c.$slug.tsx");
  const secureOrder = read("supabase/functions/_shared/payments/orders.ts");
  const paymentRouter = read("supabase/functions/payments/index.ts");
  const pixManual = read("supabase/functions/pix-manual/index.ts");

  assert.ok(storefront.includes("affiliate_ref: orderAffiliateAttribution.ref"));
  assert.ok(storefront.includes("affiliate_click_id: orderAffiliateAttribution.clickId"));
  assert.ok(storefront.includes("affiliateRef: orderAffiliateAttribution?.ref ?? null"));
  assert.ok(secureOrder.includes("affiliate_ref: affiliateRef"));
  assert.ok(secureOrder.includes("affiliate_click_id: affiliateClickId"));
  assert.ok(paymentRouter.includes("affiliateRef: (ctx.body.affiliate_ref as string) ?? null"));
  assert.ok(pixManual.includes("affiliateClickId: body.affiliate_click_id"));
});

test("checkout remains backwards compatible until the additive SQL migration runs", () => {
  const storefront = read("src/routes/c.$slug.tsx");
  const secureOrder = read("supabase/functions/_shared/payments/orders.ts");
  const migration = read("supabase/migrations/20261207090000_affiliate_order_attribution.sql");

  assert.ok(storefront.includes("isAffiliateAttributionColumnMissing(error)"));
  assert.ok(storefront.includes("legacyOrder"));
  assert.ok(secureOrder.includes("referral fields unavailable until migration is applied"));
  assert.ok(migration.includes("ADD COLUMN IF NOT EXISTS affiliate_ref"));
  assert.ok(migration.includes("ADD COLUMN IF NOT EXISTS affiliate_click_id"));
  assert.ok(!/DROP POLICY/i.test(migration));
});

test("seller order detail shows the referral code and click id for manual Pix reconciliation", () => {
  const orders = read("src/routes/painel.pedidos.tsx");
  assert.ok(orders.includes("affiliate_ref?: string | null"));
  assert.ok(orders.includes("Indicação de afiliado"));
  assert.ok(orders.includes("aff_click:"));
});

test("Vitrine reveals affiliate name/email only to the owner of the main storefront", () => {
  const lookup = read("supabase/functions/affiliate-identity/index.ts");
  const panel = read("src/routes/painel.pedidos.tsx");
  assert.ok(lookup.includes("verifyUser(req)"));
  assert.ok(lookup.includes('catalog.slug === "meell-criativa"'));
  assert.ok(lookup.includes("catalog.user_id === user.id"));
  assert.ok(lookup.includes("AFFILIATE_LOOKUP_SECRET"));
  assert.ok(lookup.includes("affiliate_ref"));
  assert.ok(panel.includes('enabled: catalog?.slug === "meell-criativa"'));
  assert.ok(panel.includes('showAffiliateIdentity={catalog?.slug === "meell-criativa"}'));
  assert.ok(panel.includes("getAffiliateOrderIdentities"));
});

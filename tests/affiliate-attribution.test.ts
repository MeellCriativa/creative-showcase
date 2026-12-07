import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AFFILIATE_ATTRIBUTION_DAYS,
  parseAffiliateAttribution,
  resolveAffiliateAttribution,
} from "../src/lib/affiliateAttribution.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}

test("affiliate attribution accepts official referral and opaque click id", () => {
  const parsed = parseAffiliateAttribution(
    "?produto=product&valor=annual&ref=ab12cd34&aff_click=123e4567-e89b-42d3-a456-426614174000",
    1000,
  );
  assert.deepEqual(parsed, {
    ref: "AB12CD34",
    clickId: "123e4567-e89b-42d3-a456-426614174000",
    capturedAt: 1000,
  });
});

test("affiliate attribution rejects malformed referral and click identifiers", () => {
  assert.equal(parseAffiliateAttribution("?ref=bad-code&aff_click=bad"), null);
  assert.equal(parseAffiliateAttribution("?ref=AB12CD34&aff_click=bad")?.clickId, null);
});

test("affiliate attribution stores the last valid referral per catalog", () => {
  const storage = new MemoryStorage();
  const first = resolveAffiliateAttribution(
    "meell-criativa",
    "?ref=AB12CD34&aff_click=123e4567-e89b-42d3-a456-426614174000",
    storage,
    1_000,
  );
  assert.equal(first?.ref, "AB12CD34");
  const reopened = resolveAffiliateAttribution("meell-criativa", "", storage, 2_000);
  assert.deepEqual(reopened, first);
  const nextReferral = resolveAffiliateAttribution(
    "meell-criativa",
    "?ref=DEADBEEF",
    storage,
    3_000,
  );
  assert.deepEqual(nextReferral, {
    ref: "DEADBEEF",
    clickId: null,
    capturedAt: 3_000,
  });
  assert.equal(
    resolveAffiliateAttribution("meell-criativa", "?ref=invalid!", storage, 4_000),
    null,
  );
});

test("affiliate attribution storage expires after the maximum configurable window", () => {
  const storage = new MemoryStorage();
  resolveAffiliateAttribution("meell-criativa", "?ref=AB12CD34", storage, 1000);
  const expired = resolveAffiliateAttribution(
    "meell-criativa",
    "",
    storage,
    1000 + 91 * 24 * 60 * 60 * 1000,
  );
  assert.equal(expired, null);
  assert.equal(AFFILIATE_ATTRIBUTION_DAYS, 30);
});

test("secure order functions accept attribution fields and persist them after validation", () => {
  const route = read("src/routes/c.$slug.tsx");
  const client = read("src/lib/payments.ts");
  const pixClient = read("src/lib/pixManual.ts");
  const secureOrders = read("supabase/functions/_shared/payments/orders.ts");
  const payments = read("supabase/functions/payments/index.ts");
  const pixManual = read("supabase/functions/pix-manual/index.ts");
  assert.match(route, /affiliateRef: orderAffiliateAttribution\?\.ref/);
  assert.match(route, /affiliateClickId: orderAffiliateAttribution\?\.clickId/);
  assert.match(client, /affiliate_ref: input\.affiliateRef/);
  assert.match(pixClient, /affiliate_click_id: input\.affiliateClickId/);
  assert.match(secureOrders, /affiliate_ref: affiliateRef/);
  assert.match(secureOrders, /affiliate_click_id: affiliateClickId/);
  assert.match(payments, /affiliateRef: \(ctx\.body\.affiliate_ref as string\)/);
  assert.match(pixManual, /affiliateClickId: body\.affiliate_click_id/);
});

test("orders display the captured referral and the additive migration leaves RLS intact", () => {
  const ordersPage = read("src/routes/painel.pedidos.tsx");
  const migration = read("supabase/migrations/20261207090000_affiliate_order_attribution.sql");
  assert.match(ordersPage, /Indicação de afiliado/);
  assert.match(ordersPage, /aff_click:/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS affiliate_ref/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS affiliate_click_id/);
  assert.doesNotMatch(migration, /DROP POLICY|DROP TABLE|DELETE FROM/i);
});

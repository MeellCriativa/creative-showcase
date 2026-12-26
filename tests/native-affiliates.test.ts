import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  buildStoreAffiliateCheckoutUrl,
  parseStoreAffiliateAttribution,
  readStoredStoreAffiliateAttribution,
  resolveStoreAffiliateAttribution,
  STORE_AFFILIATE_ATTRIBUTION_DAYS,
} from "../src/lib/storeAffiliateAttribution.ts";

const migration = readFileSync(
  new URL("../supabase/migrations/20261226120000_native_store_affiliates.sql", import.meta.url),
  "utf8",
);
const checkout = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");
const authPage = readFileSync(new URL("../src/routes/auth.tsx", import.meta.url), "utf8");
const orders = readFileSync(
  new URL("../supabase/functions/_shared/payments/orders.ts", import.meta.url),
  "utf8",
);
const marketplace = readFileSync(
  new URL("../src/routes/afiliados.index.tsx", import.meta.url),
  "utf8",
);
const sellerPanel = readFileSync(
  new URL("../src/routes/painel.afiliados.tsx", import.meta.url),
  "utf8",
);

const productId = "687ad9e5-6fca-431d-ba4d-aa3bfac6771b";
const affiliateCode = "a".repeat(32);

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

test("native affiliate links are separate, direct checkout URLs with a unique attribution code", () => {
  const url = new URL(
    buildStoreAffiliateCheckoutUrl(
      "https://vitrinecriativa.link",
      "meell-criativa",
      productId,
      affiliateCode,
    ),
  );
  assert.equal(url.pathname, `/c/meell-criativa`);
  assert.equal(url.searchParams.get("produto"), productId);
  assert.equal(url.searchParams.get("checkout"), "1");
  assert.equal(url.searchParams.get("vc_af"), affiliateCode);
  assert.equal(url.searchParams.has("ref"), false);
  assert.equal(url.searchParams.has("aff_click"), false);
});

test("native attribution is validated, last-click per product, isolated by store and expires after 30 days", () => {
  const storage = new MemoryStorage();
  const now = 1_800_000_000_000;
  const otherCode = "b".repeat(32);
  assert.equal(parseStoreAffiliateAttribution(`?produto=${productId}&vc_af=bad`, now), null);

  const first = resolveStoreAffiliateAttribution(
    "meell-criativa",
    `?produto=${productId}&vc_af=${affiliateCode}`,
    storage,
    now,
  );
  const last = resolveStoreAffiliateAttribution(
    "meell-criativa",
    `?produto=${productId}&vc_af=${otherCode}`,
    storage,
    now + 100,
  );
  assert.equal(first?.linkCode, affiliateCode);
  assert.equal(last?.linkCode, otherCode);
  assert.equal(
    readStoredStoreAffiliateAttribution("meell-criativa", productId, storage, now + 101)?.linkCode,
    otherCode,
  );
  assert.equal(
    readStoredStoreAffiliateAttribution("another-store", productId, storage, now + 101),
    null,
  );
  assert.equal(
    readStoredStoreAffiliateAttribution(
      "meell-criativa",
      productId,
      storage,
      now + STORE_AFFILIATE_ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000 + 101,
    ),
    null,
  );
});

test("checkout keeps the legacy Agenda Creator attribution separate and attaches native links per cart item", () => {
  assert.match(checkout, /affiliate_ref: orderAffiliateAttribution\.ref/);
  assert.match(checkout, /affiliate_click_id: orderAffiliateAttribution\.clickId/);
  assert.match(checkout, /affiliate_link_code: i\.affiliate_link_code/);
  assert.match(checkout, /affiliate_link_clicked_at: i\.affiliate_link_clicked_at/);
  assert.match(checkout, /readStoredStoreAffiliateAttribution/);
  assert.match(orders, /secureStoreAffiliateAttribution\(input\.items\?\.\[index\]\)/);
  assert.match(orders, /STORE_AFFILIATE_ATTRIBUTION_MS/);
  assert.match(migration, /if coalesce\(auth\.role\(\), ''\) <> 'service_role' then/i);
  assert.match(
    migration,
    /new\.affiliate_ref is not null[\s\S]*687ad9e5-6fca-431d-ba4d-aa3bfac6771b/,
  );
  assert.match(migration, /new\.items/);
  assert.match(migration, /affiliate_link_clicked_at/);
  assert.match(migration, /l\.product_id::text = coalesce\(item ->> 'product_id'/);
});

test("native affiliate access rules, seller settings, commission confirmation, and marketplace exist", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /request_catalog_affiliation/);
  assert.match(migration, /create_affiliate_product_link/);
  assert.match(migration, /mark_affiliate_commissions_paid/);
  assert.match(migration, /confirm_affiliate_offline_sale_received/);
  assert.match(migration, /affiliate_approval_mode in \('manual', 'automatic'\)/);
  assert.match(marketplace, /list_affiliate_products/);
  assert.match(marketplace, /role="dialog"/);
  assert.match(marketplace, /affiliates\.affiliateArea/);
  assert.match(marketplace, /affiliates\.lastClick/);
  assert.match(marketplace, /affiliates\.cookieDuration/);
  assert.match(marketplace, /affiliates\.obtainAffiliateLink/);
  assert.match(marketplace, /create_affiliate_product_link/);
  assert.match(marketplace, /async function obtainAutomaticLink/);
  assert.match(marketplace, /membership\.affiliate_status !== "approved"/);
  assert.match(marketplace, /product\.affiliate_approval_mode === "automatic"/);
  assert.match(marketplace, /buildStoreAffiliateCheckoutUrl/);
  assert.match(sellerPanel, /manualApproval/);
  assert.match(sellerPanel, /automaticApproval/);
  assert.match(sellerPanel, /mark_affiliate_commissions_paid/);
});

test("eligible public storefront products link directly to their affiliate offer", () => {
  assert.match(checkout, /loadedCatalog\.affiliates_enabled !== false/);
  assert.match(checkout, /product\.affiliate_enabled/);
  assert.match(checkout, /affiliate_enabled,affiliate_commission_percent/);
  assert.match(checkout, /catalog\.product\.affiliateLink/);
  assert.match(checkout, /\/afiliados\?produto=\$\{encodeURIComponent\(product\.id\)\}/);
  assert.match(marketplace, /new URLSearchParams\(window\.location\.search\)\.get\("produto"\)/);
  assert.match(marketplace, /ownedCatalog\?\.id === product\.catalog_id/);
  assert.match(marketplace, /affiliates\.ownStoreCannotAffiliate/);
  assert.match(marketplace, /affiliates\.programUnavailable/);
  assert.match(marketplace, /affiliates\.linkCopyFailed/);
});

test("affiliate login supports Google and the main login links to affiliate onboarding", () => {
  assert.match(authPage, /to="\/afiliados"/);
  assert.match(authPage, /auth\.affiliateJoin/);
  assert.match(marketplace, /provider: "google"/);
  assert.match(marketplace, /redirectTo: redirect\.toString\(\)/);
  assert.match(marketplace, /affiliates\.googleSignIn/);
});

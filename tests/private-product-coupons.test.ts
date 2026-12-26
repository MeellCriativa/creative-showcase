import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL(
    "../supabase/migrations/20261226160000_product_multi_private_coupons.sql",
    import.meta.url,
  ),
  "utf8",
);
const couponPanel = readFileSync(
  new URL("../src/routes/painel.cupons.tsx", import.meta.url),
  "utf8",
);
const productEditor = readFileSync(
  new URL("../src/routes/painel.produtos.tsx", import.meta.url),
  "utf8",
);
const checkout = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");
const orderBackend = readFileSync(
  new URL("../supabase/functions/_shared/payments/orders.ts", import.meta.url),
  "utf8",
);

test("product coupons preserve legacy coupons and support several codes per product", () => {
  assert.match(migration, /create table if not exists public\.product_coupons/);
  assert.match(migration, /unique \(catalog_id, product_id, code\)/);
  assert.match(migration, /insert into public\.product_coupons[\s\S]*from public\.products p/);
  assert.match(couponPanel, /useProducts\(catalogId\)/);
  assert.match(couponPanel, /product_coupons/);
  assert.match(couponPanel, /save_product_coupon/);
});

test("product editor can add multiple public or private coupons without leaving the product form", () => {
  assert.match(productEditor, /panel\.coupons\.inlineTitle/);
  assert.match(productEditor, /pendingCoupons/);
  assert.match(productEditor, /setPendingCoupons\(\(current\) => \[\.\.\.current, coupon\]\)/);
  assert.match(productEditor, /save_product_coupon/);
  assert.match(productEditor, /p_product_id: productId/);
  assert.match(productEditor, /p_customer_phones: coupon\.phoneNumbers/);
  assert.match(productEditor, /panel\.coupons\.privatePhoneNumbers/);
});

test("hidden coupons are allowlisted by normalized phone and never exposed to anonymous table access", () => {
  assert.match(migration, /create table if not exists public\.product_coupon_customers/);
  assert.match(migration, /phone_normalized/);
  assert.match(migration, /product_coupon_customers enable row level security/i);
  assert.match(migration, /revoke all on public\.product_coupons from anon, authenticated/i);
  assert.match(couponPanel, /privateCoupon/);
  assert.match(couponPanel, /p_customer_phones/);
  assert.match(orderBackend, /product_coupon_customers/);
  assert.match(orderBackend, /phone_normalized/);
  assert.match(checkout, /customerPhone,\s*items: productItems\.map/);
});

test("checkout allows only one coupon per product and checks coupons on the server", () => {
  assert.match(checkout, /couponCodes: Record<string, string>/);
  assert.match(checkout, /couponDiscountTotal/);
  assert.match(orderBackend, /requestedItems\[index\]\?\.coupon_code/);
  assert.match(orderBackend, /percentageDiscountMinor/);
  assert.match(orderBackend, /hiddenCouponIds/);
  assert.match(orderBackend, /coupon_eligible: coupon\.eligibleItemIndexes\.includes\(index\)/);
});

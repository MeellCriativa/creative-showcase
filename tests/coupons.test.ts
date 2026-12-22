import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { toMinorUnits } from "../src/lib/currency.ts";
import {
  discountItemsForCharge,
  percentageDiscountMinor,
  quoteProductCoupon,
} from "../supabase/functions/_shared/payments/pricing.ts";

const migration = readFileSync(
  new URL("../supabase/migrations/20261222090000_catalog_coupons.sql", import.meta.url),
  "utf8",
);
const productMigration = readFileSync(
  new URL("../supabase/migrations/20261222100000_product_coupons.sql", import.meta.url),
  "utf8",
);
const orderHandler = readFileSync(
  new URL("../supabase/functions/_shared/payments/orders.ts", import.meta.url),
  "utf8",
);
const checkout = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");
const productEditor = readFileSync(new URL("../src/routes/painel.produtos.tsx", import.meta.url), "utf8");
const couponRoute = readFileSync(new URL("../src/routes/painel.cupons.tsx", import.meta.url), "utf8");
const panelHome = readFileSync(new URL("../src/routes/painel.index.tsx", import.meta.url), "utf8");

test("discount allocation makes provider item totals exactly equal discounted merchandise", () => {
  const items = [
    { name: "Plano anual", quantity: 3, unitPrice: 9.99 },
    { name: "Produto digital", quantity: 2, unitPrice: 2.5 },
  ];
  const actual = discountItemsForCharge(items, 525, "USD");
  const chargedMinor = actual.reduce(
    (sum, item) => sum + toMinorUnits(item.unitPrice, "USD") * item.quantity,
    0,
  );
  assert.equal(chargedMinor, 3497 - 525);
  assert.ok(actual.length >= items.length);
  assert.ok(actual.every((item) => item.quantity > 0 && item.unitPrice >= 0));
});

test("discount allocation supports zero-decimal currencies and no-coupon orders", () => {
  const items = [{ name: "Produto", quantity: 3, unitPrice: 101 }];
  const unchanged = discountItemsForCharge(items, 0, "JPY");
  assert.deepEqual(unchanged, items);
  const discounted = discountItemsForCharge(items, 31, "JPY");
  const total = discounted.reduce(
    (sum, item) => sum + toMinorUnits(item.unitPrice, "JPY") * item.quantity,
    0,
  );
  assert.equal(total, 272);
});

test("server percentage calculation rounds in minor units and clamps to official subtotal", () => {
  assert.equal(percentageDiscountMinor(1001, 10), 100);
  assert.equal(percentageDiscountMinor(3, 90), 2);
  assert.equal(percentageDiscountMinor(1, 90), 0);
  assert.equal(percentageDiscountMinor(-100, 10), 0);
});

test("product coupon migration bounds code and percent and requires complete active coupons", () => {
  assert.match(
    productMigration,
    /coupon_active boolean NOT NULL DEFAULT false/,
  );
  assert.match(productMigration, /coupon_code ~ '\^\[A-Z0-9_-\]\{3,32\}\$'/);
  assert.match(productMigration, /coupon_discount_percent BETWEEN 1 AND 90/);
  assert.match(productMigration, /products_active_coupon_complete/);
  assert.match(productMigration, /NOTIFY pgrst, 'reload schema'/);
  // Retain the already-applied additive catalog-coupon migration for existing order references.
  assert.match(migration, /ALTER TABLE public\.orders/);
});

test("product coupon applies only to matching active items and supports per-product percentages", () => {
  const products = [
    {
      id: "eligible-20",
      catalog_id: "catalog",
      name: "Eligible 20",
      price: 100,
      sale_price: null,
      price_options: null,
      variations: null,
      available: true,
      coupon_active: true,
      coupon_code: "PROMO",
      coupon_discount_percent: 20,
    },
    {
      id: "eligible-10",
      catalog_id: "catalog",
      name: "Eligible 10",
      price: 100,
      sale_price: null,
      price_options: null,
      variations: null,
      available: true,
      coupon_active: true,
      coupon_code: "PROMO",
      coupon_discount_percent: 10,
    },
    {
      id: "not-eligible",
      catalog_id: "catalog",
      name: "Not eligible",
      price: 100,
      sale_price: null,
      price_options: null,
      variations: null,
      available: true,
      coupon_active: false,
      coupon_code: "PROMO",
      coupon_discount_percent: 90,
    },
  ];
  const pricedItems = products.map((product) => ({
    product_id: product.id,
    name: product.name,
    quantity: 1,
    unitPrice: 100,
    line_total: 100,
    variation: null,
    image: null,
    product_type: null,
    weight_grams: null,
    length_cm: null,
    width_cm: null,
    height_cm: null,
  }));
  const result = quoteProductCoupon(products, pricedItems, " promo ", "BRL");
  assert.deepEqual(result, {
    ok: true,
    code: "PROMO",
    percent: null,
    discountMinor: 3000,
  });
  assert.deepEqual(
    quoteProductCoupon(products, [pricedItems[2]!], "PROMO", "BRL"),
    { ok: false, code: "invalid_coupon" },
  );
  assert.deepEqual(
    quoteProductCoupon(products, pricedItems, "WRONG", "BRL"),
    { ok: false, code: "invalid_coupon" },
  );
});

test("server validates product coupon fields against official product rows at preview and order creation", () => {
  assert.match(orderHandler, /async function couponQuote\(/);
  assert.match(orderHandler, /quoteProductCoupon\(products, items, code, currency\)/);
  assert.match(orderHandler, /coupon_active, coupon_code, coupon_discount_percent/);
  assert.match(
    orderHandler,
    /priceCart\(\(products \?\? \[\]\) as OfficialProduct\[\], input\.items, currency\)/,
  );
  assert.match(
    orderHandler,
    /couponQuote\(\s*input\.couponCode,\s*\(products \?\? \[\]\) as OfficialProduct\[\],\s*priced\.items,\s*currency/s,
  );
  assert.match(orderHandler, /discountMinor: coupon\.discountMinor/);
  assert.match(orderHandler, /coupon_code: coupon\.code \|\| null/);
  assert.match(orderHandler, /if \(!quote\.code\)/);
  assert.doesNotMatch(orderHandler, /if \(!quote\.id\)/);
  assert.match(productEditor, /coupon_active: draft\.coupon_active/);
  assert.match(productEditor, /coupon_discount_percent: couponPercent/);
  assert.match(checkout, /catalog\.coupons\.title/);
  assert.match(checkout, /activeCouponPercent\(product\)/);
});

test("coupon management lives in the product editor instead of a standalone panel page", () => {
  assert.match(productEditor, /couponTitle/);
  assert.match(couponRoute, /redirect\(\{ to: "\/painel\/produtos" \}\)/);
  assert.doesNotMatch(panelHome, /to="\/painel\/cupons"/);
});

test("checkout never falls back to an unvalidated coupon or creates a direct order with it", () => {
  assert.match(
    checkout,
    /if \(couponCode\) \{\s*toast\.error\(t\("catalog\.cart\.couponBackendRequired"\)\);\s*return false;\s*\}\s*\n\s*\/\*\*/,
  );
  assert.match(
    checkout,
    /if \(isPaymentsBackendUnavailable\(created\)\) \{\s*\/\/ Quem escolheu pagar online/,
  );
});

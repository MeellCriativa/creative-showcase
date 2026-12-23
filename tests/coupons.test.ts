import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { toMinorUnits } from "../src/lib/currency.ts";
import {
  discountItemsForCharge,
  percentageDiscountMinor,
} from "../supabase/functions/_shared/payments/pricing.ts";

const migration = readFileSync(
  new URL("../supabase/migrations/20261222090000_catalog_coupons.sql", import.meta.url),
  "utf8",
);
const orderHandler = readFileSync(
  new URL("../supabase/functions/_shared/payments/orders.ts", import.meta.url),
  "utf8",
);
const checkout = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");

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

test("coupon schema is private to authenticated owners and bounds codes and percentages", () => {
  assert.match(
    migration,
    /discount_percent integer NOT NULL CHECK \(discount_percent BETWEEN 1 AND 90\)/,
  );
  assert.match(migration, /code ~ '\^\[A-Z0-9_-\]\{3,32\}\$'/);
  assert.match(migration, /ALTER TABLE public\.catalog_coupons ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /FOR SELECT TO authenticated/);
  assert.doesNotMatch(migration, /TO anon/);
});

test("server validates active coupon against the official cart subtotal at both preview and order creation", () => {
  assert.match(orderHandler, /async function couponQuote\(/);
  assert.match(orderHandler, /\.eq\("catalog_id", catalogId\)/);
  assert.match(orderHandler, /\.eq\("active", true\)/);
  assert.match(
    orderHandler,
    /priceCart\(\(products \?\? \[\]\) as OfficialProduct\[\], input\.items, currency\)/,
  );
  assert.match(
    orderHandler,
    /couponQuote\(input\.catalogId, input\.couponCode, priced\.subtotal_minor, currency\)/,
  );
  assert.match(orderHandler, /discountMinor: coupon\.discountMinor/);
  assert.match(orderHandler, /coupon_code: coupon\.code \|\| null/);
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

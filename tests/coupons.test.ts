import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { toMinorUnits } from "../src/lib/currency.ts";
import {
  discountItemsForCharge,
  percentageDiscountMinor,
  priceCart,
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
const priceOptionMigration = readFileSync(
  new URL("../supabase/migrations/20261222120000_product_coupon_price_option.sql", import.meta.url),
  "utf8",
);
const orderHandler = readFileSync(
  new URL("../supabase/functions/_shared/payments/orders.ts", import.meta.url),
  "utf8",
);
const paymentHandler = readFileSync(
  new URL("../supabase/functions/payments/index.ts", import.meta.url),
  "utf8",
);
const checkout = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");
const productEditor = readFileSync(
  new URL("../src/routes/painel.produtos.tsx", import.meta.url),
  "utf8",
);
const couponRoute = readFileSync(
  new URL("../src/routes/painel.cupons.tsx", import.meta.url),
  "utf8",
);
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

test("scoped coupon discount is allocated only to eligible product-option lines", () => {
  const items = [
    { name: "Plano Anual", quantity: 1, unitPrice: 100, coupon_eligible: true },
    { name: "Plano Vitalício", quantity: 1, unitPrice: 300, coupon_eligible: false },
  ];
  const charged = discountItemsForCharge(items, 2000, "BRL");
  assert.deepEqual(charged, [
    { name: "Plano Anual", quantity: 1, unitPrice: 80 },
    { name: "Plano Vitalício", quantity: 1, unitPrice: 300 },
  ]);
});

test("server percentage calculation rounds in minor units and clamps to official subtotal", () => {
  assert.equal(percentageDiscountMinor(1001, 10), 100);
  assert.equal(percentageDiscountMinor(3, 90), 2);
  assert.equal(percentageDiscountMinor(1, 90), 0);
  assert.equal(percentageDiscountMinor(-100, 10), 0);
});

test("product coupon migration bounds code and percent and requires complete active coupons", () => {
  assert.match(productMigration, /coupon_active boolean NOT NULL DEFAULT false/);
  assert.match(productMigration, /coupon_code ~ '\^\[A-Z0-9_-\]\{3,32\}\$'/);
  assert.match(productMigration, /coupon_discount_percent BETWEEN 1 AND 90/);
  assert.match(productMigration, /products_active_coupon_complete/);
  assert.match(productMigration, /NOTIFY pgrst, 'reload schema'/);
  // Retain the already-applied additive catalog-coupon migration for existing order references.
  assert.match(migration, /ALTER TABLE public\.orders/);
});

test("coupon option migration adds a nullable product price-option scope", () => {
  assert.match(priceOptionMigration, /ADD COLUMN IF NOT EXISTS coupon_price_option_id text/);
  assert.match(priceOptionMigration, /NULL mantém o comportamento anterior/i);
  assert.match(priceOptionMigration, /NOTIFY pgrst, 'reload schema'/);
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
      coupon_price_option_id: null,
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
      coupon_price_option_id: null,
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
      coupon_price_option_id: null,
    },
  ];
  const pricedItems = products.map((product) => ({
    product_id: product.id,
    name: product.name,
    quantity: 1,
    unitPrice: 100,
    line_total: 100,
    variation: null,
    price_option_id: null,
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
    eligibleItemIndexes: [0, 1],
  });
  assert.deepEqual(quoteProductCoupon(products, [pricedItems[2]!], "PROMO", "BRL"), {
    ok: false,
    code: "invalid_coupon",
  });
  assert.deepEqual(quoteProductCoupon(products, pricedItems, "WRONG", "BRL"), {
    ok: false,
    code: "invalid_coupon",
  });
});

test("a product coupon restricted to one plan discounts only the matching price option", () => {
  const planProduct = {
    id: "plans",
    catalog_id: "catalog",
    name: "Plano",
    price: 100,
    sale_price: null,
    price_options: [
      { id: "annual", label: "Anual", price: 100 },
      { id: "lifetime", label: "Vitalício", price: 300 },
    ],
    variations: null,
    available: true,
    coupon_active: true,
    coupon_code: "PLANO20",
    coupon_discount_percent: 20,
    coupon_price_option_id: "annual",
  };
  const annualCart = priceCart(
    [planProduct],
    [{ product_id: "plans", quantity: 1, price_option_id: "annual" }],
    "BRL",
  );
  const lifetimeCart = priceCart(
    [planProduct],
    [{ product_id: "plans", quantity: 1, price_option_id: "lifetime" }],
    "BRL",
  );

  assert.equal(annualCart.ok, true);
  assert.equal(annualCart.ok && annualCart.items[0]?.price_option_id, "annual");
  assert.equal(lifetimeCart.ok, true);
  assert.equal(lifetimeCart.ok && lifetimeCart.items[0]?.price_option_id, "lifetime");
  assert.deepEqual(
    quoteProductCoupon([planProduct], annualCart.ok ? annualCart.items : [], "PLANO20", "BRL"),
    {
      ok: true,
      code: "PLANO20",
      percent: 20,
      discountMinor: 2000,
      eligibleItemIndexes: [0],
    },
  );
  assert.deepEqual(
    quoteProductCoupon([planProduct], lifetimeCart.ok ? lifetimeCart.items : [], "PLANO20", "BRL"),
    { ok: false, code: "invalid_coupon" },
  );
});

test("server validates product coupon fields against official product rows at preview and order creation", () => {
  assert.match(orderHandler, /async function couponQuote\(/);
  assert.match(orderHandler, /quoteProductCoupon\(products, items, requestedCodes\[0\]!, currency\)/);
  assert.match(orderHandler, /from\("product_coupons"\)/);
  assert.match(orderHandler, /from\("product_coupon_customers"\)/);
  assert.match(orderHandler, /normalizeCouponPhone\(String\(rawCustomerPhone/);
  assert.match(
    orderHandler,
    /coupon_active, coupon_code, coupon_discount_percent, coupon_price_option_id/,
  );
  assert.match(orderHandler, /coupon_eligible: coupon\.eligibleItemIndexes\.includes\(index\)/);
  assert.match(paymentHandler, /typeof item\.coupon_eligible === "boolean"/);
  assert.match(
    orderHandler,
    /priceCart\(\(products \?\? \[\]\) as OfficialProduct\[\], input\.items, currency\)/,
  );
  assert.match(
    orderHandler,
    /couponQuote\(\s*input\.catalogId,\s*input\.couponCode,\s*input\.customerPhone,\s*\(products \?\? \[\]\) as OfficialProduct\[\],\s*priced\.items,\s*input\.items,\s*currency/s,
  );
  assert.match(orderHandler, /discountMinor: coupon\.discountMinor/);
  assert.match(orderHandler, /coupon_code: coupon\.code \|\| null/);
  assert.match(orderHandler, /if \(!quote\.code\)/);
  assert.doesNotMatch(orderHandler, /if \(!quote\.id\)/);
  assert.match(productEditor, /coupon_active: draft\.coupon_active/);
  assert.match(productEditor, /coupon_discount_percent: couponPercent/);
  assert.match(
    productEditor,
    /coupon_price_option_id: draft\.coupon_active \? couponPriceOptionId : null/,
  );
  assert.match(productEditor, /couponScopeLabel/);
  assert.match(checkout, /activeCouponPercent\(product, activePriceOption\?\.id \?\? null\)/);
  assert.match(checkout, /catalog\.coupons\.title/);
  assert.match(
    checkout,
    /activeCouponPercent\(product, product\.coupon_price_option_id \?\? null\)/,
  );
});

test("coupon management is available directly from the coupons page", () => {
  assert.match(productEditor, /couponTitle/);
  assert.match(couponRoute, /createFileRoute\("\/painel\/cupons"\)/);
  assert.doesNotMatch(couponRoute, /throw redirect/);
  assert.match(
    couponRoute,
    /coupon_active,coupon_code,coupon_discount_percent,coupon_price_option_id/,
  );
  assert.match(couponRoute, /update\(\{\s*coupon_active: draft\.active,[\s\S]*coupon_code: code/);
  assert.match(couponRoute, /productHasCoupon/);
  assert.match(couponRoute, /product_coupons/);
  assert.match(couponRoute, /save_product_coupon/);
  assert.match(panelHome, /to="\/painel\/cupons"/);
  assert.match(panelHome, /panel\.coupons\.shortcut/);
});

test("checkout never falls back to an unvalidated coupon or creates a direct order with it", () => {
  assert.match(
    checkout,
    /if \(couponCodeSummary\) \{\s*toast\.error\(t\("catalog\.cart\.couponBackendRequired"\)\);\s*return false;\s*\}\s*\n\s*\/\*\*/,
  );
  assert.match(
    checkout,
    /if \(isPaymentsBackendUnavailable\(created\)\) \{\s*\/\/ Quem escolheu pagar online/,
  );
});

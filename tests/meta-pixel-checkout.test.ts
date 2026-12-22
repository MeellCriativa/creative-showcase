import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pixel = readFileSync(new URL("../src/lib/metaPixel.ts", import.meta.url), "utf8");
const catalog = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");
const capi = readFileSync(
  new URL("../supabase/functions/_shared/meta-pixel.ts", import.meta.url),
  "utf8",
);
const webhooks = readFileSync(
  new URL("../supabase/functions/_shared/payments/webhooks.ts", import.meta.url),
  "utf8",
);
const pixManual = readFileSync(
  new URL("../supabase/functions/pix-manual/index.ts", import.meta.url),
  "utf8",
);
const payments = readFileSync(
  new URL("../supabase/functions/payments/index.ts", import.meta.url),
  "utf8",
);
const migration = readFileSync(
  new URL(
    "../supabase/migrations/20261223110000_meta_pixel_checkout_tracking.sql",
    import.meta.url,
  ),
  "utf8",
);

test("Meta Pixel uses the requested ID and stays disabled unless explicitly configured", () => {
  assert.match(pixel, /META_PIXEL_ID = "1444679157372640"/);
  assert.match(pixel, /VITE_META_PIXEL_MODE.*"off"/);
  assert.match(pixel, /mode === "test".*META_PIXEL_TEST_PARAM.*"1"/s);
  assert.match(pixel, /!metaPixelEnabled\(search\)\) return \{\}/);
  assert.match(pixel, /!metaPixelEnabled\(\)\) return/);
});

test("checkout emits PageView and InitiateCheckout with BRL and content IDs", () => {
  assert.match(catalog, /trackMetaPageView\(\)/);
  assert.match(
    catalog,
    /trackMetaInitiateCheckout\([\s\S]*cartGrandTotal[\s\S]*currency[\s\S]*productId/,
  );
  assert.match(pixel, /"InitiateCheckout", \{[\s\S]*currency: "BRL"[\s\S]*content_ids/);
});

test("browser Purchase is status-gated and deduplicated by order ID", () => {
  assert.match(catalog, /\["approved", "captured"\]\.includes\(res\.payment_status\)/);
  assert.match(catalog, /status\.payment_status === "approved"/);
  assert.match(pixel, /vc_meta_purchase_sent:\$\{orderId\}/);
  assert.match(pixel, /eventID: purchase\.orderId/);
});

test("Conversions API requires explicit test/live mode and sends the same dedupe ID", () => {
  assert.match(capi, /META_CAPI_MODE.*"off"/);
  assert.match(capi, /mode === "test" && !testEventCode/);
  assert.match(capi, /event_id: order\.id/);
  assert.match(capi, /event_name: "Purchase"/);
  assert.match(capi, /includes\(String\(order\.payment_status\)\)[\s\S]*order\.currency !== "BRL"/);
  assert.match(webhooks, /sendMetaPurchase\(input\.transaction\.order_id\)/);
  assert.match(pixManual, /sendMetaPurchase\(orderId\)/);
  assert.match(payments, /sendMetaPurchase\(orderId\)/);
  assert.match(capi, /meta_pixel_events/);
});

test("attribution is persisted with orders without exposing it publicly", () => {
  assert.match(
    pixel,
    /fbclid[\s\S]*utm_source[\s\S]*utm_medium[\s\S]*utm_campaign[\s\S]*utm_term[\s\S]*utm_content/,
  );
  assert.match(pixel, /readCookie\("_fbp"\)/);
  assert.match(pixel, /readCookie\("_fbc"\)/);
  assert.match(catalog, /metaAttribution/);
  assert.match(migration, /orders\s+add column if not exists meta_attribution jsonb/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on public\.meta_pixel_events from anon, authenticated/);
});

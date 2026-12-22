import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import vm from "node:vm";

const PROD_PIXEL = "1444679157372640";
const TEST_PIXEL = "9876543210";

type Exports = Record<string, (...args: never[]) => unknown>;
type FetchInit = { body: string };
type FetchResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<Record<string, unknown>>;
};

/** Objeto criado dentro do vm tem prototype de outro realm; normaliza p/ comparar. */
function plain(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function loadFrontend(env: Record<string, string>, search = "") {
  const source = stripTypeScriptTypes(
    readFileSync(new URL("../src/lib/metaPixel.ts", import.meta.url), "utf8"),
    { mode: "strip" },
  )
    .replace(/\bexport\s+(?=(?:const|let|function)\b)/g, "")
    .replace(/\bimport\.meta\b/g, "__importMeta");

  const storage = new Map<string, string>();
  const scripts: string[] = [];
  const fbqCalls: unknown[][] = [];
  const warnings: string[] = [];
  const windowObj: Record<string, unknown> = {
    location: { search, href: `https://vitrinecriativa.link/c/loja${search}` },
  };
  let assigned = false;
  Object.defineProperty(windowObj, "fbq", {
    configurable: true,
    get: () => undefined,
    set: (fn: (...args: unknown[]) => void) => {
      assigned = true;
      Object.defineProperty(windowObj, "fbq", {
        configurable: true,
        writable: true,
        value: (...args: unknown[]) => {
          fbqCalls.push(args);
          fn(...args);
        },
      });
    },
  });

  const documentObj = {
    cookie: "",
    createElement: () => ({ async: false, src: "" }),
    head: { appendChild: (el: { src: string }) => scripts.push(el.src) },
  };
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  const context = vm.createContext({
    window: windowObj,
    document: documentObj,
    localStorage,
    navigator: { userAgent: "TestAgent" },
    URL,
    URLSearchParams,
    Date,
    console: { warn: (msg: string) => warnings.push(msg), error: () => {} },
  });
  const names = [
    "META_PIXEL_ID",
    "META_PIXEL_TEST_PARAM",
    "metaPixelMode",
    "metaPixelTestId",
    "captureMetaAttribution",
    "readMetaAttribution",
    "metaPixelEnabled",
    "activeMetaPixelId",
    "appendMetaTestParam",
    "appendMetaAttributionParams",
    "initializeMetaPixel",
    "trackMetaPageView",
    "trackMetaInitiateCheckout",
    "trackMetaPurchase",
    "saveMetaPurchaseContext",
    "readMetaPurchaseContext",
    "clearMetaPurchaseContext",
  ];
  const factory = vm.runInContext(
    `(function(__importMeta){ ${source}\nreturn { ${names.join(", ")} }; })`,
    context,
  );
  const api: Exports = factory({ env });
  return {
    api,
    windowObj,
    documentObj: documentObj as { cookie: string },
    scripts,
    fbqCalls,
    warnings,
    storage,
    get fbqAssigned() {
      return assigned;
    },
  };
}

const PURCHASE = {
  orderId: "11111111-2222-4333-8444-555555555555",
  value: 49.9,
  currency: "BRL",
  contentIds: ["prod-1"],
};

test("off mode never loads fbq, script, attribution or purchase events", () => {
  const ctx = loadFrontend(
    { VITE_META_PIXEL_MODE: "off", VITE_META_PIXEL_TEST_ID: TEST_PIXEL },
    "?meta_pixel_test=1&fbclid=abc",
  );
  assert.equal(ctx.api.metaPixelEnabled(), false);
  assert.equal(ctx.api.activeMetaPixelId(), null);
  assert.equal(ctx.api.initializeMetaPixel(), false);
  assert.equal(ctx.api.trackMetaPageView(), undefined);
  assert.equal(ctx.api.trackMetaPurchase(PURCHASE), false);
  assert.deepEqual(plain(ctx.api.captureMetaAttribution()), {});
  ctx.api.saveMetaPurchaseContext(PURCHASE);
  assert.equal(ctx.api.readMetaPurchaseContext(PURCHASE.orderId), null);
  assert.equal(ctx.fbqAssigned, false);
  assert.equal(ctx.windowObj.fbq, undefined);
  assert.deepEqual(ctx.scripts, []);
  assert.deepEqual(ctx.fbqCalls, []);
  assert.equal(ctx.storage.size, 0);
  assert.equal(ctx.documentObj.cookie, "");
  assert.equal(
    ctx.api.appendMetaTestParam("https://checkout.example/pay"),
    "https://checkout.example/pay",
  );
});

test("test mode fails closed when no dedicated test pixel ID is configured", () => {
  const ctx = loadFrontend({ VITE_META_PIXEL_MODE: "test" }, "?meta_pixel_test=1&fbclid=abc");
  assert.equal(ctx.api.activeMetaPixelId(), null);
  assert.equal(ctx.api.metaPixelEnabled(), false);
  assert.equal(ctx.api.initializeMetaPixel(), false);
  assert.equal(ctx.api.trackMetaPurchase(PURCHASE), false);
  assert.equal(ctx.fbqAssigned, false);
  assert.deepEqual(ctx.scripts, []);
  assert.deepEqual(ctx.fbqCalls, []);
  assert.equal(ctx.storage.size, 0);
  assert.equal(ctx.documentObj.cookie, "");
  assert.equal(
    ctx.api.appendMetaTestParam("https://checkout.example/pay"),
    "https://checkout.example/pay",
  );
});

test("test mode refuses the production pixel ID as a test fallback", () => {
  const ctx = loadFrontend(
    { VITE_META_PIXEL_MODE: "test", VITE_META_PIXEL_TEST_ID: PROD_PIXEL },
    "?meta_pixel_test=1&fbclid=abc",
  );
  assert.equal(ctx.api.activeMetaPixelId(), null);
  assert.equal(ctx.api.initializeMetaPixel(), false);
  assert.equal(ctx.fbqAssigned, false);
  assert.deepEqual(ctx.scripts, []);
  assert.deepEqual(ctx.fbqCalls, []);
  assert.equal(ctx.storage.size, 0);
});

test("test mode requires the explicit test flag even with a dedicated test pixel", () => {
  const ctx = loadFrontend(
    { VITE_META_PIXEL_MODE: "test", VITE_META_PIXEL_TEST_ID: TEST_PIXEL },
    "?fbclid=abc",
  );
  assert.equal(ctx.api.activeMetaPixelId(), TEST_PIXEL);
  assert.equal(ctx.api.metaPixelEnabled(), false);
  assert.equal(ctx.api.initializeMetaPixel(), false);
  assert.equal(ctx.api.trackMetaPageView(), undefined);
  assert.equal(ctx.api.trackMetaPurchase(PURCHASE), false);
  assert.equal(ctx.fbqAssigned, false);
  assert.deepEqual(ctx.scripts, []);
  assert.deepEqual(ctx.fbqCalls, []);
  assert.equal(ctx.storage.size, 0);
});

test("test mode emits only to the dedicated test pixel and propagates the test flag", () => {
  const ctx = loadFrontend(
    { VITE_META_PIXEL_MODE: "test", VITE_META_PIXEL_TEST_ID: TEST_PIXEL },
    "?meta_pixel_test=1&fbclid=abc&utm_source=meta",
  );
  assert.equal(ctx.api.initializeMetaPixel(), true);
  assert.equal(ctx.api.initializeMetaPixel(), true);
  assert.deepEqual(ctx.scripts, ["https://connect.facebook.net/en_US/fbevents.js"]);
  assert.deepEqual(plain(ctx.fbqCalls[0]), ["init", TEST_PIXEL]);
  assert.ok(!ctx.fbqCalls.some((call) => call.includes(PROD_PIXEL)));
  assert.equal(
    ctx.api.appendMetaTestParam("https://checkout.example/pay"),
    "https://checkout.example/pay?meta_pixel_test=1",
  );

  ctx.api.trackMetaPageView();
  ctx.api.trackMetaInitiateCheckout(49.9, "BRL", ["prod-1"]);
  assert.equal(ctx.api.trackMetaPurchase(PURCHASE), true);
  assert.equal(ctx.api.trackMetaPurchase(PURCHASE), false);
  assert.deepEqual(plain(ctx.fbqCalls[1]), ["track", "PageView"]);
  assert.deepEqual(plain(ctx.fbqCalls[2]), [
    "track",
    "InitiateCheckout",
    { value: 49.9, currency: "BRL", content_ids: ["prod-1"], content_type: "product" },
  ]);
  assert.deepEqual(plain(ctx.fbqCalls[3]), [
    "track",
    "Purchase",
    { value: 49.9, currency: "BRL", content_ids: ["prod-1"], content_type: "product" },
    { eventID: PURCHASE.orderId },
  ]);
  assert.equal(ctx.fbqCalls.length, 4);
  assert.equal(ctx.api.captureMetaAttribution().fbclid, "abc");
  assert.match(ctx.documentObj.cookie, /_fbc=/);
});

test("live mode uses the production pixel and still deduplicates Purchase per order", () => {
  const ctx = loadFrontend({ VITE_META_PIXEL_MODE: "live" }, "?fbclid=abc");
  assert.equal(ctx.api.activeMetaPixelId(), PROD_PIXEL);
  assert.equal(ctx.api.trackMetaPurchase(PURCHASE), true);
  assert.equal(ctx.api.trackMetaPurchase(PURCHASE), false);
  assert.deepEqual(plain(ctx.fbqCalls[0]), ["init", PROD_PIXEL]);
  assert.deepEqual(plain(ctx.fbqCalls[1]), [
    "track",
    "Purchase",
    {
      value: 49.9,
      currency: "BRL",
      content_ids: ["prod-1"],
      content_type: "product",
    },
    { eventID: PURCHASE.orderId },
  ]);
  assert.equal(ctx.fbqCalls.length, 2);
});

type LedgerRow = {
  order_id: string;
  status: string;
  attempts: number;
  claimed_at: string | null;
  sent_at: string | null;
  last_error: string | null;
};

function loadCapi(options: {
  env: Record<string, string>;
  activation: { activated_at: string; mode: string } | null;
  order: Record<string, unknown>;
  fetchImpl: (url: string, init: FetchInit) => Promise<FetchResponse>;
  capturedAmount?: number;
}) {
  const source = stripTypeScriptTypes(
    readFileSync(new URL("../supabase/functions/_shared/meta-pixel.ts", import.meta.url), "utf8"),
    { mode: "strip" },
  )
    .replace(/^import\b.*$/gm, "")
    .replace(/\bexport\s+(?=(?:const|let|function|async\s+function)\b)/g, "");

  const ledger = new Map<string, LedgerRow>();
  const rpcCalls: string[] = [];
  const logs: string[] = [];
  const adminClient = () => ({
    rpc: async (name: string, params: Record<string, unknown>) => {
      rpcCalls.push(name);
      const orderId = String(params.p_order_id);
      if (name === "claim_meta_pixel_event") {
        const existing = ledger.get(orderId);
        if (!existing) {
          ledger.set(orderId, {
            order_id: orderId,
            status: "sending",
            attempts: 1,
            claimed_at: new Date().toISOString(),
            sent_at: null,
            last_error: null,
          });
          return { data: true, error: null };
        }
        const leaseExpired =
          !existing.claimed_at || Date.parse(existing.claimed_at) < Date.now() - 5 * 60_000;
        if (existing.status === "failed" && leaseExpired) {
          existing.status = "sending";
          existing.claimed_at = new Date().toISOString();
          existing.attempts += 1;
          return { data: true, error: null };
        }
        return { data: false, error: null };
      }
      if (name === "record_meta_pixel_pre_activation_skip") {
        if (!ledger.has(orderId)) {
          ledger.set(orderId, {
            order_id: orderId,
            status: "skipped_pre_activation",
            attempts: 0,
            claimed_at: null,
            sent_at: null,
            last_error: String(params.p_reason ?? ""),
          });
        }
        return { data: null, error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${name}` } };
    },
    from: (table: string) => {
      if (table === "meta_pixel_activation") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: options.activation, error: null }),
            }),
          }),
        };
      }
      if (table === "orders") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: options.order, error: null }),
            }),
          }),
        };
      }
      if (table === "payment_transactions") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: options.capturedAmount ? { captured_amount: options.capturedAmount } : null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "meta_pixel_events") {
        return {
          update: (patch: Partial<LedgerRow>) => ({
            eq: (col: string, value: string) => {
              if (col === "order_id" && value) {
                const row = ledger.get(value);
                if (row && row.status === "sending") {
                  ledger.set(value, { ...row, ...patch });
                }
              }
              return {
                eq: async () => ({ data: null, error: null }),
              };
            },
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  });

  const context = vm.createContext({
    adminClient,
    sha256Hex: async (s: string) => `hash:${s}`,
    Deno: { env: { get: (k: string) => options.env[k] ?? null } },
    fetch: options.fetchImpl,
    AbortSignal,
    console: {
      warn: (m: string) => logs.push(`warn: ${m}`),
      error: (m: string) => logs.push(`error: ${m}`),
    },
  });
  const factory = vm.runInContext(
    `(function(){ ${source}\nreturn { sendMetaPurchase, isMetaPurchaseApprovedStatus }; })`,
    context,
  );
  return { api: factory(), ledger, rpcCalls, logs };
}

const ACTIVATED_AT = "2026-12-23T12:00:00.000Z";
const ORDER_ID = "11111111-2222-4333-8444-555555555555";
const CAPI_ENV = {
  META_CAPI_MODE: "test",
  META_CAPI_ACCESS_TOKEN: "secret-token-do-not-log",
  META_CAPI_TEST_EVENT_CODE: "TEST1234",
};

function baseOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    total: 49.9,
    currency: "BRL",
    payment_status: "approved",
    payment_approved_at: "2026-12-23T12:05:00.000Z",
    payment_transaction_id: null,
    items: [{ product_id: "prod-1" }],
    customer_email: "buyer@example.com",
    customer_phone: "51985165608",
    meta_attribution: { fbp: "fbp.1", source_url: "https://vitrinecriativa.link/c/loja" },
    created_at: "2026-12-23T11:55:00.000Z",
    ...overrides,
  };
}

test("CAPI refuses retroactive approved orders and records an auditable skip", async () => {
  const calls: Array<{ url: string; init: FetchInit }> = [];
  const ctx = loadCapi({
    env: CAPI_ENV,
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder({
      created_at: "2026-12-20T10:00:00.000Z",
      payment_approved_at: "2026-12-20T10:10:00.000Z",
    }),
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ events_received: 1 }) };
    },
  });
  await ctx.api.sendMetaPurchase(ORDER_ID);
  await ctx.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 0);
  assert.deepEqual(ctx.rpcCalls, [
    "record_meta_pixel_pre_activation_skip",
    "record_meta_pixel_pre_activation_skip",
  ]);
  assert.equal(ctx.ledger.get(ORDER_ID)?.status, "skipped_pre_activation");
  assert.equal(ctx.ledger.get(ORDER_ID)?.last_error, "approved_before_activation");
  assert.equal(ctx.ledger.get(ORDER_ID)?.sent_at, null);
});

test("CAPI sends post-activation Purchase once, with event_id and test_event_code", async () => {
  const calls: Array<{ url: string; init: FetchInit }> = [];
  const ctx = loadCapi({
    env: CAPI_ENV,
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder({ payment_transaction_id: "tx-1" }),
    capturedAmount: 59.9,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ events_received: 1 }) };
    },
  });
  await ctx.api.sendMetaPurchase(ORDER_ID);
  // Replay de webhook, refresh=1 e refresh do painel não reenviam.
  await ctx.api.sendMetaPurchase(ORDER_ID);
  await ctx.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /graph\.facebook\.com\/v26\.0\/1444679157372640\/events/);
  const payload = JSON.parse(calls[0].init.body);
  assert.equal(payload.test_event_code, "TEST1234");
  assert.equal(payload.data.length, 1);
  assert.equal(payload.data[0].event_name, "Purchase");
  assert.equal(payload.data[0].event_id, ORDER_ID);
  assert.equal(payload.data[0].custom_data.value, 59.9);
  assert.equal(payload.data[0].custom_data.currency, "BRL");
  assert.deepEqual(payload.data[0].custom_data.content_ids, ["prod-1"]);
  assert.deepEqual(payload.data[0].user_data.em, ["hash:buyer@example.com"]);
  assert.deepEqual(payload.data[0].user_data.ph, ["hash:5551985165608"]);
  assert.equal(ctx.ledger.get(ORDER_ID)?.status, "sent");
  assert.equal(ctx.ledger.get(ORDER_ID)?.attempts, 1);
  assert.equal(ctx.ledger.get(ORDER_ID)?.claimed_at, null);
  assert.equal(ctx.ledger.get(ORDER_ID)?.last_error, null);
  assert.ok(ctx.ledger.get(ORDER_ID)?.sent_at);
  assert.ok(!ctx.logs.join(" ").includes("secret-token-do-not-log"));
});

test("CAPI records failed sends and retries safely on webhook/refresh replay", async () => {
  let attempt = 0;
  const calls: Record<string, unknown>[] = [];
  const ctx = loadCapi({
    env: CAPI_ENV,
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder(),
    fetchImpl: async (_url, init) => {
      attempt += 1;
      calls.push(JSON.parse(init.body));
      if (attempt === 1) return { ok: false, status: 503, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ events_received: 1 }) };
    },
  });
  await ctx.api.sendMetaPurchase(ORDER_ID);
  assert.equal(ctx.ledger.get(ORDER_ID)?.status, "failed");
  assert.match(String(ctx.ledger.get(ORDER_ID)?.last_error), /503/);

  // Reprocessamento do webhook ou refresh recupera a linha 'failed' sem duplicar.
  await ctx.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 2);
  assert.equal(ctx.ledger.get(ORDER_ID)?.status, "sent");
  assert.equal(ctx.ledger.get(ORDER_ID)?.attempts, 2);
  assert.equal(ctx.ledger.get(ORDER_ID)?.last_error, null);
  await ctx.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 2);
});

test("CAPI never steals an active sending lease", async () => {
  let calls = 0;
  const ctx = loadCapi({
    env: CAPI_ENV,
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder(),
    fetchImpl: async () => {
      calls += 1;
      return { ok: true, status: 200, json: async () => ({ events_received: 1 }) };
    },
  });
  ctx.ledger.set(ORDER_ID, {
    order_id: ORDER_ID,
    status: "sending",
    attempts: 1,
    claimed_at: new Date().toISOString(),
    sent_at: null,
    last_error: null,
  });
  await ctx.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls, 0);
  assert.equal(ctx.ledger.get(ORDER_ID)?.status, "sending");
  assert.equal(ctx.ledger.get(ORDER_ID)?.attempts, 1);

  // Lease expirado (5 min) e falha anterior: recuperação segura.
  ctx.ledger.set(ORDER_ID, {
    order_id: ORDER_ID,
    status: "failed",
    attempts: 1,
    claimed_at: new Date(Date.now() - 6 * 60_000).toISOString(),
    sent_at: null,
    last_error: "Meta API HTTP 503",
  });
  await ctx.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls, 1);
  assert.equal(ctx.ledger.get(ORDER_ID)?.status, "sent");
  assert.equal(ctx.ledger.get(ORDER_ID)?.attempts, 2);
});

test("CAPI fails closed on activation mode mismatch or non-approved/non-BRL orders", async () => {
  const calls: Array<{ url: string; init: FetchInit }> = [];
  const fetchImpl = async (url: string, init: FetchInit) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ events_received: 1 }) };
  };
  const mismatch = loadCapi({
    env: { ...CAPI_ENV, META_CAPI_MODE: "live" },
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder(),
    fetchImpl,
  });
  await mismatch.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 0);
  assert.equal(mismatch.ledger.size, 0);
  assert.match(mismatch.logs.join(" "), /mode mismatch/);

  const pending = loadCapi({
    env: CAPI_ENV,
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder({ payment_status: "pending" }),
    fetchImpl,
  });
  await pending.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 0);
  assert.equal(pending.api.isMetaPurchaseApprovedStatus("pending"), false);
  assert.equal(pending.api.isMetaPurchaseApprovedStatus("approved"), true);
  assert.equal(pending.api.isMetaPurchaseApprovedStatus("captured"), true);

  const usd = loadCapi({
    env: CAPI_ENV,
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder({ currency: "USD" }),
    fetchImpl,
  });
  await usd.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 0);

  const off = loadCapi({
    env: { META_CAPI_MODE: "off" },
    activation: { activated_at: ACTIVATED_AT, mode: "test" },
    order: baseOrder(),
    fetchImpl,
  });
  await off.api.sendMetaPurchase(ORDER_ID);
  assert.equal(calls.length, 0);
});

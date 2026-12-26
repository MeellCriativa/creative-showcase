import assert from "node:assert/strict";
import test from "node:test";

import { handleSuperFreteCallbackReadiness } from "../supabase/functions/_shared/superfrete-callback-readiness.ts";

const callbackUrl = "https://wdcufpvlbisnqtvmbyso.supabase.co/functions/v1/superfrete-callback";

test("SuperFrete callback health check is public and returns 200 without OAuth parameters", async () => {
  const response = handleSuperFreteCallbackReadiness(new Request(callbackUrl));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(await response.json(), {
    success: true,
    callback: "reachable",
    oauth_exchange: "pending_credentials",
  });
});

test("SuperFrete callback never reports OAuth success before credentials are configured", async () => {
  const response = handleSuperFreteCallbackReadiness(
    new Request(`${callbackUrl}?code=temporary-code&state=opaque-state`),
  );
  assert.equal(response.status, 503);
  assert.equal(
    await response.text(),
    '{"success":false,"error":"oauth_credentials_not_configured"}',
  );
});

test("SuperFrete callback rejects incomplete OAuth parameters and unsupported methods", async () => {
  const partial = handleSuperFreteCallbackReadiness(
    new Request(`${callbackUrl}?code=temporary-code`),
  );
  assert.equal(partial.status, 400);

  const post = handleSuperFreteCallbackReadiness(new Request(callbackUrl, { method: "POST" }));
  assert.equal(post.status, 405);

  const options = handleSuperFreteCallbackReadiness(
    new Request(callbackUrl, { method: "OPTIONS" }),
  );
  assert.equal(options.status, 200);
});

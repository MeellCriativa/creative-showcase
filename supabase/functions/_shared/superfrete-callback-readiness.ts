import { corsHeaders } from "./cors.ts";

function responseHeaders(): Headers {
  const headers = new Headers(corsHeaders);
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Type", "application/json; charset=utf-8");
  return headers;
}

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: responseHeaders(),
  });
}

/**
 * Temporary public callback endpoint readiness behavior.
 *
 * A plain GET/HEAD is useful for verifying that the registered HTTPS callback
 * is reachable. Actual OAuth callbacks fail closed until credentials and the
 * token-exchange handler are configured; never report success while dropping
 * the authorization code.
 */
export function handleSuperFreteCallbackReadiness(req: Request): Response {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method === "HEAD") {
    return new Response(null, { status: 200, headers: responseHeaders() });
  }

  if (req.method !== "GET") {
    return json({ success: false, error: "method_not_allowed" }, 405);
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (!code && !state) {
    return json(
      {
        success: true,
        callback: "reachable",
        oauth_exchange: "pending_credentials",
      },
      200,
    );
  }

  if (!code || !state) {
    return json({ success: false, error: "invalid_callback" }, 400);
  }

  return json({ success: false, error: "oauth_credentials_not_configured" }, 503);
}

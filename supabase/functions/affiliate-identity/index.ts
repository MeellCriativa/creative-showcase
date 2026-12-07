import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { adminClient, verifyUser } from "../_shared/payments/db.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CODE_RE = /^[A-F0-9]{8}$/i;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const user = await verifyUser(req);
  if (!user) return json({ error: "Unauthorized" }, 401);

  const body = (await req.json().catch(() => null)) as { order_ids?: unknown } | null;
  const rawIds = body?.order_ids;
  if (!Array.isArray(rawIds) || rawIds.length > 100) {
    return json({ error: "Invalid order list" }, 400);
  }
  const orderIds = [...new Set(rawIds.map((value) => String(value).trim()))];
  if (orderIds.some((id) => !UUID_RE.test(id))) {
    return json({ error: "Invalid order list" }, 400);
  }
  if (!orderIds.length) return json({ identities: [] });

  const admin = adminClient();
  const { data: orderRows, error: orderError } = await admin
    .from("orders")
    .select("id,catalog_id,affiliate_ref")
    .in("id", orderIds);
  if (orderError) {
    console.error("[affiliate-identity] order lookup failed");
    return json({ error: "Order lookup unavailable" }, 503);
  }

  const catalogIds = [...new Set((orderRows ?? []).map((row) => String(row.catalog_id)))];
  if (!catalogIds.length) return json({ identities: [] });
  const { data: catalogRows, error: catalogError } = await admin
    .from("catalogs")
    .select("id,user_id,slug")
    .in("id", catalogIds);
  if (catalogError) {
    console.error("[affiliate-identity] catalog ownership lookup failed");
    return json({ error: "Order lookup unavailable" }, 503);
  }

  // A seller may only resolve referrals attached to their own main Agenda
  // Creator checkout store, never the affiliate directory or other catalogs.
  const ownedMainCatalogs = new Set(
    (catalogRows ?? [])
      .filter((catalog) => catalog.user_id === user.id && catalog.slug === "meell-criativa")
      .map((catalog) => String(catalog.id)),
  );
  const allowedOrders = (orderRows ?? []).filter(
    (order) =>
      ownedMainCatalogs.has(String(order.catalog_id)) &&
      CODE_RE.test(String(order.affiliate_ref ?? "")),
  );
  const codes = [
    ...new Set(allowedOrders.map((order) => String(order.affiliate_ref).toUpperCase())),
  ];
  if (!codes.length) return json({ identities: [] });

  const sharedSecret = Deno.env.get("AFFILIATE_LOOKUP_SECRET") ?? "";
  if (!sharedSecret) {
    console.error("[affiliate-identity] service authentication is not configured");
    return json({ error: "Affiliate identity service unavailable" }, 503);
  }
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 8_000);
  try {
    const response = await fetch("https://agendacreator.pro/internal/affiliate-identities", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sharedSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ codes }),
      signal: timeout.signal,
    });
    if (!response.ok) {
      console.error("[affiliate-identity] identity lookup rejected", response.status);
      return json({ error: "Affiliate identity service unavailable" }, 503);
    }
    const result = (await response.json().catch(() => null)) as {
      affiliates?: Array<{ code?: string; name?: string; email?: string }>;
    } | null;
    const byCode = new Map(
      (result?.affiliates ?? []).map((item) => [
        String(item.code ?? "").toUpperCase(),
        { name: String(item.name ?? ""), email: String(item.email ?? "") },
      ]),
    );
    return json({
      identities: allowedOrders.flatMap((order) => {
        const code = String(order.affiliate_ref).toUpperCase();
        const identity = byCode.get(code);
        return identity ? [{ order_id: order.id, affiliate_ref: code, ...identity }] : [];
      }),
    });
  } catch {
    console.error("[affiliate-identity] identity lookup timed out or failed");
    return json({ error: "Affiliate identity service unavailable" }, 503);
  } finally {
    clearTimeout(timer);
  }
});

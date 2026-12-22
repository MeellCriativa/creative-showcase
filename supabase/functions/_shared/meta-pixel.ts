import { adminClient } from "./payments/db.ts";
import { sha256Hex } from "./payments/crypto.ts";

const PIXEL_ID = "1444679157372640";
const GRAPH_VERSION = Deno.env.get("META_CATALOG_API_VERSION") || "v26.0";

type OrderForPurchase = {
  id: string;
  total: number;
  currency: string | null;
  payment_status: string | null;
  payment_transaction_id: string | null;
  items: unknown;
  customer_email: string | null;
  customer_phone: string | null;
  meta_attribution: Record<string, unknown> | null;
  created_at: string;
};

function cleanText(value: unknown, max = 500): string {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

function orderContentIds(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return Array.from(
    new Set(
      items
        .map((item) =>
          item && typeof item === "object"
            ? cleanText((item as Record<string, unknown>).product_id, 100)
            : "",
        )
        .filter(Boolean),
    ),
  );
}

async function hashValue(value: string | null | undefined): Promise<string | undefined> {
  const normalized = cleanText(value).toLowerCase().replace(/\s+/g, "");
  return normalized ? sha256Hex(normalized) : undefined;
}

async function claimEvent(orderId: string): Promise<boolean> {
  const admin = adminClient();
  const now = new Date();
  const claimedAt = now.toISOString();
  const { data: inserted, error: insertError } = await admin
    .from("meta_pixel_events")
    .insert({
      order_id: orderId,
      event_id: orderId,
      status: "sending",
      claimed_at: claimedAt,
      attempts: 1,
    })
    .select("order_id")
    .maybeSingle();

  if (inserted?.order_id) return true;
  if (!insertError || insertError.code !== "23505") {
    console.error("[meta-pixel] could not claim Purchase event", insertError?.message);
    return false;
  }

  const staleBefore = new Date(now.getTime() - 5 * 60_000).toISOString();
  const { data: reclaimed, error } = await admin
    .from("meta_pixel_events")
    .update({
      status: "sending",
      claimed_at: claimedAt,
    })
    .eq("order_id", orderId)
    .neq("status", "sent")
    .or(`status.eq.failed,claimed_at.is.null,claimed_at.lt.${staleBefore}`)
    .select("order_id")
    .maybeSingle();

  if (error) {
    console.error("[meta-pixel] could not reclaim Purchase event", error.message);
    return false;
  }
  return !!reclaimed?.order_id;
}

async function finishEvent(orderId: string, sent: boolean, errorMessage?: string): Promise<void> {
  const admin = adminClient();
  await admin
    .from("meta_pixel_events")
    .update({
      status: sent ? "sent" : "failed",
      sent_at: sent ? new Date().toISOString() : null,
      last_error: sent ? null : cleanText(errorMessage, 500),
      claimed_at: null,
    })
    .eq("order_id", orderId);
}

/**
 * Best-effort server Purchase. Called only after an authoritative payment
 * transition; a per-order row prevents duplicate sends and event_id lets Meta
 * deduplicate against the browser Pixel.
 */
export async function sendMetaPurchase(orderId: string): Promise<void> {
  const mode = Deno.env.get("META_CAPI_MODE") ?? "off";
  if (!["test", "live"].includes(mode)) return;
  const accessToken = Deno.env.get("META_CAPI_ACCESS_TOKEN");
  if (!accessToken) return;
  const testEventCode = Deno.env.get("META_CAPI_TEST_EVENT_CODE");
  if (mode === "test" && !testEventCode) {
    console.warn("[meta-pixel] CAPI test mode is enabled without a test event code");
    return;
  }

  const admin = adminClient();
  const { data, error } = await admin
    .from("orders")
    .select(
      "id,total,currency,payment_status,payment_transaction_id,items,customer_email,customer_phone,meta_attribution,created_at",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error || !data) {
    console.error("[meta-pixel] could not load paid order", error?.message);
    return;
  }
  const order = data as OrderForPurchase;
  if (
    !["approved", "captured"].includes(String(order.payment_status)) ||
    order.currency !== "BRL"
  ) {
    return;
  }

  const attribution = order.meta_attribution ?? {};
  const contentIds = orderContentIds(order.items);
  let value = Number(order.total ?? 0);
  if (order.payment_transaction_id) {
    const { data: transaction } = await admin
      .from("payment_transactions")
      .select("captured_amount")
      .eq("id", order.payment_transaction_id)
      .maybeSingle();
    const captured = Number(transaction?.captured_amount ?? 0);
    if (Number.isFinite(captured) && captured > 0) value = captured;
  }
  if (!Number.isFinite(value) || value < 0 || !contentIds.length) return;
  if (!(await claimEvent(order.id))) return;

  const userData: Record<string, unknown> = {
    ...(cleanText(attribution.fbp, 500) ? { fbp: cleanText(attribution.fbp, 500) } : {}),
    ...(cleanText(attribution.fbc, 500) ? { fbc: cleanText(attribution.fbc, 500) } : {}),
    ...(cleanText(attribution.user_agent, 500)
      ? { client_user_agent: cleanText(attribution.user_agent, 500) }
      : {}),
  };
  const hashedEmail = await hashValue(order.customer_email);
  let normalizedPhone = cleanText(order.customer_phone).replace(/\D/g, "");
  if (normalizedPhone.length === 10 || normalizedPhone.length === 11) {
    normalizedPhone = `55${normalizedPhone}`;
  }
  const hashedPhone = normalizedPhone;
  const hashedPhoneValue = hashedPhone ? await sha256Hex(hashedPhone) : undefined;
  if (hashedEmail) userData["em"] = [hashedEmail];
  if (hashedPhoneValue) userData["ph"] = [hashedPhoneValue];

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(Date.now() / 1000),
        event_id: order.id,
        action_source: "website",
        event_source_url:
          cleanText(attribution.source_url, 1000) || "https://vitrinecriativa.link/",
        user_data: userData,
        custom_data: {
          value: Number(value.toFixed(2)),
          currency: "BRL",
          content_ids: contentIds,
          content_type: "product",
        },
      },
    ],
  };
  if (mode === "test" && testEventCode) payload["test_event_code"] = testEventCode;

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${PIXEL_ID}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(7000),
      },
    );
    const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || Number(result.events_received ?? 0) < 1) {
      await finishEvent(order.id, false, `Meta API HTTP ${response.status}`);
      console.error("[meta-pixel] Conversions API rejected Purchase", response.status);
      return;
    }
    await finishEvent(order.id, true);
  } catch (error) {
    await finishEvent(order.id, false, error instanceof Error ? error.message : "request_failed");
    console.error("[meta-pixel] Conversions API request failed");
  }
}

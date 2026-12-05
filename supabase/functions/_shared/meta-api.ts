import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildMetaTokenRequest, getMetaApiVersion } from "./meta-token-request.ts";
import { MetaSyncError, type BatchRequest } from "./meta-batch.ts";
import { sanitizeForMeta, truncateForMeta } from "./meta-text.ts";

export const GRAPH_URL = `https://graph.facebook.com/${getMetaApiVersion()}`;

export function getSupabaseAdmin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

export async function verifyUser(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const token = authHeader.replace("Bearer ", "");
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/** Chamadas Graph com token no header: nunca exponha o token na URL. */
export async function graphGetJson(
  path: string,
  accessToken: string,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${GRAPH_URL}/${path.replace(/^\/+/, "")}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json()) as Record<string, unknown>;
  const apiError = data["error"] as { code?: number } | undefined;
  if (!res.ok || apiError) {
    throw new MetaSyncError(`Graph HTTP ${res.status} (código ${Number(apiError?.code) || 0}).`);
  }
  return data;
}

export async function* graphAssets(path: string, token: string) {
  const seen = new Set<string>();
  let page = path;
  for (;;) {
    const data = await graphGetJson(page, token);
    if (!Array.isArray(data.data)) throw new Error("Invalid asset list");
    for (const asset of data.data) {
      if (typeof asset?.id !== "string" || !asset.id) throw new Error("Invalid asset");
      yield asset as { id: string; name?: string };
    }
    const paging = data.paging as { next?: string; cursors?: { after?: string } } | undefined;
    if (!paging?.next) return;
    const cursor = paging.cursors?.after;
    if (!cursor || seen.has(cursor)) throw new Error("Invalid asset cursor");
    seen.add(cursor);
    page = `${path}&after=${encodeURIComponent(cursor)}`;
  }
}

export async function refreshLongLivedToken(
  refreshToken: string,
  appId: string,
  appSecret: string,
): Promise<{ access_token: string; expires_in: number }> {
  const { url, init } = buildMetaTokenRequest({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: refreshToken,
  });
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const apiError = data["error"] as { code?: number } | undefined;
  const expiresIn = Number(data["expires_in"]);
  if (
    !res.ok ||
    apiError ||
    typeof data["access_token"] !== "string" ||
    !data["access_token"].trim() ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    throw new MetaSyncError(`Renovação Meta: HTTP ${res.status} (código ${Number(apiError?.code) || 0}).`);
  }
  return { access_token: data["access_token"] as string, expires_in: expiresIn };
}

export async function getBusinessCatalogs(accessToken: string) {
  const data = await graphGetJson("me/accounts?fields=id,name,access_token", accessToken);
  return data.data ?? [];
}

export async function getCatalogsForBusiness(businessId: string, accessToken: string) {
  const data = await graphGetJson(
    `${businessId}/owned_product_catalogs?fields=id,name,access_token`,
    accessToken,
  );
  return data.data ?? [];
}

export type MetaProductItem = {
  id: string;
  title: string;
  description: string;
  availability: string;
  condition: string;
  price: string;
  link: string;
  image_link: string;
  brand: string;
};

export function mapProductToMeta(
  product: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    sale_price: number | null;
    images: string[];
    available: boolean;
  },
  catalogUrl: string,
  storeName: string,
  currency = "BRL",
): MetaProductItem {
  const effectivePrice =
    product.sale_price != null && product.sale_price > 0 ? product.sale_price : product.price;

  const title = sanitizeForMeta(product.name || "Produto");
  const description = sanitizeForMeta(product.description || product.name || "");

  return {
    id: `vc-${product.id}`,
    title: truncateForMeta(title || "Produto", 200),
    description: truncateForMeta(description, 9999),
    availability: product.available ? "in stock" : "out of stock",
    condition: "new",
    price: `${Number(effectivePrice).toFixed(2)} ${currency}`,
    link: catalogUrl,
    image_link: product.images?.[0] || "",
    brand: truncateForMeta(sanitizeForMeta(storeName) || "Vitrine Criativa", 200),
  };
}

export async function sendBatch(
  catalogIdMeta: string,
  accessToken: string,
  requests: BatchRequest[],
): Promise<Record<string, unknown>> {
  const url = `${GRAPH_URL}/${catalogIdMeta}/items_batch`;
  const res = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Authorization: `Bearer ${accessToken}`,
    },
    // Enviar bytes UTF-8 explicitamente: alguns runtimes codificam strings
    // como Latin-1 e a Meta grava "CartÃ£o" em vez de "Cartão".
    body: new TextEncoder().encode(JSON.stringify({ item_type: "PRODUCT_ITEM", allow_upsert: true, requests })),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new MetaSyncError(`Graph HTTP ${res.status} (código ${Number(data.error?.code) || 0}).`);
  return data;
}

export async function checkBatchStatus(
  catalogIdMeta: string,
  accessToken: string,
  handle: string,
): Promise<Record<string, unknown>> {
  return graphGetJson(
    `${catalogIdMeta}/check_batch_request_status?handle=${encodeURIComponent(handle)}`,
    accessToken,
  );
}

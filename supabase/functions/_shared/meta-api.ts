import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sanitizeForMeta, truncateForMeta } from "./meta-text.ts";

const META_API_VERSION = Deno.env.get("META_CATALOG_API_VERSION") || "v23.0";
const GRAPH_URL = `https://graph.facebook.com/${META_API_VERSION}`;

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
  });
  const data = (await res.json()) as Record<string, unknown>;
  const apiError = data["error"] as { message?: string } | undefined;
  if (!res.ok || apiError) {
    throw new Error(apiError?.message || `Graph API ${res.status}`);
  }
  return data;
}

/** Revoga a autorização na Meta quando o lojista desconecta a loja. */
export async function revokeMetaToken(
  accessToken: string,
  appId: string,
  appSecret: string,
): Promise<void> {
  const body = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    token: accessToken,
  });
  const res = await fetch(`${GRAPH_URL}/oauth/revoke`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const apiError = data["error"] as { message?: string } | undefined;
    console.error("[meta-api] revoke falhou:", apiError?.message || res.status);
  }
}

export async function refreshLongLivedToken(
  refreshToken: string,
  appId: string,
  appSecret: string,
): Promise<{ access_token: string; expires_in: number }> {
  const url = `${GRAPH_URL}/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${appSecret}&fb_exchange_token=${refreshToken}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return { access_token: data.access_token, expires_in: data.expires_in };
}

export async function getBusinessCatalogs(accessToken: string) {
  const url = `${GRAPH_URL}/me/accounts?fields=id,name,access_token&access_token=${accessToken}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.data ?? [];
}

export async function getCatalogsForBusiness(businessId: string, accessToken: string) {
  const url = `${GRAPH_URL}/${businessId}/owned_product_catalogs?fields=id,name&access_token=${accessToken}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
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
    price: `${Number(effectivePrice).toFixed(2)} BRL`,
    link: catalogUrl,
    image_link: product.images?.[0] || "",
    brand: truncateForMeta(sanitizeForMeta(storeName) || "Vitrine Criativa", 200),
  };
}

export async function sendBatch(
  catalogIdMeta: string,
  accessToken: string,
  requests: Array<{ method: string; data: Record<string, unknown> }>,
): Promise<{ handle?: string; validation_status?: unknown[] }> {
  const url = `${GRAPH_URL}/${catalogIdMeta}/items_batch`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Authorization: `Bearer ${accessToken}`,
    },
    // Enviar bytes UTF-8 explicitamente: alguns runtimes codificam strings
    // como Latin-1 e a Meta grava "CartÃ£o" em vez de "Cartão".
    body: new TextEncoder().encode(JSON.stringify({ item_type: "PRODUCT_ITEM", requests })),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data;
}

export type BatchResult = Record<string, unknown> & {
  handle?: string;
  validation_status?: unknown[];
};

export async function checkBatchStatus(
  catalogIdMeta: string,
  accessToken: string,
  handle: string,
): Promise<BatchResult> {
  return graphGetJson(
    `${catalogIdMeta}/check_batch_request_status?handle=${encodeURIComponent(handle)}`,
    accessToken,
  ) as Promise<BatchResult>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Extrai mensagens de erro em qualquer formato devolvido pelo items_batch. */
export function collectBatchErrors(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectBatchErrors(item, out);
    return out;
  }
  const record = asRecord(value);
  if (!record) return out;
  if (typeof record["message"] === "string") out.push(record["message"]);
  for (const key of ["errors", "error", "validation_status"]) {
    if (record[key] !== undefined) collectBatchErrors(record[key], out);
  }
  return out;
}

/**
 * O lote assíncrono da Meta precisa ser confirmado; marcar itens como
 * sincronizados antes disso escondia falhas por produto.
 */
export async function waitForBatch(
  catalogIdMeta: string,
  accessToken: string,
  handle: string,
  options: {
    timeoutMs?: number;
    intervalMs?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<{ status: string; errors: string[] }> {
  const timeoutMs = options.timeoutMs ?? 120_000;
  const intervalMs = options.intervalMs ?? 3_000;
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    await sleep(intervalMs);
    const raw = await checkBatchStatus(catalogIdMeta, accessToken, handle);
    const payload = asRecord(raw["data"]) ?? raw;
    const status = String(payload["status"] ?? "").toLowerCase();
    const errors = collectBatchErrors(payload);
    if (status.includes("complete") || status.includes("success")) {
      return { status, errors };
    }
    if (["failed", "error", "canceled", "cancelled"].includes(status) || errors.length > 0) {
      throw new Error(errors[0] || `Lote da Meta terminou com status ${status || "inválido"}`);
    }
  }

  throw new Error("Tempo limite ao confirmar o lote de produtos na Meta.");
}

export async function batchWithRetry(
  catalogIdMeta: string,
  accessToken: string,
  requests: Array<{ method: string; data: Record<string, unknown> }>,
  maxRetries = 3,
): Promise<{ handle?: string; validation_status?: unknown[] }> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await sendBatch(catalogIdMeta, accessToken, requests);
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message.toLowerCase();
      if (msg.includes("190") || msg.includes("invalid") || msg.includes("expired")) {
        throw lastError;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

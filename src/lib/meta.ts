import { supabase } from "@/integrations/supabase/client";

export type MetaConnection = {
  id: string;
  catalog_id: string;
  user_id: string;
  phone_number: string | null;
  business_id: string;
  business_name: string | null;
  catalog_id_meta: string;
  catalog_name: string | null;
  sync_status: string;
  last_synced_at: string | null;
  last_sync_error: string | null;
  created_at: string;
};

export type MetaProductMapping = {
  id: string;
  catalog_id: string;
  catalog_id_meta: string | null;
  product_id: string | null;
  meta_retailer_id: string;
  meta_item_id: string | null;
  sync_state: string;
  last_synced_at: string | null;
  error_message: string | null;
};

export type MetaSyncLog = {
  id: number;
  catalog_id: string;
  operation: string;
  status: string;
  items_total: number;
  items_created: number;
  items_updated: number;
  items_deleted: number;
  items_failed: number;
  error_details: unknown;
  started_at: string;
  completed_at: string | null;
};

export const META_FUNCTIONS_URL = `${String(import.meta.env["VITE_SUPABASE_URL"] ?? "").replace(/\/+$/, "")}/functions/v1`;

/** Colunas seguras: tokens e identificadores sensíveis nunca vão ao navegador. */
const SAFE_CONNECTION_COLUMNS = [
  "id",
  "catalog_id",
  "user_id",
  "phone_number",
  "business_id",
  "business_name",
  "catalog_id_meta",
  "catalog_name",
  "whatsapp_business_id",
  "sync_status",
  "last_synced_at",
  "last_sync_error",
  "created_at",
].join(",");

async function authHeaders() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return {
    Authorization: `Bearer ${session?.access_token ?? ""}`,
    apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "",
    "Content-Type": "application/json" as const,
  };
}

export async function fetchMetaConnection(catalogId: string): Promise<MetaConnection | null> {
  const { data } = await supabase
    .from("meta_catalog_connections")
    .select(SAFE_CONNECTION_COLUMNS)
    .eq("catalog_id", catalogId)
    .maybeSingle();
  return (data as MetaConnection | null) ?? null;
}

export async function fetchMetaMappings(catalogId: string): Promise<MetaProductMapping[]> {
  const { data } = await supabase
    .from("meta_product_mapping")
    .select("*")
    .eq("catalog_id", catalogId);
  return (data ?? []) as unknown as MetaProductMapping[];
}

export async function fetchMetaSyncLogs(catalogId: string): Promise<MetaSyncLog[]> {
  const { data } = await supabase
    .from("meta_sync_logs")
    .select("*")
    .eq("catalog_id", catalogId)
    .order("started_at", { ascending: false })
    .limit(10);
  return (data ?? []) as unknown as MetaSyncLog[];
}

export type MetaSyncStatus = {
  logs: MetaSyncLog[];
  mapping_stats: {
    synced: number;
    pending: number;
    error: number;
    deleted: number;
  };
};

export async function fetchMetaSyncStatus(catalogId: string): Promise<MetaSyncStatus | null> {
  const headers = await authHeaders();
  const res = await fetch(
    `${META_FUNCTIONS_URL}/meta-sync-status?catalog_id=${encodeURIComponent(catalogId)}`,
    { headers },
  );
  if (!res.ok) return null;
  const data = await res.json();
  return (data ?? null) as MetaSyncStatus | null;
}

export async function startOAuth(catalogId: string, phoneNumber?: string): Promise<string> {
  const headers = await authHeaders();
  const params = new URLSearchParams({ catalog_id: catalogId });
  if (phoneNumber) params.set("phone_number", phoneNumber);
  const res = await fetch(`${META_FUNCTIONS_URL}/meta-oauth-start?${params.toString()}`, {
    headers,
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || "Não foi possível iniciar a conexão");
  return data.url;
}

export type CompleteOAuthResult = {
  success: boolean;
  catalog_id: string;
  business_name?: string;
  catalog_name?: string;
  facebook_user_name?: string;
};

export async function completeOAuth(code: string, state: string): Promise<CompleteOAuthResult> {
  const headers = await authHeaders();
  const res = await fetch(`${META_FUNCTIONS_URL}/meta-oauth-callback`, {
    method: "POST",
    headers,
    body: JSON.stringify({ code, state }),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || "Erro ao conectar com Meta");
  return data;
}

export async function syncProductsNow(catalogId: string) {
  const headers = await authHeaders();
  const res = await fetch(`${META_FUNCTIONS_URL}/meta-sync-products`, {
    method: "POST",
    headers,
    body: JSON.stringify({ catalog_id: catalogId }),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || "Erro na sincronização");
  return data;
}

export async function disconnectMeta(catalogId: string) {
  const headers = await authHeaders();
  const res = await fetch(`${META_FUNCTIONS_URL}/meta-disconnect`, {
    method: "POST",
    headers,
    body: JSON.stringify({ catalog_id: catalogId }),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || "Erro ao desconectar");
  return data;
}

export function getRetailerId(productId: string) {
  return `vc-${productId}`;
}

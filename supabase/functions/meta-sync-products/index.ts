import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  confirmMetaBatch,
  MetaSyncError,
  metaPages,
  type BatchRequest,
} from "../_shared/meta-batch.ts";
import {
  checkBatchStatus,
  getSupabaseAdmin,
  mapProductToMeta,
  refreshLongLivedToken,
  sendBatch,
  verifyUser,
} from "../_shared/meta-api.ts";
import { decryptMetaToken, encryptMetaToken, getMetaCredentials } from "../_shared/meta-oauth.ts";

const PAGE_SIZE = 500;
// `.in()` vai na query string: manter os lotes curtos evita URLs enormes.
const UPDATE_CHUNK_SIZE = 100;
const BATCH_SIZE = 5000;
const MARKETING_BATCH_TIMEOUT_MS = 60_000;
// Uma execução interrompida (tempo limite da função) não pode travar a loja
// para sempre em "syncing".
const STALE_SYNC_MS = 15 * 60 * 1000;
const EXPIRED_MESSAGE = "A conexão com a Meta expirou. Reconecte para sincronizar.";

type Connection = Record<string, unknown>;

type ProductRow = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  sale_price: number | null;
  images: string[] | null;
  available: boolean | null;
};

type MappingRow = {
  id: string;
  product_id: string | null;
  meta_retailer_id: string;
  sync_state: string;
  catalog_id_meta: string | null;
};

function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Lê o token da conexão aceitando o formato legado (texto puro) e o cifrado
 * `v1:`. Migra o legado quando a chave está disponível, sem nunca gravar um
 * valor vazio nem substituir um token que não pôde ser lido.
 */
async function ensureAccessToken(
  admin: ReturnType<typeof getSupabaseAdmin>,
  catalogId: string,
  conn: Connection,
): Promise<string> {
  const stored = typeof conn["facebook_access_token"] === "string"
    ? (conn["facebook_access_token"] as string)
    : "";
  const rawToken = await decryptMetaToken(stored);
  if (!rawToken) {
    await admin
      .from("meta_catalog_connections")
      .update({
        sync_status: "expired",
        last_sync_error: "Autorização da Meta indisponível. Reconecte a loja.",
      })
      .eq("catalog_id", catalogId);
    throw new MetaSyncError(EXPIRED_MESSAGE);
  }

  // Token legado: só reescreve depois de comprovar a ida e volta da cifra.
  if (!stored.startsWith("v1:")) {
    const encrypted = await encryptMetaToken(rawToken);
    if (encrypted && encrypted !== rawToken && (await decryptMetaToken(encrypted)) === rawToken) {
      const patch: Record<string, string> = { facebook_access_token: encrypted };
      const legacyRefresh = conn["refresh_token"];
      if (typeof legacyRefresh === "string" && legacyRefresh && !legacyRefresh.startsWith("v1:")) {
        const encryptedRefresh = await encryptMetaToken(legacyRefresh);
        if (encryptedRefresh && (await decryptMetaToken(encryptedRefresh)) === legacyRefresh) {
          patch["refresh_token"] = encryptedRefresh;
        }
      }
      const { error } = await admin
        .from("meta_catalog_connections")
        .update(patch)
        .eq("catalog_id", catalogId)
        .eq("facebook_access_token", stored);
      if (error) console.error("[meta-sync-products] falha ao migrar token legado");
    } else {
      console.error("[meta-sync-products] cifra indisponível; token legado preservado");
    }
  }

  const expiresAt = Date.parse(String(conn["token_expires_at"] ?? ""));
  const refreshWindowMs = 7 * 24 * 60 * 60 * 1000;
  if (Number.isFinite(expiresAt) && expiresAt - Date.now() > refreshWindowMs) {
    return rawToken;
  }

  const credentials = getMetaCredentials();
  if (!credentials) {
    throw new MetaSyncError("A integração com a Meta ainda não está configurada.");
  }

  let refreshed: { access_token: string; expires_in: number };
  try {
    refreshed = await refreshLongLivedToken(rawToken, credentials.appId, credentials.appSecret);
  } catch {
    await admin
      .from("meta_catalog_connections")
      .update({
        sync_status: "expired",
        last_sync_error: "Autorização da Meta expirada. Reconecte a loja.",
      })
      .eq("catalog_id", catalogId);
    console.error("[meta-sync-products] falha ao renovar token");
    throw new MetaSyncError(EXPIRED_MESSAGE);
  }

  const storedToken = await encryptMetaToken(refreshed.access_token);
  if (!storedToken || storedToken === refreshed.access_token) {
    throw new MetaSyncError("Não foi possível proteger o token renovado da Meta.");
  }
  if ((await decryptMetaToken(storedToken)) !== refreshed.access_token) {
    throw new MetaSyncError("Não foi possível validar o token renovado da Meta.");
  }
  const { error: saveError } = await admin
    .from("meta_catalog_connections")
    .update({
      facebook_access_token: storedToken,
      refresh_token: storedToken,
      token_expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
    })
    .eq("catalog_id", catalogId);
  if (saveError) throw new MetaSyncError("Não foi possível salvar o token renovado.");
  return refreshed.access_token;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const user = await verifyUser(req);
    if (!user) {
      return json(401, { error: "Unauthorized" });
    }

    const body = await req.json().catch(() => ({}));
    const catalogId = typeof body.catalog_id === "string" ? body.catalog_id : "";
    if (!catalogId) {
      return json(400, { error: "catalog_id required" });
    }

    const admin = getSupabaseAdmin();

    // Service-role ignora RLS: a posse da loja precisa ser verificada em código.
    const { data: catalog } = await admin
      .from("catalogs")
      .select("slug, store_name")
      .eq("id", catalogId)
      .eq("user_id", user.id)
      .single();
    if (!catalog) {
      return json(404, { error: "Catalog not found" });
    }

    const { data: conn } = await admin
      .from("meta_catalog_connections")
      .select("*")
      .eq("catalog_id", catalogId)
      .eq("user_id", user.id)
      .single();

    if (!conn || conn.sync_status === "disconnected") {
      return json(400, { error: "Não conectado ao Meta" });
    }
    if (conn.sync_status === "expired") {
      return json(401, { error: "Sua conexão expirou. Reconecte para sincronizar." });
    }
    if (conn.sync_status === "syncing") {
      const syncingSince = Date.parse(String(conn.updated_at ?? ""));
      const stale = !Number.isFinite(syncingSince) || Date.now() - syncingSince > STALE_SYNC_MS;
      if (!stale) {
        return json(409, { error: "Já existe uma sincronização em andamento." });
      }
    }
    if (!conn.catalog_id_meta) {
      return json(409, { error: "Conexão não concluída. Reconecte sua conta Meta." });
    }

    const { data: claimed, error: claimError } = await admin
      .from("meta_catalog_connections")
      .update({ sync_status: "syncing", last_sync_error: null })
      .eq("catalog_id", catalogId)
      .eq("user_id", user.id)
      .eq("updated_at", conn.updated_at)
      .select("id")
      .maybeSingle();
    if (claimError) return json(503, { error: "Não foi possível iniciar a sincronização." });
    if (!claimed) return json(409, { error: "A conexão mudou. Atualize a página." });

    const logEntry = {
      catalog_id: catalogId,
      operation: "incremental_sync",
      status: "running",
      items_total: 0,
      items_created: 0,
      items_updated: 0,
      items_deleted: 0,
      items_failed: 0,
      error_details: [] as unknown[],
    };

    const { data: logRow } = await admin
      .from("meta_sync_logs")
      .insert(logEntry)
      .select("id")
      .single();
    const logId = logRow?.id;

    try {
      const accessToken = await ensureAccessToken(admin, catalogId, conn);
      const catalogMetaId = String(conn.catalog_id_meta);
      const vitrineUrl = Deno.env.get("VITRINE_URL") || "https://vitrine.meellcriativa.workers.dev";
      const catalogUrl = `${vitrineUrl}/c/${catalog?.slug}`;
      const storeName = catalog?.store_name || "Vitrine Criativa";

      // Leitura por chave: uma página curta não significa fim do catálogo.
      const products: ProductRow[] = [];
      for await (
        const page of metaPages<ProductRow>((after) => {
          let query = admin
            .from("products")
            .select("id, name, description, price, sale_price, images, available")
            .eq("catalog_id", catalogId)
            .order("id", { ascending: true })
            .limit(PAGE_SIZE);
          if (after) query = query.gt("id", after);
          return query;
        })
      ) {
        products.push(...page);
      }

      const mappings: MappingRow[] = [];
      for await (
        const page of metaPages<MappingRow>((after) => {
          let query = admin
            .from("meta_product_mapping")
            .select("id, product_id, meta_retailer_id, sync_state, catalog_id_meta")
            .eq("catalog_id", catalogId)
            .order("id", { ascending: true })
            .limit(PAGE_SIZE);
          if (after) query = query.gt("id", after);
          return query;
        })
      ) {
        mappings.push(...page);
      }

      const mappingByProductId = new Map<string, MappingRow>();
      for (const mapping of mappings) {
        if (mapping.product_id) mappingByProductId.set(mapping.product_id, mapping);
      }

      logEntry.items_total = products.length;

      const upsertRequests: BatchRequest[] = [];
      const createdIds = new Set<string>();
      const updatedIds = new Set<string>();

      for (const product of products) {
        const metaItem = mapProductToMeta(
          {
            id: product.id,
            name: product.name,
            description: product.description,
            price: product.price,
            sale_price: product.sale_price,
            images: product.images ?? [],
            available: product.available ?? true,
          },
          catalogUrl,
          storeName,
        );

        const existing = mappingByProductId.get(product.id);
        const sameTarget =
          existing && (existing.catalog_id_meta === null || existing.catalog_id_meta === catalogMetaId);
        if (sameTarget) {
          upsertRequests.push({ method: "UPDATE", data: metaItem });
          updatedIds.add(metaItem.id);
        } else {
          upsertRequests.push({ method: "CREATE", data: metaItem });
          createdIds.add(metaItem.id);
        }
      }

      // Grava o vínculo antes do envio: um item confirmado sempre tem mapeamento.
      const mappingRows = products.map((product) => ({
        catalog_id: catalogId,
        catalog_id_meta: catalogMetaId,
        product_id: product.id,
        meta_retailer_id: `vc-${product.id}`,
        sync_state: "pending",
      }));
      for (const rows of chunk(mappingRows, PAGE_SIZE)) {
        const { error } = await admin
          .from("meta_product_mapping")
          .upsert(rows, { onConflict: "catalog_id,product_id" });
        if (error) throw new MetaSyncError("Falha ao registrar os produtos da loja.");
      }

      // Exclusão só a partir do mapeamento durável do catálogo Meta atual.
      const productIds = new Set(products.map((product) => product.id));
      const deleteRequests: BatchRequest[] = [];
      for (const mapping of mappings) {
        if (
          mapping.sync_state === "deleted" ||
          !mapping.meta_retailer_id ||
          mapping.catalog_id_meta !== catalogMetaId
        ) {
          continue;
        }
        if (!mapping.product_id || !productIds.has(mapping.product_id)) {
          deleteRequests.push({ method: "DELETE", data: { id: mapping.meta_retailer_id } });
        }
      }

      const failures = new Map<string, string>();

      async function markMappings(retailerIds: string[], state: string, message: string | null) {
        for (const page of chunk(retailerIds, UPDATE_CHUNK_SIZE)) {
          if (!page.length) continue;
          const { error } = await admin
            .from("meta_product_mapping")
            .update({
              sync_state: state,
              error_message: message,
              last_synced_at: new Date().toISOString(),
            })
            .eq("catalog_id", catalogId)
            .in("meta_retailer_id", page);
          if (error) throw new MetaSyncError("Falha ao registrar o resultado da sincronização.");
        }
      }

      async function runBatch(batch: BatchRequest[], confirmedState: "synced" | "deleted") {
        const failed = await confirmMetaBatch(
          batch,
          (requests) => sendBatch(catalogMetaId, accessToken, requests),
          (handle) => checkBatchStatus(catalogMetaId, accessToken, handle),
          { intervalMs: 1500, timeoutMs: MARKETING_BATCH_TIMEOUT_MS },
        );
        const rejected = [...failed.keys()];
        for (const [id, message] of failed) failures.set(id, message);
        const confirmed = batch
          .map((request) => request.data.id)
          .filter((id) => !failed.has(id));
        await markMappings(confirmed, confirmedState, null);
        await markMappings(rejected, "error", "Item recusado pela Meta.");
      }

      for (const batch of chunk(upsertRequests, BATCH_SIZE)) {
        await runBatch(batch, "synced");
      }
      for (const batch of chunk(deleteRequests, BATCH_SIZE)) {
        await runBatch(batch, "deleted");
      }

      for (const id of failures.keys()) {
        logEntry.error_details.push({
          retailer_id: id.slice(0, 80),
          message: failures.get(id),
        });
      }
      logEntry.items_failed = failures.size;
      logEntry.items_created = [...createdIds].filter((id) => !failures.has(id)).length;
      logEntry.items_updated = [...updatedIds].filter((id) => !failures.has(id)).length;
      logEntry.items_deleted = deleteRequests.filter((request) => !failures.has(request.data.id)).length;

      const partialError = failures.size > 0
        ? `${failures.size} item(ns) não sincronizado(s) com a Meta.`
        : null;

      logEntry.status = "completed";
      const syncedAt = new Date().toISOString();
      if (logId) {
        await admin
          .from("meta_sync_logs")
          .update({
            status: logEntry.status,
            items_total: logEntry.items_total,
            items_created: logEntry.items_created,
            items_updated: logEntry.items_updated,
            items_deleted: logEntry.items_deleted,
            items_failed: logEntry.items_failed,
            error_details: logEntry.error_details,
            completed_at: syncedAt,
          })
          .eq("id", logId);
      }

      await admin
        .from("meta_catalog_connections")
        .update({
          sync_status: "connected",
          last_synced_at: syncedAt,
          last_sync_error: partialError,
        })
        .eq("catalog_id", catalogId)
        .eq("user_id", user.id);

      return json(200, {
        success: failures.size === 0,
        items_total: logEntry.items_total,
        items_created: logEntry.items_created,
        items_updated: logEntry.items_updated,
        items_deleted: logEntry.items_deleted,
        items_failed: logEntry.items_failed,
      });
    } catch (syncErr) {
      console.error("[meta-sync-products] sync error");
      const expired = syncErr instanceof MetaSyncError && syncErr.message === EXPIRED_MESSAGE;
      const errorMsg = syncErr instanceof MetaSyncError
        ? syncErr.message
        : "Falha ao sincronizar o catálogo com a Meta.";

      logEntry.status = "failed";
      logEntry.error_details = [{ message: errorMsg }];
      if (logId) {
        await admin
          .from("meta_sync_logs")
          .update({
            status: "failed",
            items_total: logEntry.items_total,
            items_created: logEntry.items_created,
            items_updated: logEntry.items_updated,
            items_deleted: logEntry.items_deleted,
            items_failed:
              logEntry.items_failed ||
              Math.max(0, logEntry.items_total - logEntry.items_created - logEntry.items_updated),
            error_details: logEntry.error_details,
            completed_at: new Date().toISOString(),
          })
          .eq("id", logId);
      }

      await admin
        .from("meta_catalog_connections")
        .update({
          sync_status: expired ? "expired" : "error",
          last_sync_error: errorMsg,
        })
        .eq("catalog_id", catalogId)
        .eq("user_id", user.id);

      // Conexão expirada é estado do usuário, não erro do servidor.
      return json(expired ? 401 : 500, { error: errorMsg });
    }
  } catch {
    console.error("[meta-sync-products] internal error");
    return json(500, { error: "Internal error" });
  }
});

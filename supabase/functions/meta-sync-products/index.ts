import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  batchWithRetry,
  collectBatchErrors,
  getSupabaseAdmin,
  mapProductToMeta,
  refreshLongLivedToken,
  waitForBatch,
  verifyUser,
} from "../_shared/meta-api.ts";
import { decryptMetaToken, encryptMetaToken, getMetaCredentials } from "../_shared/meta-oauth.ts";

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
 * Tokens antigos podem estar em texto puro; tokens novos, cifrados. Se estiver
 * perto do vencimento, renova antes de sincronizar e já grava a versão cifrada.
 */
async function ensureAccessToken(
  admin: ReturnType<typeof getSupabaseAdmin>,
  catalogId: string,
  conn: Record<string, unknown>,
): Promise<string> {
  const rawToken = await decryptMetaToken(conn["facebook_access_token"] as string);
  if (!rawToken) {
    await admin
      .from("meta_catalog_connections")
      .update({
        sync_status: "expired",
        last_sync_error: "Autorização da Meta indisponível. Reconecte a loja.",
      })
      .eq("catalog_id", catalogId);
    throw new Error("A conexão com a Meta expirou. Reconecte para sincronizar.");
  }

  const expiresAt = Date.parse(String(conn["token_expires_at"] ?? ""));
  const refreshWindowMs = 7 * 24 * 60 * 60 * 1000;
  if (Number.isFinite(expiresAt) && expiresAt - Date.now() > refreshWindowMs) {
    return rawToken;
  }

  const credentials = getMetaCredentials();
  if (!credentials) {
    throw new Error("A integração com a Meta ainda não está configurada.");
  }

  try {
    const refreshed = await refreshLongLivedToken(
      rawToken,
      credentials.appId,
      credentials.appSecret,
    );
    const stored = await encryptMetaToken(refreshed.access_token);
    if (!stored) {
      throw new Error("Não foi possível proteger o token renovado da Meta.");
    }
    const nextExpiresAt = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();
    const { error: saveError } = await admin
      .from("meta_catalog_connections")
      .update({
        facebook_access_token: stored,
        refresh_token: stored,
        token_expires_at: nextExpiresAt,
      })
      .eq("catalog_id", catalogId);
    if (saveError) throw new Error("Não foi possível salvar o token renovado.");
    return refreshed.access_token;
  } catch {
    await admin
      .from("meta_catalog_connections")
      .update({
        sync_status: "expired",
        last_sync_error: "Autorização da Meta expirada. Reconecte a loja.",
      })
      .eq("catalog_id", catalogId);
    console.error("[meta-sync-products] falha ao renovar token");
    throw new Error("A conexão com a Meta expirou. Reconecte para sincronizar.");
  }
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
      return json(409, { error: "Já existe uma sincronização em andamento." });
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
      const vitrineUrl = Deno.env.get("VITRINE_URL") || "https://vitrine.meellcriativa.workers.dev";
      const catalogUrl = `${vitrineUrl}/c/${catalog?.slug}`;
      const storeName = catalog?.store_name || "Vitrine Criativa";

      const { data: products, error: productsError } = await admin
        .from("products")
        .select("id, name, description, price, sale_price, images, available")
        .eq("catalog_id", catalogId);

      const { data: existingMappings, error: mappingsError } = await admin
        .from("meta_product_mapping")
        .select("product_id, meta_retailer_id, sync_state")
        .eq("catalog_id", catalogId);
      if (productsError || mappingsError) throw new Error("Falha na leitura do catálogo.");

      const mappingByProductId = new Map((existingMappings ?? []).map((m) => [m.product_id, m]));

      const allProducts = products ?? [];
      logEntry.items_total = allProducts.length;

      const toCreate: Array<{ method: string; data: Record<string, unknown> }> = [];
      const toUpdate: Array<{ method: string; data: Record<string, unknown> }> = [];

      for (const product of allProducts) {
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
        if (existing) {
          toUpdate.push({ method: "UPDATE", data: metaItem });
          logEntry.items_updated++;
        } else {
          toCreate.push({ method: "CREATE", data: metaItem });
          logEntry.items_created++;
        }

        const { error: mappingError } = await admin.from("meta_product_mapping").upsert(
          {
            catalog_id: catalogId,
            product_id: product.id,
            meta_retailer_id: `vc-${product.id}`,
            sync_state: "pending",
          },
          { onConflict: "catalog_id,product_id" },
        );
        if (mappingError) {
          logEntry.error_details.push({
            retailer_id: `vc-${product.id}`,
            message: "Falha ao registrar produto.",
          });
        }
      }

      const productIds = new Set(allProducts.map((p) => p.id));
      const toDelete: Array<{ method: string; data: Record<string, unknown> }> = [];
      for (const mapping of existingMappings ?? []) {
        if (!productIds.has(mapping.product_id) && mapping.meta_retailer_id) {
          toDelete.push({ method: "DELETE", data: { id: mapping.meta_retailer_id } });
        }
      }

      const batchErrors: string[] = [];
      for (const requests of [[...toCreate, ...toUpdate], toDelete]) {
        if (requests.length === 0) continue;
        for (const batch of chunk(requests, 5000)) {
          const result = await batchWithRetry(conn.catalog_id_meta, accessToken, batch);
          batchErrors.push(...collectBatchErrors(result));
          if (result.handle) {
            const status = await waitForBatch(conn.catalog_id_meta, accessToken, result.handle);
            batchErrors.push(...status.errors);
          }
        }
      }

      const uniqueErrors = [...new Set(batchErrors)];
      logEntry.items_failed = uniqueErrors.length;
      if (uniqueErrors.length > 0) {
        logEntry.error_details.push(...uniqueErrors.map((message) => ({ message })));
      }

      if (uniqueErrors.length > 0) {
        await admin
          .from("meta_product_mapping")
          .update({
            sync_state: "error",
            error_message: uniqueErrors[0],
            last_synced_at: new Date().toISOString(),
          })
          .eq("catalog_id", catalogId)
          .eq("sync_state", "pending");
      } else {
        await admin
          .from("meta_product_mapping")
          .update({
            sync_state: "synced",
            error_message: null,
            last_synced_at: new Date().toISOString(),
          })
          .eq("catalog_id", catalogId)
          .eq("sync_state", "pending");

        await admin
          .from("meta_product_mapping")
          .update({ sync_state: "deleted", last_synced_at: new Date().toISOString() })
          .eq("catalog_id", catalogId)
          .in(
            "meta_retailer_id",
            toDelete.map((request) => String(request.data["id"])),
          );
      }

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
            items_deleted: uniqueErrors.length > 0 ? 0 : toDelete.length,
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
          last_sync_error: uniqueErrors[0] || null,
        })
        .eq("catalog_id", catalogId)
        .eq("user_id", user.id);

      return json(200, {
        success: true,
        items_total: logEntry.items_total,
        items_created: logEntry.items_created,
        items_updated: logEntry.items_updated,
        items_deleted: uniqueErrors.length > 0 ? 0 : toDelete.length,
        items_failed: logEntry.items_failed,
      });
    } catch (syncErr) {
      console.error("[meta-sync-products] sync error");
      const expired =
        syncErr instanceof Error &&
        syncErr.message === "A conexão com a Meta expirou. Reconecte para sincronizar.";
      const errorMsg = expired ? syncErr.message : "Falha ao sincronizar o catálogo com a Meta.";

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

      return json(500, { error: errorMsg });
    }
  } catch {
    console.error("[meta-sync-products] internal error");
    return json(500, { error: "Internal error" });
  }
});

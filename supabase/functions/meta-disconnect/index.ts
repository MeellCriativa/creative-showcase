import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getSupabaseAdmin, revokeMetaToken, verifyUser } from "../_shared/meta-api.ts";
import { decryptMetaToken, getMetaCredentials } from "../_shared/meta-oauth.ts";

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

    const { data: catalog } = await admin
      .from("catalogs")
      .select("id")
      .eq("id", catalogId)
      .eq("user_id", user.id)
      .single();
    if (!catalog) {
      return json(404, { error: "Catalog not found" });
    }

    const { data: conn } = await admin
      .from("meta_catalog_connections")
      .select("id, facebook_access_token")
      .eq("catalog_id", catalogId)
      .eq("user_id", user.id)
      .single();

    if (!conn) {
      return json(404, { error: "Conexão não encontrada" });
    }

    // Best-effort: revoga na Meta antes de apagar o token local. Se a Meta
    // estiver fora do ar, a desconexão local ainda acontece.
    const credentials = getMetaCredentials();
    if (credentials) {
      const token = await decryptMetaToken(conn.facebook_access_token);
      if (token) {
        try {
          await revokeMetaToken(token, credentials.appId, credentials.appSecret);
        } catch (err) {
          console.error(
            "[meta-disconnect] falha ao revogar token:",
            err instanceof Error ? err.message : "erro desconhecido",
          );
        }
      }
    }

    await admin
      .from("meta_catalog_connections")
      .update({
        facebook_access_token: "",
        refresh_token: null,
        facebook_user_id: "pending",
        business_id: "",
        business_name: null,
        catalog_id_meta: "",
        catalog_name: null,
        token_expires_at: new Date(0).toISOString(),
        sync_status: "disconnected",
        last_sync_error: null,
      })
      .eq("catalog_id", catalogId)
      .eq("user_id", user.id);

    await admin
      .from("catalogs")
      .update({ meta_catalog_connected: false })
      .eq("id", catalogId)
      .eq("user_id", user.id);

    await admin.from("meta_sync_logs").insert({
      catalog_id: catalogId,
      operation: "disconnect",
      status: "completed",
      items_total: 0,
      items_created: 0,
      items_updated: 0,
      items_deleted: 0,
      items_failed: 0,
      error_details: [],
      completed_at: new Date().toISOString(),
    });

    return json(200, {
      success: true,
      message: "Desconectado. Produtos no catálogo Meta foram mantidos.",
    });
  } catch (err) {
    console.error("[meta-disconnect]", err);
    return json(500, { error: "Internal error" });
  }
});

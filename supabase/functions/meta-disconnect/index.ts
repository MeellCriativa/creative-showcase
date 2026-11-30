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

    // Desconexão local e revogação remota são resultados distintos. A falha da
    // Meta nunca impede a limpeza local, mas também nunca é chamada de sucesso.
    const revocationAttemptedAt = new Date().toISOString();
    let revocationStatus: "revoked" | "failed" | "skipped" = "skipped";
    const credentials = getMetaCredentials();
    const token = credentials ? await decryptMetaToken(conn.facebook_access_token) : null;
    if (credentials && token) {
      try {
        const result = await revokeMetaToken(token, credentials.appId, credentials.appSecret);
        revocationStatus = result.ok ? "revoked" : "failed";
      } catch (err) {
        revocationStatus = "failed";
        console.error(
          "[meta-disconnect] falha ao revogar token:",
          err instanceof Error ? err.message : "erro desconhecido",
        );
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
        remote_revocation_status: revocationStatus,
        remote_revocation_attempted_at: revocationAttemptedAt,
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
      error_details:
        revocationStatus === "failed"
          ? [
              {
                code: "remote_revocation_failed",
                message:
                  "A autorização foi removida localmente, mas a revogação na Meta falhou. Remova o app em Configurações → Apps e sites.",
              },
            ]
          : [],
      completed_at: new Date().toISOString(),
    });

    return json(200, {
      success: true,
      revocation: revocationStatus,
      message:
        revocationStatus === "failed"
          ? "Desconectado, mas não foi possível revogar a autorização na Meta. Remova o app em Configurações → Apps e sites."
          : "Desconectado. Produtos no catálogo Meta foram mantidos.",
    });
  } catch (err) {
    console.error("[meta-disconnect]", err);
    return json(500, { error: "Internal error" });
  }
});

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getSupabaseAdmin, GRAPH_URL, verifyUser } from "../_shared/meta-api.ts";
import { decryptMetaToken } from "../_shared/meta-oauth.ts";
import { revokeMetaToken } from "../_shared/meta-revocation.ts";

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

    const { data: conn, error: lookupError } = await admin
      .from("meta_catalog_connections")
      .select("facebook_access_token, facebook_user_id, sync_status, updated_at")
      .eq("catalog_id", catalogId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (lookupError) return json(500, { error: "Falha ao consultar conexão." });
    if (!conn) {
      return json(404, { error: "Conexão não encontrada" });
    }

    // Desconexão local e revogação remota são resultados distintos. A falha da
    // Meta nunca impede a limpeza local, mas também nunca é chamada de sucesso.
    if (conn.sync_status === "syncing") return json(409, { error: "Sincronização em andamento." });
    let revocationStatus: "revoked" | "failed" | "skipped" = "skipped";
    if (conn.facebook_access_token && conn.sync_status !== "disconnected") {
      // Facebook revoga a autorização da pessoa para o app inteiro.
      const { data: shared, error } = await admin
        .from("meta_catalog_connections")
        .select("id")
        .eq("facebook_user_id", conn.facebook_user_id)
        .neq("catalog_id", catalogId)
        .neq("sync_status", "disconnected")
        .limit(1);
      if (error) return json(503, { error: "Falha ao verificar a autorização." });
      if (!shared?.length) {
        const token = await decryptMetaToken(conn.facebook_access_token);
        revocationStatus =
          token && (await revokeMetaToken(GRAPH_URL, token)) ? "revoked" : "failed";
      }
    }

    const { data: saved, error } = await admin.rpc("finish_meta_disconnect", {
      p_catalog_id: catalogId,
      p_user_id: user.id,
      p_version: conn.updated_at,
      p_revocation: revocationStatus,
    });
    if (saved === "changed") return json(409, { error: "A conexão mudou. Atualize a página." });
    if (error || !["revoked", "failed", "skipped"].includes(saved)) {
      return json(503, { error: "Não foi possível confirmar a desconexão local." });
    }
    return json(200, {
      success: true,
      revocation: saved,
      message:
        saved === "failed"
          ? "Desconectado, mas não foi possível revogar a autorização na Meta. Remova o app em Configurações → Apps e sites."
          : "Desconectado. Produtos no catálogo Meta foram mantidos.",
    });
  } catch {
    console.error("[meta-disconnect] internal error");
    return json(500, { error: "Internal error" });
  }
});

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { verifyUser, getSupabaseAdmin } from "../_shared/meta-api.ts";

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

    const url = new URL(req.url);
    const catalogId = url.searchParams.get("catalog_id");
    if (!catalogId) {
      return json(400, { error: "catalog_id required" });
    }

    const admin = getSupabaseAdmin();

    // Service-role ignora RLS: confirma que a loja pertence ao usuário autenticado.
    const { data: catalog } = await admin
      .from("catalogs")
      .select("id")
      .eq("id", catalogId)
      .eq("user_id", user.id)
      .single();
    if (!catalog) {
      return json(404, { error: "Catalog not found" });
    }

    const { data: logs } = await admin
      .from("meta_sync_logs")
      .select("*")
      .eq("catalog_id", catalogId)
      .order("started_at", { ascending: false })
      .limit(10);

    // Contagem exata por estado: não perde linhas por limite de página.
    const states = ["synced", "pending", "error", "deleted"] as const;
    const results = await Promise.all(
      states.map((state) =>
        admin
          .from("meta_product_mapping")
          .select("id", { count: "exact", head: true })
          .eq("catalog_id", catalogId)
          .eq("sync_state", state),
      ),
    );
    if (results.some((result) => result.error)) {
      return json(503, { error: "Não foi possível ler o status da sincronização." });
    }

    const stats = {
      synced: results[0].count ?? 0,
      pending: results[1].count ?? 0,
      error: results[2].count ?? 0,
      deleted: results[3].count ?? 0,
    };

    return json(200, { logs: logs ?? [], mapping_stats: stats });
  } catch {
    console.error("[meta-sync-status] internal error");
    return json(500, { error: "Internal error" });
  }
});

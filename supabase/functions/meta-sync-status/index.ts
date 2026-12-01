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

    const { data: mappingStats } = await admin
      .from("meta_product_mapping")
      .select("sync_state")
      .eq("catalog_id", catalogId);

    const stats = {
      synced: 0,
      pending: 0,
      error: 0,
      deleted: 0,
    };
    for (const m of mappingStats ?? []) {
      if (m.sync_state === "synced") stats.synced++;
      else if (m.sync_state === "pending") stats.pending++;
      else if (m.sync_state === "error") stats.error++;
      else if (m.sync_state === "deleted") stats.deleted++;
    }

    return json(200, { logs: logs ?? [], mapping_stats: stats });
  } catch {
    console.error("[meta-sync-status] internal error");
    return json(500, { error: "Internal error" });
  }
});

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";

import { adminClient, verifyUser } from "../_shared/payments/db.ts";
import { corsHeaders } from "../_shared/cors.ts";

type Mode = "catalog-daily" | "platform-daily";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function startOfUtcDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

async function countDailyVisits(
  mode: Mode,
  days: number,
  catalogId: string | null,
  excludedCatalogIds: string[],
) {
  const admin = adminClient();
  const todayStart = startOfUtcDay(new Date());
  return await Promise.all(
    Array.from({ length: days }, async (_, index) => {
      const start = new Date(todayStart);
      start.setUTCDate(start.getUTCDate() - (days - index - 1));
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 1);

      let query = admin
        .from("catalog_visits")
        .select("id", { count: "exact", head: true })
        .gte("visited_at", start.toISOString())
        .lt("visited_at", end.toISOString());
      if (mode === "catalog-daily" && catalogId) {
        query = query.eq("catalog_id", catalogId);
      } else if (excludedCatalogIds.length > 0) {
        query = query.not("catalog_id", "in", `(${excludedCatalogIds.join(",")})`);
      }

      const { count, error } = await query;
      if (error) throw error;
      return { date: start.toISOString().slice(0, 10), count: count ?? 0 };
    }),
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const user = await verifyUser(req);
  if (!user) return json({ error: "Unauthorized" }, 401);

  const body = (await req.json().catch(() => null)) as {
    mode?: unknown;
    catalog_id?: unknown;
    days?: unknown;
  } | null;
  const mode = body?.mode;
  if (mode !== "catalog-daily" && mode !== "platform-daily") {
    return json({ error: "Invalid analytics mode" }, 400);
  }
  const requestedDays = Number(body?.days ?? 14);
  const days = Number.isInteger(requestedDays) ? Math.min(30, Math.max(1, requestedDays)) : 14;
  const admin = adminClient();

  try {
    if (mode === "catalog-daily") {
      const catalogId = String(body?.catalog_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(catalogId)) {
        return json({ error: "Invalid catalog" }, 400);
      }
      const { data: ownedCatalog, error } = await admin
        .from("catalogs")
        .select("id")
        .eq("id", catalogId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) {
        console.error("[catalog-analytics] catalog ownership check failed");
        return json({ error: "Analytics unavailable" }, 503);
      }
      if (!ownedCatalog) return json({ error: "Forbidden" }, 403);
      return json({ daily: await countDailyVisits(mode, days, ownedCatalog.id, []) });
    }

    const { data: platformCatalog, error: platformError } = await admin
      .from("catalogs")
      .select("id")
      .eq("user_id", user.id)
      .eq("slug", "meell-criativa")
      .maybeSingle();
    if (platformError) {
      console.error("[catalog-analytics] platform ownership check failed");
      return json({ error: "Analytics unavailable" }, 503);
    }
    if (!platformCatalog) return json({ error: "Forbidden" }, 403);

    const { data: ownerCatalogs, error: ownerCatalogError } = await admin
      .from("catalogs")
      .select("id")
      .eq("user_id", user.id);
    if (ownerCatalogError) {
      console.error("[catalog-analytics] owner catalog lookup failed");
      return json({ error: "Analytics unavailable" }, 503);
    }
    const excludedCatalogIds = (ownerCatalogs ?? []).map((catalog) => String(catalog.id));
    return json({ daily: await countDailyVisits(mode, days, null, excludedCatalogIds) });
  } catch (error) {
    console.error(
      "[catalog-analytics] daily aggregation failed",
      error instanceof Error ? error.message : "unknown",
    );
    return json({ error: "Analytics unavailable" }, 503);
  }
});

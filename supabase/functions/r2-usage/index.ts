/**
 * Medição agregada do uso de armazenamento nos buckets do Cloudflare R2.
 *
 * Endpoint público e somente leitura: devolve apenas contagem/bytes por bucket,
 * sem chaves de objetos, metadados ou credenciais. Usado pelo monitor de
 * aviso de proximidade do free tier (10 GB/mês).
 */
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { measureR2Bucket, r2Config } from "../_shared/r2.ts";

const FREE_TIER_BYTES = 10_000_000_000;
const WARN_BYTES = 8_000_000_000; // 80% do free tier
const CRITICAL_BYTES = 9_500_000_000; // 95% do free tier

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const url = new URL(req.url);
  if (url.searchParams.get("action") !== "usage") return json({ error: "Unknown action" }, 400);

  try {
    const config = r2Config();
    const [pub, priv] = await Promise.all([
      measureR2Bucket("public", config),
      measureR2Bucket("private", config),
    ]);
    const bytes = pub.bytes + priv.bytes;
    const objects = pub.objects + priv.objects;
    return json({
      bytes,
      objects,
      freeTierBytes: FREE_TIER_BYTES,
      percentOfFreeTier: Number(((bytes / FREE_TIER_BYTES) * 100).toFixed(2)),
      nearLimit: bytes >= WARN_BYTES,
      critical: bytes >= CRITICAL_BYTES,
      truncated: pub.truncated || priv.truncated,
      buckets: { public: pub, private: priv },
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[r2-usage] error", error instanceof Error ? error.message : "unknown");
    return json({ error: "Falha ao medir uso do R2" }, 500);
  }
});

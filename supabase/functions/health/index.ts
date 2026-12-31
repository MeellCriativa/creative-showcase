/**
 * Health check agregado e público (somente status, sem dados nem credenciais).
 *
 * Usado pelo monitor de disponibilidade para detectar quedas em minutos:
 * verifica banco (PostgREST), objeto conhecido no R2 e presença dos secrets.
 */
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { headR2Object, r2Config } from "../_shared/r2.ts";

const PROBE_KEY = "5b721660-98bc-485b-a5f1-a4c305059937/490e2c9a-8e5c-4732-9489-8b13f60a8c9d.webp";

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const url = new URL(req.url);
  if (url.searchParams.get("action") !== "health") return json({ error: "Unknown action" }, 400);

  const checks: Record<string, { ok: boolean; detail?: string }> = {};

  // 1. Banco de dados via PostgREST (mesma credencial usada pelo navegador)
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") ?? "";
    if (!supabaseUrl || !anonKey) throw new Error("credenciais do Supabase ausentes");
    const res = await fetch(
      `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/catalogs_public?select=id&limit=1`,
      { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } },
    );
    checks.database = res.ok ? { ok: true } : { ok: false, detail: `HTTP ${res.status}` };
  } catch (error) {
    checks.database = { ok: false, detail: error instanceof Error ? error.message : "erro" };
  }

  // 2. Objeto conhecido no R2 público
  try {
    const head = await headR2Object("public", PROBE_KEY, r2Config());
    checks.r2_public = head && head.contentLength > 0 ? { ok: true } : { ok: false, detail: "objeto ausente" };
  } catch (error) {
    checks.r2_public = { ok: false, detail: error instanceof Error ? error.message : "erro" };
  }

  // 3. Presença dos secrets obrigatórios (nunca expõe valores)
  const required = [
    "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY",
    "R2_PUBLIC_BASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY",
  ];
  const missing = required.filter((name) => !Deno.env.get(name));
  checks.secrets = missing.length ? { ok: false, detail: `ausentes: ${missing.join(", ")}` } : { ok: true };

  const ok = Object.values(checks).every((check) => check.ok);
  return json({ ok, checks, checkedAt: new Date().toISOString() }, ok ? 200 : 503);
});

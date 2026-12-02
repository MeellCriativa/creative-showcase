import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getSupabaseAdmin, graphAssets, graphGetJson, verifyUser } from "../_shared/meta-api.ts";
import {
  getMetaOAuthClientIpHash,
  META_OAUTH_RATE_LIMIT,
  META_OAUTH_RATE_WINDOW_MS,
} from "../_shared/meta-rate-limit.ts";
import { buildMetaTokenRequest } from "../_shared/meta-token-request.ts";
import {
  encryptMetaToken,
  decryptMetaToken,
  getMetaCredentials,
  getMetaRedirectUri,
  hashMetaOAuthState,
  isMetaUniqueViolation,
  isMissingMetaSchema,
  readMetaOAuthState,
} from "../_shared/meta-oauth.ts";

function json(
  status: number,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extraHeaders },
  });
}

async function exchangeCode(
  code: string,
  appId: string,
  appSecret: string,
): Promise<string | null> {
  const { url, init } = buildMetaTokenRequest({
    client_id: appId,
    redirect_uri: getMetaRedirectUri(),
    client_secret: appSecret,
    code,
  });
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const apiError = data["error"] as { message?: string } | undefined;
  if (!res.ok || apiError || typeof data["access_token"] !== "string" || !data["access_token"].trim()) {
    console.error("[meta-oauth-callback] falha ao trocar código:", res.status);
    return null;
  }
  return data["access_token"];
}

async function exchangeLongLivedToken(
  shortToken: string,
  appId: string,
  appSecret: string,
): Promise<{ accessToken: string; expiresAt: string } | null> {
  const { url, init } = buildMetaTokenRequest({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortToken,
  });
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const apiError = data["error"] as { message?: string } | undefined;
  const accessToken = data["access_token"];
  const expiresIn = Number(data["expires_in"]);
  if (
    !res.ok ||
    apiError ||
    typeof accessToken !== "string" ||
    !accessToken.trim() ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    // Nunca persistir o token de curta duração como se fosse de longa duração.
    console.error("[meta-oauth-callback] falha ao obter token de longa duração:", res.status);
    return null;
  }
  return {
    accessToken,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
  };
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
    const code = typeof body.code === "string" ? body.code : "";
    const state = typeof body.state === "string" ? body.state : "";
    if (!code || !state) {
      return json(400, { error: "code e state são obrigatórios" });
    }

    const stateData = await readMetaOAuthState(state);
    if (!stateData || stateData.userId !== user.id) {
      return json(400, { error: "Link de autorização inválido. Comece novamente." });
    }
    const catalogId = stateData.catalogId;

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

    // Limite persistente e atômico: user + loja + IP confiável (Cloudflare).
    // Conta tentativas que chegaram até aqui, inclusive as que falham depois.
    const { data: rateLimit, error: rateLimitError } = await admin.rpc(
      "check_meta_oauth_rate_limit",
      {
        p_user_id: user.id,
        p_catalog_id: catalogId,
        p_ip_hash: await getMetaOAuthClientIpHash(req.headers),
        p_limit: META_OAUTH_RATE_LIMIT,
        p_window_seconds: Math.floor(META_OAUTH_RATE_WINDOW_MS / 1000),
      },
    );
    if (rateLimitError) {
      console.error("[meta-oauth-callback] rate limit error");
      if (isMissingMetaSchema(rateLimitError)) {
        return json(503, {
          error: "A proteção do OAuth da Meta ainda não foi aplicada no banco. Contate o suporte.",
        });
      }
      return json(500, { error: "Não foi possível validar a autorização." });
    }
    const decision = Array.isArray(rateLimit) ? rateLimit[0] : rateLimit;
    if (typeof decision?.allowed !== "boolean") {
      return json(503, { error: "Não foi possível validar a autorização." });
    }
    if (!decision.allowed) {
      // Resposta genérica: não revela qual escopo bloqueou nem o IP do ator.
      const retryAfter = Math.max(1, Math.ceil(Number(decision.retry_after_seconds) || 60));
      return json(
        429,
        { error: "Muitas tentativas de conexão. Aguarde alguns minutos." },
        {
          "Retry-After": String(retryAfter),
          "Access-Control-Expose-Headers": "Retry-After",
        },
      );
    }

    const { data: consumedRows, error: consumeError } = await admin.rpc(
      "consume_meta_oauth_state",
      { p_state_hash: await hashMetaOAuthState(state) },
    );
    if (consumeError) {
      console.error("[meta-oauth-callback] consume state error");
      if (isMissingMetaSchema(consumeError)) {
        return json(503, {
          error: "A proteção do OAuth da Meta ainda não foi aplicada no banco. Contate o suporte.",
        });
      }
      return json(500, { error: "Não foi possível validar a autorização." });
    }
    const consumed = Array.isArray(consumedRows) ? consumedRows[0] : consumedRows;
    if (!consumed || consumed.catalog_id !== catalogId || consumed.user_id !== user.id) {
      return json(400, { error: "Link de autorização inválido ou já utilizado." });
    }

    const credentials = getMetaCredentials();
    if (!credentials) {
      return json(503, {
        error: "A integração com a Meta ainda não está configurada.",
      });
    }

    const shortToken = await exchangeCode(code, credentials.appId, credentials.appSecret);
    if (!shortToken) {
      return json(400, {
        error: "Não foi possível autorizar. Verifique sua conta Meta e tente novamente.",
      });
    }

    const longToken = await exchangeLongLivedToken(
      shortToken,
      credentials.appId,
      credentials.appSecret,
    );
    if (!longToken) {
      return json(400, {
        error: "Não foi possível obter uma autorização durável da Meta. Tente novamente.",
      });
    }

    const { data: existingConn, error: lookupError } = await admin
      .from("meta_catalog_connections")
      .select("catalog_id_meta, updated_at, sync_status")
      .eq("catalog_id", catalogId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (lookupError) return json(500, { error: "Não foi possível consultar a conexão." });
    if (existingConn?.sync_status === "syncing") return json(409, { error: "Sincronização em andamento." });

    let meData: Record<string, unknown> = {};
    let bestBusinessId = "";
    let bestBusinessName = "";
    let bestCatalogIdMeta = "";
    let bestCatalogName = "";
    try {
      meData = await graphGetJson("me?fields=id,name", longToken.accessToken);
      for await (const biz of graphAssets("me/businesses?fields=id,name", longToken.accessToken)) {
        try {
          for await (
            const asset of graphAssets(
              `${biz.id}/owned_product_catalogs?fields=id,name`,
              longToken.accessToken,
            )
          ) {
            if (existingConn?.catalog_id_meta && asset.id !== existingConn.catalog_id_meta) continue;
            if (bestCatalogIdMeta && bestCatalogIdMeta !== asset.id) {
              return json(409, { error: "Autorize apenas um catálogo para esta loja." });
            }
            bestCatalogIdMeta = asset.id;
            bestCatalogName = asset.name || "";
            bestBusinessId = biz.id;
            bestBusinessName = biz.name || "";
          }
        } catch {
          // Um business sem permissão não pode impedir os demais.
          console.error("[meta-oauth-callback] falha ao listar catálogos de um business");
        }
      }
    } catch {
      console.error("[meta-oauth-callback] falha ao consultar conta Meta");
      return json(400, { error: "Não foi possível ler sua conta Meta. Tente novamente." });
    }

    const facebookUserId = typeof meData["id"] === "string" ? meData["id"] : "";
    const facebookUserName = typeof meData["name"] === "string" ? meData["name"] : "";

    if (!facebookUserId) {
      return json(400, { error: "Não foi possível ler sua conta Meta. Tente novamente." });
    }

    if (!bestCatalogIdMeta) {
      // Reconexão só aceita o catálogo já vinculado; trocar exige desconectar.
      if (existingConn?.catalog_id_meta) {
        return json(409, {
          error:
            "O catálogo já vinculado não foi encontrado na sua conta Meta. Desconecte a loja antes de autorizar outro catálogo.",
        });
      }
      return json(400, {
        error: "Nenhum catálogo encontrado. Crie um catálogo no Meta Commerce Manager primeiro.",
      });
    }

    const { data: boundToOtherStore } = await admin
      .from("meta_catalog_connections")
      .select("catalog_id")
      .eq("catalog_id_meta", bestCatalogIdMeta)
      .neq("catalog_id", catalogId)
      .neq("sync_status", "disconnected")
      .maybeSingle();
    if (boundToOtherStore) {
      return json(409, {
        error: "Este catálogo da Meta já está conectado a outra loja.",
      });
    }

    const storedToken = await encryptMetaToken(longToken.accessToken);
    if (!storedToken || await decryptMetaToken(storedToken) !== longToken.accessToken) {
      return json(503, {
        error: "Não foi possível proteger o token da Meta. Contate o suporte.",
      });
    }

    const { data: saved, error: upsertError } = await admin.rpc("save_meta_oauth_connection", {
      p_catalog_id: catalogId, p_user_id: user.id, p_version: existingConn?.updated_at ?? null,
      p_facebook_user: facebookUserId, p_token: storedToken, p_expires_at: longToken.expiresAt,
      p_business: bestBusinessId, p_business_name: bestBusinessName,
      p_catalog_meta: bestCatalogIdMeta, p_catalog_name: bestCatalogName,
    });
    if (upsertError) {
      console.error("[meta-oauth-callback] upsert error");
      if (isMetaUniqueViolation(upsertError)) {
        return json(409, {
          error: "Este catálogo da Meta já está conectado a outra loja.",
        });
      }
      return json(500, { error: "Não foi possível salvar a conexão com a Meta." });
    }

    if (saved !== true) return json(409, { error: "A conexão mudou. Reinicie a autorização." });

    // Usado pelo frontend para invalidar o cache: `state` não é mais o catalog_id.
    return json(200, {
      success: true,
      catalog_id: catalogId,
      business_name: bestBusinessName,
      catalog_name: bestCatalogName,
      facebook_user_name: facebookUserName,
    });
  } catch {
    console.error("[meta-oauth-callback] internal error");
    return json(500, { error: "Internal error" });
  }
});

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getSupabaseAdmin, graphGetJson, verifyUser } from "../_shared/meta-api.ts";
import {
  decryptMetaToken,
  encryptMetaToken,
  getMetaCredentials,
  getMetaRedirectUri,
  hashMetaOAuthState,
  isMetaUniqueViolation,
  isMissingMetaSchema,
  readMetaOAuthState,
} from "../_shared/meta-oauth.ts";

const META_API_VERSION = Deno.env.get("META_CATALOG_API_VERSION") || "v23.0";
const GRAPH_URL = `https://graph.facebook.com/${META_API_VERSION}`;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function exchangeCode(
  code: string,
  appId: string,
  appSecret: string,
): Promise<string | null> {
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: getMetaRedirectUri(),
    client_secret: appSecret,
    code,
  });
  const res = await fetch(`${GRAPH_URL}/oauth/access_token?${params.toString()}`);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const apiError = data["error"] as { message?: string } | undefined;
  if (!res.ok || apiError || typeof data["access_token"] !== "string") {
    console.error("[meta-oauth-callback] falha ao trocar código:", apiError?.message || res.status);
    return null;
  }
  return data["access_token"];
}

async function exchangeLongLivedToken(
  shortToken: string,
  appId: string,
  appSecret: string,
): Promise<{ accessToken: string; expiresAt: string } | null> {
  const params = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortToken,
  });
  const res = await fetch(`${GRAPH_URL}/oauth/access_token?${params.toString()}`);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const apiError = data["error"] as { message?: string } | undefined;
  const accessToken = data["access_token"];
  const expiresIn = Number(data["expires_in"]);
  if (
    !res.ok ||
    apiError ||
    typeof accessToken !== "string" ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    // Nunca persistir o token de curta duração como se fosse de longa duração.
    console.error(
      "[meta-oauth-callback] falha ao obter token de longa duração:",
      apiError?.message || res.status,
    );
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

    const { data: consumedRows, error: consumeError } = await admin.rpc(
      "consume_meta_oauth_state",
      { p_state_hash: await hashMetaOAuthState(state) },
    );
    if (consumeError) {
      console.error("[meta-oauth-callback] consume state error:", consumeError);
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

    let meData: Record<string, unknown>;
    let bizData: Record<string, unknown>;
    try {
      meData = await graphGetJson("me?fields=id,name", longToken.accessToken);
      bizData = await graphGetJson("me/businesses?fields=id,name", longToken.accessToken);
    } catch (err) {
      console.error(
        "[meta-oauth-callback] falha ao consultar conta Meta:",
        err instanceof Error ? err.message : "erro desconhecido",
      );
      return json(400, { error: "Não foi possível ler sua conta Meta. Tente novamente." });
    }

    const facebookUserId = typeof meData["id"] === "string" ? meData["id"] : "";
    const facebookUserName = typeof meData["name"] === "string" ? meData["name"] : "";
    const businesses = Array.isArray(bizData["data"])
      ? (bizData["data"] as Array<Record<string, unknown>>)
      : [];

    let bestBusinessId = "";
    let bestBusinessName = "";
    let bestCatalogIdMeta = "";
    let bestCatalogName = "";

    for (const biz of businesses) {
      const bizId = typeof biz["id"] === "string" ? biz["id"] : "";
      if (!bizId) continue;
      let catalogs: Array<Record<string, unknown>> = [];
      try {
        const catData = await graphGetJson(
          `${bizId}/owned_product_catalogs?fields=id,name`,
          longToken.accessToken,
        );
        if (Array.isArray(catData["data"])) {
          catalogs = catData["data"] as Array<Record<string, unknown>>;
        }
      } catch (err) {
        console.error(
          "[meta-oauth-callback] falha ao listar catálogos:",
          err instanceof Error ? err.message : "erro desconhecido",
        );
        continue;
      }
      if (catalogs.length > 0) {
        bestBusinessId = bizId;
        bestBusinessName = typeof biz["name"] === "string" ? biz["name"] : "";
        bestCatalogIdMeta =
          typeof catalogs[0]!["id"] === "string" ? String(catalogs[0]!["id"]) : "";
        bestCatalogName =
          typeof catalogs[0]!["name"] === "string" ? String(catalogs[0]!["name"]) : "";
        break;
      }
    }

    if (!bestCatalogIdMeta || !facebookUserId) {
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

    const { data: existingConn, error: lookupError } = await admin
      .from("meta_catalog_connections")
      .select("phone_number, facebook_access_token")
      .eq("catalog_id", catalogId)
      .maybeSingle();
    if (lookupError) {
      console.error("[meta-oauth-callback] lookup error:", lookupError);
      return json(500, { error: "Não foi possível salvar a conexão com a Meta." });
    }

    const storedToken = await encryptMetaToken(longToken.accessToken);
    if (!storedToken) {
      return json(503, {
        error: "Não foi possível proteger o token da Meta. Contate o suporte.",
      });
    }

    const { error: upsertError } = await admin.from("meta_catalog_connections").upsert(
      {
        catalog_id: catalogId,
        user_id: user.id,
        facebook_user_id: facebookUserId,
        facebook_access_token: storedToken,
        token_expires_at: longToken.expiresAt,
        refresh_token: storedToken,
        business_id: bestBusinessId,
        business_name: bestBusinessName,
        catalog_id_meta: bestCatalogIdMeta,
        catalog_name: bestCatalogName,
        sync_status: "connected",
        last_sync_error: null,
        phone_number: existingConn?.phone_number || null,
      },
      { onConflict: "catalog_id" },
    );
    if (upsertError) {
      console.error("[meta-oauth-callback] upsert error:", upsertError);
      if (isMetaUniqueViolation(upsertError)) {
        return json(409, {
          error: "Este catálogo da Meta já está conectado a outra loja.",
        });
      }
      return json(500, { error: "Não foi possível salvar a conexão com a Meta." });
    }

    const { error: catalogUpdateError } = await admin
      .from("catalogs")
      .update({ meta_catalog_connected: true })
      .eq("id", catalogId);
    if (catalogUpdateError) {
      console.error("[meta-oauth-callback] catalog update error:", catalogUpdateError);
    }

    // Usado pelo frontend para invalidar o cache: `state` não é mais o catalog_id.
    return json(200, {
      success: true,
      catalog_id: catalogId,
      business_name: bestBusinessName,
      catalog_name: bestCatalogName,
      facebook_user_name: facebookUserName,
    });
  } catch (err) {
    console.error("[meta-oauth-callback]", err);
    return json(500, { error: "Internal error" });
  }
});

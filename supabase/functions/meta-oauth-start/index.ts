import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { verifyUser, getSupabaseAdmin } from "../_shared/meta-api.ts";
import {
  createMetaOAuthState,
  getMetaCredentials,
  getMetaRedirectUri,
  hashMetaOAuthState,
  isMissingMetaSchema,
  isValidMetaPhoneNumber,
} from "../_shared/meta-oauth.ts";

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
    const phoneNumber = url.searchParams.get("phone_number");
    if (phoneNumber && !isValidMetaPhoneNumber(phoneNumber)) {
      return json(400, { error: "Número de WhatsApp inválido." });
    }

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

    const credentials = getMetaCredentials();
    if (!credentials) {
      return json(503, {
        error: "A integração com a Meta ainda não está configurada.",
      });
    }

    const stateData = await createMetaOAuthState({
      catalogId,
      userId: user.id,
    });
    if (!stateData) {
      return json(503, {
        error: "Não foi possível preparar a autorização com a Meta. Tente novamente.",
      });
    }

    // Nonce de uso único: um state assinado só pode ser trocado por token uma vez.
    const { error: stateError } = await admin.from("meta_oauth_states").insert({
      state_hash: await hashMetaOAuthState(stateData.state),
      catalog_id: catalogId,
      user_id: user.id,
      expires_at: new Date(stateData.expiresAt).toISOString(),
    });
    if (stateError) {
      console.error("[meta-oauth-start] state save error:", stateError);
      if (isMissingMetaSchema(stateError)) {
        return json(503, {
          error: "A proteção do OAuth da Meta ainda não foi aplicada no banco. Contate o suporte.",
        });
      }
      return json(500, { error: "Não foi possível iniciar a autorização. Tente novamente." });
    }

    if (phoneNumber) {
      const { data: existingConn, error: lookupError } = await admin
        .from("meta_catalog_connections")
        .select("id")
        .eq("catalog_id", catalogId)
        .maybeSingle();
      if (lookupError) {
        console.error("[meta-oauth-start] connection lookup error:", lookupError);
        return json(500, {
          error: "Não foi possível salvar o número do WhatsApp. Tente novamente.",
        });
      }

      let phoneSaveError: { message?: string } | null = null;
      if (existingConn) {
        // Nunca apague um token que já estava funcionando se o lojista
        // apenas abrir a tela de autorização novamente.
        const update = await admin
          .from("meta_catalog_connections")
          .update({ phone_number: phoneNumber })
          .eq("catalog_id", catalogId);
        phoneSaveError = update.error;
      } else {
        const insert = await admin.from("meta_catalog_connections").insert({
          catalog_id: catalogId,
          user_id: user.id,
          phone_number: phoneNumber,
          facebook_user_id: "pending",
          // Colunas obrigatórias na tabela; o callback substitui pelos valores reais.
          facebook_access_token: "",
          token_expires_at: new Date(0).toISOString(),
          business_id: "",
          catalog_id_meta: "",
          sync_status: "pending",
        });
        phoneSaveError = insert.error;
      }
      if (phoneSaveError) {
        console.error("[meta-oauth-start] phone save error:", phoneSaveError);
        return json(500, {
          error: "Não foi possível salvar o número do WhatsApp. Tente novamente.",
        });
      }
    }

    const apiVersion = Deno.env.get("META_CATALOG_API_VERSION") || "v23.0";
    const params = new URLSearchParams({
      client_id: credentials.appId,
      redirect_uri: getMetaRedirectUri(),
      state: stateData.state,
      scope: "catalog_management,business_management",
      response_type: "code",
    });
    const oauthUrl = `https://www.facebook.com/${apiVersion}/dialog/oauth?${params.toString()}`;

    return json(200, { url: oauthUrl });
  } catch (err) {
    console.error("[meta-oauth-start]", err);
    return json(500, { error: "Internal error" });
  }
});

/**
 * Constrói chamadas ao endpoint OAuth da Graph API sem segredos na URL.
 *
 * Módulo puro (sem Deno, rede ou banco) para poder ser testado em Node.
 * O `client_secret` e o token enviados na renovação permanecem no corpo
 * form-urlencoded da requisição POST, não na query string.
 */
import { readEnv } from "./payments/crypto.ts";

export type MetaTokenRequest = {
  url: string;
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: URLSearchParams;
  };
};

export function buildMetaTokenRequest(params: Record<string, string>): MetaTokenRequest {
  const version = readEnv("META_CATALOG_API_VERSION") || "v23.0";
  return {
    url: `https://graph.facebook.com/${version}/oauth/access_token`,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
    },
  };
}

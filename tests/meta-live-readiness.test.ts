import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { buildMetaTokenRequest } from "../supabase/functions/_shared/meta-token-request.ts";
import {
  createMetaOAuthState,
  decryptMetaToken,
  encryptMetaToken,
  getMetaRedirectUri,
  hashMetaOAuthState,
  isMetaUniqueViolation,
  isMissingMetaSchema,
  isValidMetaPhoneNumber,
  readMetaOAuthState,
} from "../supabase/functions/_shared/meta-oauth.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

/** WebCrypto lê variáveis via `Deno.env`; nos testes Nodes simulamos o runtime. */
async function withEnv<T>(vars: Record<string, string>, fn: () => Promise<T> | T): Promise<T> {
  const had = "Deno" in globalThis;
  const previous = (globalThis as { Deno?: unknown }).Deno;
  (globalThis as { Deno: unknown }).Deno = {
    env: { get: (key: string) => vars[key] },
  };
  try {
    return await fn();
  } finally {
    if (had) (globalThis as { Deno: unknown }).Deno = previous;
    else delete (globalThis as { Deno?: unknown }).Deno;
  }
}

const secrets = {
  PAYMENT_STATE_SECRET: "state-segredo-de-teste",
  PAYMENT_TOKEN_ENCRYPTION_KEY: "token-segredo-de-teste",
  META_APP_ID: "1565187935655885",
  META_APP_SECRET: "app-secret-de-teste",
  VITRINE_URL: "https://vitrine.meellcriativa.workers.dev/",
};

const catalogId = "7fdd223f-8529-45e8-b411-011811574c2c";
const userId = "5b721660-98bc-485b-a5f1-a4c305059937";

test("state OAuth é opaco, assinado e vincula usuário, loja e validade", async () => {
  await withEnv(secrets, async () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    const a = await createMetaOAuthState({ catalogId, userId }, now);
    const b = await createMetaOAuthState({ catalogId, userId }, now);

    assert.ok(a);
    assert.ok(b);
    assert.notEqual(a.state, catalogId, "não pode ser o id da loja");
    assert.notEqual(a.state, b.state, "cada tentativa precisa de nonce novo");
    assert.equal(a.expiresAt, now + 10 * 60 * 1000);

    const payload = JSON.parse(
      Buffer.from(a.state.split(".")[0]!, "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    assert.equal(payload["c"], catalogId);
    assert.equal(payload["u"], userId);
    assert.equal(payload["exp"], a.expiresAt);
    assert.equal(typeof payload["n"], "string");
    assert.ok(String(payload["n"]).length >= 16);

    const parsed = await readMetaOAuthState(a.state, now);
    assert.deepEqual(parsed, {
      catalogId,
      userId,
      nonce: payload["n"],
      expiresAt: a.expiresAt,
    });
  });
});

test("state adulterado, expirado ou assinado com outra chave é recusado", async () => {
  await withEnv(secrets, async () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    const valid = await createMetaOAuthState({ catalogId, userId }, now);
    assert.ok(valid);

    assert.equal(await readMetaOAuthState(valid.state, now + 11 * 60_000), null);
    assert.equal(await readMetaOAuthState(`${valid.state}x`, now), null);
    assert.equal(await readMetaOAuthState("catalog-id-simples", now), null);

    const otherKey = await withEnv({ ...secrets, PAYMENT_STATE_SECRET: "outra-chave" }, () =>
      createMetaOAuthState({ catalogId, userId }, now),
    );
    assert.ok(otherKey);
    assert.equal(await readMetaOAuthState(otherKey.state, now), null);
  });
});

test("hash do state é estável e diferente do state", async () => {
  await withEnv(secrets, async () => {
    const state = await createMetaOAuthState({ catalogId, userId });
    assert.ok(state);
    const hash = await hashMetaOAuthState(state.state);
    assert.equal(hash, await hashMetaOAuthState(state.state));
    assert.notEqual(hash, state.state);
    assert.match(hash, /^[a-f0-9]{64}$/);
  });
});

test("tokens novos são cifrados e tokens antigos continuam legíveis", async () => {
  await withEnv(secrets, async () => {
    const token = "EAAQlonglivedtoken";
    const stored = await encryptMetaToken(token);
    assert.ok(stored);
    assert.match(stored, /^v1:/);
    assert.notEqual(stored, token);
    assert.equal(await decryptMetaToken(stored), token);
    assert.equal(await encryptMetaToken(stored), stored, "não cifra duas vezes");

    assert.equal(await decryptMetaToken("token-antigo-texto-puro"), "token-antigo-texto-puro");
    assert.equal(await encryptMetaToken(null), null);
    assert.equal(await decryptMetaToken(null), null);

    const wrongKey = await withEnv(
      { ...secrets, PAYMENT_TOKEN_ENCRYPTION_KEY: "outra-chave" },
      () => decryptMetaToken(stored),
    );
    assert.equal(wrongKey, null, "não devolve token com chave errada");
  });
});

test("redirect OAuth tem uma única origem e termina em /painel/whatsapp", async () => {
  await withEnv(secrets, () => {
    assert.equal(getMetaRedirectUri(), "https://vitrine.meellcriativa.workers.dev/painel/whatsapp");
  });
  await withEnv({ ...secrets, VITRINE_URL: "http://localhost:3000" }, () => {
    assert.equal(getMetaRedirectUri(), "http://localhost:3000/painel/whatsapp");
  });
});

test("SQL cria consumo atômico do state sem expor a RPC ao navegador", () => {
  const sql = read("supabase/migrations/20261128000000_meta_live_readiness.sql");
  assert.match(sql, /create table if not exists public\.meta_oauth_states/);
  assert.match(sql, /consumed_at is null/);
  assert.match(sql, /s\.expires_at > now\(\)/);
  assert.match(sql, /c\.user_id = s\.user_id/);
  assert.match(sql, /revoke execute on function public\.consume_meta_oauth_state/);
  assert.match(
    sql,
    /grant execute on function public\.consume_meta_oauth_state\(text\) to service_role/,
  );
  assert.match(sql, /one catalog Meta|catálogo Meta/);
});

test("funções service-role verificam o dono da loja em todos os caminhos", () => {
  for (const file of [
    "meta-oauth-start",
    "meta-oauth-callback",
    "meta-sync-products",
    "meta-sync-status",
    "meta-disconnect",
  ]) {
    const source = read(`supabase/functions/${file}/index.ts`);
    assert.match(source, /verifyUser\(req\)/, `${file} precisa autenticar`);
    assert.match(source, /\.eq\("user_id", user\.id\)/, `${file} precisa checar o dono`);
  }
  const status = read("supabase/functions/meta-sync-status/index.ts");
  assert.doesNotMatch(status, /facebook_access_token/);
});

test("callbacks não confiam em catalog_id do cliente nem devolvem tokens", () => {
  const callback = read("supabase/functions/meta-oauth-callback/index.ts");
  assert.match(callback, /body\.state/);
  assert.doesNotMatch(callback, /body\.catalog_id/);
  assert.match(callback, /encryptMetaToken\(/);
  const response = callback.match(/return json\(200, \{[\s\S]*?\n {4}\}\);/)?.[0] ?? "";
  assert.ok(response);
  assert.doesNotMatch(response, /token/i, "resposta ao navegador não pode conter token");
  assert.match(callback, /refreshLongLivedToken|exchangeLongLivedToken/);

  const client = read("src/lib/meta.ts");
  assert.match(client, /JSON\.stringify\(\{ code, state \}\)/);
  assert.match(client, /SAFE_CONNECTION_COLUMNS/);
  const connectionQuery = client.match(/fetchMetaConnection\([\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(connectionQuery, /\.select\(SAFE_CONNECTION_COLUMNS\)/);
  assert.doesNotMatch(connectionQuery, /\.select\(."\\\*".\)/);
});

test("sincronização só conclui após a confirmação de handles/finished da Meta", () => {
  const batch = read("supabase/functions/_shared/meta-batch.ts");
  assert.match(batch, /export async function confirmMetaBatch/);
  assert.match(batch, /result\.handles/);
  assert.match(batch, /status === "finished"/);
  assert.match(batch, /ids_of_invalid_requests/);
  assert.match(batch, /A Meta não confirmou a ingestão do lote/);

  const shared = read("supabase/functions/_shared/meta-api.ts");
  assert.match(shared, /check_batch_request_status\?handle=\$\{encodeURIComponent\(handle\)\}/);
  assert.match(shared, /Authorization: `Bearer \$\{accessToken\}`/);

  const sync = read("supabase/functions/meta-sync-products/index.ts");
  assert.match(sync, /toDelete|deleteRequests/);
  assert.match(sync, /confirmMetaBatch\(/);
  assert.match(sync, /metaPages</);
  assert.match(sync, /items_failed/);
  assert.match(sync, /sync_status: "syncing"/);
  assert.doesNotMatch(sync, /items_failed > 0 \? 0 :/);
});

test("desconexão revoga a autorização na Meta antes de apagar o token local", () => {
  const disconnect = read("supabase/functions/meta-disconnect/index.ts");
  assert.match(disconnect, /revokeMetaToken\(/);
  assert.match(disconnect, /decryptMetaToken\(/);
  assert.match(disconnect, /finish_meta_disconnect/);
  assert.match(
    read("supabase/migrations/20261201000000_meta_validation.sql"),
    /facebook_access_token = ''/,
  );
});

test("painel trata erro do OAuth e não repete a troca de código", () => {
  const page = read("src/routes/painel.whatsapp.tsx");
  assert.match(page, /useRef\(false\)/);
  assert.match(page, /params\.get\(.error.\)/);
  assert.match(page, /replaceState\(\{\}, .{2}, .\/painel\/whatsapp/);
  assert.match(page, /mapping_stats\.synced/);
  assert.match(page, /to="\/privacidade"/);
  assert.match(page, /to="\/exclusao-de-dados"/);
  assert.doesNotMatch(
    read("src/i18n/namespaces/whatsapp.ts"),
    /Testador|Testadora|Tester|Probador|Probadora/,
    "não orientar clientes a virar tester do app",
  );
});

test("páginas de privacidade e exclusão são públicas e traduzidas", () => {
  assert.match(read("src/routes/privacidade.tsx"), /createFileRoute\("\/privacidade"\)/);
  assert.match(
    read("src/routes/exclusao-de-dados.tsx"),
    /createFileRoute\("\/exclusao-de-dados"\)/,
  );

  const legal = read("src/i18n/namespaces/legal.ts");
  for (const key of [
    "privacyTitle",
    "metaData",
    "sharing",
    "deletionTitle",
    "deletionStep1",
    "deletionNote",
  ]) {
    const occurrences = legal.match(new RegExp(`^\\s{4}${key}:`, "gm")) ?? [];
    assert.equal(occurrences.length, 3, `${key} deve existir nas 3 línguas`);
  }
});

test("troca e renovação de token mantêm segredos fora da URL", async () => {
  await withEnv({ ...secrets, META_CATALOG_API_VERSION: "v25.0" }, () => {
    const { url, init } = buildMetaTokenRequest({
      grant_type: "fb_exchange_token",
      client_id: secrets.META_APP_ID,
      client_secret: secrets.META_APP_SECRET,
      fb_exchange_token: "EAAQtokenDeTeste",
    });
    assert.equal(url, "https://graph.facebook.com/v25.0/oauth/access_token");
    assert.doesNotMatch(url, /client_secret|fb_exchange_token|EAAQtokenDeTeste/);
    assert.equal(init.method, "POST");
    assert.equal(init.headers["Content-Type"], "application/x-www-form-urlencoded");
    const body = new URLSearchParams(init.body);
    assert.equal(body.get("grant_type"), "fb_exchange_token");
    assert.equal(body.get("client_secret"), secrets.META_APP_SECRET);
    assert.equal(body.get("fb_exchange_token"), "EAAQtokenDeTeste");
  });
});

test("caminhos ativos e legados não anexam segredos à URL da Graph", () => {
  const api = read("supabase/functions/_shared/meta-api.ts");
  const callback = read("supabase/functions/meta-oauth-callback/index.ts");
  assert.match(api, /buildMetaTokenRequest\(/);
  assert.match(callback, /buildMetaTokenRequest\(/);
  assert.doesNotMatch(api, /access_token=/);
  assert.doesNotMatch(api, /client_secret=\$\{/);
  assert.doesNotMatch(callback, /client_secret=\$\{/);
  assert.match(api, /!res\.ok \|\|[\s\S]{0,40}apiError/);
  assert.match(callback, /!res\.ok \|\|[\s\S]{0,40}apiError/);
});

test("número do WhatsApp é validado também no servidor", () => {
  assert.equal(isValidMetaPhoneNumber("+5551985165608"), true);
  assert.equal(isValidMetaPhoneNumber("+5511985165608"), true);
  assert.equal(isValidMetaPhoneNumber("51985165608"), false);
  assert.equal(isValidMetaPhoneNumber("+55abc"), false);
  assert.equal(isValidMetaPhoneNumber(null), false);
  const start = read("supabase/functions/meta-oauth-start/index.ts");
  assert.match(start, /isValidMetaPhoneNumber\(phoneNumber\)/);
  assert.match(start, /json\(400, \{ error: "Número de WhatsApp inválido\." \}\)/);
});

test("helpers OAuth classificam erros do banco sem expor segredos", () => {
  assert.equal(isMetaUniqueViolation({ code: "23505" }), true);
  assert.equal(isMetaUniqueViolation({ code: "42501" }), false);
  for (const code of ["42P01", "42883", "42501", "PGRST202"]) {
    assert.equal(isMissingMetaSchema({ code }), true, code);
  }
  assert.equal(isMissingMetaSchema({ code: "500" }), false);
});

test("as cinco funções respondem 401 sem usuário autenticado", () => {
  for (const file of [
    "meta-oauth-start",
    "meta-oauth-callback",
    "meta-sync-products",
    "meta-sync-status",
    "meta-disconnect",
  ]) {
    const source = read(`supabase/functions/${file}/index.ts`);
    assert.match(source, /if \(!user\) \{\s*return json\(401,/, file);
  }
});

test("callback bloqueia replay, estado de outro usuário e catálogo duplicado", () => {
  const callback = read("supabase/functions/meta-oauth-callback/index.ts");
  assert.match(callback, /stateData\.userId !== user\.id/);
  assert.match(callback, /consumed\.catalog_id !== catalogId \|\| consumed\.user_id !== user\.id/);
  assert.match(callback, /boundToOtherStore/);
  assert.match(callback, /isMetaUniqueViolation\(upsertError\)/);
  assert.match(callback, /json\(409,/);
});

test("sincronização bloqueia catálogo desconectado, expirado e em andamento", () => {
  const sync = read("supabase/functions/meta-sync-products/index.ts");
  assert.match(sync, /sync_status === "disconnected"/);
  assert.match(sync, /sync_status === "expired"/);
  assert.match(sync, /sync_status === "syncing"/);
});

test("colunas liberadas ao navegador não incluem tokens nem identificadores sensíveis", () => {
  const client = read("src/lib/meta.ts");
  const safe = client.match(/SAFE_CONNECTION_COLUMNS = \[[\s\S]*?\]\.join/)?.[0] ?? "";
  assert.ok(safe);
  for (const column of [
    "facebook_access_token",
    "refresh_token",
    "token_expires_at",
    "facebook_user_id",
  ]) {
    assert.doesNotMatch(safe, new RegExp(column), column);
  }
  assert.match(safe, /whatsapp_business_id/);
});

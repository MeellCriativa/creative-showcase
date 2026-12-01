import assert from "node:assert/strict";
import { revokeMetaToken } from "../supabase/functions/_shared/meta-revocation.ts";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  evaluateMetaRateLimit,
  getMetaOAuthClientIpHash,
  META_OAUTH_RATE_LIMIT,
  META_OAUTH_RATE_WINDOW_MS,
} from "../supabase/functions/_shared/meta-rate-limit.ts";
import {
  isLegacyMetaToken,
  planMetaTokenReencryption,
} from "../supabase/functions/_shared/meta-token-migrate.ts";
import { decryptMetaToken } from "../supabase/functions/_shared/meta-oauth.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

async function withEnv<T>(vars: Record<string, string>, fn: () => Promise<T> | T): Promise<T> {
  const had = "Deno" in globalThis;
  const previous = (globalThis as { Deno?: unknown }).Deno;
  (globalThis as { Deno: unknown }).Deno = { env: { get: (key: string) => vars[key] } };
  try {
    return await fn();
  } finally {
    if (had) (globalThis as { Deno: unknown }).Deno = previous;
    else delete (globalThis as { Deno?: unknown }).Deno;
  }
}

const secrets = {
  PAYMENT_TOKEN_ENCRYPTION_KEY: "chave-de-teste-etapa-18",
  PAYMENT_STATE_SECRET: "estado-de-teste-etapa-18",
  META_APP_ID: "1565187935655885",
  META_APP_SECRET: "app-secret-de-teste",
  VITRINE_URL: "https://vitrine.meellcriativa.workers.dev",
};

test("token legado é cifrado, verificado e não é cifrado duas vezes", async () => {
  await withEnv(secrets, async () => {
    const legacy = "EAAQtokenLegadoTextoPuro";
    const plan = await planMetaTokenReencryption([
      {
        id: "conn-1",
        facebook_access_token: legacy,
        refresh_token: null,
      },
    ]);

    assert.equal(plan.summary.encrypted, 1);
    assert.equal(plan.summary.changes, 1);
    assert.equal(plan.records[0]?.reason, undefined);
    const stored = plan.batches[0]![0]!.values.facebook_access_token!;
    assert.match(stored, /^v1:/);
    assert.equal(await decryptMetaToken(stored), legacy);

    // Idempotência: aplicar o resultado não gera novas escritas.
    const second = await planMetaTokenReencryption([
      { id: "conn-1", facebook_access_token: stored, refresh_token: null },
    ]);
    assert.equal(second.summary.changes, 0);
    assert.equal(second.summary.alreadyProtected, 1);
  });
});

test("recriptografia não sobrescreve token cifrado ilegível nem trabalha sem chave", async () => {
  await withEnv(secrets, async () => {
    const damaged = "v1:iv-invalido:cipher-invalido";
    const plan = await planMetaTokenReencryption([
      { id: "conn-damaged", facebook_access_token: damaged, refresh_token: "" },
    ]);
    assert.equal(plan.summary.failed, 1);
    assert.equal(plan.summary.changes, 0);
    assert.equal(plan.records[0]?.reason, "undecryptable_with_current_key");
    assert.equal(plan.records[1]?.status, "skipped");
  });

  await withEnv({ META_APP_ID: "app" }, async () => {
    const plan = await planMetaTokenReencryption([
      { id: "conn-1", facebook_access_token: "token-sem-chave", refresh_token: null },
    ]);
    assert.equal(plan.summary.failed, 1);
    assert.equal(plan.summary.changes, 0);
    assert.equal(plan.records[0]?.reason, "encryption_key_unavailable");
  });
});

test("recriptografia processa em lotes e não expõe tokens nos registros", async () => {
  await withEnv(secrets, async () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({
      id: `conn-${i}`,
      facebook_access_token: `token-facebook-${i}`,
      refresh_token: `token-refresh-${i}`,
    }));
    const plan = await planMetaTokenReencryption(rows, { batchSize: 2 });
    assert.equal(plan.summary.encrypted, 10);
    assert.equal(plan.summary.changes, 5);
    assert.equal(plan.batches.length, 3);
    assert.deepEqual(
      plan.batches.map((b) => b.length),
      [2, 2, 1],
    );
    for (const row of rows) {
      assert.doesNotMatch(JSON.stringify(plan.records), new RegExp(row.facebook_access_token!));
      assert.doesNotMatch(JSON.stringify(plan.records), new RegExp(row.refresh_token!));
    }
    assert.equal(isLegacyMetaToken("v1:abc:def"), false);
    assert.equal(isLegacyMetaToken("token"), true);
    assert.equal(isLegacyMetaToken(null), false);
  });
});

test("rate limit aceita até cinco tentativas e bloqueia a sexta com retry", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const attempts = [1, 2, 3, 4, 5].map((i) => now - i * 1000);
  assert.equal(META_OAUTH_RATE_LIMIT, 5);
  assert.equal(META_OAUTH_RATE_WINDOW_MS, 10 * 60 * 1000);

  for (let i = 0; i < 5; i++) {
    const decision = evaluateMetaRateLimit(attempts.slice(0, i), { now });
    assert.equal(decision.allowed, true);
    assert.equal(decision.remaining, 5 - i - 1);
  }
  const blocked = evaluateMetaRateLimit(attempts, { now });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 600);
});

test("rate limit expira a janela e mantém escopos independentes", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const old = now - 11 * 60 * 1000;
  const fresh = now - 1000;

  const expired = evaluateMetaRateLimit([old, old, old, old, old], { now });
  assert.equal(expired.allowed, true);
  assert.equal(expired.remaining, 4);

  const mixed = evaluateMetaRateLimit([old, old, fresh, fresh, fresh, fresh, fresh], { now });
  assert.equal(mixed.allowed, false);

  // Cada (usuário, loja, IP) é avaliado separadamente pela decisão pura.
  const userA = evaluateMetaRateLimit([fresh, fresh, fresh, fresh, fresh], { now });
  const userB = evaluateMetaRateLimit([], { now });
  assert.equal(userA.allowed, false);
  assert.equal(userB.allowed, true);
  assert.equal(userB.remaining, 4);
});

test("hash do IP não guarda o endereço e ignora cabeçalho forjado", async () => {
  await withEnv(secrets, async () => {
    const headers = new Headers({
      "cf-connecting-ip": "203.0.113.42",
      "x-forwarded-for": "198.51.100.9",
    });
    const hash = await getMetaOAuthClientIpHash(headers);
    assert.match(hash!, /^[a-f0-9]{64}$/);
    assert.equal(hash, await getMetaOAuthClientIpHash(headers));
    assert.doesNotMatch(hash!, /203\.0\.113\.42|198\.51\.100\.9/);

    assert.equal(
      await getMetaOAuthClientIpHash(new Headers({ "x-forwarded-for": "198.51.100.9" })),
      null,
    );
    assert.equal(await getMetaOAuthClientIpHash(new Headers()), null);
    assert.equal(await getMetaOAuthClientIpHash(new Headers({ "cf-connecting-ip": "xyz" })), null);
  });
});

test("SQL de homologação persiste tentativas, usa lock e protege a RPC", () => {
  const sql = read("supabase/migrations/20261130000000_meta_oauth_rate_limit.sql");
  assert.match(sql, /create table if not exists public\.meta_oauth_attempts/);
  assert.match(sql, /scope text not null check/);
  assert.match(sql, /pg_advisory_xact_lock\(/);
  assert.match(sql, /where s\.scope_key is not null/);
  assert.match(sql, /v_count >= greatest\(1, least\(p_limit, 100\)\)/);
  assert.match(sql, /created_at < now\(\) - v_window/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.meta_oauth_attempts from anon, authenticated/);
  assert.match(sql, /grant execute on function public\.check_meta_oauth_rate_limit/);
  assert.match(sql, /cleanup_meta_oauth_attempts/);

  const revokeSql = read("supabase/migrations/20261130000100_meta_revocation_status.sql");
  assert.match(revokeSql, /remote_revocation_status text/);
  assert.match(revokeSql, /remote_revocation_attempted_at timestamptz/);
});

test("callback aplica o limite antes de consumir o state e responde de forma genérica", () => {
  const callback = read("supabase/functions/meta-oauth-callback/index.ts");
  const rateCall = callback.indexOf("check_meta_oauth_rate_limit");
  const consumeCall = callback.indexOf("consume_meta_oauth_state");
  assert.ok(rateCall > 0 && consumeCall > rateCall, "limite deve vir antes do consumo");
  assert.match(callback, /getMetaOAuthClientIpHash\(req\.headers\)/);
  assert.match(callback, /json\(\s*429,/);
  assert.match(callback, /"Retry-After"/);
  assert.match(callback, /Muitas tentativas de conexão/);
  assert.doesNotMatch(callback, /decision\.scope/, "escopo bloqueado não vai ao navegador");
  assert.match(callback, /isMissingMetaSchema\(rateLimitError\)/);
});

test("desconexão distingue revogação remota de limpeza local", () => {
  const disconnect = read("supabase/functions/meta-disconnect/index.ts");
  const sql = read("supabase/migrations/20261201000000_meta_validation.sql");
  assert.match(disconnect, /revocationStatus: "revoked" \| "failed" \| "skipped"/);
  assert.match(disconnect, /p_revocation: revocationStatus/);
  assert.match(sql, /remote_revocation_status = p_revocation/);
  assert.match(sql, /remote_revocation_attempted_at/);
  assert.match(disconnect, /revocation: saved/);
  assert.match(sql, /remote_revocation_failed/);
  assert.doesNotMatch(disconnect, /facebook_access_token: token/);
  const response = disconnect.match(/return json\(200, \{[\s\S]*?\n {4}\}\);/)?.[0] ?? "";
  assert.ok(response);
  assert.doesNotMatch(response, /access_token/i);
});

test("revogação exige confirmação explícita da Graph; erros e respostas ambíguas falham", async () => {
  for (const [status, body, expected] of [
    [200, "true", true],
    [200, '{"success":true}', true],
    [200, "false", false],
    [200, '{"error":{}}', false],
    [200, "", false],
    [503, "true", false],
  ] as const) {
    const calls: Request[] = [];
    const revoked = await revokeMetaToken(
      "https://graph.invalid/v23.0",
      "fixture",
      async (url, init) => {
        calls.push(new Request(url, init));
        return new Response(body, { status });
      },
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "DELETE");
    assert.equal(calls[0].url, "https://graph.invalid/v23.0/me/permissions");
    assert.equal(calls[0].headers.get("Authorization"), "Bearer fixture");
    assert.equal(revoked, expected);
  }
  assert.equal(
    await revokeMetaToken("https://graph.invalid", "fixture", async () => {
      throw new Error();
    }),
    false,
  );
});

test("painel explica permissões e avisa quando a revogação remota falhou", () => {
  const page = read("src/routes/painel.whatsapp.tsx");
  assert.match(page, /data\?\.revocation === "failed"/);
  assert.match(page, /toast\.warning\(t\("whatsapp\.revocationFailedToast"\)\)/);
  for (const key of [
    "reviewInfoTitle",
    "reviewInfoText",
    "permissionCatalog",
    "permissionBusiness",
    "syncHint",
  ]) {
    assert.match(page, new RegExp(`whatsapp\\.${key}`), key);
  }

  const ns = read("src/i18n/namespaces/whatsapp.ts");
  for (const key of ["revocationFailedToast", "reviewInfoTitle", "permissionCatalog", "syncHint"]) {
    const occurrences = ns.match(new RegExp(`^\\s{4}${key}:`, "gm")) ?? [];
    assert.equal(occurrences.length, 3, `${key} deve existir em pt/en/es`);
  }
});

test("páginas legais seguem públicas e sem guarda de autenticação", () => {
  for (const file of ["privacidade", "exclusao-de-dados", "termos"]) {
    const source = read(`src/routes/${file}.tsx`);
    assert.match(source, /createFileRoute\("\/[^"]+"\)/);
    assert.doesNotMatch(source, /useAuth|requireAuth|Redirect/);
    assert.match(source, /<LegalPage/);
  }
  const legal = read("src/components/LegalPage.tsx");
  assert.match(legal, /privacySections/);
  assert.match(legal, /termsSections/);
  assert.match(legal, /mailto:/);
});

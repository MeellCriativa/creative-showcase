import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  confirmMetaBatch,
  MetaSyncError,
  metaPages,
  type BatchRequest,
} from "../supabase/functions/_shared/meta-batch.ts";
import {
  buildMetaTokenRequest,
  getMetaApiVersion,
} from "../supabase/functions/_shared/meta-token-request.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

const request = (id: string, method: BatchRequest["method"] = "UPDATE"): BatchRequest => ({
  method,
  data: { id },
});

async function withEnv<T>(vars: Record<string, string>, fn: () => T): Promise<T> {
  const had = "Deno" in globalThis;
  const previous = (globalThis as { Deno?: unknown }).Deno;
  (globalThis as { Deno: unknown }).Deno = {
    env: { get: (key: string) => vars[key] },
  };
  try {
    return fn();
  } finally {
    if (had) (globalThis as { Deno?: unknown }).Deno = previous;
    else delete (globalThis as { Deno?: unknown }).Deno;
  }
}

test("lote só é confirmado com handles[] e status terminal finished", async () => {
  const requests = [request("vc-a"), request("vc-b", "DELETE")];
  let polls = 0;
  const failed = await confirmMetaBatch(
    requests,
    async () => ({ handles: ["h1"] }),
    async (handle) => {
      polls++;
      return {
        data: [
          {
            handle,
            status: polls % 2 === 0 ? "finished" : "started",
            errors: [],
            errors_total_count: 0,
            ids_of_invalid_requests: [],
          },
        ],
      };
    },
    { intervalMs: 0 },
  );
  assert.equal(polls, 2);
  assert.equal(failed.size, 0);
});

test("lote atribui recusas reais por retailer_id sem vazar payload", async () => {
  const failed = await confirmMetaBatch(
    [request("vc-a"), request("vc-b"), request("vc-c")],
    async () => ({
      handles: ["h"],
      validation_status: [{ retailer_id: "vc-c", errors: [{ code: 100, message: "LEAK-SYNC" }] }],
    }),
    async (handle) => ({
      data: [
        {
          handle,
          status: "finished",
          errors: [{ id: "vc-b", code: 7, message: "LEAK-SYNC" }],
          ids_of_invalid_requests: ["vc-b"],
          errors_total_count: 1,
        },
      ],
    }),
    { intervalMs: 0 },
  );
  assert.deepEqual([...failed.keys()].sort(), ["vc-b", "vc-c"]);
  assert.match(failed.get("vc-b") ?? "", /código 7/);
  assert.match(failed.get("vc-c") ?? "", /código 100/);
  assert.doesNotMatch(JSON.stringify([...failed]), /LEAK-SYNC/);
});

test("lote falha fechado sem confirmação, sem handle ou com status desconhecido", async () => {
  await assert.rejects(
    () =>
      confirmMetaBatch(
        [request("vc-a")],
        async () => ({}),
        async () => ({ data: [] }),
      ),
    MetaSyncError,
  );
  await assert.rejects(
    () =>
      confirmMetaBatch(
        [request("vc-a")],
        async () => ({ handles: ["h"] }),
        async () => ({ data: [{ handle: "h", status: "scheduled" }] }),
        { intervalMs: 0, timeoutMs: -1 },
      ),
    MetaSyncError,
  );
  await assert.rejects(
    () =>
      confirmMetaBatch(
        [request("vc-a")],
        async () => ({ handles: ["h"] }),
        async () => ({ data: [{ handle: "h", status: "failed" }] }),
        { intervalMs: 0 },
      ),
    MetaSyncError,
  );
  await assert.rejects(
    () =>
      confirmMetaBatch(
        [request("vc-a")],
        async () => ({ handles: ["h"] }),
        async () => ({ data: [{ handle: "h", status: "finished", errors_total_count: 1 }] }),
        { intervalMs: 0 },
      ),
    MetaSyncError,
  );
});

test("lote aceita recusa total na validação síncrona, mas não sucesso sem handle", async () => {
  const failed = await confirmMetaBatch(
    [request("vc-a"), request("vc-b")],
    async () => ({
      validation_status: [
        { retailer_id: "vc-a", errors: [{ code: 1 }] },
        { retailer_id: "vc-b", errors: [{ code: 2 }] },
      ],
    }),
    async () => ({ data: [] }),
  );
  assert.equal(failed.size, 2);
});

test("paginação por chave não perde páginas curtas e recusa cursor inválido", async () => {
  const pages = [[{ id: "a" }, { id: "b" }], [{ id: "c" }], []] as Array<Array<{ id: string }>>;
  const cursors: Array<string | undefined> = [];
  const ids: string[] = [];
  for await (const page of metaPages<{ id: string }>(async (after) => {
    cursors.push(after);
    return { data: pages.shift() ?? [], error: null };
  })) {
    ids.push(...page.map((row) => row.id));
  }
  assert.deepEqual(ids, ["a", "b", "c"]);
  assert.deepEqual(cursors, [undefined, "b", "c"]);

  await assert.rejects(async () => {
    for await (const _page of metaPages<{ id: string }>(async () => ({
      data: null,
      error: { message: "offline" },
    }))) {
      void _page;
    }
  }, MetaSyncError);

  await assert.rejects(async () => {
    const backwards = [[{ id: "b" }], [{ id: "a" }]];
    for await (const _page of metaPages<{ id: string }>(async () => ({
      data: backwards.shift() ?? [],
      error: null,
    }))) {
      void _page;
    }
  }, MetaSyncError);
});

test("versão padrão da API de catálogo está na janela suportada", async () => {
  await withEnv({}, () => {
    assert.equal(getMetaApiVersion(), "v26.0");
    const { url } = buildMetaTokenRequest({});
    assert.equal(url, "https://graph.facebook.com/v26.0/oauth/access_token");
  });
  const api = read("supabase/functions/_shared/meta-api.ts");
  const tokens = read("supabase/functions/_shared/meta-token-request.ts");
  assert.doesNotMatch(api, /v23\.0/);
  assert.doesNotMatch(tokens, /v23\.0/);
});

test("início e callback OAuth compartilham o contrato code/state", () => {
  const start = read("supabase/functions/meta-oauth-start/index.ts");
  const callback = read("supabase/functions/meta-oauth-callback/index.ts");
  const client = read("src/lib/meta.ts");

  assert.match(start, /createMetaOAuthState\(/);
  assert.match(client, /JSON\.stringify\(\{ code, state \}\)/);
  assert.match(callback, /const state = typeof body\.state === "string"/);
  assert.match(callback, /readMetaOAuthState\(state\)/);
  assert.doesNotMatch(callback, /body\.catalog_id/);

  // Telefone só atualiza a coluna do número; nunca toca no token existente.
  assert.match(start, /update\(\{ phone_number: phoneNumber \}\)/);
  assert.match(start, /select\("id"\)[\s\S]*?maybeSingle\(\)/);
  assert.doesNotMatch(start, /\.update\(\{[^}]*facebook_access_token/);

  const rpcCall = callback.match(/rpc\("save_meta_oauth_connection", \{[\s\S]*?\}\)/)?.[0] ?? "";
  assert.ok(rpcCall);
  assert.doesNotMatch(rpcCall, /phone_number/);
  assert.match(callback, /decryptMetaToken\(storedToken\) !== longToken\.accessToken/);
  assert.match(callback, /graphAssets\(/);
  assert.match(callback, /Autorize apenas um catálogo/);
  // Reconexão não troca de catálogo silenciosamente.
  assert.match(callback, /Desconecte a loja antes de autorizar outro catálogo/);
  assert.match(callback, /if \(saved !== true\)/);
});

test("sincronização usa mapeamento durável, paginação e confirmação por item", () => {
  const sync = read("supabase/functions/meta-sync-products/index.ts");
  const migration = read("supabase/migrations/20261201010000_meta_sync_integrity.sql");

  assert.match(sync, /metaPages<ProductRow>/);
  assert.match(sync, /metaPages<MappingRow>/);
  assert.match(sync, /method: "DELETE"/);
  assert.match(sync, /product_id: string \| null/);
  assert.match(sync, /catalog_id_meta !== catalogMetaId/);
  assert.match(sync, /sync_state: "pending"/);
  assert.match(sync, /confirmMetaBatch\(/);
  assert.match(sync, /checkBatchStatus/);
  assert.match(sync, /success: failures\.size === 0/);
  assert.match(sync, /const STALE_SYNC_MS = /);
  assert.match(sync, /Number\.isFinite\(syncingSince\)/);
  assert.match(sync, /chunk\(retailerIds, UPDATE_CHUNK_SIZE\)/);
  // Conexão expirada é respondida como 401, nunca como erro do servidor.
  assert.match(sync, /json\(expired \? 401 : 500/);
  assert.ok(
    sync.indexOf("upsert(rows") < sync.indexOf("async function runBatch"),
    "mapeamento precisa existir antes do envio",
  );
  assert.ok(
    sync.indexOf("confirmMetaBatch(") < sync.indexOf('sync_status: "connected"'),
    "conexão só pode ficar conectada após a confirmação",
  );

  // Token legado migra com verificação de ida e volta, sem gravar valor vazio.
  assert.match(sync, /if \(!stored\.startsWith\("v1:"\)\)/);
  assert.match(sync, /encryptMetaToken\(rawToken\)/);
  assert.match(sync, /\.eq\("facebook_access_token", stored\)/);
  assert.match(sync, /if \(!rawToken\)/);
  assert.match(sync, /storedToken === refreshed\.access_token/);

  assert.match(migration, /add column if not exists catalog_id_meta/);
  assert.match(migration, /on delete set null/);
  assert.match(migration, /drop constraint if exists meta_product_mapping_product_id_fkey/);
  assert.match(migration, /save_meta_oauth_connection/);
  assert.match(migration, /protect_meta_active_token/);
  assert.match(migration, /drop trigger if exists protect_meta_active_token/);
  assert.match(migration, /grant execute on function public\.save_meta_oauth_connection/);
});

test("contagem de sincronização é exata e o painel avisa falha parcial", () => {
  const status = read("supabase/functions/meta-sync-status/index.ts");
  assert.match(status, /count: "exact", head: true/);
  assert.doesNotMatch(status, /select\("sync_state"\)/);

  const page = read("src/routes/painel.whatsapp.tsx");
  assert.match(page, /data\.items_failed > 0/);
  assert.match(page, /t\("whatsapp\.syncPartialToast"/);

  const i18n = read("src/i18n/namespaces/whatsapp.ts");
  const occurrences = i18n.match(/^\s{4}syncPartialToast:/gm) ?? [];
  assert.equal(occurrences.length, 3, "aviso parcial deve existir nas 3 línguas");
});

test("tipos do mapeamento refletem exclusão preservada", () => {
  const types = read("src/integrations/supabase/types.ts");
  const mapping = types.match(/meta_product_mapping: \{[\s\S]*?\n {6}\}/)?.[0] ?? "";
  assert.ok(mapping);
  assert.match(mapping, /catalog_id_meta: string \| null/);
  assert.match(mapping, /product_id: string \| null/);
});

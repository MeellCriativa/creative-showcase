import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("health check verifica banco, R2 e secrets sem expor valores", () => {
  const health = read("supabase/functions/health/index.ts");
  assert.match(health, /catalogs_public\?select=id&limit=1/);
  assert.match(health, /SUPABASE_ANON_KEY/);
  assert.match(health, /headR2Object\("public", PROBE_KEY, r2Config\(\)\)/);
  assert.match(health, /R2_SECRET_ACCESS_KEY/);
  assert.match(health, /ok \? 200 : 503/);
  assert.doesNotMatch(health, /Deno\.env\.get\([^)]+\)\s*\)?\s*.return|console\.log\(.*Deno\.env/);
  assert.doesNotMatch(health, /accessKeyId.*JSON|secretAccessKey.*JSON/);
});

test("verificação de produção trava bundle, Worker, R2, funções e backups", () => {
  const verify = read("scripts/verify-production.ps1");
  assert.match(verify, /VITE_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(verify, /bundle contém exatamente a chave anon do \.env/);
  assert.match(verify, /bundle não chama Supabase Storage/);
  assert.match(verify, /vitrinecriativa\.link\/c\/meell-criativa/);
  assert.match(verify, /functions\/v1\/health\?action=health/);
  assert.match(verify, /functions\/v1\/r2-usage\?action=usage/);
  assert.match(verify, /webhooks-mercadopago/);
  assert.match(verify, /supabase backups list/);
  assert.match(verify, /exit 1/);

  const deploy = read("scripts/deploy-production-workers.ps1");
  assert.match(deploy, /verify-production\.ps1/);
  assert.match(deploy, /Verificação de produção falhou após o deploy/);
  assert.match(deploy, /Get-ActiveWorkerVersion/);
  assert.match(deploy, /wrangler rollback/);
  assert.match(deploy, /Rollback concluído e produção restabelecida/);
});

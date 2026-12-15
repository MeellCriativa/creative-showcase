import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { canonicalPublicRedirect } from "../src/lib/canonical-domain.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");
const oldHost = "https://vitrine.meellcriativa.workers.dev";
const newHost = "https://vitrinecriativa.link";

test("redireciona vitrines e links curtos antigos preservando rota e query", () => {
  assert.equal(
    canonicalPublicRedirect(`${oldHost}/c/meell-criativa?produto=abc`, "GET"),
    `${newHost}/c/meell-criativa?produto=abc`,
  );
  assert.equal(
    canonicalPublicRedirect(`${oldHost}/s/loja-ana?utm_source=whatsapp`, "GET"),
    `${newHost}/s/loja-ana?utm_source=whatsapp`,
  );
  assert.equal(canonicalPublicRedirect(`${oldHost}/`, "GET"), `${newHost}/`);
});

test("preserva host novo, painel, autenticação e requisições não-GET", () => {
  assert.equal(canonicalPublicRedirect(`${newHost}/c/meell-criativa`, "GET"), null);
  assert.equal(canonicalPublicRedirect(`${oldHost}/painel/pedidos`, "GET"), null);
  assert.equal(canonicalPublicRedirect(`${oldHost}/auth`, "GET"), null);
  assert.equal(canonicalPublicRedirect(`${oldHost}/redefinir-senha`, "GET"), null);
  assert.equal(canonicalPublicRedirect(`${oldHost}/c/meell-criativa`, "POST"), null);
});

test("redireciona páginas legais públicas antigas", () => {
  assert.equal(
    canonicalPublicRedirect(`${oldHost}/privacidade`, "GET"),
    `${newHost}/privacidade`,
  );
  assert.equal(
    canonicalPublicRedirect(`${oldHost}/termos`, "HEAD"),
    `${newHost}/termos`,
  );
});

test("links do painel, checkout, QR e deploy usam o domínio canônico em ambas as contas", () => {
  const site = read("src/lib/site.ts");
  const panel = read("src/routes/painel.index.tsx");
  const products = read("src/routes/painel.produtos.tsx");
  const deploy = read("scripts/deploy-production-workers.ps1");

  assert.match(site, /SITE_URL = "https:\/\/vitrinecriativa\.link"/);
  assert.match(panel, /const link = `\$\{SITE_URL\}\/c\/\$\{currentSlug\}`/);
  assert.match(panel, /const savedLink = `\$\{SITE_URL\}\/c\/\$\{catalog\.slug\}`/);
  assert.match(products, /buildProductCheckoutUrl\(\s*SITE_URL/);
  assert.match(deploy, /--profile default/);
  assert.match(deploy, /--profile vitrine-domain/);
  assert.match(deploy, /0fcc74597b192582e5a935ac7af4df0f/);
});

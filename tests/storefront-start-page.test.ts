import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("Personalizar salva a preferência welcome/products e a vitrine pública respeita o padrão", () => {
  const customize = read("src/routes/painel.personalizar.tsx");
  const storefront = read("src/routes/c.$slug.tsx");

  assert.match(customize, /storefront_start_page:\s*storefrontStartPage/);
  assert.match(customize, /catalog\.storefront_start_page\s*===\s*"products"/);
  assert.match(customize, /storefrontStartPage/);
  assert.match(storefront, /entryOverride\s*\?\?\s*\(loadedCatalog\.storefront_start_page\s*===\s*"products"\)/);
  assert.match(storefront, /get\("payment"\)\s*===\s*"return"\s*\?\s*true\s*:\s*null/);
  assert.match(storefront, /\.from\("catalogs_public"\)\s*\.select\("\*"\)/);
});

test("migration acrescenta a preferência ao fim da view pública preservando suas colunas atuais", () => {
  const migration = read("supabase/migrations/20261223100000_storefront_start_page.sql");

  assert.match(migration, /ADD COLUMN IF NOT EXISTS storefront_start_page/);
  assert.match(migration, /CHECK \(storefront_start_page IN \('welcome', 'products'\)\)/);
  assert.match(migration, /string_agg\(format\('%I', column_name\).*catalogs_public/s);
  assert.match(migration, /CREATE OR REPLACE VIEW public\.catalogs_public AS SELECT %s, storefront_start_page FROM public\.catalogs/);
  assert.match(migration, /GRANT SELECT ON public\.catalogs_public TO anon, authenticated/);
});

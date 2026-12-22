import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  BUILT_IN_CATEGORY_FILTERS,
  getCatalogInitialFilter,
  normalizeCategoryFilterOrder,
} from "../src/lib/categoryFilterOrder.ts";

const migration = readFileSync(
  new URL("../supabase/migrations/20261222130000_catalog_category_filter_order.sql", import.meta.url),
  "utf8",
);
const categoriesPage = readFileSync(
  new URL("../src/routes/painel.categorias.tsx", import.meta.url),
  "utf8",
);
const catalogPage = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

test("ordem padrão inclui todos os filtros fixos antes das categorias da loja", () => {
  assert.deepEqual(
    normalizeCategoryFilterOrder(null, ["meell-programas", "papelaria"]),
    ["all", "new", "bestsellers", "sales", "meell-programas", "papelaria"],
  );
  assert.deepEqual(BUILT_IN_CATEGORY_FILTERS.map((filter) => filter.id), [
    "all",
    "new",
    "bestsellers",
    "sales",
  ]);
});

test("ordem salva pode intercalar filtros fixos e categorias e ignora entradas inválidas", () => {
  assert.deepEqual(
    normalizeCategoryFilterOrder(
      ["meell-programas", "bestsellers", "all", "deleted-category", "all"],
      ["meell-programas", "papelaria"],
    ),
    ["meell-programas", "bestsellers", "all", "new", "sales", "papelaria"],
  );
});

test("vitrine inicia no primeiro filtro da ordem salva, mantendo 'Todos' como padrão legado", () => {
  assert.equal(getCatalogInitialFilter(["papelaria", "all", "new"], ["papelaria"]), "papelaria");
  assert.equal(getCatalogInitialFilter(["new", "all"], ["papelaria"]), "new");
  assert.equal(getCatalogInitialFilter(null, ["papelaria"]), "all");
});

test("migration publica a preferência de ordem sem remover colunas públicas existentes", () => {
  assert.match(migration, /ADD COLUMN IF NOT EXISTS category_filter_order jsonb/);
  assert.match(migration, /category_filter_order_is_array/);
  assert.match(migration, /CREATE OR REPLACE VIEW public\.catalogs_public AS/);
  assert.match(migration, /whatsapp_button_position_y,\s*category_filter_order\s+FROM public\.catalogs/i);
  assert.match(migration, /GRANT SELECT ON public\.catalogs_public TO anon, authenticated/);
  assert.match(migration, /NOTIFY pgrst, 'reload schema'/);
});

test("painel reordena filtros fixos e categorias numa lista persistida por loja", () => {
  assert.match(categoriesPage, /BUILT_IN_CATEGORY_FILTERS/);
  assert.match(categoriesPage, /normalizeCategoryFilterOrder/);
  assert.match(categoriesPage, /update\(\{ category_filter_order: next \}\)/);
  assert.match(categoriesPage, /categories\.builtInFilter/);
});

test("vitrine desenha a navegação pela ordem salva no catálogo", () => {
  assert.match(catalogPage, /normalizeCategoryFilterOrder\(/);
  assert.match(catalogPage, /categoryFilterOrder\.map\(\(id\)/);
});

test("barra horizontal das categorias fica visível em telas desktop", () => {
  assert.match(catalogPage, /category-filter-scrollbar mt-5 flex gap-2 overflow-x-auto/);
  assert.match(styles, /@media \(min-width: 768px\)\s*\{[\s\S]*?\.category-filter-scrollbar\s*\{[\s\S]*?scrollbar-width: thin/);
  assert.match(styles, /\.category-filter-scrollbar::-webkit-scrollbar\s*\{[\s\S]*?display: block;[\s\S]*?height: 6px/);
});

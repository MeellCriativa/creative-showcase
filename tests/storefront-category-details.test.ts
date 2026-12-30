import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("catalog uses the combined saved order for the selected filter and scrollable chips", () => {
  const catalog = read("src/routes/c.$slug.tsx");
  const hook = read("src/hooks/useCatalog.ts");
  const styles = read("src/styles.css");

  assert.match(catalog, /normalizeCategoryFilterOrder\(/);
  assert.match(catalog, /const activeFilter = filter \?\? storefrontFilterOrder\[0\] \?\? "all"/);
  assert.match(catalog, /storefrontFilterOrder\.map\(\(id\)/);
  assert.match(
    catalog,
    /className="category-filter-scroll mt-5 flex gap-2 overflow-x-auto px-5 pb-2"/,
  );
  assert.match(hook, /\.order\("position"\)/);
  assert.match(styles, /\.category-filter-scroll::-webkit-scrollbar-thumb/);
  assert.match(styles, /scrollbar-width: thin/);
});

test("public product cards follow the larger product-manager layout", () => {
  const catalog = read("src/routes/c.$slug.tsx");
  const productManager = read("src/routes/painel.produtos.tsx");

  assert.match(catalog, /grid grid-cols-1 gap-3 px-5 min-\[440px\]:grid-cols-2/);
  assert.match(catalog, /aspect-\[4\/3\].*bg-muted\/50/);
  assert.match(catalog, /className="size-full object-contain"/);
  assert.match(catalog, /text-lg font-extrabold tracking-tight/);
  assert.match(
    catalog,
    /min-w-0 whitespace-normal break-words text-sm font-bold text-foreground">\s*\{product\.name\}/,
  );
  assert.doesNotMatch(catalog, /line-clamp-2 text-sm font-bold text-foreground/);
  assert.match(
    catalog,
    /whitespace-pre-line break-words text-xs leading-relaxed text-muted-foreground/,
  );
  assert.doesNotMatch(
    catalog,
    /line-clamp-2 min-h-8 text-xs leading-relaxed text-muted-foreground/,
  );
  assert.match(productManager, /aspect-\[4\/3\]/);
});

test("catalog view includes direct social buttons, how-to and store details", () => {
  const catalog = read("src/routes/c.$slug.tsx");
  const messages = read("src/i18n/namespaces/catalog.ts");

  assert.match(catalog, /t\("catalog\.welcome\.followInstagram"\)/);
  assert.match(catalog, /t\("catalog\.whatsapp\.contactStore"\)/);
  assert.match(catalog, /<StorefrontDetails/);
  assert.match(catalog, /catalog\.owner_bio/);
  assert.match(catalog, /catalog\.owner_hours/);
  assert.match(messages, /followInstagram:\s*"Siga no Instagram"/);
  assert.match(messages, /contactStore:\s*"Falar no WhatsApp"/);
  assert.match(messages, /howItWorks:\s*"Como funciona"/);
  assert.match(messages, /step1Title:\s*"Escolha seu pedido"/);
  assert.match(messages, /step2Title:\s*"Envie pelo WhatsApp"/);
  assert.match(messages, /about:\s*"Sobre a loja"/);
});

test("welcome and catalog content clear the fixed footer including the phone safe area", () => {
  const catalog = read("src/routes/c.$slug.tsx");

  assert.equal(
    (catalog.match(/pb-\[calc\(8rem\+env\(safe-area-inset-bottom\)\)\]/g) ?? []).length,
    2,
  );
  assert.equal((catalog.match(/pb-\[env\(safe-area-inset-bottom\)\]/g) ?? []).length, 2);
});

test("category editor explains that arrow order controls the default highlighted category", () => {
  const page = read("src/routes/painel.categorias.tsx");
  const messages = read("src/i18n/namespaces/categories.ts");

  assert.match(page, /t\("categories\.orderHint"\)/);
  assert.match(page, /move\(orderedIds, index, -1\)/);
  assert.match(page, /move\(orderedIds, index, 1\)/);
  assert.match(page, /category_filter_order: reordered/);
  assert.match(page, /FILTER_LABELS/);
  assert.match(messages, /orderHint:[\s\S]*Todos, Novidades, Mais vendidos e Promoções/);
});

test("store categories and built-in filters share numbered move controls", () => {
  const page = read("src/routes/painel.categorias.tsx");
  const catalogHook = read("src/hooks/useCatalog.ts");
  const publicCatalog = read("src/routes/c.$slug.tsx");

  assert.match(page, /orderedItems\.map\(\(\{ id, category: cat, filter \}, index\)/);
  assert.match(page, /categories\.positionLabel.*position: index \+ 1/s);
  assert.match(page, /reorderedCategories\.map\(\(categoryId, position\)/);
  assert.match(page, /\.eq\("catalog_id", catalog\.id\)/);
  assert.match(page, /move\(orderedIds, index, -1\)/);
  assert.match(page, /move\(orderedIds, index, 1\)/);
  assert.match(page, /disabled=\{moving \|\| isLoading \|\| index === orderedIds\.length - 1\}/);
  assert.match(
    catalogHook,
    /\.from\("categories"\)[\s\S]*?\.order\("position"\)[\s\S]*?\.order\("created_at"\)/,
  );
  assert.match(
    publicCatalog,
    /\.from\("categories"\)[\s\S]*?\.order\("position"\)[\s\S]*?\.order\("created_at"\)/,
  );
});

test("category editor can rename categories and assign uncategorized products", () => {
  const page = read("src/routes/painel.categorias.tsx");
  const messages = read("src/i18n/namespaces/categories.ts");

  assert.match(page, /saveCategoryName/);
  assert.match(page, /\.from\("categories"\)\s*\.update\(\{ name: editingName\.trim\(\) \}\)/);
  assert.match(page, /useProducts\(catalog\?\.id\)/);
  assert.match(page, /uncategorizedTitle/);
  assert.match(page, /\.update\(\{ category_id: categoryId \|\| null \}\)/);
  assert.match(messages, /uncategorizedHint:/);
  assert.match(messages, /rename:/);
});

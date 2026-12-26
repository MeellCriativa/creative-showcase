import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const panel = readFileSync(new URL("../src/routes/painel.produtos.tsx", import.meta.url), "utf8");
const translations = readFileSync(
  new URL("../src/i18n/namespaces/products.ts", import.meta.url),
  "utf8",
);

test("product manager provides searchable, filterable and sortable product cards", () => {
  assert.match(panel, /searchQuery/);
  assert.match(panel, /categoryFilter/);
  assert.match(panel, /availabilityFilter/);
  assert.match(panel, /sortOrder/);
  assert.match(panel, /grid-cols-1 gap-3 min-\[440px\]:grid-cols-2/);
  assert.match(panel, /productStartingPrice/);
  assert.match(panel, /optimizedImageUrl\(coverImage/);
  assert.match(panel, /className="size-full object-contain"/);
  assert.match(panel, /DropdownMenuContent/);
  assert.match(panel, /products\.actions\.moveUp/);
  assert.match(panel, /products\.actions\.delete/);
});

test("product overview exposes sales links and existing product details", () => {
  assert.match(panel, /function ProductOverviewSheet/);
  assert.match(panel, /products\.overview\.mainLink/);
  assert.match(panel, /products\.overview\.copyLink/);
  assert.match(panel, /products\.overview\.options/);
  assert.match(panel, /onCopyLink\(product, option\.id\)/);
  assert.match(panel, /products\.overview\.delivery/);
  assert.match(panel, /products\.overview\.media/);
  assert.match(panel, /products\.overview\.editProduct/);
  assert.match(panel, /products\.overview\.customizeCheckout/);
  assert.match(translations, /filters:\s*\{/);
  assert.match(translations, /overview:\s*\{/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("banner uploader offers separate camera and gallery inputs", () => {
  const uploader = read("src/components/ImageUploader.tsx");
  const customize = read("src/routes/painel.personalizar.tsx");

  assert.match(uploader, /cameraAndGallery\?: boolean/);
  assert.match(uploader, /capture="environment"/);
  assert.match(uploader, /accept="image\/\*"/);
  assert.match(uploader, /forms\.uploader\.takePhoto/);
  assert.match(uploader, /forms\.uploader\.chooseFromGallery/);
  assert.match(customize, /cameraAndGallery/);
});

test("public highlights are titled, visually framed and autoplay when enabled", () => {
  const catalog = read("src/routes/c.$slug.tsx");
  const messages = read("src/i18n/namespaces/catalog.ts");
  const customizeMessages = read("src/i18n/namespaces/customize.ts");

  assert.match(catalog, /catalog\.banner\.highlights/);
  assert.match(catalog, /bg-gradient-to-br from-\[var\(--shop-primary\)\]\/55/);
  assert.match(catalog, /if \(!autoplay \|\| paused \|\| banners\.length <= 1\) return/);
  assert.match(catalog, /setInterval\(\(\) => \{/);
  assert.match(catalog, /<WelcomePage\s+catalog=\{loadedCatalog\}\s+banners=/);
  assert.match(catalog, /banners\.length > 0 && \(\s*<BannerCarousel/s);
  assert.match(messages, /highlights: "Destaques"/);
  assert.match(customizeMessages, /Adicione fotos da câmera ou da galeria/);
});

test("coupon shortcut in the panel opens product coupon management", () => {
  const dashboard = read("src/routes/painel.index.tsx");
  const route = read("src/routes/painel.cupons.tsx");
  const products = read("src/routes/painel.produtos.tsx");

  assert.match(dashboard, /to="\/painel\/cupons"/);
  assert.match(dashboard, /panel\.coupons\.shortcut/);
  assert.match(route, /redirect\(\{ to: "\/painel\/produtos" \}\)/);
  assert.match(products, /coupon_active/);
});

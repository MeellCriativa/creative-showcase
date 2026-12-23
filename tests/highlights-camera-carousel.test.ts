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

test("public highlights use Instagram-style circles and open autoplaying stories", () => {
  const catalog = read("src/routes/c.$slug.tsx");
  const messages = read("src/i18n/namespaces/catalog.ts");
  const customizeMessages = read("src/i18n/namespaces/customize.ts");

  assert.match(catalog, /catalog\.banner\.highlights/);
  assert.match(catalog, /function InstagramHighlights/);
  assert.match(catalog, /rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-violet-600/);
  assert.match(catalog, /role="dialog"/);
  assert.match(catalog, /if \(activeIdx === null \|\| !autoplay\) return/);
  assert.match(catalog, /setInterval\(\(\) => \{/);
  assert.match(catalog, /activeBanner\.href/);
  assert.match(catalog, /banners\.map\(\(banner, index\)/);
  assert.doesNotMatch(catalog, /className="h-48 w-full rounded-/);
  assert.match(catalog, /<WelcomePage\s+catalog=\{loadedCatalog\}\s+banners=/);
  assert.match(catalog, /banners\.length > 0 && \(\s*<InstagramHighlights/s);
  assert.match(messages, /highlights: "Destaques"/);
  assert.match(messages, /openStory: "Abrir destaque \{\{index\}\}"/);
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

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { publicImageUrl } from "../src/lib/imageUrls.ts";
import { socialPreviewUrl } from "../src/lib/socialPreview.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("URL assinada legada vira URL pública estável no R2, sem token de download", () => {
  assert.equal(
    publicImageUrl(
      "https://wdcufpvlbisnqtvmbyso.supabase.co/storage/v1/object/sign/catalog-images/loja/miniatura.jpg?token=eyJhbGciOiJIUzI1NiJ9.long-token",
    ),
    "https://pub-45940adc6219422191ad94af234c59de.r2.dev/loja/miniatura.jpg",
  );
  assert.equal(
    publicImageUrl("https://pub-45940adc6219422191ad94af234c59de.r2.dev/loja/miniatura.jpg"),
    "https://pub-45940adc6219422191ad94af234c59de.r2.dev/loja/miniatura.jpg",
  );
});

test("URLs já públicas do R2, otimizadas ou externas não são alteradas", () => {
  const publicUrl = "https://pub-45940adc6219422191ad94af234c59de.r2.dev/loja/foto.png";
  const renderUrl =
    "https://vitrinecriativa.link/cdn-cgi/image/width=400,fit=contain,format=webp,quality=82/https://pub-45940adc6219422191ad94af234c59de.r2.dev/loja/foto.png";
  const external = "https://example.com/imagem.png";
  assert.equal(publicImageUrl(publicUrl), publicUrl);
  assert.equal(publicImageUrl(renderUrl), renderUrl);
  assert.equal(publicImageUrl(external), external);
  assert.equal(publicImageUrl(null), null);
});

test("a identidade da prévia social muda quando a miniatura muda", () => {
  const page = "https://vitrinecriativa.link/c/minha-loja";
  const oldImage = "https://cdn.example/old.jpg";
  const newImage = "https://cdn.example/new.jpg";
  assert.notEqual(socialPreviewUrl(page, oldImage), socialPreviewUrl(page, newImage));
  assert.match(
    socialPreviewUrl(page, newImage),
    /^https:\/\/vitrinecriativa\.link\/c\/minha-loja\?vc_preview=/,
  );
});

test("vitrine pública usa a imagem de compartilhamento antes de capa e logo", () => {
  const source = read("src/routes/c.$slug.tsx");
  const root = read("src/routes/__root.tsx");
  assert.match(source, /store_name, store_description, logo_url, cover_url/);
  assert.match(source, /error\.message\.includes\("share_image_url"\)/);
  assert.match(source, /const shareImage = publicImageUrl\(catalog\?\.share_image_url\)/);
  assert.match(source, /shareImage \|\|[\s\S]*?publicImageUrl\(catalog\?\.cover_url\)/);
  assert.match(
    source,
    /content: socialPreviewUrl\(`\$\{SITE_URL\}\/c\/\$\{params\.slug\}`, ogImage\)/,
  );
  assert.match(source, /property: "og:image:type", content: "image\/jpeg"/);
  assert.doesNotMatch(source, /og:image:(?:width|height)/);
  assert.doesNotMatch(root, /og:image:(?:width|height)/);
  assert.match(source, /name: "twitter:image", content: ogImage/);
  assert.match(source, /setMeta\("og:url", socialPreviewUrl\(storeUrl, ogImage\)\)/);
  assert.match(source, /setMeta\("twitter:image", ogImage, "name"\)/);
});

test("painel permite escolher e salvar a miniatura do link", () => {
  const source = read("src/routes/painel.personalizar.tsx");
  assert.match(source, /const \[shareImage, setShareImage\] = useState<string\[\]>\(\[\]\)/);
  assert.match(
    source,
    /setShareImage\(catalog\.share_image_url \? \[catalog\.share_image_url\] : \[\]\)/,
  );
  assert.match(source, /share_image_url: shareImage\[0\] \|\| null/);
  assert.match(source, /label=\{t\("customize\.fields\.shareImage"\)\}/);
  assert.match(source, /value=\{shareImage\}/);
});

test("textos da miniatura existem nos três idiomas", () => {
  const customize = read("src/i18n/namespaces/customize.ts");
  assert.equal((customize.match(/shareImage: "/g) ?? []).length, 6);
  assert.equal((customize.match(/Miniatura/g) ?? []).length >= 3, true);
});

test("migração expõe a coluna na tabela e na view pública", () => {
  const sql = read("supabase/migrations/20261129210000_store_share_image.sql");
  assert.match(sql, /alter table public\.catalogs\s+add column if not exists share_image_url text/);
  assert.match(sql, /create or replace view public\.catalogs_public as/);
  assert.match(sql, /currency,\s+share_image_url\s+from public\.catalogs/);
});

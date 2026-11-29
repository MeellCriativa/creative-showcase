import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { imageFileNameFromUrl } from "../src/lib/imageDownload.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("nome do arquivo baixado vem da URL original, sem parâmetros de render", () => {
  assert.equal(
    imageFileNameFromUrl(
      "https://wdcufpvlbisnqtvmbyso.supabase.co/storage/v1/object/public/catalog-images/abc-123.png?width=400&format=webp",
    ),
    "abc-123.png",
  );
  assert.equal(
    imageFileNameFromUrl(
      "https://wdcufpvlbisnqtvmbyso.supabase.co/storage/v1/object/public/catalog-images/minha%20foto.JPG",
    ),
    "minha_foto.JPG",
  );
});

test("URL sem extensão ou inválida ainda gera um nome utilizável", () => {
  assert.equal(
    imageFileNameFromUrl("https://x.supabase.co/storage/v1/object/public/b/uuid"),
    "uuid.jpg",
  );
  assert.equal(imageFileNameFromUrl("nao-e-uma-url", "perfil"), "perfil.jpg");
});

test("o download usa a URL original e cria o arquivo no navegador", () => {
  const source = read("src/lib/imageDownload.ts");
  assert.match(source, /await fetch\(url, \{ mode: "cors", credentials: "omit" \}\)/);
  assert.match(source, /await response\.blob\(\)/);
  assert.match(source, /URL\.createObjectURL\(blob\)/);
  assert.match(source, /anchor\.download = imageFileNameFromUrl/);
  assert.match(source, /URL\.revokeObjectURL\(objectUrl\)/);
});

test("personalizar oferece download de logo, capa, foto do perfil e banners", () => {
  const uploader = read("src/components/ImageUploader.tsx");
  assert.match(uploader, /downloadable\?: boolean/);
  assert.match(uploader, /await downloadImage\(url\)/);
  assert.match(uploader, /t\("common\.download"\)/);
  assert.match(uploader, /t\("forms\.uploader\.downloadFailed"\)/);

  const customize = read("src/routes/painel.personalizar.tsx");
  assert.match(customize, /^\s+Download,$/m);
  assert.match(customize, /import \{ downloadImage \}/);
  const downloadable = customize.match(/downloadable/g) ?? [];
  assert.ok(downloadable.length >= 4, `esperados 4 uploaders, encontrados ${downloadable.length}`);
  assert.match(customize, /onClick=\{\(\) => void handleDownload\(b\.image_url\)\}/);
});

test("textos de download do uploader existem nos três idiomas", () => {
  const forms = read("src/i18n/namespaces/forms.ts");
  assert.equal((forms.match(/downloadFailed: "/g) ?? []).length, 3);
  const common = read("src/i18n/namespaces/common.ts");
  assert.equal((common.match(/download: "/g) ?? []).length, 3);
});

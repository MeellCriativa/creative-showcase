import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { selectProductCover } from "../src/lib/productImages.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("selecting a product cover moves the existing image first and preserves the rest", () => {
  const images = ["front.jpg", "side.jpg", "detail.jpg"];

  assert.deepEqual(selectProductCover(images, "detail.jpg"), [
    "detail.jpg",
    "front.jpg",
    "side.jpg",
  ]);
  assert.deepEqual(selectProductCover(images, "front.jpg"), images);
  assert.deepEqual(selectProductCover(images, "missing.jpg"), images);
  assert.deepEqual(images, ["front.jpg", "side.jpg", "detail.jpg"]);
});

test("product photo uploader offers a cover choice only when multiple images are present", () => {
  const uploader = read("src/components/ImageUploader.tsx");
  const editor = read("src/routes/painel.produtos.tsx");
  const forms = read("src/i18n/namespaces/forms.ts");

  assert.match(uploader, /coverUrl\?: string/);
  assert.match(uploader, /onSetCover\?: \(url: string\) => void/);
  assert.match(uploader, /onSetCover &&[\s\S]*value\.length > 1/);
  assert.match(editor, /coverUrl=\{draft\.images\[0\]\}/);
  assert.match(editor, /selectProductCover\(draft\.images, url\)/);
  assert.match(forms, /setAsCover:/);
});

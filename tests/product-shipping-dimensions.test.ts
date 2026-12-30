import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { serializeProductShippingDimensions } from "../src/lib/productShippingDimensions.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("product shipping measurements are serialized consistently, including decimal commas", () => {
  assert.deepEqual(
    serializeProductShippingDimensions({
      weight_grams: "250,5",
      length_cm: "20",
      width_cm: "12.5",
      height_cm: "8",
    }),
    {
      weight_grams: 250.5,
      length_cm: 20,
      width_cm: 12.5,
      height_cm: 8,
    },
  );
});

test("editing product details keeps entered measurements in the saved product payload", () => {
  const editor = read("src/routes/painel.produtos.tsx");

  assert.match(editor, /weight_grams: product\.weight_grams != null \? String\(product\.weight_grams\) : ""/);
  assert.match(editor, /length_cm: product\.length_cm != null \? String\(product\.length_cm\) : ""/);
  assert.match(editor, /width_cm: product\.width_cm != null \? String\(product\.width_cm\) : ""/);
  assert.match(editor, /height_cm: product\.height_cm != null \? String\(product\.height_cm\) : ""/);
  assert.match(editor, /\.\.\.serializeProductShippingDimensions\(draft\)/);
  assert.doesNotMatch(editor, /isPhysical && draft\.(?:weight_grams|length_cm|width_cm|height_cm)/);
});

test("empty shipping measurements remain null for products without physical shipping", () => {
  assert.deepEqual(
    serializeProductShippingDimensions({
      weight_grams: "",
      length_cm: "",
      width_cm: "",
      height_cm: "",
    }),
    {
      weight_grams: null,
      length_cm: null,
      width_cm: null,
      height_cm: null,
    },
  );
});

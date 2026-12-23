import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const checkout = readFileSync(`${root}src/routes/c.$slug.tsx`, "utf8");

test("Pix manual is preselected when available, before Mercado Pago", () => {
  assert.match(
    checkout,
    /const defaultOnlineProvider:[\s\S]{0,180}pixConfig\?\.available\s*\?\s*"pix_manual"\s*:\s*\(paymentMethods\[0\]\?\.provider\s*\?\?\s*"pix_manual"\)/,
  );
});

test("checkout still falls back to the first online provider when Pix is unavailable", () => {
  assert.match(checkout, /paymentMethods\[0\]\?\.provider\s*\?\?\s*"pix_manual"/);
});

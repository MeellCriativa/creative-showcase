import assert from "node:assert/strict";
import test from "node:test";

import {
  moveCategoryFilterOrder,
  normalizeCategoryFilterOrder,
  STOREFRONT_FILTER_IDS,
} from "../src/lib/categoryFilterOrder.ts";

test("default category/filter order includes every custom and built-in option once", () => {
  assert.deepEqual(normalizeCategoryFilterOrder(null, ["cat-a", "cat-b"]), [
    "cat-a",
    "cat-b",
    ...STOREFRONT_FILTER_IDS,
  ]);
});

test("saved order mixes categories and built-in filters and appends newly created categories", () => {
  assert.deepEqual(
    normalizeCategoryFilterOrder(["sales", "cat-b", "all", "stale", "sales"], ["cat-a", "cat-b"]),
    ["sales", "cat-b", "all", "cat-a", "new", "bestsellers"],
  );
});

test("move swaps adjacent filters/categories without mutating the saved order", () => {
  const order = ["cat-a", "all", "new", "cat-b"];
  assert.deepEqual(moveCategoryFilterOrder(order, 1, -1), ["all", "cat-a", "new", "cat-b"]);
  assert.deepEqual(moveCategoryFilterOrder(order, 2, 1), ["cat-a", "all", "cat-b", "new"]);
  assert.deepEqual(moveCategoryFilterOrder(order, 0, -1), order);
  assert.deepEqual(order, ["cat-a", "all", "new", "cat-b"]);
});

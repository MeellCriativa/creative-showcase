import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("../src/routes/painel.index.tsx", import.meta.url), "utf8");

test("Max Games shows a gamepad next to its plan without changing other plan badges", () => {
  assert.match(dashboard, /const hasGamesPlanIcon = catalog\.slug === "max-games"/);
  assert.match(dashboard, /hasGamesPlanIcon \? \([\s\S]*?<Gamepad2/);
  assert.match(dashboard, /isVip && <span className="text-xl">👑<\/span>/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const edge = readFileSync(`${root}supabase/functions/catalog-analytics/index.ts`, "utf8");
const helper = readFileSync(`${root}src/lib/catalogAnalytics.ts`, "utf8");
const dashboard = readFileSync(`${root}src/routes/painel.index.tsx`, "utf8");
const statsPage = readFileSync(`${root}src/routes/painel.estatisticas.tsx`, "utf8");

test("store daily views are restricted to the authenticated catalog owner", () => {
  assert.match(edge, /const user = await verifyUser\(req\)/);
  assert.match(edge, /\.eq\("id", catalogId\)\s*\.eq\("user_id", user\.id\)/);
  assert.match(
    edge,
    /return json\(\{ daily: await countDailyVisits\(mode, days, ownedCatalog\.id, \[\]\) \}\)/,
  );
});

test("platform daily views require the Meell platform owner and exclude their own catalogs", () => {
  assert.match(edge, /\.eq\("slug", "meell-criativa"\)/);
  assert.match(edge, /\.eq\("user_id", user\.id\)/);
  assert.match(edge, /const excludedCatalogIds = \(ownerCatalogs \?\? \[\]\)\.map/);
  assert.match(edge, /query\.not\("catalog_id", "in"/);
  assert.match(
    edge,
    /return json\(\{ daily: await countDailyVisits\(mode, days, null, excludedCatalogIds\) \}\)/,
  );
});

test("analytics endpoint returns daily aggregates only and limits requested range", () => {
  assert.match(edge, /Math\.min\(30, Math\.max\(1, requestedDays\)\)/);
  assert.match(edge, /\.select\("id", \{ count: "exact", head: true \}\)/);
  assert.match(
    edge,
    /return \{ date: start\.toISOString\(\)\.slice\(0, 10\), count: count \?\? 0 \}/,
  );
  assert.doesNotMatch(edge, /customer_name|customer_email|affiliate_ref/);
  assert.match(helper, /invoke\("catalog-analytics"/);
  assert.match(helper, /mode: "platform-daily"/);
  assert.match(dashboard, /getCatalogDailyVisits\(catalog!\.id, 7\)/);
  assert.match(dashboard, /<DailyVisitsTooltip/);
  assert.match(statsPage, /catalog\?\.slug === "meell-criativa"/);
  assert.match(statsPage, /getPlatformCustomerDailyVisits\(30\)/);
  assert.match(statsPage, /dailyPoints=\{last14Days\}/);
});

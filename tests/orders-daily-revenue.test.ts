import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("card Hoje mostra a soma das vendas abaixo da contagem", () => {
  const route = read("src/routes/painel.pedidos.tsx");
  assert.match(
    route,
    /label=\{t\("orders\.stats\.today"\)\} value=\{String\(todayCount\)\} caption=\{todaySales\}/,
  );
  assert.match(route, /function StatCard\(\{ label, value, caption \}/);
  assert.match(route, /\{caption && <p[^>]*>\{caption\}<\/p>\}/);
});

test("soma diária ignora cancelados e respeita a moeda de cada pedido", () => {
  const route = read("src/routes/painel.pedidos.tsx");
  assert.match(route, /if \(!isToday\(order\.created_at\) \|\| order\.status === "cancelado"\) continue/);
  assert.match(route, /todayRevenueByCurrency\.set\(code, \(todayRevenueByCurrency\.get\(code\) \?\? 0\) \+ \(order\.total \?\? 0\)\)/);
  assert.match(route, /\.map\(\(\[code, value\]\) => formatMoney\(value, code\)\)/);
  assert.match(route, /\.join\(" · "\) \|\| formatMoney\(0, storeCurrency\)/);
});

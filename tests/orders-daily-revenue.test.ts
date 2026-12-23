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
    /label=\{t\("orders\.stats\.today"\)\}[\s\S]*?value=\{String\(todayCount\)\}[\s\S]*?caption=\{todaySales\}/,
  );
  assert.match(route, /function StatCard\(\{[\s\S]*label,[\s\S]*value,[\s\S]*caption,[\s\S]*icon,/);
  assert.match(route, /\{caption && \(/);
  assert.match(
    route,
    /<p className="mt-1 truncate text-xs font-semibold text-muted-foreground">\{caption\}<\/p>/,
  );
});

test("cards de resumo usam grade legível e tons visuais por status", () => {
  const route = read("src/routes/painel.pedidos.tsx");
  assert.match(route, /grid grid-cols-2 gap-3/);
  assert.match(route, /icon=\{CalendarDays\}[\s\S]*tone="brand"/);
  assert.match(route, /icon=\{Clock3\}[\s\S]*tone="pending"/);
  assert.match(route, /icon=\{CheckCircle2\}[\s\S]*tone="finished"/);
  assert.match(route, /icon=\{Wallet\}[\s\S]*tone="revenue"/);
  assert.match(route, /bg-gradient-to-br from-primary\/10 via-accent\/60 to-card/);
});

test("soma diária ignora cancelados e respeita a moeda de cada pedido", () => {
  const route = read("src/routes/painel.pedidos.tsx");
  assert.match(
    route,
    /if \(!isToday\(order\.created_at\) \|\| order\.status === "cancelado"\) continue/,
  );
  assert.match(
    route,
    /todayRevenueByCurrency\.set\(code, \(todayRevenueByCurrency\.get\(code\) \?\? 0\) \+ \(order\.total \?\? 0\)\)/,
  );
  assert.match(route, /\.map\(\(\[code, value\]\) => formatMoney\(value, code\)\)/);
  assert.match(route, /\.join\(" · "\) \|\| formatMoney\(0, storeCurrency\)/);
});

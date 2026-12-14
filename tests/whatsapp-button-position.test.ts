import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  clampWhatsappButtonPosition,
  denormalizeWhatsappButtonPosition,
  normalizeWhatsappButtonPosition,
} from "../src/lib/whatsappPosition.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("posição arrastada fica dentro da tela e mantém margem ao redor do botão", () => {
  assert.deepEqual(
    clampWhatsappButtonPosition(
      { left: -100, top: 2000 },
      { width: 390, height: 844 },
    ),
    { left: 8, top: 780 },
  );
});

test("posição normalizada preserva colocação proporcional em outra tela", () => {
  const saved = normalizeWhatsappButtonPosition(
    { left: 167, top: 394 },
    { width: 390, height: 844 },
  );
  const restored = denormalizeWhatsappButtonPosition(saved, {
    width: 430,
    height: 932,
  });

  assert.ok(Math.abs(saved.x - 0.5) < 0.01);
  assert.ok(Math.abs(saved.y - 0.5) < 0.01);
  assert.ok(Math.abs(restored.left - 187) < 2);
  assert.ok(Math.abs(restored.top - 438) < 2);
});

test("migration publica apenas as duas coordenadas visuais na view", () => {
  const sql = read("supabase/migrations/20261214090000_whatsapp_button_position.sql");
  assert.match(sql, /add column if not exists whatsapp_button_position_x double precision/i);
  assert.match(sql, /add column if not exists whatsapp_button_position_y double precision/i);
  assert.match(sql, /whatsapp_button_position_x between 0 and 1/i);
  assert.match(sql, /whatsapp_button_position_y between 0 and 1/i);
  assert.match(sql, /share_image_url,\s*whatsapp_button_position_x,\s*whatsapp_button_position_y/i);
  assert.match(sql, /grant select on public\.catalogs_public to anon, authenticated/i);
});

test("somente o dono (ou o link do painel) arrasta e salva a posição da própria vitrine", () => {
  const component = read("src/components/DraggableWhatsappButton.tsx");
  assert.match(component, /const editable = isOwner \|\| forceEditable/);
  assert.match(component, /if \(!editable \|\| event\.button !== 0\) return/);
  assert.match(component, /\.update\(\{[\s\S]*whatsapp_button_position_x:[\s\S]*whatsapp_button_position_y:/);
  assert.match(component, /\.eq\("id", catalogId\)/);
  assert.match(component, /touch-none cursor-grab/);
});

test("link não dispara arraste nativo no desktop", () => {
  const component = read("src/components/DraggableWhatsappButton.tsx");
  assert.match(component, /draggable=\{false\}/);
  assert.match(component, /onDragStart=\{\(event\) => event\.preventDefault\(\)\}/);
});

test("painel abre a vitrine com edição de posição habilitada", () => {
  const panel = read("src/routes/painel.index.tsx");
  const route = read("src/routes/c.$slug.tsx");
  assert.match(panel, /\/c\/\$\{catalog\.slug\}\?wa_edit=1/);
  assert.match(route, /new URLSearchParams\(window\.location\.search\)\.get\("wa_edit"\) === "1"/);
  assert.equal((route.match(/forceEditable=\{waEditMode\}/g) ?? []).length, 2);
});

test("botão aparece nas duas telas públicas e persiste posição por catálogo", () => {
  const route = read("src/routes/c.$slug.tsx");
  assert.equal((route.match(/<DraggableWhatsappButton/g) ?? []).length, 2);
  assert.match(route, /positionX=\{loadedCatalog\.whatsapp_button_position_x/);
  assert.match(route, /positionX=\{catalog\.whatsapp_button_position_x/);
});

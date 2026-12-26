import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("Pedidos fica logo abaixo de Cadastrar Produto na navegação do painel", () => {
  const source = read("src/routes/painel.tsx");
  const products = source.indexOf('to: "/painel/produtos"');
  const orders = source.indexOf('to: "/painel/pedidos"');
  const categories = source.indexOf('to: "/painel/categorias"');
  assert.ok(products > -1 && orders > -1 && categories > -1);
  assert.ok(orders > products, "Pedidos deve vir depois de Produtos");
  assert.ok(orders < categories, "Pedidos deve vir antes de Categorias");
});

test("Atalhos do início mantêm a mesma ordem", () => {
  const source = read("src/routes/painel.index.tsx");
  const products = source.indexOf('to="/painel/produtos"');
  const orders = source.indexOf('to="/painel/pedidos"');
  const categories = source.indexOf('to="/painel/categorias"');
  assert.ok(orders > products && orders < categories);
});

test("Atalho de cupons fica disponível no início do painel", () => {
  const source = read("src/routes/painel.index.tsx");
  assert.match(source, /to="\/painel\/cupons"/);
  assert.match(source, /panel\.coupons\.shortcut/);
  assert.match(source, /panel\.coupons\.shortcutText/);
});

test("Atalho de Afiliados fica disponível no início do painel", () => {
  const source = read("src/routes/painel.index.tsx");
  assert.match(source, /to="\/painel\/afiliados"/);
  assert.match(source, /panel\.nav\.affiliates/);
  assert.match(source, /panel\.dashboard\.affiliatesText/);
});

test("contas afiliadas sem loja voltam para a área de afiliados, sem fluxo de criar vitrine", () => {
  const source = read("src/routes/painel.tsx");
  assert.match(source, /googleAccount/);
  assert.match(source, /affiliate_profiles/);
  assert.match(source, /!ownedCatalogQuery\.data/);
  assert.match(source, /navigate\(\{ to: "\/afiliados" \}\)/);
});
test("painel oferece pedido de atualização pelo WhatsApp oficial da Vitrine Criativa", () => {
  const source = read("src/routes/painel.index.tsx");
  const messages = read("src/i18n/namespaces/panel.ts");
  assert.match(source, /VITRINE_SUPPORT_WHATSAPP = "5551985165608"/);
  assert.match(source, /panel\.dashboard\.featureRequestTitle/);
  assert.match(source, /panel\.dashboard\.featureRequestMessage/);
  assert.match(source, /border-amber-300\/80 bg-amber-50\/80/);
  assert.match(source, /fill-amber-300 text-amber-600 drop-shadow-/);
  assert.match(messages, /featureRequestText:/);
});

test("Recursos permanentes do painel continuam presentes", () => {
  const source = read("src/routes/painel.index.tsx");
  assert.match(source, /panel\.dashboard\.editStoreLink/);
  assert.match(source, /customize\.fields\.currency/);
  assert.match(source, /to="\/painel\/conversor"/);
  const linkCard = source.indexOf("panel.dashboard.editStoreLink");
  const currencyCard = source.indexOf("customize.fields.currency");
  const converter = source.indexOf('to="/painel/conversor"');
  assert.ok(currencyCard > -1 && converter > currencyCard, "Moeda deve ficar acima do conversor");
  assert.ok(linkCard > -1);
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

const termsKeys = [
  "termsTitle",
  "termsUpdated",
  "termsIntro",
  "termsPlatformTitle",
  "termsPlatform",
  "termsAccountTitle",
  "termsAccount",
  "termsSellerTitle",
  "termsSeller",
  "termsBuyerTitle",
  "termsBuyer",
  "termsProductsTitle",
  "termsProducts",
  "termsPaymentsTitle",
  "termsPayments",
  "termsDeliveryTitle",
  "termsDelivery",
  "termsPrivacyTitle",
  "termsPrivacy",
  "termsIntellectualTitle",
  "termsIntellectual",
  "termsTerminationTitle",
  "termsTermination",
  "termsLiabilityTitle",
  "termsLiability",
  "termsChangesTitle",
  "termsChanges",
  "termsSupportTitle",
  "termsSupport",
  "termsRelatedTitle",
  "termsRelatedIntro",
  "termsPrivacyLink",
  "termsDeletionLink",
];

test("/termos é uma rota pública que reutiliza o LegalPage", () => {
  const route = read("src/routes/termos.tsx");
  assert.match(route, /createFileRoute\("\/termos"\)/);
  assert.match(route, /<LegalPage kind="terms" \/>/);
  assert.match(route, /title: "Termos de Serviço — Vitrine Criativa"/);
  assert.doesNotMatch(route, /useAuth|requireAuth|redirect/, "rota não pode exigir login");
});

test("LegalPage mantém layout responsivo e oferece links legais nos termos", () => {
  const page = read("src/components/LegalPage.tsx");
  assert.match(page, /mx-auto max-w-3xl px-6 py-12/);
  assert.match(page, /<LanguageSelector \/>/);
  assert.match(page, /to="\/privacidade"/);
  assert.match(page, /to="\/exclusao-de-dados"/);
});

test("termos existem em português, inglês e espanhol", () => {
  const legal = read("src/i18n/namespaces/legal.ts");
  for (const key of termsKeys) {
    const occurrences = legal.match(new RegExp(`^\\s{4}${key}:`, "gm")) ?? [];
    assert.equal(occurrences.length, 3, `${key} deve existir nas 3 línguas`);
  }
});

test("termos não inventam dados jurídicos da empresa", () => {
  const legal = read("src/i18n/namespaces/legal.ts");
  assert.doesNotMatch(legal, /CNPJ|razão social|endereço empresarial/i);
  assert.match(legal, /vitrinecriativameell@gmail\.com/);
});

test("documento registra implementação local e pendência de publicação", () => {
  const doc = read("docs/meta-app-review.md");
  assert.match(doc, /\/termos/);
  assert.match(doc, /implementada localmente/i);
  assert.match(doc, /publicação.*produção/i);
});

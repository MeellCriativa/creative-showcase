import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");
const count = (source: string, needle: string) => source.split(needle).length - 1;

const legalRoutes = ["/privacidade", "/termos", "/exclusao-de-dados"];

test("rodapé público traz exatamente um link para cada página legal", () => {
  const footer = read("src/components/PublicLegalFooter.tsx");

  for (const route of legalRoutes) {
    assert.equal(count(footer, `to="${route}"`), 1, route);
  }
  assert.match(footer, /import { useI18n } from "@\/i18n";/);
  assert.match(footer, /t\("legal\.footerPrivacy"\)/);
  assert.match(footer, /t\("legal\.footerTerms"\)/);
  assert.match(footer, /t\("legal\.footerDeletion"\)/);
});

test("rodapé público não exige login nem dados privados", () => {
  const footer = read("src/components/PublicLegalFooter.tsx");
  assert.doesNotMatch(footer, /useAuth|useSession|requireAuth|beforeLoad|loader:/);
  assert.doesNotMatch(footer, /createClient|supabase|fetch\(|localStorage|sessionStorage/);
});

test("rodapé público é acessível e responsivo", () => {
  const footer = read("src/components/PublicLegalFooter.tsx");
  assert.match(footer, /role="group"/);
  assert.match(footer, /aria-label=\{t\("legal\.footerLabel"\)\}/);
  assert.match(footer, /data-testid="public-legal-footer"/);
  assert.match(footer, /flex flex-wrap items-center justify-center/);
  assert.match(footer, /text-\[11px\]/);
  assert.match(footer, /sm:text-xs/);
  assert.match(footer, /focus-visible:ring-2 focus-visible:ring-primary/);
});

test("textos do rodapé usam o i18n existente nos três idiomas", () => {
  const legal = read("src/i18n/namespaces/legal.ts");
  const labels = [
    ['footerLabel: "Links legais"', 'footerLabel: "Legal links"', 'footerLabel: "Enlaces legales"'],
    [
      'footerPrivacy: "Política de Privacidade"',
      'footerPrivacy: "Privacy Policy"',
      'footerPrivacy: "Política de Privacidad"',
    ],
    [
      'footerTerms: "Termos de Serviço"',
      'footerTerms: "Terms of Service"',
      'footerTerms: "Términos de Servicio"',
    ],
    [
      'footerDeletion: "Exclusão de Dados"',
      'footerDeletion: "Data Deletion"',
      'footerDeletion: "Eliminación de Datos"',
    ],
  ];

  for (const group of labels) {
    for (const label of group) {
      assert.ok(legal.includes(label), label);
    }
  }
});

test("vitrine pública mantém o botão de voltar e adiciona o rodapé nas duas telas", () => {
  const catalog = read("src/routes/c.$slug.tsx");
  assert.match(catalog, /import { PublicLegalFooter } from "@\/components\/PublicLegalFooter";/);
  assert.equal(count(catalog, "<PublicLegalFooter"), 2);
  assert.equal(count(catalog, 't("catalog.footer.backHome")'), 2);
  for (const route of legalRoutes) {
    assert.equal(count(catalog, `to="${route}"`), 0, `link duplicado: ${route}`);
  }
});

test("home pública também expõe o rodapé sem duplicar links", () => {
  const home = read("src/routes/index.tsx");
  assert.match(home, /import { PublicLegalFooter } from "@\/components\/PublicLegalFooter";/);
  assert.match(home, /<footer className="relative mt-10 border-t border-border pt-5">/);
  assert.equal(count(home, "<PublicLegalFooter"), 1);
  for (const route of legalRoutes) {
    assert.equal(count(home, `to="${route}"`), 0, `link duplicado: ${route}`);
  }
});

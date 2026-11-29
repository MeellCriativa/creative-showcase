import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

const routes = [
  { file: "src/routes/privacidade.tsx", path: "/privacidade", title: "Política de Privacidade" },
  {
    file: "src/routes/exclusao-de-dados.tsx",
    path: "/exclusao-de-dados",
    title: "Exclusão de dados",
  },
  { file: "src/routes/termos.tsx", path: "/termos", title: "Termos de Serviço" },
];

test("as três páginas legais são rotas públicas registradas na árvore", () => {
  const tree = read("src/routeTree.gen.ts");
  for (const route of routes) {
    const page = read(route.file);
    assert.match(page, new RegExp(`createFileRoute\\("${route.path}"\\)`));
    assert.match(page, /<LegalPage kind="/);
    assert.match(tree, new RegExp(`id: '${route.path}'`));
    assert.match(tree, new RegExp(`path: '${route.path}'`));
    assert.match(tree, new RegExp(`getParentRoute: \\(\\) => rootRouteImport`));
  }
});

test("páginas legais não exigem login, sessão administrativa nem dados privados", () => {
  const files = [...routes.map((route) => route.file), "src/components/LegalPage.tsx"];
  for (const file of files) {
    const source = read(file);
    assert.doesNotMatch(source, /useAuth|requireAuth|beforeLoad|loader:|redirect\(/, file);
    assert.doesNotMatch(
      source,
      /createClient|supabase|fetch\(|useQuery|useSession|localStorage|sessionStorage/,
      file,
    );
  }
});

test("cada página legal tem título e descrição próprios para SEO", () => {
  for (const route of routes) {
    const page = read(route.file);
    assert.match(page, /head: \(\) => \(\{/);
    assert.match(page, new RegExp(`title: "${route.title} — Vitrine Criativa"`));
    assert.match(page, /name: "description"/);
    assert.match(page, /content:\s*"/);
  }
});

test("links entre páginas legais apontam para rotas existentes", () => {
  const page = read("src/components/LegalPage.tsx");
  assert.match(page, /to="\/privacidade"/);
  assert.match(page, /to="\/exclusao-de-dados"/);
  assert.match(page, /to="\/"/);
  assert.match(page, /href="mailto:vitrinecriativameell@gmail\.com"/);
});

test("as três páginas usam o mesmo layout responsivo e seletor de idioma", () => {
  const page = read("src/components/LegalPage.tsx");
  assert.match(page, /app-shell mx-auto max-w-3xl px-6 py-12/);
  assert.match(page, /<LanguageSelector \/>/);
  assert.match(page, /useI18n\(\)/);
  assert.match(page, /type LegalKind = "privacy" \| "deletion" \| "terms"/);
  for (const route of routes) {
    const kind =
      route.path === "/termos" ? "terms" : route.path === "/privacidade" ? "privacy" : "deletion";
    assert.match(read(route.file), new RegExp(`<LegalPage kind="${kind}" \\/>`));
  }
});

test("documentação registra as três URLs públicas absolutas", () => {
  const doc = read("docs/meta-app-review.md");
  for (const route of routes) {
    assert.ok(doc.includes(`https://vitrine.meellcriativa.workers.dev${route.path}`));
  }
});

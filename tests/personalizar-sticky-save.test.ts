import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("personalizar mantém um botão de salvar fixo no topo durante a rolagem", () => {
  const source = read("src/routes/painel.personalizar.tsx");

  assert.match(source, /Botão Salvar fixo no topo/);
  assert.match(source, /className="sticky top-11 z-20 -mx-5 mt-5 flex items-center justify-end/);

  const stickySection =
    source.split("Botão Salvar fixo no topo")[1]?.split("Pré-visualização")[0] ?? "";
  assert.match(stickySection, /type="submit"/);
  assert.match(stickySection, /disabled=\{saving \|\| imageBusy\}/);
  assert.match(stickySection, /t\("customize\.saveChanges"\)/);
  assert.match(stickySection, /t\("customize\.uploadingImage"\)/);
  assert.match(stickySection, /Loader2/);

  // O botão do fim do formulário continua disponível.
  assert.equal((source.match(/type="submit"/g) ?? []).length, 2);
});

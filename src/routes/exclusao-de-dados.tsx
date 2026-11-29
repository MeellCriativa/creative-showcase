import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/exclusao-de-dados")({
  head: () => ({
    meta: [
      { title: "Exclusão de dados — Vitrine Criativa" },
      {
        name: "description",
        content:
          "Como solicitar a exclusão dos dados pessoais e desconectar integrações na Vitrine Criativa.",
      },
    ],
  }),
  component: DataDeletionPage,
});

function DataDeletionPage() {
  return <LegalPage kind="deletion" />;
}

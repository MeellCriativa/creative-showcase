import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade — Vitrine Criativa" },
      {
        name: "description",
        content:
          "Como a Vitrine Criativa trata os dados de lojistas, compradores e integrações com Meta, pagamentos e entrega.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}

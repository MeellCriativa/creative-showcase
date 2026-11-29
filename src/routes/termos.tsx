import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos de Serviço — Vitrine Criativa" },
      {
        name: "description",
        content:
          "Regras de cadastro, uso, pedidos, pagamentos, entregas e responsabilidades na Vitrine Criativa.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return <LegalPage kind="terms" />;
}

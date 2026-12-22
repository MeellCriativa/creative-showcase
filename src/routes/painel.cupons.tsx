import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/painel/cupons")({
  beforeLoad: () => {
    throw redirect({ to: "/painel/produtos" });
  },
  component: () => null,
});

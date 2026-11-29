import { Link } from "@tanstack/react-router";

import { useI18n } from "@/i18n";

/**
 * Links jurídicos do rodapé público. Reaproveita o i18n existente e fica
 * disponível para visitantes não autenticados na home e nas vitrines.
 */
export function PublicLegalFooter({ className = "" }: { className?: string }) {
  const { t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t("legal.footerLabel")}
      data-testid="public-legal-footer"
      className={className}
    >
      <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] leading-5 text-muted-foreground sm:text-xs">
        <li>
          <Link
            to="/privacidade"
            className="rounded-sm underline-offset-2 transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("legal.footerPrivacy")}
          </Link>
        </li>
        <li>
          <Link
            to="/termos"
            className="rounded-sm underline-offset-2 transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("legal.footerTerms")}
          </Link>
        </li>
        <li>
          <Link
            to="/exclusao-de-dados"
            className="rounded-sm underline-offset-2 transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("legal.footerDeletion")}
          </Link>
        </li>
      </ul>
    </div>
  );
}

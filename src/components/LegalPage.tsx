import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { LanguageSelector, useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n";

type Section = { title: MessageKey; body: MessageKey };
type LegalKind = "privacy" | "deletion" | "terms";

const privacySections: Section[] = [
  { title: "legal.controllerTitle", body: "legal.controller" },
  { title: "legal.sellerDataTitle", body: "legal.sellerData" },
  { title: "legal.buyerDataTitle", body: "legal.buyerData" },
  { title: "legal.metaDataTitle", body: "legal.metaData" },
  { title: "legal.purposesTitle", body: "legal.purposes" },
  { title: "legal.sharingTitle", body: "legal.sharing" },
  { title: "legal.retentionTitle", body: "legal.retention" },
  { title: "legal.rightsTitle", body: "legal.rights" },
  { title: "legal.cookiesTitle", body: "legal.cookies" },
  { title: "legal.contactTitle", body: "legal.contact" },
];

const termsSections: Section[] = [
  { title: "legal.termsPlatformTitle", body: "legal.termsPlatform" },
  { title: "legal.termsAccountTitle", body: "legal.termsAccount" },
  { title: "legal.termsSellerTitle", body: "legal.termsSeller" },
  { title: "legal.termsBuyerTitle", body: "legal.termsBuyer" },
  { title: "legal.termsProductsTitle", body: "legal.termsProducts" },
  { title: "legal.termsPaymentsTitle", body: "legal.termsPayments" },
  { title: "legal.termsDeliveryTitle", body: "legal.termsDelivery" },
  { title: "legal.termsPrivacyTitle", body: "legal.termsPrivacy" },
  { title: "legal.termsIntellectualTitle", body: "legal.termsIntellectual" },
  { title: "legal.termsTerminationTitle", body: "legal.termsTermination" },
  { title: "legal.termsLiabilityTitle", body: "legal.termsLiability" },
  { title: "legal.termsChangesTitle", body: "legal.termsChanges" },
  { title: "legal.termsSupportTitle", body: "legal.termsSupport" },
];

/** Páginas públicas de privacidade, termos de serviço e exclusão de dados (App Review / LGPD). */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const { t } = useI18n();
  const isDeletion = kind === "deletion";
  const isTerms = kind === "terms";

  return (
    <main className="app-shell mx-auto max-w-3xl px-6 py-12">
      <div className="mb-6 flex items-center justify-between gap-3">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="size-4" />
          {t("legal.backHome")}
        </Link>
        <LanguageSelector />
      </div>

      <h1 className="text-3xl font-bold text-foreground">
        {t(
          isTerms ? "legal.termsTitle" : isDeletion ? "legal.deletionTitle" : "legal.privacyTitle",
        )}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {t(isTerms ? "legal.termsUpdated" : "legal.updated")}
      </p>

      <div className="mt-8 space-y-8">
        {!isDeletion && !isTerms && (
          <p className="text-base leading-relaxed text-foreground">{t("legal.intro")}</p>
        )}
        {isDeletion && (
          <p className="text-base leading-relaxed text-foreground">{t("legal.deletionIntro")}</p>
        )}
        {isTerms && (
          <p className="text-base leading-relaxed text-foreground">{t("legal.termsIntro")}</p>
        )}

        {isTerms
          ? termsSections.map((section) => (
              <section key={section.title}>
                <h2 className="text-lg font-semibold text-foreground">{t(section.title)}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {t(section.body)}
                </p>
              </section>
            ))
          : isDeletion
            ? [1, 2, 3, 4].map((step) => (
                <p key={step} className="text-base leading-relaxed text-foreground">
                  {t(`legal.deletionStep${step}` as MessageKey)}
                </p>
              ))
            : privacySections.map((section) => (
                <section key={section.title}>
                  <h2 className="text-lg font-semibold text-foreground">{t(section.title)}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {t(section.body)}
                  </p>
                </section>
              ))}

        {isDeletion && (
          <section>
            <h2 className="text-lg font-semibold text-foreground">
              {t("legal.deletionNoteTitle")}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {t("legal.deletionNote")}
            </p>
          </section>
        )}

        {isDeletion && (
          <section>
            <h2 className="text-lg font-semibold text-foreground">{t("legal.contactTitle")}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {t("legal.contact")}
            </p>
            <a
              href="mailto:vitrinecriativameell@gmail.com"
              className="mt-3 inline-flex rounded-2xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground"
            >
              {t("legal.deletionContact")}
            </a>
          </section>
        )}

        {isTerms && (
          <section>
            <h2 className="text-lg font-semibold text-foreground">
              {t("legal.termsRelatedTitle")}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {t("legal.termsRelatedIntro")}{" "}
              <Link to="/privacidade" className="underline hover:text-foreground">
                {t("legal.termsPrivacyLink")}
              </Link>{" "}
              ·{" "}
              <Link to="/exclusao-de-dados" className="underline hover:text-foreground">
                {t("legal.termsDeletionLink")}
              </Link>
            </p>
          </section>
        )}

        {!isDeletion && !isTerms && (
          <p className="text-sm text-muted-foreground">
            <Link to="/exclusao-de-dados" className="underline hover:text-foreground">
              {t("whatsapp.dataDeletion")}
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}

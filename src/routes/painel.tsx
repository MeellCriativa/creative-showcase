import { useEffect } from "react";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  ClipboardList,
  CreditCard,
  Handshake,
  LayoutGrid,
  Loader2,
  MessageCircle,
  Package,
  Palette,
  Store,
  Truck,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useMyCatalog } from "@/hooks/useCatalog";
import { useAuth } from "@/hooks/useAuth";
import { useOrderNotifications } from "@/hooks/useOrderNotifications";
import { LanguageSelector, useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [
      { title: "Painel da loja — Vitrine Criativa" },
      {
        name: "description",
        content: "Gerencie seu catálogo, produtos, pedidos e personalização.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PainelLayout,
});

const tabs = [
  { to: "/painel", labelKey: "panel.nav.home", icon: LayoutGrid, exact: true },
  {
    to: "/painel/produtos",
    labelKey: "panel.nav.createProduct",
    bottomLabelKey: "panel.nav.createProductShort",
    icon: Package,
    exact: false,
  },
  { to: "/painel/pedidos", labelKey: "panel.nav.orders", icon: ClipboardList, exact: false },
  { to: "/painel/categorias", labelKey: "panel.nav.categories", icon: Store, exact: false },
  { to: "/painel/personalizar", labelKey: "panel.nav.customize", icon: Palette, exact: false },
  { to: "/painel/whatsapp", labelKey: "panel.nav.whatsapp", icon: MessageCircle, exact: false },
  { to: "/painel/envio", labelKey: "panel.nav.shipping", icon: Truck, exact: false },
  { to: "/painel/pagamentos", labelKey: "panel.nav.payments", icon: CreditCard, exact: false },
  { to: "/painel/estatisticas", labelKey: "panel.nav.stats", icon: BarChart3, exact: false },
  { to: "/painel/afiliados", labelKey: "panel.nav.affiliates", icon: Handshake, exact: false },
] as const;

function PainelLayout() {
  const { session, user, loading } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { unreadCount } = useOrderNotifications();
  const ownedCatalogQuery = useMyCatalog(user?.id);
  const googleAccount =
    user?.app_metadata?.["provider"] === "google" ||
    (Array.isArray(user?.app_metadata?.["providers"]) &&
      (user.app_metadata["providers"] as string[]).includes("google"));
  const affiliateProfileQuery = useQuery({
    queryKey: ["affiliate-account-mode", user?.id],
    enabled:
      !!user?.id &&
      !ownedCatalogQuery.isLoading &&
      !ownedCatalogQuery.isError &&
      !ownedCatalogQuery.data &&
      !googleAccount,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_profiles")
        .select("user_id")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  const affiliateOnly =
    !!session &&
    !ownedCatalogQuery.isLoading &&
    !ownedCatalogQuery.isError &&
    !ownedCatalogQuery.data &&
    (googleAccount || affiliateProfileQuery.data === true);
  const checkingAccountType =
    !!session &&
    (ownedCatalogQuery.isLoading ||
      (!ownedCatalogQuery.data && !googleAccount && affiliateProfileQuery.isLoading));

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/auth" });
  }, [loading, session, navigate]);

  useEffect(() => {
    if (affiliateOnly) navigate({ to: "/afiliados" });
  }, [affiliateOnly, navigate]);

  if (loading || !session || checkingAccountType || affiliateOnly) {
    return (
      <div className="app-shell grid place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" aria-label={t("common.loading")} />
      </div>
    );
  }

  return (
    <div className="app-shell pb-20">
      {/* Primeira linha do painel: seletor de idioma sempre visível, no topo à direita. */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-card/95 px-4 py-2 backdrop-blur">
        <span className="truncate text-sm font-semibold text-foreground">{t("common.panel")}</span>
        <LanguageSelector />
      </header>

      <Outlet />

      <nav
        aria-label={t("panel.nav.mainNavigation")}
        className="fixed bottom-0 left-1/2 z-40 w-full max-w-[30rem] -translate-x-1/2 border-t border-border bg-card/95 backdrop-blur"
      >
        <ul className="flex flex-nowrap px-0.5 py-1.5">
          {tabs.map((tab) => {
            const active = tab.exact ? pathname === tab.to : pathname.startsWith(tab.to);
            return (
              <li key={tab.to} className="flex min-w-0 flex-1 justify-center">
                <Link
                  to={tab.to}
                  className={cn(
                    "flex min-w-0 flex-col items-center gap-0.5 py-1 text-[clamp(6px,1.9vw,9px)] font-medium leading-tight tracking-[-0.03em]",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <span className="relative">
                    <tab.icon className="size-4" aria-hidden />
                    {tab.to === "/painel/pedidos" && unreadCount > 0 && (
                      <span
                        className="absolute -right-2 -top-1.5 min-w-[14px] rounded-full bg-destructive px-1 text-center text-[8px] font-bold leading-[14px] text-destructive-foreground"
                        aria-label={`${unreadCount} ${t("orders.notification.newBadge")}`}
                      >
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </span>
                  <span className="whitespace-nowrap">
                    {"bottomLabelKey" in tab ? t(tab.bottomLabelKey) : t(tab.labelKey)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

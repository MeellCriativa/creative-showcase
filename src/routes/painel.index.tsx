import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  Check,
  ClipboardList,
  Coins,
  Copy,
  ExternalLink,
  Eye,
  Gamepad2,
  Handshake,
  KeyboardIcon,
  Lightbulb,
  Loader2,
  LogOut,
  MessageCircle,
  Move,
  Package,
  Palette,
  PackageCheck,
  QrCode,
  Save,
  Share2,
  Store,
  Tag,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { DailyVisitsTooltip, type DailyVisitPoint } from "@/components/DailyVisitsTooltip";
import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog, useProducts } from "@/hooks/useCatalog";
import { useCommemorativeDates } from "@/hooks/useCommemorativeDates";
import { useUnreadOrderCount } from "@/hooks/useOrderNotifications";
import { normalizeWhatsappNumber, slugify, whatsappLink } from "@/lib/catalog";
import { getCatalogDailyVisits } from "@/lib/catalogAnalytics";
import { resolveStoreCurrency } from "@/lib/currency";
import { IMAGE_WIDTHS, imageFallback, optimizedImageUrl } from "@/lib/imageUrls";
import { SITE_URL } from "@/lib/site";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n/messages";
import {
  commemorativeNotificationKey,
  type UpcomingCommemorativeEvent,
} from "@/lib/commemorativeDates";
import { showSystemNotification } from "@/lib/pushNotifications";

export const Route = createFileRoute("/painel/")({
  component: PainelHome,
});

const VITRINE_SUPPORT_WHATSAPP = "5551985165608";

function PainelHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: catalog, isLoading } = useMyCatalog(user?.id);
  const { data: products } = useProducts(catalog?.id);
  const { events: commemorativeEvents } = useCommemorativeDates(catalog?.id);
  const unreadOrders = useUnreadOrderCount();
  const { t, formatDate } = useI18n();
  const announcedDates = useRef(new Set<string>());
  const linkVisitsQuery = useQuery({
    queryKey: ["dashboard-catalog-link-visits", catalog?.id],
    enabled: !!catalog?.id,
    staleTime: 30_000,
    refetchInterval: 120_000,
    queryFn: () => getCatalogDailyVisits(catalog!.id, 7),
  });
  const linkVisitPoints = useMemo<DailyVisitPoint[]>(() => {
    return (linkVisitsQuery.data ?? []).map((point) => ({
      ...point,
      label: formatDate(new Date(`${point.date}T12:00:00Z`), { day: "2-digit", month: "2-digit" }),
    }));
  }, [formatDate, linkVisitsQuery.data]);
  const linkViewsToday = linkVisitPoints[linkVisitPoints.length - 1]?.count ?? 0;

  const [storeName, setStoreName] = useState("");
  const [creating, setCreating] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [slug, setSlug] = useState("");
  const [currency, setCurrency] = useState("BRL");
  const [savingStore, setSavingStore] = useState(false);
  const [whatsappDraft, setWhatsappDraft] = useState("");
  const [welcomeDraft, setWelcomeDraft] = useState("");
  const [savingWhatsapp, setSavingWhatsapp] = useState(false);

  useEffect(() => {
    if (!catalog) return;
    setNameDraft(catalog.store_name);
    setSlug(catalog.slug);
    setCurrency(resolveStoreCurrency(catalog.currency));
    setWhatsappDraft(catalog.whatsapp ?? "");
    setWelcomeDraft(catalog.whatsapp_welcome_message ?? "");
  }, [catalog]);

  useEffect(() => {
    if (!catalog?.id || typeof window === "undefined") return;
    const dueEvents = commemorativeEvents.filter((event) => event.reminderDue).slice(0, 3);
    const pending = dueEvents.filter((event) => {
      const key = commemorativeNotificationKey(catalog.id, event);
      if (announcedDates.current.has(key)) return false;
      try {
        if (window.localStorage.getItem(key)) {
          announcedDates.current.add(key);
          return false;
        }
      } catch {
        // O lembrete continua visível no painel mesmo se o navegador bloquear storage.
      }
      announcedDates.current.add(key);
      try {
        window.localStorage.setItem(key, "1");
      } catch {
        // A ref evita repetir o aviso nesta sessão.
      }
      return true;
    });
    if (!pending.length) return;

    const first = pending[0]!;
    const name =
      first.source === "custom"
        ? (first.title ?? "")
        : first.key
          ? t(`dates.holidays.${first.key}` as MessageKey)
          : "";
    const when =
      first.daysUntil === 0
        ? t("dates.today")
        : first.daysUntil === 1
          ? t("dates.tomorrow")
          : t("dates.inDays", { count: first.daysUntil });
    const extra =
      pending.length > 1 ? t("dates.notificationMore", { count: pending.length - 1 }) : "";
    const body = `${t("dates.notificationBody", { name, when })}${extra}`;
    const title = t("dates.notificationTitle");
    toast(title, { description: body, duration: 12_000, closeButton: true });
    void showSystemNotification({
      title,
      body,
      tag: commemorativeNotificationKey(catalog.id, first),
      url: "/painel/datas-comemorativas",
    });
  }, [catalog?.id, commemorativeEvents, t]);

  async function saveStoreName(e: React.FormEvent) {
    e.preventDefault();
    if (!catalog) return;
    const nextName = nameDraft.trim();
    if (!nextName) {
      toast.error(t("panel.dashboard.storeNameRequired"));
      return;
    }
    if (nextName === catalog.store_name) return;
    setSavingName(true);
    try {
      const { error } = await supabase
        .from("catalogs")
        .update({ store_name: nextName })
        .eq("id", catalog.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["my-catalog"] });
      toast.success(t("panel.dashboard.storeNameSaved"));
    } catch {
      toast.error(t("panel.dashboard.storeNameSaveError"));
    } finally {
      setSavingName(false);
    }
  }

  /** Salva o endereço do link e a moeda principal direto do painel. */
  async function saveStore() {
    if (!catalog) return;
    setSavingStore(true);
    try {
      const nextSlug = slugify(slug) || catalog.slug;
      const { error } = await supabase
        .from("catalogs")
        .update({ slug: nextSlug, currency: resolveStoreCurrency(currency) } as any)
        .eq("id", catalog.id);

      if (error) {
        if (error.code === "23505") {
          toast.error(t("panel.dashboard.storeLinkInUse"));
        } else {
          toast.error(
            t("panel.dashboard.storeSaveError", {
              message: error.message ?? t("common.tryAgain"),
            }),
          );
        }
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["my-catalog"] });
      toast.success(t("panel.dashboard.storeSaved"));
    } finally {
      setSavingStore(false);
    }
  }

  async function createCatalog(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setCreating(true);
    try {
      const base = slugify(storeName) || "minha-loja";
      const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
      const { error } = await supabase
        .from("catalogs")
        .insert({ user_id: user.id, slug, store_name: storeName.trim() });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["my-catalog"] });
      toast.success(t("panel.dashboard.createdToast"));
    } catch {
      toast.error(t("panel.dashboard.createError"));
    } finally {
      setCreating(false);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  if (isLoading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" aria-label={t("common.loading")} />
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="px-5 pb-10 pt-12">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold text-foreground">
              {t("panel.dashboard.createTitle")}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("panel.dashboard.createSubtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label={t("common.logout")}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-border text-muted-foreground"
          >
            <LogOut className="size-4" />
          </button>
        </header>
        <form onSubmit={createCatalog} className="mt-8 space-y-4">
          <input
            required
            value={storeName}
            onChange={(e) => setStoreName(e.target.value)}
            placeholder={t("panel.dashboard.storeNamePlaceholder")}
            className="w-full rounded-2xl border border-input bg-card px-4 py-3.5 text-base outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={creating}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-4 font-semibold text-primary-foreground shadow-lg shadow-primary/25 disabled:opacity-60"
          >
            {creating && <Loader2 className="size-4 animate-spin" />}
            {creating ? t("panel.dashboard.creating") : t("panel.dashboard.createButton")}
          </button>
        </form>
      </div>
    );
  }

  const currentSlug = slugify(slug) || catalog.slug;
  const link = `${SITE_URL}/c/${currentSlug}`;
  // O botão "Abrir link" deve abrir sempre o endereço já salvo, não o rascunho
  // que ainda não foi gravado no campo "Editar link da loja".
  const savedLink = `${SITE_URL}/c/${catalog.slug}`;
  const message = t("panel.dashboard.shareMessage", { link });

  const plan = catalog.plan ?? "free";
  const isVip = plan === "premium" || plan === "vitalicio";
  const hasGamesPlanIcon = catalog.slug === "max-games";
  const planLabel =
    plan === "premium"
      ? t("panel.dashboard.planPremium")
      : plan === "vitalicio"
        ? t("panel.dashboard.planLifetime")
        : plan === "mensal"
          ? t("panel.dashboard.planMonthly")
          : plan === "trimestral"
            ? t("panel.dashboard.planQuarterly")
            : plan === "anual"
              ? t("panel.dashboard.planYearly")
              : t("panel.dashboard.planFree");

  const planDescription =
    plan === "free"
      ? t("panel.dashboard.planFreeText")
      : plan === "vitalicio"
        ? t("panel.dashboard.planLifetimeText")
        : plan === "premium"
          ? t("panel.dashboard.planPremiumText")
          : t("panel.dashboard.planSubscriptionText");

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("panel.dashboard.linkCopied"));
    } catch {
      toast.error(t("panel.dashboard.copyError"));
    }
  }

  async function shareLink() {
    if (navigator.share) {
      try {
        await navigator.share({ title: catalog!.store_name, text: message, url: link });
        return;
      } catch {
        /* cancelado */
      }
    }
    void copyLink();
  }

  // ── Link direto do WhatsApp com a mensagem de boas-vindas ────────────────
  const normalizedPhone = normalizeWhatsappNumber(whatsappDraft);
  const phoneDigits = normalizedPhone.replace(/\D/g, "");
  const hasValidPhone = phoneDigits.length >= 12 && phoneDigits.length <= 13;
  const whatsappUrl = hasValidPhone ? whatsappLink(normalizedPhone, welcomeDraft.trim()) : "";

  async function saveWhatsapp() {
    if (!catalog) return;
    if (!hasValidPhone) {
      toast.error(t("panel.dashboard.whatsappInvalid"));
      return;
    }
    setSavingWhatsapp(true);
    try {
      const { error } = await supabase
        .from("catalogs")
        .update({
          whatsapp: normalizedPhone,
          whatsapp_welcome_message: welcomeDraft.trim() || null,
        })
        .eq("id", catalog.id);
      if (error) {
        toast.error(t("panel.dashboard.storeSaveError", { message: error.message }));
        return;
      }
      setWhatsappDraft(normalizedPhone);
      await queryClient.invalidateQueries({ queryKey: ["my-catalog"] });
      toast.success(t("panel.dashboard.whatsappSaved"));
    } finally {
      setSavingWhatsapp(false);
    }
  }

  async function copyWhatsappLink() {
    if (!whatsappUrl) return;
    try {
      await navigator.clipboard.writeText(whatsappUrl);
      toast.success(t("panel.dashboard.whatsappCopied"));
    } catch {
      toast.error(t("panel.dashboard.copyError"));
    }
  }

  return (
    <div className="px-5 pb-10 pt-10">
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        {catalog.logo_url && (
          <img
            src={optimizedImageUrl(catalog.logo_url, IMAGE_WIDTHS.thumb) ?? catalog.logo_url}
            alt={catalog.store_name}
            loading="eager"
            onError={imageFallback(catalog.logo_url)}
            className="size-12 shrink-0 rounded-full border-2 object-cover"
            style={{ borderColor: catalog.primary_color ?? "#8b5cf6" }}
          />
        )}
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("panel.dashboard.label")}
          </p>
          <h1 className="truncate text-2xl font-bold text-foreground">{catalog.store_name}</h1>
        </div>
        <button
          onClick={logout}
          aria-label={t("common.logout")}
          className="grid size-10 shrink-0 place-items-center rounded-full border border-border text-muted-foreground"
        >
          <LogOut className="size-4" />
        </button>
      </header>

      <section
        className={
          "mt-6 overflow-hidden rounded-3xl border p-5 " +
          (isVip
            ? "border-amber-300 bg-gradient-to-br from-amber-100 via-amber-50 to-accent shadow-[0_8px_30px_-8px_rgba(217,177,87,0.6)]"
            : "border-primary/20 bg-gradient-to-br from-primary/15 via-accent to-background")
        }
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p
              className={
                "text-[11px] font-semibold uppercase tracking-widest " +
                (isVip ? "text-amber-600" : "text-primary")
              }
            >
              Vitrine Criativa
            </p>
            <h2 className="mt-0.5 flex items-center gap-1.5 text-lg font-bold text-foreground">
              {planLabel}
              {hasGamesPlanIcon ? (
                <Gamepad2 className="size-5 text-primary" aria-hidden="true" />
              ) : (
                isVip && <span className="text-xl">👑</span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{planDescription}</p>
          </div>
          <span
            className={
              "grid size-12 shrink-0 place-items-center rounded-2xl shadow-lg " +
              (isVip
                ? "bg-gradient-to-br from-amber-300 to-amber-500 text-white shadow-amber-500/40"
                : "bg-primary text-primary-foreground shadow-primary/30")
            }
          >
            <Store className="size-6" />
          </span>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-foreground">
          {t("panel.dashboard.storeNameTitle")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{t("panel.dashboard.storeNameHint")}</p>
        <form onSubmit={saveStoreName} className="mt-3 flex items-stretch gap-2">
          <input
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            maxLength={80}
            aria-label={t("panel.dashboard.storeNameTitle")}
            className="input-base min-w-0 flex-1"
          />
          <button
            type="submit"
            disabled={savingName || !nameDraft.trim() || nameDraft.trim() === catalog.store_name}
            className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {savingName ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Check className="size-4" />
            )}
            {savingName ? t("common.saving") : t("common.save")}
          </button>
        </form>
      </section>

      <section className="mt-6 rounded-3xl border border-border bg-card p-5">
        <div className="flex items-center gap-3">
          {(catalog.cover_url || catalog.logo_url) && (
            <img
              src={
                optimizedImageUrl(catalog.cover_url || catalog.logo_url!, IMAGE_WIDTHS.thumb) ??
                (catalog.cover_url || catalog.logo_url!)
              }
              alt={catalog.store_name}
              loading="lazy"
              onError={imageFallback(catalog.cover_url || catalog.logo_url!)}
              className="size-14 shrink-0 rounded-xl object-cover"
            />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {t("panel.dashboard.storeLink")}
            </p>
            <p className="mt-1 truncate rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
              {link}
            </p>
          </div>
        </div>
        <DailyVisitsTooltip
          title={t("panel.dashboard.storeViewsLast7Days")}
          points={linkVisitPoints}
        >
          <button
            type="button"
            className="mt-3 flex w-full items-center justify-between rounded-xl border border-primary/15 bg-primary/5 px-3 py-2.5 text-left transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`${t("panel.dashboard.storeViewsToday")}: ${linkViewsToday}`}
          >
            <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Eye className="size-4 text-primary" />
              {t("panel.dashboard.storeViewsToday")}
            </span>
            <span className="text-sm font-bold text-primary">
              {linkVisitsQuery.isLoading ? "…" : linkViewsToday}
            </span>
          </button>
        </DailyVisitsTooltip>
        <label className="mt-3 block">
          <span className="text-xs font-medium text-muted-foreground">
            {t("panel.dashboard.editStoreLink")}
          </span>
          <span className="mt-1 flex items-center rounded-xl border border-input bg-card px-3">
            <span className="shrink-0 text-xs text-muted-foreground">/c/</span>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="minha-loja"
              className="w-full bg-transparent py-2.5 text-sm text-foreground outline-none"
            />
          </span>
        </label>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <a
            href={savedLink}
            target="_blank"
            rel="noreferrer"
            className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-border py-3 text-center text-xs font-semibold leading-tight text-foreground sm:gap-2 sm:text-sm"
          >
            <ExternalLink className="size-4 shrink-0" />
            <span className="min-w-0 break-words">{t("panel.dashboard.openLink")}</span>
          </a>
          <button
            onClick={copyLink}
            className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-border py-3 text-center text-xs font-semibold leading-tight text-foreground sm:gap-2 sm:text-sm"
          >
            <Copy className="size-4 shrink-0" />
            <span className="min-w-0 break-words">{t("panel.dashboard.copy")}</span>
          </button>
          <button
            onClick={shareLink}
            className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-primary py-2.5 text-center text-xs font-semibold leading-tight text-primary-foreground sm:text-sm"
          >
            <span className="min-w-0 break-words">{t("panel.dashboard.share")}</span>
            <Share2 className="size-4 shrink-0" />
          </button>
          <button
            onClick={saveStore}
            disabled={savingStore}
            className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-primary py-2.5 text-center text-xs font-semibold leading-tight text-primary-foreground disabled:opacity-60 sm:text-sm"
          >
            <span className="min-w-0 break-words">{t("common.save")}</span>
            {savingStore ? (
              <Loader2 className="size-4 shrink-0 animate-spin" />
            ) : (
              <Save className="size-4 shrink-0" />
            )}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 text-[11px] font-medium text-muted-foreground">
          <a
            className="rounded-xl border border-border py-2 text-center"
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
          <a
            className="rounded-xl border border-border py-2 text-center"
            href={`https://t.me/share/url?url=${encodeURIComponent(link)}`}
            target="_blank"
            rel="noreferrer"
          >
            Telegram
          </a>
          <a
            className="rounded-xl border border-border py-2 text-center"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}
            target="_blank"
            rel="noreferrer"
          >
            Facebook
          </a>
          <button onClick={copyLink} className="rounded-xl border border-border py-2 text-center">
            Instagram
          </button>
        </div>
      </section>

      {/* ── Link direto do WhatsApp ── */}
      <section className="mt-6 rounded-3xl border border-border bg-card p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <MessageCircle className="size-4" /> {t("panel.dashboard.whatsappLinkTitle")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("panel.dashboard.whatsappLinkHint")}
        </p>
        <label className="mt-3 block">
          <span className="text-xs font-medium text-muted-foreground">
            {t("panel.dashboard.whatsappNumber")}
          </span>
          <input
            value={whatsappDraft}
            onChange={(e) => setWhatsappDraft(e.target.value)}
            placeholder={t("panel.dashboard.whatsappNumberPlaceholder")}
            inputMode="tel"
            className="mt-1 w-full rounded-xl border border-input bg-card px-3 py-2.5 text-sm text-foreground outline-none"
          />
        </label>
        <label className="mt-3 block">
          <span className="text-xs font-medium text-muted-foreground">
            {t("panel.dashboard.whatsappWelcome")}
          </span>
          <textarea
            value={welcomeDraft}
            onChange={(e) => setWelcomeDraft(e.target.value)}
            placeholder={t("panel.dashboard.whatsappWelcomePlaceholder")}
            rows={2}
            maxLength={500}
            className="mt-1 w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-sm text-foreground outline-none"
          />
        </label>
        <div className="mt-3 truncate rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          {whatsappUrl || `https://wa.me/…`}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={copyWhatsappLink}
            disabled={!whatsappUrl}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-border py-3 text-xs font-semibold text-foreground disabled:opacity-50"
          >
            <Copy className="size-4" /> {t("panel.dashboard.copy")}
          </button>
          <a
            href={whatsappUrl || undefined}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!whatsappUrl}
            className={`flex items-center justify-center gap-1.5 rounded-xl border border-border py-3 text-xs font-semibold ${
              whatsappUrl
                ? "text-foreground"
                : "pointer-events-none opacity-50 text-muted-foreground"
            }`}
          >
            <ExternalLink className="size-4" /> {t("panel.dashboard.whatsappOpen")}
          </a>
          <button
            type="button"
            onClick={saveWhatsapp}
            disabled={savingWhatsapp || !hasValidPhone}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-primary py-3 text-xs font-semibold text-primary-foreground disabled:opacity-60"
          >
            {savingWhatsapp ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {t("common.save")}
          </button>
        </div>
        <a
          href={`/c/${catalog.slug}?wa_edit=1`}
          target="_blank"
          rel="noreferrer"
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 py-3 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <Move className="size-4 shrink-0" />
          {t("panel.dashboard.editWhatsappPosition")}
        </a>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-2xl font-bold text-foreground">{products?.length ?? 0}</p>
          <p className="text-xs text-muted-foreground">{t("panel.dashboard.registeredProducts")}</p>
        </div>
        <a
          href={`/c/${catalog.slug}`}
          target="_blank"
          rel="noreferrer"
          className="flex flex-col justify-center rounded-2xl bg-accent p-4 text-accent-foreground"
        >
          <Eye className="size-5" />
          <p className="mt-1 text-sm font-semibold">{t("panel.dashboard.viewCatalog")}</p>
        </a>
      </div>

      {commemorativeEvents.some((event) => event.reminderDue) && (
        <Link
          to="/painel/datas-comemorativas"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30"
        >
          <CalendarDays className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-300" />
          <span className="min-w-0">
            <span className="block text-sm font-bold text-amber-900 dark:text-amber-200">
              {t("dates.upcomingHeading")}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {commemorativeEvents
                .filter((event) => event.reminderDue)
                .slice(0, 2)
                .map((event) =>
                  event.source === "custom"
                    ? event.title
                    : event.key
                      ? t(`dates.holidays.${event.key}` as MessageKey)
                      : "",
                )
                .join(" · ")}
            </span>
          </span>
        </Link>
      )}

      <nav className="mt-4 space-y-3">
        <ShortcutLink
          to="/painel/produtos"
          icon={Package}
          title={t("panel.nav.createProduct")}
          text={t("panel.dashboard.productsText")}
        />
        <ShortcutLink
          to="/painel/cupons"
          icon={Tag}
          title={t("panel.coupons.shortcut")}
          text={t("panel.coupons.shortcutText")}
        />
        <ShortcutLink
          to="/painel/afiliados"
          icon={Handshake}
          title={t("panel.nav.affiliates")}
          text={t("panel.dashboard.affiliatesText")}
        />
        <ShortcutLink
          to="/painel/estoque"
          icon={PackageCheck}
          title={t("panel.nav.inventory")}
          text={t("panel.dashboard.inventoryText")}
        />
        <ShortcutLink
          to="/painel/pedidos"
          icon={ClipboardList}
          title={t("panel.nav.orders")}
          text={t("panel.dashboard.ordersText")}
          badge={unreadOrders}
          badgeLabel={t("orders.notification.newBadge")}
        />
        <ShortcutLink
          to="/painel/datas-comemorativas"
          icon={CalendarDays}
          title={t("dates.title")}
          text={t("dates.subtitle")}
          badge={commemorativeEvents.filter((event) => event.reminderDue).length}
          badgeLabel={t("dates.reminderBadge")}
        />
        <ShortcutLink
          to="/painel/categorias"
          icon={Store}
          title={t("panel.nav.categories")}
          text={t("panel.dashboard.categoriesText")}
        />
        <ShortcutLink
          to="/painel/personalizar"
          icon={Palette}
          title={t("panel.dashboard.customizeTitle")}
          text={t("panel.dashboard.customizeText")}
        />
        <ShortcutLink
          to="/painel/estatisticas"
          icon={BarChart3}
          title={t("panel.nav.stats")}
          text={t("panel.dashboard.statsText")}
        />
        <a
          href={whatsappLink(
            VITRINE_SUPPORT_WHATSAPP,
            t("panel.dashboard.featureRequestMessage", {
              store: catalog.store_name,
              link: `${SITE_URL}/c/${catalog.slug}`,
            }),
          )}
          target="_blank"
          rel="noreferrer"
          className="group flex items-center gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/80 p-4 transition-colors hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/20 dark:hover:bg-amber-950/35"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-200/70 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <Lightbulb className="size-5 fill-amber-300 text-amber-600 drop-shadow-[0_0_6px_rgba(234,179,8,0.7)] transition-all duration-300 group-hover:fill-yellow-200 group-hover:text-amber-500 group-hover:drop-shadow-[0_0_12px_rgba(250,204,21,0.95)] dark:text-amber-300 dark:group-hover:text-yellow-200" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-amber-950 dark:text-amber-100">
              {t("panel.dashboard.featureRequestTitle")}
            </span>
            <span className="mt-0.5 block text-xs text-amber-800 dark:text-amber-200/80">
              {t("panel.dashboard.featureRequestText")}
            </span>
          </span>
          <ExternalLink className="size-4 shrink-0 text-amber-700/70 dark:text-amber-200/70" />
        </a>
        {/* ── Moeda principal da loja ── */}
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Coins className="size-4" /> {t("customize.fields.currency")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("customize.hints.currency")}</p>
          <div className="mt-3">
            <CurrencyPicker value={currency} onChange={setCurrency} />
          </div>
          <button
            onClick={saveStore}
            disabled={savingStore}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {savingStore ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {t("common.save")}
          </button>
        </div>

        <ShortcutLink
          to="/painel/conversor"
          icon={ArrowLeftRight}
          title={t("panel.dashboard.shortcutConverter")}
          text={t("panel.dashboard.converterText")}
        />
        <ShortcutLink
          to="/painel/qr-code"
          icon={QrCode}
          title={t("qrCode.title")}
          text={t("qrCode.shortcutText")}
        />
        <PasswordLink to="/painel/senha" />
      </nav>
    </div>
  );
}

function PasswordLink({ to }: { to: string }) {
  const { t } = useI18n();

  return (
    <Link
      to={to}
      className="btn-elevated btn-shimmer group fixed bottom-24 right-[max(1rem,calc((100vw-30rem)/2+1rem))] z-40 flex items-center gap-2 overflow-hidden rounded-full py-3 pl-4 pr-5 text-white shadow-[0_2px_4px_rgb(0_0_0/0.08),0_8px_20px_-6px_var(--primary-glow)] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
      style={{
        background: "linear-gradient(135deg, #8b5cf6 0%, #a78bfa 50%, #c4b5fd 100%)",
      }}
    >
      <KeyboardIcon className="size-4 shrink-0" />
      <span className="text-sm font-semibold">{t("panel.dashboard.resetPassword")}</span>
    </Link>
  );
}

function ShortcutLink({
  to,
  icon: Icon,
  title,
  text,
  badge = 0,
  badgeLabel,
}: {
  to: string;
  icon: typeof Package;
  title: string;
  text: string;
  badge?: number;
  badgeLabel?: string;
}) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
      <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
        <Icon className="size-5" />
        {badge > 0 && (
          <span
            className="absolute -right-1.5 -top-1.5 grid min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-[18px] text-destructive-foreground shadow-sm"
            aria-label={`${badge} ${badgeLabel ?? ""}`.trim()}
          >
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{text}</span>
      </span>
      <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

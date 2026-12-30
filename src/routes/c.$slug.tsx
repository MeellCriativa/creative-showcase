import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  Copy,
  Handshake,
  LayoutGrid,
  Loader2,
  MessageCircle,
  Minus,
  Package,
  Play,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { supabase, getSupabaseError } from "@/integrations/supabase/client";
import { CartIcon } from "@/components/CartIcons";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { DraggableWhatsappButton } from "@/components/DraggableWhatsappButton";
import { InventoryStatusBadge } from "@/components/InventoryStatusBadge";
import { PublicLegalFooter } from "@/components/PublicLegalFooter";
import { StorefrontBannerCarousel } from "@/components/StorefrontBannerCarousel";
import { StorefrontHighlights } from "@/components/StorefrontHighlights";
import { writeToClipboard } from "@/lib/clipboard";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import { useCurrencyRates } from "@/hooks/useRates";
import { LanguageSelector, useI18n, type MessageKey } from "@/i18n";
import {
  countdownParts,
  formatCountdown,
  PAYMENT_WINDOW_MS,
  parseCheckoutConfig,
  type CheckoutBannerConfig,
  type TestimonialConfig,
} from "@/lib/checkoutConfig";
import {
  buildWhatsappMessage,
  finalPrice,
  getFontFamily,
  whatsappLink,
  PAYMENT_METHODS,
  DELIVERY_METHODS,
  DIGITAL_DELIVERY_METHOD,
  formatCep,
  isValidCep,
  type Banner,
  type CatalogHighlight,
  normalizeVariationGroups,
  type Catalog,
  type Category,
  type Product,
  type ShippingQuote,
  type CustomerAddress,
} from "@/lib/catalog";
import {
  CURRENCIES,
  convertAmount,
  formatMoney,
  fromMinorUnits,
  resolveStoreCurrency,
  toMinorUnits,
} from "@/lib/currency";
import {
  createPixOrder,
  declarePixPaid,
  getPixConfig,
  getPixOrderStatus,
  type PixOrderResult,
  type PixPublicConfig,
} from "@/lib/pixManual";
import {
  IMAGE_WIDTHS,
  imageFallback,
  optimizedImageSrcSet,
  optimizedImageUrl,
  publicImageUrl,
} from "@/lib/imageUrls";
import { socialPreviewUrl } from "@/lib/socialPreview";
import { resolveStoreSocialLinks } from "@/lib/storeSocialLinks";
import {
  AGENDA_CREATOR_PRODUCT_ID,
  isValidDirectCheckoutTarget,
  parseProductCheckoutParams,
} from "@/lib/productLinks";
import {
  parseAffiliateAttribution,
  readStoredAffiliateAttribution,
  resolveAffiliateAttribution,
} from "@/lib/affiliateAttribution";
import {
  parseStoreAffiliateAttribution,
  readStoredStoreAffiliateAttribution,
  resolveStoreAffiliateAttribution,
} from "@/lib/storeAffiliateAttribution";
import { notifySellerAboutOrder } from "@/lib/sellerNotifications";
import { buildProductGallery } from "@/lib/productVideoPure";
import { productVideoPosterUrl, productVideoUrl } from "@/lib/productVideoStorage";
import { normalizeCategoryFilterOrder, STOREFRONT_FILTER_IDS } from "@/lib/categoryFilterOrder";
import type { PublicProductInventory } from "@/lib/inventory";
import { SITE_OG_IMAGE, SITE_OG_IMAGE_ALT, SITE_URL } from "@/lib/site";
import { getShippingAvailability, quoteShipping } from "@/lib/shipping";
import {
  createPayment,
  createSecureOrder,
  getPaymentStatus,
  isVisiblePaymentProvider,
  listPaymentMethods,
  PROVIDER_LABELS,
  validateCoupon,
  type PaymentProviderKey,
  type PublicPaymentMethod,
} from "@/lib/payments";

const PRODUCT_QUERY_COLUMNS =
  "id,catalog_id,category_id,name,description,price,sale_price,coupon_active,coupon_code,coupon_discount_percent,coupon_price_option_id,affiliate_enabled,affiliate_commission_percent,images,variations,available,is_new,is_bestseller,position,created_at,updated_at,price_options,weight_grams,length_cm,width_cm,height_cm,product_type,digital_file_path,digital_file_name,digital_file_mime,digital_file_size,digital_file_checksum,digital_instructions,digital_link_ttl_minutes,digital_max_downloads,additional_info,digital_delivery_mode,checkout_enabled,checkout_desktop_config,checkout_mobile_config,video_path,video_poster_path,video_position,video_size_bytes,video_checksum";
const PRODUCT_QUERY_COLUMNS_WITHOUT_VIDEO =
  "id,catalog_id,category_id,name,description,price,sale_price,coupon_active,coupon_code,coupon_discount_percent,coupon_price_option_id,affiliate_enabled,affiliate_commission_percent,images,variations,available,is_new,is_bestseller,position,created_at,updated_at,price_options,weight_grams,length_cm,width_cm,height_cm,product_type,digital_file_path,digital_file_name,digital_file_mime,digital_file_size,digital_file_checksum,digital_instructions,digital_link_ttl_minutes,digital_max_downloads,additional_info,digital_delivery_mode,checkout_enabled,checkout_desktop_config,checkout_mobile_config";

/**
 * Lojas em produção podem estar em um schema anterior, sem as colunas de
 * personalização de checkout. Nesse caso repetimos a consulta sem elas para
 * que o catálogo continue abrindo; os campos ausentes viram `undefined` e
 * já têm fallback no componente.
 */
const PRODUCT_QUERY_COLUMNS_LEGACY =
  "id,catalog_id,category_id,name,description,price,sale_price,images,variations,available,is_new,is_bestseller,position,created_at,updated_at,price_options,weight_grams,length_cm,width_cm,height_cm,product_type,digital_file_path,digital_file_name,digital_file_mime,digital_file_size,digital_file_checksum,digital_instructions,digital_link_ttl_minutes,digital_max_downloads";

function isAffiliateAttributionColumnMissing(error: unknown): boolean {
  const value = error as { code?: string; message?: string } | null;
  const message = String(value?.message ?? "");
  return (
    (value?.code === "42703" || value?.code === "PGRST204") &&
    /affiliate_(ref|click_id)/i.test(message)
  );
}

function canPurchaseProduct(product: Product): boolean {
  return product.available && (product.inventory?.can_purchase ?? true);
}

function activeCouponPercent(
  product: Product,
  selectedPriceOptionId?: string | null,
): number | null {
  const percent = Number(product.coupon_discount_percent);
  if (
    !product.coupon_active ||
    !/^[A-Z0-9_-]{3,32}$/i.test(String(product.coupon_code ?? "").trim()) ||
    !Number.isInteger(percent) ||
    percent < 1 ||
    percent > 90
  ) {
    return null;
  }
  const scopedOptionId = String(product.coupon_price_option_id ?? "").trim();
  if (!scopedOptionId) return percent;
  const scopedOptionExists = product.price_options?.some((option) => option.id === scopedOptionId);
  return scopedOptionExists && scopedOptionId === selectedPriceOptionId ? percent : null;
}

function couponOption(product: Product): Product["price_options"][number] | null {
  const optionId = String(product.coupon_price_option_id ?? "").trim();
  return optionId
    ? (product.price_options?.find((option) => option.id === optionId) ?? null)
    : null;
}

function couponPrice(price: number, percent: number, currency: string): number {
  const minor = toMinorUnits(price, currency);
  const discount = Math.min(Math.max(0, minor - 1), Math.round((minor * percent) / 100));
  return fromMinorUnits(minor - discount, currency);
}

export const Route = createFileRoute("/c/$slug")({
  loader: async ({ params }) => {
    const columns = "store_name, store_description, logo_url, cover_url";
    try {
      const { data: catalog, error } = await supabase
        .from("catalogs_public")
        .select(`${columns}, share_image_url`)
        .eq("slug", params.slug)
        .maybeSingle();
      if (!error) return { catalog };
      // Homologação/projetos sem a migração ainda abrem normalmente.
      if (!error.message.includes("share_image_url")) return { catalog: null };
      const { data: legacy } = await supabase
        .from("catalogs_public")
        .select(columns)
        .eq("slug", params.slug)
        .maybeSingle();
      return { catalog: legacy ? { ...legacy, share_image_url: null } : null };
    } catch {
      return { catalog: null };
    }
  },
  head: ({ params, loaderData }) => {
    const catalog = loaderData?.catalog;
    const title = catalog?.store_name
      ? `${catalog.store_name} — Vitrine Criativa`
      : `Catálogo ${params.slug} — Vitrine Criativa`;
    const description =
      catalog?.store_description ||
      "Escolha seus produtos e finalize o pedido direto pelo WhatsApp.";
    // A imagem de compartilhamento tem prioridade sobre capa/logo: é a única
    // que o lojista escolhe pensando no preview de 1200x630 das redes sociais.
    const shareImage = publicImageUrl(catalog?.share_image_url);
    const ogImage =
      shareImage ||
      publicImageUrl(catalog?.cover_url) ||
      publicImageUrl(catalog?.logo_url) ||
      SITE_OG_IMAGE;
    const storeName = catalog?.store_name || title;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: storeName },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        // Sem o canonical por loja, redes sociais associam o preview da vitrine
        // à homepage e reaproveitam o cache da imagem genérica.
        {
          property: "og:url",
          content: socialPreviewUrl(`${SITE_URL}/c/${params.slug}`, ogImage),
        },
        { property: "og:image", content: ogImage },
        { property: "og:image:alt", content: storeName },
        ...(shareImage
          ? [
              { property: "og:image:type", content: "image/jpeg" },
              { property: "og:image:width", content: "1200" },
              { property: "og:image:height", content: "630" },
            ]
          : []),
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: storeName },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: ogImage },
      ],
    };
  },
  component: PublicCatalog,
});

type CartItem = {
  key: string;
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  variation?: string | undefined;
  image?: string | undefined;
  product_type?: "fisico" | "digital" | null;
  weight_grams?: number | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  priceOptionId?: string | null;
  affiliate_link_code?: string | null;
  affiliate_link_clicked_at?: string | null;
};

/**
 * Filtros fixos da vitrine.
 *
 * `id` é o valor interno usado no estado (não muda com o idioma); `key` é a
 * chave de tradução resolvida no render.
 */
const FILTERS: { id: string; key: MessageKey }[] = [
  { id: STOREFRONT_FILTER_IDS[0], key: "catalog.filters.all" },
  { id: STOREFRONT_FILTER_IDS[1], key: "catalog.filters.new" },
  { id: STOREFRONT_FILTER_IDS[2], key: "catalog.filters.bestsellers" },
  { id: STOREFRONT_FILTER_IDS[3], key: "catalog.filters.sales" },
];

const AGENDA_CREATOR_SALES_URL = "https://agendacreator.lovable.app/agenda-creator-pro";

/** Rótulos do sistema das formas de entrega (o valor gravado no banco não muda). */
const DELIVERY_LABEL_KEYS: Record<string, MessageKey> = {
  local_pickup: "catalog.deliveryMethods.localPickup",
  local_delivery: "catalog.deliveryMethods.localDelivery",
  melhor_envio: "catalog.deliveryMethods.melhorEnvio",
  digital_email: "catalog.deliveryMethods.digitalEmail",
};

/** Rótulos do sistema das formas de pagamento. */
const PAYMENT_LABEL_KEYS: Record<string, MessageKey> = {
  pix: "catalog.paymentMethods.pix",
  credit_card: "catalog.paymentMethods.creditCard",
  debit_card: "catalog.paymentMethods.debitCard",
  pix_auto: "catalog.paymentMethods.pixAuto",
  cash: "catalog.paymentMethods.cash",
};

type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

/** Rótulo traduzido de uma forma de entrega; cai no rótulo original se desconhecida. */
function deliveryMethodLabel(key: string, t: Translate, fallback?: string | undefined) {
  const labelKey = DELIVERY_LABEL_KEYS[key];
  if (labelKey) return t(labelKey);
  const digital = DIGITAL_DELIVERY_METHOD.key === key ? DIGITAL_DELIVERY_METHOD : null;
  return fallback ?? digital?.label ?? DELIVERY_METHODS.find((d) => d.key === key)?.label ?? key;
}

/** Ícone de uma forma de entrega (inclui a entrega digital por e-mail). */
function deliveryMethodIcon(key: string) {
  if (key === DIGITAL_DELIVERY_METHOD.key) return DIGITAL_DELIVERY_METHOD.icon;
  return DELIVERY_METHODS.find((d) => d.key === key)?.icon ?? "📦";
}

/** Rótulo traduzido de uma forma de pagamento; cai no rótulo original se desconhecida. */
function paymentMethodLabel(key: string, t: Translate, fallback?: string | undefined) {
  const labelKey = PAYMENT_LABEL_KEYS[key];
  if (labelKey) return t(labelKey);
  return fallback ?? PAYMENT_METHODS.find((m) => m.key === key)?.label ?? key;
}

const LOGO_SIZES: Record<string, string> = {
  pequena: "size-12",
  medio: "size-16",
  grande: "size-36",
};

/** Pedido aguardando confirmação no retorno do provedor. */
const PENDING_PAYMENT_KEY = "vc_pending_payment";

type PaymentReturnState = {
  status: "checking" | "settled" | "failed" | "pending";
  provider: PaymentProviderKey | null;
};

type PendingPayment = {
  orderId: string;
  token: string;
  provider?: PaymentProviderKey;
  at?: number;
  /** ISO absoluto: sobrevive a recarregar a página e ao retorno do provedor. */
  expiresAt?: string;
};

function readPendingPayment(): PendingPayment | null {
  try {
    const raw = sessionStorage.getItem(PENDING_PAYMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingPayment;
    if (!parsed?.orderId || !parsed?.token) return null;
    // Descarta pedidos antigos (24h) para não consultar token expirado.
    if (parsed.at && Date.now() - parsed.at > 24 * 60 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function clearPendingPayment() {
  try {
    sessionStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
    /* ignore */
  }
}

/** Lembrete do Pix após fechar a janela de pagamento. */
const PIX_REMINDER_KEY = "vc_pix_reminder";

type PixReminder = {
  orderId: string;
  token: string;
  keyValue: string | null;
  keyType: string | null;
  holderName: string | null;
  total: number;
  expiresAt: string;
  declared?: boolean;
  at: number;
};

function readPixReminder(): PixReminder | null {
  try {
    const raw = sessionStorage.getItem(PIX_REMINDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PixReminder;
    if (!parsed?.orderId || !parsed?.token || !parsed?.expiresAt) return null;
    if (Date.now() - (parsed.at ?? 0) > 24 * 60 * 60 * 1000) {
      sessionStorage.removeItem(PIX_REMINDER_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function savePixReminder(reminder: PixReminder | null) {
  try {
    if (reminder) sessionStorage.setItem(PIX_REMINDER_KEY, JSON.stringify(reminder));
    else sessionStorage.removeItem(PIX_REMINDER_KEY);
  } catch {
    /* ignore */
  }
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement("textarea");
    field.value = value;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
}

function PixReminderCard({
  reminder,
  onDismiss,
  onUpdate,
  onNewOrder,
}: {
  reminder: PixReminder;
  onDismiss: () => void;
  onUpdate: (patch: Partial<PixReminder>) => void;
  onNewOrder: () => void;
}) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const countdown = countdownParts(reminder.expiresAt, now);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const status = await getPixOrderStatus(reminder.orderId, reminder.token);
      if (!active || !status.success) return;
      if (status.payment_status === "approved" || status.payment_status === "cancelled") {
        onDismiss();
      } else if (!reminder.declared && status.pix_declared_at) {
        onUpdate({ declared: true });
      }
    };
    void check();
    const id = window.setInterval(() => void check(), 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [reminder.orderId, reminder.token, reminder.declared, onDismiss, onUpdate]);

  async function copyKey() {
    if (!reminder.keyValue) return;
    await copyText(reminder.keyValue);
    setCopied(true);
    toast.success(t("catalog.pix.copied"));
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <aside
      className="fixed bottom-20 left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-primary/30 bg-card/95 p-3 shadow-2xl backdrop-blur sm:bottom-6 sm:left-6 sm:translate-x-0"
      aria-label={t("catalog.pix.reminderTitle")}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
            <span aria-hidden>⚡</span> {t("catalog.pix.reminderTitle")}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("catalog.pix.reminderHint")}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("common.close")}
          className="grid size-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div
        className={`mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
          countdown.expired
            ? "bg-amber-500/15 text-amber-800"
            : "bg-[var(--shop-accent)] text-foreground"
        }`}
        role="status"
        aria-live="polite"
      >
        <span className="min-w-0">
          {reminder.declared
            ? t("catalog.pix.declared")
            : countdown.expired
              ? t("catalog.paymentCountdown.expired")
              : t("catalog.paymentCountdown.running", {
                  time: formatCountdown(countdown.total),
                })}
        </span>
        {!reminder.declared && !countdown.expired && (
          <span className="shrink-0 font-mono text-sm font-bold tabular-nums">
            {formatCountdown(countdown.total)}
          </span>
        )}
      </div>

      {reminder.keyValue && (
        <div className="mt-2 rounded-xl border border-border bg-background/70 p-2.5 text-center">
          <p className="text-[11px] font-semibold text-muted-foreground">
            {t("catalog.pix.keyTitle")} ({reminder.keyType})
          </p>
          <p className="mt-0.5 break-all font-mono text-xs font-bold text-foreground">
            {reminder.keyValue}
          </p>
          <button
            type="button"
            onClick={() => void copyKey()}
            className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition-all active:scale-[0.98] ${
              copied ? "bg-emerald-500 text-white" : "text-white shadow-md hover:brightness-110"
            }`}
            style={copied ? undefined : { background: "var(--shop-primary)" }}
          >
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? t("catalog.pix.copied") : t("catalog.pix.copyKey")}
          </button>
        </div>
      )}

      {countdown.expired && (
        <button
          type="button"
          onClick={onNewOrder}
          className="mt-2 w-full rounded-xl border border-[var(--shop-primary)] py-2 text-xs font-bold text-[var(--shop-primary)]"
        >
          {t("catalog.paymentCountdown.newOrder")}
        </button>
      )}
    </aside>
  );
}

function PublicCatalog() {
  const { slug } = Route.useParams();
  const [storeAffiliateAttribution] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      return resolveStoreAffiliateAttribution(slug, window.location.search, window.localStorage);
    } catch {
      return parseStoreAffiliateAttribution(window.location.search);
    }
  });
  const [affiliateAttribution] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      return resolveAffiliateAttribution(slug, window.location.search, window.localStorage);
    } catch {
      return parseAffiliateAttribution(window.location.search);
    }
  });
  const { user } = useAuth();
  const { t, tp } = useI18n();
  /**
   * O efeito de retorno do pagamento tem `[]` como dependência (não pode
   * reiniciar quando o idioma muda), então lê sempre o `t` mais recente.
   */
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const [filter, setFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartBump, setCartBump] = useState(0);
  // Quem volta do checkout não deve ver a capa de boas-vindas de novo.
  const [entryOverride, setEntryOverride] = useState<boolean | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("payment") === "return" ? true : null;
  });
  const [paymentReturn, setPaymentReturn] = useState<PaymentReturnState | null>(null);
  /** Contador de 5 minutos do Mercado Pago, persistido no sessionStorage. */
  const [paymentDeadline, setPaymentDeadline] = useState<string | null>(null);
  const [paymentNow, setPaymentNow] = useState(() => Date.now());
  /** Lembrete flutuante do Pix: continua após fechar a janela de pagamento. */
  const [pixReminder, setPixReminder] = useState<PixReminder | null>(() => readPixReminder());
  const updatePixReminder = useCallback((reminder: PixReminder | null) => {
    setPixReminder((current) => {
      const next = reminder ? ({ ...current, ...reminder } as PixReminder) : null;
      savePixReminder(next);
      return next;
    });
  }, []);
  const dismissPixReminder = useCallback(() => updatePixReminder(null), [updatePixReminder]);
  const patchPixReminder = useCallback((patch: Partial<PixReminder>) => {
    setPixReminder((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      savePixReminder(next);
      return next;
    });
  }, []);
  /** Link direto recebido pelo comprador (produto e, opcionalmente, valor). */
  const [deepLink, setDeepLink] = useState<{
    productId: string;
    priceOptionId: string | null;
  } | null>(null);
  const [directCheckoutActive, setDirectCheckoutActive] = useState(false);
  const [directCheckoutError, setDirectCheckoutError] = useState(false);
  const handledDeepLink = useRef<string | null>(null);
  /** Moeda escolhida pelo comprador; `null` = usar a moeda da loja. */
  const [displayCurrency, setDisplayCurrency] = useState<string | null>(null);
  const currencyChosenByBuyer = useRef(false);
  const ratesQuery = useCurrencyRates();

  const {
    data,
    isLoading,
    error: queryError,
  } = useQuery({
    queryKey: ["public-catalog", slug],
    queryFn: async () => {
      const connError = getSupabaseError();
      if (connError) {
        console.error("[catalog] supabase init error:", connError);
        throw new Error(t("catalog.errors.supabaseConfig"));
      }

      const { data: catalog, error } = await supabase
        .from("catalogs_public")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (error) {
        console.error("[catalog] query error:", JSON.stringify(error));
        throw error;
      }
      if (!catalog) {
        console.warn("[catalog] no catalog found for slug:", slug);
        return null;
      }
      const catalogId = String(catalog.id);
      const fetchProducts = async () => {
        const full = await supabase
          .from("products")
          .select(PRODUCT_QUERY_COLUMNS)
          .eq("catalog_id", catalogId)
          .order("position")
          .order("created_at");
        if (
          !full.error ||
          !/42703|PGRST204|does not exist|schema cache/i.test(full.error.message)
        ) {
          return full;
        }

        const withoutVideo = await supabase
          .from("products")
          .select(PRODUCT_QUERY_COLUMNS_WITHOUT_VIDEO)
          .eq("catalog_id", catalogId)
          .order("position")
          .order("created_at");
        if (
          !withoutVideo.error ||
          !/42703|PGRST204|does not exist|schema cache/i.test(withoutVideo.error.message)
        ) {
          console.warn(
            "[catalog] campos de vídeo indisponíveis; mantendo a galeria de imagens:",
            full.error.message,
          );
          return withoutVideo;
        }

        console.warn("[catalog] schema antigo detectado, consultando colunas básicas:", full.error.message);
        return supabase
          .from("products")
          .select(PRODUCT_QUERY_COLUMNS_LEGACY)
          .eq("catalog_id", catalogId)
          .order("position")
          .order("created_at");
      };
      const [
        { data: categories },
        { data: products },
        { data: banners },
        inventoryResult,
        highlightsResult,
      ] = await Promise.all([
        supabase
          .from("categories")
          .select("*")
          .eq("catalog_id", catalogId)
          .order("position")
          .order("created_at")
          .order("id"),
        fetchProducts(),
        supabase.from("banners").select("*").eq("catalog_id", catalogId).order("position"),
        supabase.rpc("get_public_product_inventory", { p_catalog_id: catalogId }),
        supabase
          .from("catalog_highlights")
          .select("id,catalog_id,title,image_url,image_urls,product_id,position,is_active,created_at")
          .eq("catalog_id", catalogId)
          .eq("is_active", true)
          .order("position"),
      ]);
      if (inventoryResult.error) {
        console.warn("[catalog] estoque público indisponível:", inventoryResult.error.message);
      }
      if (highlightsResult.error) {
        console.warn("[catalog] destaques públicos indisponíveis:", highlightsResult.error.message);
      }
      const inventoryByProduct = new Map(
        ((inventoryResult.data ?? []) as PublicProductInventory[]).map((row) => [
          row.product_id,
          row,
        ]),
      );
      return {
        catalog: catalog as unknown as Catalog,
        categories: (categories ?? []) as Category[],
        products: ((products ?? []) as unknown as Product[]).map((product) => ({
          ...product,
          inventory: inventoryByProduct.get(product.id) ?? null,
        })),
        banners: (banners ?? []) as Banner[],
        highlights: (highlightsResult.data ?? []) as unknown as CatalogHighlight[],
      };
    },
    retry: 1,
    staleTime: 15_000,
  });

  const catalog = data?.catalog;
  const highlights = data?.highlights ?? [];
  const storefrontFilterOrder = useMemo(
    () =>
      normalizeCategoryFilterOrder(
        catalog?.category_filter_order,
        (data?.categories ?? []).map((category) => category.id),
      ),
    [catalog?.category_filter_order, data?.categories],
  );
  const activeFilter = filter ?? storefrontFilterOrder[0] ?? "all";

  /** Moeda da loja (lojas antigas = BRL): usada em cálculos, pedidos e cobrança. */
  const currency = resolveStoreCurrency(catalog?.currency);

  useEffect(() => {
    if (!catalog || currencyChosenByBuyer.current) return;
    setDisplayCurrency(resolveStoreCurrency(catalog.currency));
  }, [catalog]);

  const rates = ratesQuery.data?.ok ? ratesQuery.data.rates : null;
  const unavailableCurrencyCodes = useMemo(
    () => (rates ? CURRENCIES.filter((c) => !(c.code in rates)).map((c) => c.code) : []),
    [rates],
  );
  const selectedCurrency = displayCurrency ?? currency;
  const conversionAvailable =
    selectedCurrency === currency || !!(rates && rates[currency] && rates[selectedCurrency]);
  /**
   * Formatação para exibição: converte o valor da moeda da loja para a moeda
   * escolhida pelo comprador. Nunca altera preços gravados nem valores de
   * cobrança — o pagamento continua na moeda da loja.
   */
  const money = useCallback(
    (value: number) => {
      if (selectedCurrency === currency) return formatMoney(value, currency);
      const converted = convertAmount(value, currency, selectedCurrency, rates);
      return formatMoney(
        converted ? converted.value : value,
        converted ? selectedCurrency : currency,
      );
    },
    [selectedCurrency, currency, rates],
  );

  useEffect(() => {
    if (!catalog) return;
    if (user && user.id === catalog.user_id) return;
    const visitKey = `vc_visit_${catalog.id}`;
    try {
      const stored = localStorage.getItem(visitKey);
      if (stored) {
        const ts = Number(stored);
        if (Date.now() - ts < 30 * 60 * 1000) return;
      }
    } catch {
      /* ignore */
    }
    supabase
      .from("catalog_visits")
      .insert({ catalog_id: catalog.id })
      .then(() => {
        try {
          localStorage.setItem(visitKey, String(Date.now()));
        } catch {
          /* ignore */
        }
      })
      .then(
        () => {},
        () => {
          /* silent */
        },
      );
  }, [catalog, user]);

  useEffect(() => {
    if (!catalog) return;
    const shareImage = publicImageUrl(catalog.share_image_url);
    const ogImage =
      shareImage ||
      publicImageUrl(catalog.cover_url) ||
      publicImageUrl(catalog.logo_url) ||
      SITE_OG_IMAGE;
    const storeUrl = `${SITE_URL}/c/${catalog.slug}`;
    const setMeta = (key: string, content: string, attr: "property" | "name" = "property") => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };
    setMeta("og:title", catalog.store_name);
    setMeta(
      "og:description",
      catalog.store_description || `Catálogo ${catalog.store_name} — Vitrine Criativa`,
    );
    setMeta("og:url", socialPreviewUrl(storeUrl, ogImage));
    setMeta("og:image", ogImage);
    setMeta("og:image:alt", catalog.store_name);
    setMeta("twitter:image", ogImage, "name");
    if (shareImage) {
      setMeta("og:image:type", "image/jpeg");
      setMeta("og:image:width", "1200");
      setMeta("og:image:height", "630");
    }
    document.title = `${catalog.store_name} — Vitrine Criativa`;
    return () => {
      setMeta("og:title", "Catálogo digital — Vitrine Criativa");
      setMeta("og:description", "Escolha seus produtos e finalize o pedido direto pelo WhatsApp.");
      setMeta("og:url", SITE_URL);
      setMeta("og:image", SITE_OG_IMAGE);
      setMeta("og:image:alt", SITE_OG_IMAGE_ALT);
      setMeta("og:image:type", "image/jpeg");
      setMeta("og:image:width", "1200");
      setMeta("og:image:height", "630");
      setMeta("twitter:image", SITE_OG_IMAGE, "name");
      document.title = "Vitrine Criativa";
    };
  }, [catalog]);

  /** Link antigo abre a ficha; checkout=1 adiciona e abre o carrinho. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const { productId, priceOptionId, directCheckout } = parseProductCheckoutParams(
      window.location.search,
    );
    if (!data) return;
    if (!productId) {
      if (directCheckout) {
        const key = "direct-checkout|missing-product";
        if (handledDeepLink.current === key) return;
        handledDeepLink.current = key;
        setDirectCheckoutError(true);
        setEntryOverride(true);
      }
      return;
    }
    const key = `${directCheckout ? "checkout" : "product"}|${productId}|${priceOptionId ?? ""}`;
    if (handledDeepLink.current === key) return;
    const product = data.products.find((item) => item.id === productId);
    handledDeepLink.current = key;
    if (directCheckout) {
      if (!isValidDirectCheckoutTarget(product ?? null, priceOptionId)) {
        setDirectCheckoutError(true);
        setEntryOverride(true);
        return;
      }
      const priceOption = priceOptionId
        ? (product!.price_options.find((option) => option.id === priceOptionId) ?? null)
        : null;
      const variation = priceOption
        ? t("catalog.product.priceOptionPrefix", { label: priceOption.label })
        : "";
      const item: CartItem = {
        key: `${product!.id}-${priceOption?.id ?? ""}-`,
        productId: product!.id,
        name: product!.name,
        unitPrice: priceOption ? Number(priceOption.price) : finalPrice(product!),
        quantity: 1,
        ...(variation ? { variation } : {}),
        ...(priceOption ? { priceOptionId: priceOption.id } : {}),
        image: product!.images?.[0],
        product_type: product!.product_type ?? null,
        weight_grams: product!.weight_grams,
        length_cm: product!.length_cm,
        width_cm: product!.width_cm,
        height_cm: product!.height_cm,
      };
      const alreadyInCart = cart.some((existing) => existing.key === item.key);
      if (!alreadyInCart) {
        setCart((current) =>
          current.some((existing) => existing.key === item.key) ? current : [...current, item],
        );
        toast.success(
          cart.length > 0
            ? t("catalog.toast.directCheckoutAddedWithExisting")
            : t("catalog.toast.addedToCart"),
        );
      } else {
        toast.info(t("catalog.toast.directCheckoutAlreadyInCart"));
      }
      setDirectCheckoutActive(true);
      setDirectCheckoutError(false);
      setDeepLink(null);
      setSelected(null);
      setEntryOverride(true);
      setCartOpen(true);
      return;
    }
    if (!product) return;
    setDeepLink({ productId, priceOptionId });
    setEntryOverride(true);
    setSelected(product);
  }, [cart, data, t]);

  /**
   * Confirmação no retorno do comprador (auditoria M6).
   *
   * Ao voltar do Mercado Pago a página consulta o status oficial —
   * inclusive pedindo uma verificação ao provedor (`refresh=1`) — em vez de
   * esperar o webhook. Se o webhook já chegou, a primeira consulta resolve.
   */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("payment") !== "return") return;

    const orderFromUrl = params.get("order") ?? "";
    const stored = readPendingPayment();
    const orderId = orderFromUrl || stored?.orderId || "";
    const token = stored?.token ?? "";
    const provider =
      ((stored?.provider ?? params.get("provider")) as PaymentProviderKey | null) ?? null;
    // Pedidos antigos sem `expiresAt` usam o horário de criação como referência.
    setPaymentDeadline(
      stored?.expiresAt ??
        (stored?.at ? new Date(stored.at + PAYMENT_WINDOW_MS).toISOString() : null),
    );

    // Limpa a URL para um refresh não reabrir o polling.
    try {
      const clean = new URL(window.location.href);
      ["payment", "provider", "order"].forEach((key) => clean.searchParams.delete(key));
      window.history.replaceState({}, "", clean.pathname + clean.search);
    } catch {
      /* ignore */
    }

    if (!orderId || !token) {
      setPaymentReturn({ status: "pending", provider });
      return;
    }

    setPaymentReturn({ status: "checking", provider });
    let cancelled = false;
    let timer = 0;
    let attempts = 0;

    const tick = async () => {
      attempts += 1;
      // Primeira consulta e depois a cada 3ª: verificação oficial sob demanda.
      const res = await getPaymentStatus({
        orderId,
        checkoutToken: token,
        refresh: attempts === 1 || attempts % 3 === 0,
      });
      if (cancelled) return;

      if (res.success && res.settled) {
        clearPendingPayment();
        setPaymentReturn({ status: "settled", provider });
        toast.success(tRef.current("catalog.toast.paymentConfirmed"));
        return;
      }
      if (res.success && res.failed) {
        clearPendingPayment();
        setPaymentReturn({ status: "failed", provider });
        toast.error(tRef.current("catalog.toast.paymentFailed"));
        return;
      }
      if (attempts >= 10) {
        // Não descartamos o token: o webhook pode chegar depois e a próxima
        // visita confirma o pagamento.
        setPaymentReturn({ status: "pending", provider });
        return;
      }
      timer = window.setTimeout(tick, 3000);
    };

    timer = window.setTimeout(tick, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  /** Atualiza o contador do retorno do provedor uma vez por segundo. */
  useEffect(() => {
    if (
      !paymentDeadline ||
      paymentReturn?.status === "settled" ||
      paymentReturn?.status === "failed"
    ) {
      return;
    }
    setPaymentNow(Date.now());
    const id = window.setInterval(() => setPaymentNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [paymentDeadline, paymentReturn?.status]);

  const paymentCountdown = countdownParts(paymentDeadline, paymentNow);
  const showPaymentCountdown =
    !!paymentDeadline &&
    (paymentReturn?.status === "checking" || paymentReturn?.status === "pending");

  /**
   * Métodos de pagamento online realmente habilitados nesta loja.
   *
   * A lista vem do backend (que confere conexão do vendedor + moeda). Se nada
   * estiver habilitado — ou se a função ainda não estiver disponível — o
   * checkout continua exatamente como antes (pedido pelo WhatsApp).
   */
  const { data: paymentMethods } = useQuery({
    queryKey: ["public-payment-methods", catalog?.id],
    enabled: !!catalog?.id,
    retry: 0,
    staleTime: 60_000,
    queryFn: async (): Promise<PublicPaymentMethod[]> => {
      const res = await listPaymentMethods({ catalogId: catalog!.id });
      return res.success && Array.isArray(res.methods)
        ? res.methods.filter((method) => isVisiblePaymentProvider(method.provider))
        : [];
    },
  });

  const { data: pixConfig } = useQuery<PixPublicConfig | null>({
    queryKey: ["public-pix-config", catalog?.id],
    enabled: !!catalog?.id,
    retry: 0,
    staleTime: 60_000,
    queryFn: async () => {
      const res = await getPixConfig({ catalogId: catalog!.id });
      return res.success ? res : null;
    },
  });

  /**
   * O frete é oferecido para produtos físicos quando a loja conectou o
   * Melhor Envio — mesmo que "Envio" não esteja marcado no painel.
   */
  const { data: shippingAvailable } = useQuery({
    queryKey: ["public-shipping-availability", catalog?.id],
    enabled: !!catalog?.id,
    retry: 0,
    staleTime: 60_000,
    queryFn: async () => {
      const res = await getShippingAvailability(catalog!.id);
      return !!res.available;
    },
  });

  const products = useMemo(() => {
    const all = data?.products ?? [];
    // `filter` guarda o id interno do filtro (ou o id da categoria), nunca o texto.
    if (activeFilter === "all") return all;
    if (activeFilter === "new") return all.filter((p) => p.is_new);
    if (activeFilter === "bestsellers") return all.filter((p) => p.is_bestseller);
    if (activeFilter === "sales") {
      return all.filter(
        (product) =>
          (product.sale_price != null && product.sale_price > 0) ||
          activeCouponPercent(product, product.coupon_price_option_id ?? null) !== null,
      );
    }
    return all.filter((p) => p.category_id === activeFilter);
  }, [data, activeFilter]);

  /**
   * Soma SEMPRE em unidades mínimas (centavos) para evitar artefatos de ponto
   * flutuante (ex.: 19.99 × 3 = 59.97000000000001) no total exibido e no total
   * gravado no pedido.
   */
  const total = useMemo(
    () =>
      fromMinorUnits(
        cart.reduce((sum, item) => sum + toMinorUnits(item.unitPrice, currency) * item.quantity, 0),
        currency,
      ),
    [cart, currency],
  );
  /** Frete escolhido no carrinho, para o botão flutuante mostrar o total final. */
  const [cartShippingCost, setCartShippingCost] = useState(0);
  const cartGrandTotal = useMemo(
    () =>
      fromMinorUnits(
        toMinorUnits(total, currency) + toMinorUnits(cartShippingCost, currency),
        currency,
      ),
    [total, cartShippingCost, currency],
  );
  // Pedido finalizado limpa o carrinho direto no pai: sem isso o frete antigo
  // continuaria somado no botão flutuante do próximo pedido.
  useEffect(() => {
    if (cart.length === 0) setCartShippingCost(0);
  }, [cart.length]);

  const count = cart.reduce((sum, item) => sum + item.quantity, 0);

  const withNativeAffiliateLink = useCallback(
    (item: CartItem): CartItem => {
      if (typeof window === "undefined") return item;
      if (item.affiliate_link_code && item.affiliate_link_clicked_at) return item;
      try {
        const saved = readStoredStoreAffiliateAttribution(
          slug,
          item.productId,
          window.localStorage,
        );
        const fromUrl =
          storeAffiliateAttribution?.productId === item.productId ? storeAffiliateAttribution : null;
        return {
          ...item,
          affiliate_link_code: saved?.linkCode ?? fromUrl?.linkCode ?? item.affiliate_link_code ?? null,
          affiliate_link_clicked_at:
            (saved ?? fromUrl)?.capturedAt != null
              ? new Date((saved ?? fromUrl)!.capturedAt).toISOString()
              : item.affiliate_link_clicked_at ?? null,
        };
      } catch {
        return item;
      }
    },
    [slug, storeAffiliateAttribution],
  );

  const addToCart = useCallback(
    (item: CartItem) => {
      const attributedItem = withNativeAffiliateLink(item);
      setCart((prev) => {
        const existing = prev.find((i) => i.key === attributedItem.key);
        if (existing) {
          return prev.map((i) =>
            i.key === attributedItem.key
              ? {
                  ...i,
                  quantity: i.quantity + attributedItem.quantity,
                  affiliate_link_code:
                    attributedItem.affiliate_link_code ?? i.affiliate_link_code ?? null,
                }
              : i,
          );
        }
        return [...prev, attributedItem];
      });
      setCartBump((b) => b + 1);
      setSelected(null);
      toast.success(t("catalog.toast.addedToCart"));
    },
    [t, withNativeAffiliateLink],
  );

  const buyNow = useCallback((item: CartItem) => {
    const attributedItem = withNativeAffiliateLink(item);
    setCart((prev) => {
      const existing = prev.find((current) => current.key === attributedItem.key);
      if (existing) {
        return prev.map((current) =>
          current.key === attributedItem.key
            ? {
                ...current,
                quantity: Math.max(current.quantity, attributedItem.quantity),
                affiliate_link_code:
                  attributedItem.affiliate_link_code ?? current.affiliate_link_code ?? null,
              }
            : current,
        );
      }
      return [...prev, attributedItem];
    });
    setCartBump((b) => b + 1);
    setCartShippingCost(0);
    setDirectCheckoutActive(true);
    setDirectCheckoutError(false);
    setSelected(null);
    setEntryOverride(true);
    setCartOpen(true);
  }, [withNativeAffiliateLink]);

  const changeQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setCart((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const finishOrder = useCallback(
    async (
      customerName: string,
      customerPhone: string,
      customerEmail: string,
      note: string,
      shipping: {
        deliveryMethod: string;
        shippingZip?: string;
        address?: CustomerAddress;
        quote?: ShippingQuote | null;
        shippingCost: number;
      },
      couponCodes: Record<string, string>,
      payment: { provider: PaymentProviderKey | "pix_manual" } | null,
    ): Promise<boolean | PixOrderResult> => {
      if (!catalog) return false;
      const couponCodeSummary = [...new Set(Object.values(couponCodes).filter(Boolean))].join(", ");
      let orderAffiliateAttribution = affiliateAttribution;
      if (typeof window !== "undefined") {
        try {
          orderAffiliateAttribution =
            readStoredAffiliateAttribution(slug, window.localStorage) ?? affiliateAttribution;
        } catch {
          // Preserve the URL attribution if browser storage is unavailable.
        }
      }
      const onlinePaymentAvailable = (paymentMethods?.length ?? 0) > 0 || !!pixConfig?.available;
      // Com pagamento online, o WhatsApp deixa de ser canal de finalização.
      if (!payment && onlinePaymentAvailable) {
        toast.error(t("catalog.errors.onlinePaymentRequired"));
        return false;
      }
      if (!payment && !catalog.whatsapp) {
        toast.error(t("catalog.errors.storeWithoutWhatsapp"));
        return false;
      }
      if (!customerName.trim()) {
        toast.error(t("catalog.errors.nameRequired"));
        return false;
      }

      const customerLine = customerName.trim()
        ? `${t("catalog.whatsapp.customerLabel")}: ${customerName.trim()}${customerPhone.trim() ? ` | ${t("catalog.whatsapp.phoneLabel")}: ${customerPhone.trim()}` : ""}${note.trim() ? `\n${t("catalog.whatsapp.noteLabel")}: ${note.trim()}` : ""}`
        : note.trim() || undefined;
      const shipAddress = shipping.address;
      const localShippingCost = Math.max(0, Number(shipping.shippingCost ?? 0));

      /** Mensagem do WhatsApp montada localmente (também usada no fallback). */
      const buildMessage = (
        subtotalValue: number,
        totalValue: number,
        shippingValue: number,
        coupon?: { code: string; discount: number } | null,
      ) =>
        buildWhatsappMessage(
          {
            storeName: catalog.store_name,
            currency,
            items: cart.map((i) => ({
              name: i.name,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              variation: i.variation,
            })),
            subtotal: subtotalValue,
            total: totalValue,
            shipping: {
              ...(shipping.deliveryMethod ? { deliveryMethod: shipping.deliveryMethod } : {}),
              ...(shipping.quote?.name ? { serviceName: shipping.quote.name } : {}),
              ...(shippingValue ? { cost: shippingValue } : {}),
              ...(shipping.quote?.delivery_text
                ? { etaText: shipping.quote.delivery_text }
                : shipping.deliveryMethod === "local_delivery"
                  ? { etaText: t("catalog.whatsapp.localDeliveryEta") }
                  : {}),
              ...(shipAddress
                ? {
                    address: {
                      street: shipAddress.street,
                      number: shipAddress.number,
                      complement: shipAddress.complement,
                      district: shipAddress.district,
                      city: shipAddress.city,
                      state: shipAddress.state,
                      ...(shipping.shippingZip
                        ? { zip: shipping.shippingZip.replace(/\D/g, "") }
                        : {}),
                    },
                  }
                : {}),
            },
            note: [
              customerLine,
              coupon
                ? `${t("catalog.cart.couponDiscount", { code: coupon.code })}: −${money(coupon.discount)}`
                : null,
            ]
              .filter(Boolean)
              .join("\n"),
          },
          {
            intro: t("catalog.whatsapp.message.intro"),
            product: t("catalog.whatsapp.message.product"),
            variation: t("catalog.whatsapp.message.variation"),
            quantity: t("catalog.whatsapp.message.quantity"),
            unitPrice: t("catalog.whatsapp.message.unitPrice"),
            subtotal: t("catalog.whatsapp.message.subtotal"),
            shippingDelivery: t("catalog.whatsapp.message.shippingDelivery"),
            service: t("catalog.whatsapp.message.service"),
            shippingCost: t("catalog.whatsapp.message.shippingCost"),
            estimatedDelivery: t("catalog.whatsapp.message.estimatedDelivery"),
            address: t("catalog.whatsapp.message.address"),
            zip: t("catalog.whatsapp.message.zip"),
            pickup: t("catalog.whatsapp.message.pickup"),
            localDeliveryEta: t("catalog.whatsapp.message.localDeliveryEta"),
            localDelivery: t("catalog.whatsapp.message.localDelivery"),
            orderTotal: t("catalog.whatsapp.message.orderTotal"),
            shippingIncluded: t("catalog.whatsapp.message.shippingIncluded"),
            closing: t("catalog.whatsapp.message.closing"),
          },
        );

      const openWhatsapp = (message: string) => {
        const url = whatsappLink(catalog.whatsapp!, message);
        const opened = window.open(url, "_blank");
        // Alguns navegadores bloqueiam window.open após uma chamada assíncrona.
        if (!opened) window.location.href = url;
      };

      /**
       * A função `payments` pode ainda não estar publicada no projeto Supabase.
       * Nesse caso (404 / função inexistente / rede) o pedido NÃO pode ser
       * perdido: ele é gravado direto no Supabase, exatamente como antes da
       * etapa de pagamentos, e o WhatsApp continua sendo aberto.
       *
       * Falhas de validação do backend (estoque, produto inexistente, etc.)
       * NÃO entram aqui — essas precisam ser mostradas ao comprador.
       */
      const isPaymentsBackendUnavailable = (result: { error?: string; code?: string }) => {
        const message = String(result.error ?? "");
        return (
          result.code === "NOT_FOUND" ||
          /status 404|not found|function was not found|erro de rede ao chamar o servidor/i.test(
            message,
          )
        );
      };

      /** Gravação direta (comportamento anterior à etapa 2). */
      const insertOrderDirectly = async (): Promise<"registered" | "stock_blocked" | "failed"> => {
        const directOrder: Record<string, unknown> = {
          catalog_id: catalog.id,
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim() || null,
          customer_email: customerEmail.trim().toLowerCase() || null,
          items: cart.map((i) => ({
            product_id: i.productId,
            name: i.name,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            variation: i.variation,
            price_option_id: i.priceOptionId ?? null,
            product_type: i.product_type ?? null,
            weight_grams: i.weight_grams ?? null,
            length_cm: i.length_cm ?? null,
            width_cm: i.width_cm ?? null,
            height_cm: i.height_cm ?? null,
            affiliate_link_code: i.affiliate_link_code ?? null,
            affiliate_link_clicked_at: i.affiliate_link_clicked_at ?? null,
          })),
          note: note.trim() || null,
          subtotal: total,
          total: fromMinorUnits(
            toMinorUnits(total, currency) + toMinorUnits(localShippingCost, currency),
            currency,
          ),
          status: "novo",
          currency,
          delivery_method: shipping.deliveryMethod || null,
          shipping_zip: shipping.shippingZip ? shipping.shippingZip.replace(/\D/g, "") : null,
          shipping_service: shipping.quote?.serviceId || null,
          shipping_service_name: shipping.quote?.name || null,
          shipping_cost: localShippingCost || null,
          shipping_eta_days: shipping.quote?.delivery_min ?? null,
          shipping_eta_text: shipping.quote?.delivery_text || null,
          customer_street: shipAddress?.street || null,
          customer_number: shipAddress?.number || null,
          customer_complement: shipAddress?.complement || null,
          customer_district: shipAddress?.district || null,
          customer_city: shipAddress?.city || null,
          customer_state: shipAddress?.state || null,
          ...(orderAffiliateAttribution
            ? {
                affiliate_ref: orderAffiliateAttribution.ref,
                affiliate_click_id: orderAffiliateAttribution.clickId,
              }
            : {}),
        };
        let { error } = await supabase.from("orders").insert(directOrder as never);
        if (error && isAffiliateAttributionColumnMissing(error) && affiliateAttribution) {
          const {
            affiliate_ref: _affiliateRef,
            affiliate_click_id: _affiliateClickId,
            ...legacyOrder
          } = directOrder;
          ({ error } = await supabase.from("orders").insert(legacyOrder as never));
          console.warn(
            "[checkout] attribution columns missing; referral was not persisted until the migration is applied",
          );
        }
        if (error) {
          if (String(error.message ?? "").includes("VC_STOCK_INSUFFICIENT")) {
            toast.error(t("catalog.inventory.stockChanged"));
            return "stock_blocked";
          }
          console.error("[checkout] gravação direta do pedido falhou:", error);
          return "failed";
        }
        // Não há SELECT público em orders: a função localiza o pedido recém-criado
        // pelo catálogo + nome do cliente e dispara o aviso ao vendedor.
        void notifySellerAboutOrder({ catalogId: catalog.id, customerName: customerName.trim() });
        return "registered";
      };

      // ── Pix manual: pedido + dados de pagamento sem provedor automático ───
      if (payment?.provider === "pix_manual") {
        const pixOrder = await createPixOrder({
          catalogId: catalog.id,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim() || null,
          customerEmail: customerEmail.trim().toLowerCase() || null,
          note: note.trim() || null,
          items: cart.map((i) => ({
            product_id: i.productId,
            quantity: i.quantity,
            variation: i.variation ?? null,
            price_option_id: i.priceOptionId ?? null,
            coupon_code: couponCodes[i.productId] ?? null,
            affiliate_link_code: i.affiliate_link_code ?? null,
            affiliate_link_clicked_at: i.affiliate_link_clicked_at ?? null,
          })),
          deliveryMethod: shipping.deliveryMethod || null,
          shippingZip: shipping.shippingZip ? shipping.shippingZip.replace(/\D/g, "") : null,
          shippingService: shipping.quote?.serviceId || null,
          address: shipping.address
            ? {
                street: shipping.address.street || null,
                number: shipping.address.number || null,
                complement: shipping.address.complement || null,
                district: shipping.address.district || null,
                city: shipping.address.city || null,
                state: shipping.address.state || null,
              }
            : null,
          affiliateRef: orderAffiliateAttribution?.ref ?? null,
          affiliateClickId: orderAffiliateAttribution?.clickId ?? null,
          couponCode: null,
        });
        if (!pixOrder.success || !pixOrder.order_id) {
          toast.error(String(pixOrder.error || t("catalog.pix.invalid")), { duration: 9000 });
          return false;
        }
        setCart([]);
        return pixOrder;
      }

      const created = await createSecureOrder({
        catalogId: catalog.id,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || null,
        customerEmail: customerEmail.trim().toLowerCase() || null,
        note: note.trim() || null,
        items: cart.map((i) => ({
          product_id: i.productId,
          quantity: i.quantity,
          variation: i.variation ?? null,
          price_option_id: i.priceOptionId ?? null,
          coupon_code: couponCodes[i.productId] ?? null,
          affiliate_link_code: i.affiliate_link_code ?? null,
          affiliate_link_clicked_at: i.affiliate_link_clicked_at ?? null,
        })),
        deliveryMethod: shipping.deliveryMethod || null,
        shippingZip: shipping.shippingZip ? shipping.shippingZip.replace(/\D/g, "") : null,
        shippingService: shipping.quote?.serviceId ?? null,
        address: shipping.address
          ? {
              street: shipping.address.street || null,
              number: shipping.address.number || null,
              complement: shipping.address.complement || null,
              district: shipping.address.district || null,
              city: shipping.address.city || null,
              state: shipping.address.state || null,
            }
          : null,
        affiliateRef: orderAffiliateAttribution?.ref ?? null,
        affiliateClickId: orderAffiliateAttribution?.clickId ?? null,
        couponCode: null,
      });

      if (!created.success || !created.order_id) {
        const reason = String(created.error || t("catalog.errors.orderNotRegistered"));

        // Sem confirmação server-side não aplicamos nem encaminhamos um
        // desconto por WhatsApp: o pedido precisa ser recriado após validar.
        if (couponCodeSummary) {
          toast.error(t("catalog.cart.couponBackendRequired"));
          return false;
        }

        /**
         * Backend de pagamentos ausente: grava o pedido direto no Supabase
         * (comportamento anterior à etapa 2) e segue para o WhatsApp, para que
         * o pedido continue aparecendo no painel do vendedor.
         */
        if (isPaymentsBackendUnavailable(created)) {
          // Quem escolheu pagar online nunca é redirecionado para o WhatsApp.
          if (payment) {
            toast.error(t("catalog.errors.paymentUnavailable"), { duration: 9000 });
            return false;
          }
          const registered = await insertOrderDirectly();
          if (registered === "registered") {
            const localTotal = fromMinorUnits(
              toMinorUnits(total, currency) + toMinorUnits(localShippingCost, currency),
              currency,
            );
            if (catalog.whatsapp) openWhatsapp(buildMessage(total, localTotal, localShippingCost));
            setCart([]);
            setCartOpen(false);
            return true;
          }
          if (registered === "stock_blocked") return false;
        }

        /**
         * Fallback do WhatsApp (auditoria A5).
         *
         * Se o backend não registrar o pedido, o comprador não pode ficar
         * travado. Abrimos o WhatsApp com a mensagem montada localmente e
         * deixamos explícito que o pedido NÃO entrou no painel — o vendedor
         * precisa cadastrá-lo manualmente.
         */
        if (!payment && catalog.whatsapp) {
          toast.warning(t("catalog.errors.whatsappFallback", { reason }), {
            duration: 12_000,
          });
          const localTotal = fromMinorUnits(
            toMinorUnits(total, currency) + toMinorUnits(localShippingCost, currency),
            currency,
          );
          openWhatsapp(buildMessage(total, localTotal, localShippingCost));
          setCart([]);
          setCartOpen(false);
          return true;
        }
        toast.error(reason, {
          duration: 9000,
        });
        return false;
      }

      // Valores oficiais devolvidos pelo backend.
      const subtotal = Number(created.subtotal ?? 0);
      const grandTotal = Number(created.total ?? 0);
      const serverShipping = Number(created.shipping_cost ?? 0);

      // ── Pagamento online ────────────────────────────────────────────────
      if (payment) {
        const returnUrl = `${window.location.origin}/c/${catalog.slug}?payment=return&provider=${payment.provider}&order=${created.order_id}`;
        const paid = await createPayment({
          orderId: created.order_id,
          checkoutToken: created.checkout_token,
          provider: payment.provider,
          returnUrl,
          cancelUrl: returnUrl,
        });

        if (!paid.success || !paid.checkout_url) {
          toast.error(String(paid.error || t("catalog.errors.paymentOpenFailed")), {
            duration: 9000,
          });
          return false;
        }

        /**
         * Guarda o token do pedido para o retorno do provedor.
         *
         * O token é de uso único: depois de criar a cobrança ele não serve mais
         * para pagar, mas continua servindo para CONSULTAR o status — é assim
         * que a página confirma o pagamento quando o comprador volta.
         */
        try {
          sessionStorage.setItem(
            PENDING_PAYMENT_KEY,
            JSON.stringify({
              orderId: created.order_id,
              token: created.checkout_token,
              provider: payment.provider,
              at: Date.now(),
              expiresAt: new Date(Date.now() + PAYMENT_WINDOW_MS).toISOString(),
            }),
          );
        } catch {
          /* navegador sem sessionStorage: o polling simplesmente não roda */
        }

        setCart([]);
        setCartOpen(false);
        window.location.href = String(paid.checkout_url);
        return true;
      }

      // ── Finalização pelo WhatsApp (apenas sem pagamento online) ────────
      if (payment) {
        toast.error(t("catalog.errors.paymentUnavailable"), { duration: 9000 });
        return false;
      }
      openWhatsapp(
        buildMessage(
          subtotal,
          grandTotal,
          serverShipping,
          created.coupon_code
            ? {
                code: created.coupon_code,
                discount: Number(created.discount_amount ?? 0),
              }
            : null,
        ),
      );

      setCart([]);
      setCartOpen(false);
      return true;
    },
    [
      affiliateAttribution,
      catalog,
      cart,
      currency,
      money,
      paymentMethods,
      pixConfig,
      slug,
      t,
      total,
    ],
  );

  if (isLoading) {
    return (
      <div className="app-shell grid place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (queryError) {
    return (
      <div className="app-shell grid place-items-center px-6 text-center">
        <p className="text-sm text-muted-foreground">{t("catalog.errors.loadCatalog")}</p>
        <p className="mt-4 w-full max-w-md break-all rounded-xl bg-muted p-3 text-xs text-muted-foreground">
          {queryError.message}
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="app-shell grid place-items-center px-6 text-center">
        <p className="text-sm text-muted-foreground">{t("catalog.errors.catalogNotFound")}</p>
      </div>
    );
  }

  const { catalog: loadedCatalog, categories, banners } = data;
  const socialLinks = resolveStoreSocialLinks(
    loadedCatalog.instagram_url,
    loadedCatalog.facebook_url,
  );
  const logoSizeClass = LOGO_SIZES[loadedCatalog.logo_size ?? "medio"] ?? "size-16";
  const logoJustify =
    loadedCatalog.logo_position === "esquerda"
      ? "flex-start"
      : loadedCatalog.logo_position === "direita"
        ? "flex-end"
        : "center";

  const primary = loadedCatalog.primary_color ?? "#8b5cf6";
  const accent = loadedCatalog.accent_color ?? "#f3eefc";
  const bgColor = loadedCatalog.background_color ?? "#FFFFFF";
  const whatsappColor = loadedCatalog.whatsapp_button_color ?? "#8b5cf6";
  const couponProducts = (data.products ?? []).filter(
    (product) =>
      canPurchaseProduct(product) &&
      activeCouponPercent(product, product.coupon_price_option_id ?? null) !== null,
  );
  const isOwner = user && user.id === loadedCatalog.user_id;
  /** Link aberto pelo painel ("Editar posição do WhatsApp"). */
  const waEditMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("wa_edit") === "1";
  const catalogHasPhysical = (data?.products ?? []).some((p) => p.product_type !== "digital");
  const configuredDeliveryMethods: string[] = Array.isArray(loadedCatalog.delivery_methods)
    ? loadedCatalog.delivery_methods
    : [];
  /** Produto físico + loja conectada no ME => CEP e frete disponíveis no checkout. */
  const deliveryMethods =
    shippingAvailable && catalogHasPhysical && !configuredDeliveryMethods.includes("melhor_envio")
      ? ["melhor_envio", ...configuredDeliveryMethods]
      : configuredDeliveryMethods;
  const activePayments = Array.isArray(loadedCatalog.payment_methods)
    ? PAYMENT_METHODS.filter((m) => (loadedCatalog.payment_methods as string[]).includes(m.key))
    : [];

  async function copyCouponCode(code: string) {
    if (await writeToClipboard(code)) toast.success(t("common.copied"));
    else toast.error(t("catalog.coupons.copyFailed"));
  }

  const theme = {
    "--shop-primary": primary,
    "--shop-accent": accent,
    "--shop-bg": bgColor,
  } as React.CSSProperties;

  const paymentProviderLabel = paymentReturn?.provider
    ? PROVIDER_LABELS[paymentReturn.provider]
    : t("catalog.paymentReturn.providerFallback");

  const pixReminderCard = pixReminder ? (
    <PixReminderCard
      reminder={pixReminder}
      onDismiss={dismissPixReminder}
      onUpdate={patchPixReminder}
      onNewOrder={() => setCartOpen(true)}
    />
  ) : null;

  const entered =
    entryOverride ?? (loadedCatalog.storefront_start_page === "products");

  if (!entered) {
    return (
      <>
        <WelcomePage
          catalog={loadedCatalog}
          banners={
            loadedCatalog.banner_enabled && banners.length > 0
              ? banners
              : []
          }
          bannerAutoplay={loadedCatalog.banner_autoplay ?? true}
          bannerInterval={loadedCatalog.banner_interval ?? 4}
          bannerIndicators={loadedCatalog.banner_indicators ?? true}
          highlights={highlights}
          products={data?.products ?? []}
          isOwner={!!isOwner}
          forceEditable={waEditMode}
          theme={theme}
          logoSizeClass={logoSizeClass}
          logoJustify={logoJustify}
          onEnter={() => setEntryOverride(true)}
          onOpenProduct={(product) => {
            setSelected(product);
            setEntryOverride(true);
          }}
        />
        {pixReminderCard}
      </>
    );
  }

  return (
    <div
      className="app-shell pb-[calc(8rem+env(safe-area-inset-bottom))]"
      style={{ ...theme, backgroundColor: bgColor }}
    >
      {pixReminderCard}
      {/* Seletor de idioma: barra fixa no topo direito, sobre a capa e sem
          bloquear cliques (o wrapper não captura eventos). */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-end px-4 pt-3">
        <div className="pointer-events-auto">
          <LanguageSelector align="end" />
        </div>
      </div>
      {/* Aviso de retorno do pagamento: `pt-12` mantém o texto abaixo do
          seletor de idioma fixo no topo. */}
      {paymentReturn && (
        <div className="px-5 pt-12">
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              paymentReturn.status === "settled"
                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                : paymentReturn.status === "failed"
                  ? "border-red-300 bg-red-50 text-red-900"
                  : paymentReturn.status === "pending"
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-primary/30 bg-primary/5 text-foreground"
            }`}
            role="status"
            aria-live="polite"
          >
            {paymentReturn.status === "checking" && (
              <span className="flex items-center gap-2">
                <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
                {t("catalog.paymentReturn.checking", { provider: paymentProviderLabel })}
              </span>
            )}
            {paymentReturn.status === "settled" && (
              <span>{t("catalog.paymentReturn.settled")}</span>
            )}
            {paymentReturn.status === "failed" && <span>{t("catalog.paymentReturn.failed")}</span>}
            {paymentReturn.status === "pending" && (
              <span>{t("catalog.paymentReturn.pending", { provider: paymentProviderLabel })}</span>
            )}
            {showPaymentCountdown && (
              <div
                className={`mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs ${
                  paymentCountdown.expired
                    ? "border border-amber-300 bg-amber-50 text-amber-900"
                    : "bg-white/70 text-foreground"
                }`}
                role="status"
                aria-live="polite"
              >
                <span>
                  {paymentCountdown.expired
                    ? t("catalog.paymentCountdown.expired")
                    : t("catalog.paymentCountdown.running", {
                        time: formatCountdown(paymentCountdown.total),
                      })}
                </span>
                {paymentCountdown.expired && (
                  <button
                    type="button"
                    onClick={() => {
                      clearPendingPayment();
                      setPaymentDeadline(null);
                      setPaymentReturn(null);
                    }}
                    className="shrink-0 font-semibold underline underline-offset-2"
                  >
                    {t("catalog.paymentCountdown.newOrder")}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <header className="relative">
        <div
          className="relative h-36 w-full bg-cover bg-center"
          style={{ backgroundColor: loadedCatalog.accent_color ?? "#f3eefc" }}
        >
          {loadedCatalog.cover_url && (
            <img
              src={
                optimizedImageUrl(loadedCatalog.cover_url, IMAGE_WIDTHS.card) ??
                loadedCatalog.cover_url
              }
              alt=""
              aria-hidden="true"
              loading="eager"
              decoding="async"
              onError={imageFallback(loadedCatalog.cover_url)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div className="cover-glass h-full w-full" />
        </div>
        <div className="px-5">
          <div className="mt-2 flex items-end gap-3" style={{ justifyContent: logoJustify }}>
            <div className="relative isolate shrink-0">
              {/* halo com o mesmo blur da capa, atrás do círculo, sem cobrir a foto */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-5 -z-10 rounded-full bg-white/25 backdrop-blur-md"
              />
              <div
                className={`${logoSizeClass} overflow-hidden rounded-full border-4 border-background bg-muted`}
                style={{ backgroundColor: loadedCatalog.accent_color ?? "#f3eefc" }}
              >
                {loadedCatalog.logo_url && (
                  <img
                    src={
                      optimizedImageUrl(loadedCatalog.logo_url, IMAGE_WIDTHS.card) ??
                      loadedCatalog.logo_url
                    }
                    alt={loadedCatalog.store_name}
                    loading="eager"
                    decoding="async"
                    onError={imageFallback(loadedCatalog.logo_url)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>
          <h1
            className="mt-3 text-2xl font-bold text-foreground text-center"
            style={{
              fontFamily: getFontFamily(loadedCatalog.store_font ?? "moderna"),
              color: loadedCatalog.primary_color ?? "#8b5cf6",
            }}
          >
            {loadedCatalog.store_name}
          </h1>
          <div className="mt-2 flex items-center justify-center gap-2">
            <CartIcon
              style={loadedCatalog.cart_style ?? "carrinho"}
              className="size-5"
              color={loadedCatalog.primary_color ?? "#8b5cf6"}
            />
            <span className="text-sm text-muted-foreground">{t("catalog.header.cart")}</span>
          </div>
          <p className="mt-1 text-center text-sm text-muted-foreground">
            {directCheckoutActive &&
            cart.length > 0 &&
            cart.every((item) => item.product_type === "digital") &&
            ((paymentMethods?.length ?? 0) > 0 || !!pixConfig?.available)
              ? t("catalog.cart.directCheckoutOnlineHint")
              : t("catalog.header.orderHint")}
          </p>
        </div>
      </header>

      {!directCheckoutActive && !directCheckoutError && (
        <div className="mt-4 space-y-2 px-5">
          {socialLinks.instagramUrl && (
            <a
              href={socialLinks.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-shimmer btn-elevated flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f09433] via-[#e6683c] to-[#bc1888] py-3.5 font-semibold text-white transition-transform hover:scale-[1.02]"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
              </svg>
              {t("catalog.welcome.followInstagram")}
            </a>
          )}
          {socialLinks.facebookUrl && (
            <a
              href={socialLinks.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-shimmer btn-elevated flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1877f2] py-3.5 font-semibold text-white transition-transform hover:scale-[1.02]"
            >
              <span aria-hidden="true" className="text-xl font-bold leading-none">
                f
              </span>
              {t("catalog.welcome.followFacebook")}
            </a>
          )}
          {loadedCatalog.whatsapp && (
            <a
              href={whatsappLink(
                loadedCatalog.whatsapp,
                t("catalog.whatsapp.helloStore", { store: loadedCatalog.store_name }),
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-shimmer btn-elevated flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-semibold text-white transition-transform hover:scale-[1.02]"
              style={{ background: whatsappColor }}
            >
              <MessageCircle className="size-5" aria-hidden="true" />
              {t("catalog.whatsapp.contactStore")}
            </a>
          )}
        </div>
      )}

      {directCheckoutError && (
        <p
          role="alert"
          className="mx-5 mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          {t("catalog.errors.directCheckoutInvalid")}
          {loadedCatalog.slug === "meell-criativa" && (
            <a
              href={AGENDA_CREATOR_SALES_URL}
              className="mt-2 block font-semibold underline underline-offset-2"
            >
              {t("catalog.cart.directCheckoutBackToSales")}
            </a>
          )}
        </p>
      )}

      {!directCheckoutActive &&
        !directCheckoutError &&
        loadedCatalog.banner_enabled &&
        banners.length > 0 && (
        <StorefrontBannerCarousel
          banners={banners}
          autoplay={loadedCatalog.banner_autoplay ?? true}
          interval={loadedCatalog.banner_interval ?? 4}
          indicators={loadedCatalog.banner_indicators ?? true}
        />
      )}

      {!directCheckoutActive && !directCheckoutError && (
        <StorefrontHighlights
          highlights={highlights}
          products={data?.products ?? []}
          primary={primary}
          onOpenProduct={setSelected}
        />
      )}

      {!directCheckoutActive && !directCheckoutError && couponProducts.length > 0 && (
        <section className="mx-5 mt-4 rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-white p-4 shadow-sm dark:border-rose-900 dark:from-rose-950/50 dark:to-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-rose-800 dark:text-rose-200">
                {t("catalog.coupons.title")}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("catalog.coupons.hint")}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold text-white">
              {t("catalog.coupons.count", { count: couponProducts.length })}
            </span>
          </div>
          <div className="mt-3 grid gap-2">
            {couponProducts.slice(0, 4).map((product) => {
              const scopeOption = couponOption(product);
              const percent = activeCouponPercent(product, scopeOption?.id ?? null);
              if (percent === null) return null;
              const code = String(product.coupon_code).trim().toUpperCase();
              return (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-rose-100 bg-white/80 px-3 py-2 dark:border-rose-900 dark:bg-background/70"
                >
                  <div className="min-w-0">
                    <p className="whitespace-normal break-words text-xs font-medium text-foreground">
                      {product.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <code className="rounded-md bg-rose-100 px-1.5 py-0.5 text-xs font-bold tracking-wide text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                        {code}
                      </code>
                      <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
                        {percent}% OFF
                      </span>
                      {scopeOption && (
                        <span className="text-xs text-muted-foreground">
                          {t("catalog.coupons.optionOnly", { option: scopeOption.label })}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyCouponCode(code)}
                    aria-label={t("catalog.coupons.copyCode", { code })}
                    title={t("catalog.coupons.copyCode", { code })}
                    className="grid size-9 shrink-0 place-items-center rounded-lg border border-rose-200 text-rose-700 dark:border-rose-900 dark:text-rose-200"
                  >
                    <Copy className="size-4" />
                  </button>
                </div>
              );
            })}
            {couponProducts.length > 4 && (
              <p className="text-center text-xs font-medium text-muted-foreground">
                {t("catalog.coupons.more", { count: couponProducts.length - 4 })}
              </p>
            )}
          </div>
        </section>
      )}

      <nav
        hidden={directCheckoutActive || directCheckoutError}
        className="category-filter-scroll mt-5 flex gap-2 overflow-x-auto px-5 pb-2"
      >
        {storefrontFilterOrder.map((id) => {
          const category = categories.find((item) => item.id === id);
          const filterOption = FILTERS.find((item) => item.id === id);
          const label = category?.name ?? (filterOption ? t(filterOption.key) : id);
          const active = activeFilter === id;
          return (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className="shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition"
              style={
                active
                  ? {
                      background: loadedCatalog.primary_color ?? "#8b5cf6",
                      color: "#fff",
                      borderColor: loadedCatalog.primary_color ?? "#8b5cf6",
                    }
                  : {
                      borderColor: "var(--color-border)",
                      color: "var(--color-muted-foreground)",
                    }
              }
            >
              {label}
            </button>
          );
        })}
      </nav>

      <section
        hidden={directCheckoutActive || directCheckoutError}
        className="mt-5 grid grid-cols-1 gap-3 px-5 min-[440px]:grid-cols-2"
      >
        {products.length === 0 && (
          <p className="col-span-2 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {t("catalog.filters.empty")}
          </p>
        )}
        {products.map((product, index) => {
          const scopeOption = couponOption(product);
          const couponPercent = activeCouponPercent(product, scopeOption?.id ?? null);
          const basePrices =
            scopeOption
              ? [Number(scopeOption.price)]
              : product.price_options && product.price_options.length > 0
              ? product.price_options.map((option) => Number(option.price))
              : [finalPrice(product)];
          const discountedPrices =
            couponPercent === null
              ? []
              : basePrices.map((price) => couponPrice(price, couponPercent, currency));
          const priceRange = (prices: number[]) =>
            prices.length > 1 && Math.min(...prices) !== Math.max(...prices)
              ? `${money(Math.min(...prices))} – ${money(Math.max(...prices))}`
              : money(prices[0] ?? 0);
          const media = buildProductGallery(
            product.images ?? [],
            product.video_path
              ? {
                  videoUrl: productVideoUrl(product.video_path) ?? "",
                  posterUrl: productVideoPosterUrl(product.video_poster_path),
                  position: product.video_position ?? product.images?.length ?? 0,
                }
              : null,
          )[0];
          const cardImage =
            media?.type === "video"
              ? media.posterUrl
              : media?.type === "image"
                ? media.imageUrl
                : null;
          return (
            <article
              key={product.id}
              className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => setSelected(product)}
                className="block w-full min-w-0 text-left"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/50">
                  {cardImage && (
                    <img
                      src={optimizedImageUrl(cardImage, IMAGE_WIDTHS.card) ?? cardImage}
                      srcSet={optimizedImageSrcSet(cardImage) ?? undefined}
                      sizes="(max-width: 440px) 90vw, 220px"
                      alt={product.name}
                      width={IMAGE_WIDTHS.card}
                      height={IMAGE_WIDTHS.card}
                      loading={index === 0 ? "eager" : "lazy"}
                      fetchPriority={index === 0 ? "high" : "auto"}
                      decoding="async"
                      onError={imageFallback(cardImage)}
                      className="size-full object-contain"
                    />
                  )}
                  {!cardImage && (
                    <div className="grid size-full place-items-center text-primary/60">
                      <Package className="size-10" aria-hidden />
                    </div>
                  )}
                  {couponPercent !== null && (
                    <span className="absolute left-2 top-2 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                      {t("catalog.coupons.percentOff", { percent: couponPercent })}
                    </span>
                  )}
                  {media?.type === "video" && (
                    <span className="absolute inset-0 grid place-items-center">
                      <span className="grid size-10 place-items-center rounded-full bg-black/65 text-white shadow">
                        <Play className="ml-0.5 size-5 fill-current" />
                      </span>
                    </span>
                  )}
                </div>
                <div className="min-w-0 p-3">
                  <p className="min-w-0 whitespace-normal break-words text-sm font-bold text-foreground">
                    {product.name}
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-muted-foreground">
                    {product.description || t("products.overview.noDescription")}
                  </p>
                  {product.inventory && (
                    <div className="mt-1">
                      <InventoryStatusBadge inventory={product.inventory} compact />
                    </div>
                  )}
                  <p className="mt-2 text-sm">
                    {couponPercent !== null ? (
                      <>
                        <span className="mr-1 text-xs text-muted-foreground line-through">
                          {priceRange(basePrices)}
                        </span>
                        <span className="text-lg font-extrabold tracking-tight text-rose-700 dark:text-rose-300">
                          {priceRange(discountedPrices)}
                        </span>
                      </>
                    ) : product.price_options && product.price_options.length > 0 ? (
                      <span
                        className="text-lg font-extrabold tracking-tight"
                        style={{ color: loadedCatalog.primary_color ?? "#8b5cf6" }}
                      >
                        {product.price_options.length === 1
                          ? money(product.price_options[0]!.price)
                          : `${money(Math.min(...product.price_options.map((o) => o.price)))} – ${money(Math.max(...product.price_options.map((o) => o.price)))}`}
                      </span>
                    ) : product.sale_price ? (
                      <>
                        <span className="text-xs text-muted-foreground line-through">
                          {money(Number(product.price))}
                        </span>{" "}
                        <span
                          className="text-lg font-extrabold tracking-tight"
                          style={{ color: loadedCatalog.primary_color ?? "#8b5cf6" }}
                        >
                          {money(Number(product.sale_price))}
                        </span>
                      </>
                    ) : (
                      <span className="text-lg font-extrabold tracking-tight text-primary">
                        {money(Number(product.price))}
                      </span>
                    )}
                  </p>
                  {couponPercent !== null && (
                    <p className="mt-1 truncate text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                      {scopeOption
                        ? t("catalog.coupons.useCodeForOption", {
                            code: String(product.coupon_code).trim().toUpperCase(),
                            option: scopeOption.label,
                          })
                        : t("catalog.coupons.useCode", {
                            code: String(product.coupon_code).trim().toUpperCase(),
                          })}
                    </p>
                  )}
                </div>
              </button>
              <div className="mt-auto space-y-2 px-3 pb-3">
                <button
                  disabled={!canPurchaseProduct(product)}
                  onClick={() => setSelected(product)}
                  className="btn-shimmer btn-elevated w-full rounded-xl py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-50"
                  style={{ background: loadedCatalog.primary_color ?? "#8b5cf6" }}
                >
                  {canPurchaseProduct(product)
                    ? t("catalog.product.add")
                    : t("catalog.product.soldOut")}
                </button>
                {loadedCatalog.affiliates_enabled !== false &&
                  product.affiliate_enabled &&
                  Number(product.affiliate_commission_percent ?? 0) > 0 && (
                    <a
                      href={`/afiliados?produto=${encodeURIComponent(product.id)}`}
                      className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg border border-border px-1.5 py-1.5 text-[10px] font-semibold text-primary transition-colors hover:bg-accent"
                    >
                      <Handshake className="size-3 shrink-0" />
                      {t("catalog.product.affiliateLink", {
                        percent: Number(product.affiliate_commission_percent),
                      })}
                    </a>
                  )}
              </div>
            </article>
          );
        })}
      </section>

      {/* ── Formas de pagamento (catalog view) ── */}
      {!directCheckoutActive &&
        !directCheckoutError &&
        (activePayments.length > 0 || (paymentMethods?.length ?? 0) > 0) && (
        <section className="mt-8 px-5">
          <h2
            className="text-lg font-bold text-center"
            style={{
              fontFamily: getFontFamily(loadedCatalog.store_font ?? "moderna"),
              color: primary,
            }}
          >
            {t("catalog.paymentMethods.title")}
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {(paymentMethods ?? []).map((m) => (
              <div
                key={m.provider}
                className="flex items-center gap-3 rounded-2xl border p-4"
                style={{
                  borderColor: `${primary}20`,
                  backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
                }}
              >
                <div
                  className="flex size-9 items-center justify-center rounded-full text-xs font-bold"
                  style={{ background: `${primary}15`, color: primary }}
                >
                  MP
                </div>
                <span className="text-sm font-medium text-foreground">{m.label}</span>
              </div>
            ))}
            {activePayments.map((m) => (
              <div
                key={m.key}
                className="flex items-center gap-3 rounded-2xl border p-4"
                style={{
                  borderColor: `${primary}20`,
                  backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
                }}
              >
                <div
                  className="flex size-9 items-center justify-center rounded-full text-base"
                  style={{ background: `${primary}15` }}
                >
                  {m.key === "pix" && "⚡"}
                  {m.key === "credit_card" && "💳"}
                  {m.key === "debit_card" && "💳"}
                  {m.key === "pix_auto" && "🔄"}
                  {m.key === "cash" && "💵"}
                </div>
                <span className="text-sm font-medium text-foreground">
                  {paymentMethodLabel(m.key, t, m.label)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {!directCheckoutActive && !directCheckoutError && (
        <StorefrontDetails
          catalog={loadedCatalog}
          primary={loadedCatalog.primary_color ?? "#8b5cf6"}
          accent={accent}
          bgColor={bgColor}
        />
      )}

      {count > 0 && !directCheckoutActive && (
        <button
          key={cartBump}
          onClick={() => setCartOpen(true)}
          className="cart-cta btn-elevated fixed right-4 top-14 z-40 flex items-center gap-3 rounded-full px-5 py-4 text-white shadow-xl"
          style={
            {
              background: primary,
              "--cart-glow": `${primary}66`,
            } as React.CSSProperties
          }
        >
          <CartIcon style={loadedCatalog.cart_style ?? "carrinho"} className="size-5" />
          <span className="text-sm font-semibold">{tp("common.itemsCount", count)}</span>
          <span className="font-bold">{money(cartGrandTotal)}</span>
        </button>
      )}

      {selected && (
        <ProductSheet
          key={`${selected.id}-${deepLink?.productId === selected.id ? (deepLink.priceOptionId ?? "") : ""}`}
          product={selected}
          primary={loadedCatalog.primary_color ?? "#8b5cf6"}
          currency={currency}
          money={money}
          initialPriceOptionId={
            deepLink?.productId === selected.id ? deepLink.priceOptionId : null
          }
          directCheckoutOnPurchase={loadedCatalog.slug === "meell-criativa"}
          onClose={() => setSelected(null)}
          onAdd={addToCart}
          onBuyNow={buyNow}
        />
      )}

      {cartOpen && (
        <CartSheet
          catalogId={loadedCatalog.id}
          storeName={loadedCatalog.store_name}
          whatsappPhone={loadedCatalog.whatsapp ?? null}
          items={cart}
          total={total}
          primary={loadedCatalog.primary_color ?? "#8b5cf6"}
          currency={currency}
          money={money}
          displayCurrency={selectedCurrency}
          conversionAvailable={conversionAvailable}
          ratesLoading={ratesQuery.isLoading}
          unavailableCurrencyCodes={unavailableCurrencyCodes}
          onCurrencyChange={(code) => {
            currencyChosenByBuyer.current = true;
            setDisplayCurrency(code);
          }}
          deliveryMethods={deliveryMethods}
          paymentMethods={paymentMethods ?? []}
          pixConfig={pixConfig ?? null}
          onlinePaymentAvailable={(paymentMethods?.length ?? 0) > 0 || !!pixConfig?.available}
          directCheckout={directCheckoutActive}
          directCheckoutReturnUrl={
            directCheckoutActive &&
              loadedCatalog.slug === "meell-criativa" &&
              cart.some((item) => item.productId === AGENDA_CREATOR_PRODUCT_ID)
                ? AGENDA_CREATOR_SALES_URL
                : null
          }
          onShippingChange={setCartShippingCost}
          onClose={() => {
            setCartShippingCost(0);
            setCartOpen(false);
            if (directCheckoutActive) setDirectCheckoutActive(false);
          }}
          onChangeQty={changeQty}
          onRemove={removeItem}
          onFinish={finishOrder}
          onPixReminder={updatePixReminder}
        />
      )}

      {/* Botão flutuante WhatsApp */}
      {loadedCatalog.whatsapp && !directCheckoutActive && !directCheckoutError && (
        <DraggableWhatsappButton
          catalogId={loadedCatalog.id}
          isOwner={!!isOwner}
          forceEditable={waEditMode}
          phone={loadedCatalog.whatsapp}
          storeName={loadedCatalog.store_name}
          color={whatsappColor}
          positionX={loadedCatalog.whatsapp_button_position_x ?? null}
          positionY={loadedCatalog.whatsapp_button_position_y ?? null}
        />
      )}

      <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-[30rem] -translate-x-1/2 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="flex flex-col items-center justify-center py-3">
          <button
            onClick={() => setEntryOverride(false)}
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            <LayoutGrid className="size-4" />
            {t("catalog.footer.backHome")}
          </button>
          <PublicLegalFooter className="mt-2" />
        </div>
      </nav>
    </div>
  );
}

function ProductSheet({
  product,
  primary,
  currency,
  money,
  initialPriceOptionId,
  directCheckoutOnPurchase,
  onClose,
  onAdd,
  onBuyNow,
}: {
  product: Product;
  primary: string;
  currency: string;
  money: (value: number) => string;
  initialPriceOptionId?: string | null;
  directCheckoutOnPurchase: boolean;
  onClose: () => void;
  onAdd: (item: CartItem) => void;
  onBuyNow: (item: CartItem) => void;
}) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const [quantity, setQuantity] = useState(1);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [selectedPriceOption, setSelectedPriceOption] = useState<string | null>(() =>
    product.price_options?.some((option) => option.id === initialPriceOptionId)
      ? (initialPriceOptionId ?? null)
      : null,
  );
  const [imgIdx, setImgIdx] = useState(0);
  const [videoPlayerOpen, setVideoPlayerOpen] = useState(false);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [checkoutBanner, setCheckoutBanner] = useState<CheckoutBannerConfig | null>(null);
  const [checkoutTestimonials, setCheckoutTestimonials] = useState<TestimonialConfig[]>([]);
  const [countdownNow, setCountdownNow] = useState(Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);
  const images = useMemo(() => product.images ?? [], [product.images]);
  const gallery = useMemo(
    () =>
      buildProductGallery(
        images,
        product.video_path
          ? {
              videoUrl: productVideoUrl(product.video_path) ?? "",
              posterUrl: productVideoPosterUrl(product.video_poster_path),
              position: product.video_position ?? images.length,
            }
          : null,
      ),
    [images, product.video_path, product.video_poster_path, product.video_position],
  );
  const hasPriceOptions = (product.price_options?.length ?? 0) > 0;
  const checkoutConfig = useMemo(
    () =>
      parseCheckoutConfig(
        isMobile ? product.checkout_mobile_config : product.checkout_desktop_config,
      ),
    [product, isMobile],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      const [{ data: banners }, { data: testimonials }] = await Promise.all([
        supabase
          .from("banners")
          .select("image_url, object_position, href")
          .eq("product_id", product.id)
          .eq("device", isMobile ? "mobile" : "desktop")
          .limit(1),
        supabase
          .from("product_testimonials")
          .select("id, customer_name, content, stars, truth_confirmed")
          .eq("product_id", product.id)
          .eq("truth_confirmed", true)
          .order("position", { ascending: true }),
      ]);
      if (!active) return;
      const first = banners?.[0];
      setCheckoutBanner(
        first
          ? {
              imageUrl: first.image_url,
              objectPosition: first.object_position ?? "center",
              href: first.href ?? "",
            }
          : null,
      );
      setCheckoutTestimonials(
        (testimonials ?? []).map((row) => ({
          id: row.id,
          customerName: row.customer_name,
          content: row.content,
          stars: row.stars,
          truthConfirmed: row.truth_confirmed,
        })),
      );
    })();
    return () => {
      active = false;
    };
  }, [product.id, isMobile]);

  useEffect(() => {
    if (!checkoutConfig.countdown.enabled) return;
    const id = window.setInterval(() => setCountdownNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [checkoutConfig.countdown.enabled]);

  const countdown = countdownParts(checkoutConfig.countdown.endsAt, countdownNow);

  const activePriceOption = hasPriceOptions
    ? (product.price_options.find((o) => o.id === selectedPriceOption) ?? null)
    : null;
  const price = activePriceOption ? activePriceOption.price : finalPrice(product);
  const couponScopeOption = couponOption(product);
  const productCouponPercent = activeCouponPercent(product, activePriceOption?.id ?? null);
  const couponAvailablePercent = activeCouponPercent(product, couponScopeOption?.id ?? null);
  const productCouponPrice =
    productCouponPercent === null ? price : couponPrice(price, productCouponPercent, currency);

  function handleImgScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    setImgIdx(idx);
    if (gallery[idx]?.type !== "video") setVideoPlayerOpen(false);
  }

  function scrollToGalleryIndex(index: number) {
    const el = scrollRef.current;
    if (!el) return;
    setImgIdx(index);
    setVideoPlayerOpen(false);
    el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
  }

  function handleAdd() {
    if (hasPriceOptions && !activePriceOption) {
      toast.error(t("catalog.product.priceChoiceRequired"));
      return;
    }
    const missing = normalizeVariationGroups(product.variations ?? []).find((g) => g.options.length && !choices[g.name]);
    if (missing) {
      toast.error(t("catalog.product.variationRequired", { name: missing.name }));
      return;
    }
    const variation = [
      activePriceOption
        ? t("catalog.product.priceOptionPrefix", { label: activePriceOption.label })
        : "",
      ...Object.entries(choices).map(([k, v]) => `${k}: ${v}`),
    ]
      .filter(Boolean)
      .join(" | ");
    const item: CartItem = {
      key: `${product.id}-${activePriceOption?.id ?? ""}-${Object.entries(choices)
        .map(([key, value]) => `${key}:${value}`)
        .join("|")}`,
      productId: product.id,
      name: product.name,
      unitPrice: price,
      quantity,
      variation: variation || undefined,
      priceOptionId: activePriceOption?.id ?? null,
      image:
        gallery[0]?.type === "video"
          ? (gallery[0].posterUrl ?? undefined)
          : gallery[0]?.imageUrl,
      product_type: product.product_type ?? null,
      weight_grams: product.weight_grams,
      length_cm: product.length_cm,
      width_cm: product.width_cm,
      height_cm: product.height_cm,
    };
    if (directCheckoutOnPurchase) {
      onBuyNow(item);
      return;
    }
    onAdd(item);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-foreground/40">
      <div
        className="mt-8 flex w-full max-w-[30rem] flex-col overflow-hidden rounded-t-3xl bg-background"
        style={
          product.checkout_enabled
            ? ({
                "--shop-primary": checkoutConfig.primaryColor,
                "--shop-accent": checkoutConfig.secondaryColor,
                background: checkoutConfig.backgroundColor,
                color: checkoutConfig.textColor,
              } as React.CSSProperties)
            : undefined
        }
      >
        {product.checkout_enabled && checkoutBanner?.imageUrl && (
          <img
            src={
              optimizedImageUrl(checkoutBanner.imageUrl, IMAGE_WIDTHS.card) ??
              checkoutBanner.imageUrl
            }
            srcSet={optimizedImageSrcSet(checkoutBanner.imageUrl) ?? undefined}
            sizes="100vw"
            alt=""
            loading="lazy"
            decoding="async"
            onError={imageFallback(checkoutBanner.imageUrl)}
            className="w-full object-cover"
            style={{
              aspectRatio: isMobile ? "390 / 156" : "480 / 192",
              objectPosition: checkoutBanner.objectPosition,
            }}
          />
        )}
        {/* ── Image Carousel ── */}
        <div className="relative">
          <div
            ref={scrollRef}
            onScroll={handleImgScroll}
            className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
          >
            {gallery.map((item, i) => (
              <div key={item.key} className="w-full shrink-0 snap-center">
                <div className="relative aspect-square max-h-[45vh] w-full bg-muted">
                  {item.type === "image" ? (
                    <button
                      type="button"
                      onClick={() => setZoomUrl(item.imageUrl)}
                      aria-label={`${product.name} ${i + 1}`}
                      className="h-full w-full"
                    >
                      <img
                        src={optimizedImageUrl(item.imageUrl, IMAGE_WIDTHS.detail) ?? item.imageUrl}
                        srcSet={optimizedImageSrcSet(item.imageUrl) ?? undefined}
                        sizes="(max-width: 640px) 100vw, 480px"
                        alt={`${product.name} ${i + 1}`}
                        width={IMAGE_WIDTHS.detail}
                        height={IMAGE_WIDTHS.detail}
                        loading={i === 0 || Math.abs(i - imgIdx) <= 1 ? "eager" : "lazy"}
                        fetchPriority={i === 0 ? "high" : "auto"}
                        decoding="async"
                        onError={imageFallback(item.imageUrl)}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : i === imgIdx && videoPlayerOpen ? (
                    <video
                      controls
                      playsInline
                      preload="none"
                      poster={item.posterUrl ?? undefined}
                      className="h-full w-full object-contain"
                      aria-label={t("catalog.product.playVideo")}
                    >
                      <source src={item.videoUrl} type="video/mp4" />
                    </video>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setImgIdx(i);
                        setVideoPlayerOpen(true);
                      }}
                      aria-label={t("catalog.product.playVideo")}
                      className="relative h-full w-full"
                    >
                      {item.posterUrl ? (
                        <img
                          src={
                            optimizedImageUrl(item.posterUrl, IMAGE_WIDTHS.detail) ?? item.posterUrl
                          }
                          sizes="(max-width: 640px) 100vw, 480px"
                          alt=""
                          loading={i === 0 || Math.abs(i - imgIdx) <= 1 ? "eager" : "lazy"}
                          decoding="async"
                          onError={imageFallback(item.posterUrl)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="absolute inset-0 bg-muted" />
                      )}
                      <span className="absolute inset-0 grid place-items-center bg-black/15">
                        <span className="grid size-14 place-items-center rounded-full bg-black/65 text-white shadow-lg">
                          <Play className="ml-1 size-7 fill-current" />
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ))}
            {gallery.length === 0 && <div className="aspect-square max-h-[45vh] w-full bg-muted" />}
          </div>

          {/* Position indicator */}
          {gallery.length > 1 && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-foreground/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              {imgIdx + 1} / {gallery.length}
            </div>
          )}

          {/* Back button */}
          <button
            onClick={onClose}
            aria-label={t("common.back")}
            className="absolute left-4 top-4 grid size-10 place-items-center rounded-full bg-background/90"
          >
            <ChevronLeft className="size-5" />
          </button>
        </div>
        {gallery.length > 1 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-2">
            {gallery.map((item, index) => {
              const thumbnail = item.type === "video" ? item.posterUrl : item.imageUrl;
              return (
                <button
                  key={`thumb-${item.key}`}
                  type="button"
                  onClick={() => scrollToGalleryIndex(index)}
                  aria-label={
                    item.type === "video"
                      ? t("catalog.product.playVideo")
                      : `${product.name} ${index + 1}`
                  }
                  aria-current={imgIdx === index ? "true" : undefined}
                  className={`relative size-14 shrink-0 overflow-hidden rounded-lg border-2 ${
                    imgIdx === index ? "border-[var(--shop-primary)]" : "border-transparent"
                  }`}
                >
                  {thumbnail ? (
                    <img
                      src={optimizedImageUrl(thumbnail, IMAGE_WIDTHS.thumb) ?? thumbnail}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={imageFallback(thumbnail)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center bg-muted">
                      <Play className="size-4" />
                    </span>
                  )}
                  {item.type === "video" && (
                    <span className="absolute inset-0 grid place-items-center bg-black/25 text-white">
                      <Play className="size-4 fill-current drop-shadow" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <h2 className="whitespace-normal break-words text-xl font-bold text-foreground">
            {product.name}
          </h2>
          {product.inventory && (
            <div className="mt-2">
              <InventoryStatusBadge inventory={product.inventory} />
            </div>
          )}
          {productCouponPercent !== null && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm dark:border-rose-900 dark:bg-rose-950/40">
              <p className="font-bold text-rose-800 dark:text-rose-200">
                {t("catalog.coupons.percentOff", { percent: productCouponPercent })}
              </p>
              <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
                {couponScopeOption
                  ? t("catalog.product.couponCodeHintForOption", {
                      code: String(product.coupon_code).trim().toUpperCase(),
                      percent: productCouponPercent,
                      option: couponScopeOption.label,
                    })
                  : t("catalog.product.couponCodeHint", {
                      code: String(product.coupon_code).trim().toUpperCase(),
                      percent: productCouponPercent,
                    })}
              </p>
            </div>
          )}
          {productCouponPercent === null &&
            couponAvailablePercent !== null &&
            couponScopeOption && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm dark:border-rose-900 dark:bg-rose-950/40">
                <p className="font-bold text-rose-800 dark:text-rose-200">
                  {t("catalog.product.couponOnlyOption", {
                    percent: couponAvailablePercent,
                    code: String(product.coupon_code).trim().toUpperCase(),
                    option: couponScopeOption.label,
                  })}
                </p>
              </div>
            )}
          <p className="mt-1 text-lg font-bold" style={{ color: primary }}>
            {productCouponPercent !== null ? money(productCouponPrice) : money(price)}
            {productCouponPercent !== null ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground line-through">
                {money(price)}
              </span>
            ) : !activePriceOption && product.sale_price != null && product.sale_price > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground line-through">
                {money(Number(product.price))}
              </span>
            ) : null}
          </p>
          {product.description && (
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {product.description}
            </p>
          )}

          {product.checkout_enabled && checkoutConfig.countdown.enabled && (
            <div
              className={`mt-4 rounded-xl px-3 py-2 text-center text-sm ${countdown.expired ? "opacity-70" : ""}`}
              style={{
                background: checkoutConfig.countdown.backgroundColor,
                color: checkoutConfig.countdown.textColor,
              }}
            >
              {checkoutConfig.countdown.message}:{" "}
              <strong style={{ color: checkoutConfig.countdown.numberColor }}>
                {String(countdown.hours).padStart(2, "0")}:
                {String(countdown.minutes).padStart(2, "0")}:
                {String(countdown.seconds).padStart(2, "0")}
              </strong>
            </div>
          )}

          {product.checkout_enabled && checkoutConfig.guarantee.enabled && (
            <p
              className="mt-3 rounded-xl border px-3 py-2 text-center text-sm font-semibold"
              style={{ color: checkoutConfig.guarantee.color, borderColor: checkoutConfig.guarantee.color }}
            >
              🛡 {checkoutConfig.guarantee.text} · {checkoutConfig.guarantee.days}{" "}
              {t("checkoutEditor.guarantee.daysSuffix")}
            </p>
          )}

          {product.checkout_enabled && (checkoutConfig.benefits || checkoutConfig.included) && (
            <div className="mt-4 rounded-xl bg-muted/60 p-3 text-sm">
              {checkoutConfig.benefits && (
                <p className="whitespace-pre-line">{checkoutConfig.benefits}</p>
              )}
              {checkoutConfig.included && (
                <p className="mt-2 whitespace-pre-line">{checkoutConfig.included}</p>
              )}
            </div>
          )}

          {product.checkout_enabled && product.additional_info && (
            <p className="mt-3 whitespace-pre-line text-xs text-muted-foreground">
              {product.additional_info}
            </p>
          )}

          {product.checkout_enabled &&
            checkoutConfig.testimonialsEnabled &&
            checkoutTestimonials.length > 0 && (
              <div className="mt-5 space-y-2">
                {checkoutTestimonials.map((item) => (
                  <div key={item.id} className="rounded-xl border border-border p-3 text-sm">
                    <div className="flex gap-0.5 text-amber-500">
                      {Array.from({ length: item.stars }, (_, i) => (
                        <span key={i}>★</span>
                      ))}
                    </div>
                    <p>{item.content}</p>
                    <p className="text-xs text-muted-foreground">— {item.customerName}</p>
                  </div>
                ))}
              </div>
            )}

          {hasPriceOptions && (
            <div className="mt-5">
              <p className="text-sm font-semibold text-foreground">
                {t("catalog.product.priceChoice")}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.price_options.map((opt) => {
                  const active = selectedPriceOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => setSelectedPriceOption(opt.id)}
                      className="rounded-full border px-4 py-2 text-sm font-medium"
                      style={
                        active
                          ? { background: primary, color: "#fff", borderColor: primary }
                          : { borderColor: "var(--color-border)" }
                      }
                    >
                      {opt.label} — {money(opt.price)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {normalizeVariationGroups(product.variations ?? []).map((group) => (
            <div key={group.name} className="mt-5">
              <p className="text-sm font-semibold text-foreground">{group.name}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {group.options.map((option) => {
                  const active = choices[group.name] === option;
                  return (
                    <button
                      key={option}
                      onClick={() => setChoices({ ...choices, [group.name]: option })}
                      className="rounded-full border px-4 py-2 text-sm font-medium"
                      style={
                        active
                          ? { background: primary, color: "#fff", borderColor: primary }
                          : { borderColor: "var(--color-border)" }
                      }
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="mt-6 flex items-center gap-4">
            <span className="text-sm font-semibold text-foreground">{t("common.quantity")}</span>
            <div className="flex items-center gap-3 rounded-full border border-border px-3 py-1.5">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                aria-label={t("catalog.product.decrease")}
              >
                <Minus className="size-4" />
              </button>
              <span className="w-6 text-center font-semibold">{quantity}</span>
              <button
                onClick={() => setQuantity(quantity + 1)}
                aria-label={t("catalog.product.increase")}
              >
                <Plus className="size-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-border p-5">
          <button
            onClick={handleAdd}
            disabled={!canPurchaseProduct(product)}
            className={`btn-shimmer btn-elevated w-full font-semibold disabled:opacity-50 transition-transform hover:scale-[1.02] ${
              product.checkout_enabled && checkoutConfig.buttonStyle === "outline"
                ? "border bg-transparent rounded-2xl py-4"
                : product.checkout_enabled && checkoutConfig.buttonStyle === "rounded"
                  ? "rounded-full py-4"
                  : "rounded-2xl py-4"
            } ${
              product.checkout_enabled && checkoutConfig.buttonSize === "lg"
                ? "py-5 text-lg"
                : product.checkout_enabled && checkoutConfig.buttonSize === "sm"
                  ? "py-2.5 text-sm"
                  : ""
            }`}
            style={{
              background:
                product.checkout_enabled && checkoutConfig.buttonStyle !== "outline"
                  ? checkoutConfig.buttonColor
                  : product.checkout_enabled
                    ? "transparent"
                    : primary,
              color:
                product.checkout_enabled && checkoutConfig.buttonStyle !== "outline"
                  ? checkoutConfig.buttonTextColor
                  : product.checkout_enabled
                    ? checkoutConfig.buttonColor
                    : "#fff",
              borderColor: product.checkout_enabled ? checkoutConfig.buttonColor : undefined,
            }}
          >
            {!canPurchaseProduct(product)
              ? t("catalog.product.soldOutTitle")
              : directCheckoutOnPurchase
                ? t("catalog.product.buyNowWithPrice", { price: money(price * quantity) })
              : product.checkout_enabled && checkoutConfig.buttonText
                ? `${checkoutConfig.buttonText} · ${money(price * quantity)}`
                : t("catalog.product.addWithPrice", { price: money(price * quantity) })}
          </button>
        </div>
      </div>

      {/* ── Fullscreen Zoom Viewer ── */}
      {zoomUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95"
          onClick={() => setZoomUrl(null)}
        >
          <button
            onClick={() => setZoomUrl(null)}
            aria-label={t("common.close")}
            className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/20 text-white backdrop-blur-sm"
          >
            <X className="size-5" />
          </button>
          <img
            src={optimizedImageUrl(zoomUrl, IMAGE_WIDTHS.detail, 90) ?? zoomUrl}
            alt={product.name}
            loading="eager"
            onError={imageFallback(zoomUrl)}
            className="max-h-[90vh] max-w-[95vw] object-contain"
          />
        </div>
      )}
    </div>
  );
}

function CartSheet({
  catalogId,
  storeName,
  whatsappPhone,
  items,
  total,
  primary,
  currency,
  money,
  displayCurrency,
  conversionAvailable,
  ratesLoading,
  unavailableCurrencyCodes,
  onCurrencyChange,
  deliveryMethods,
  paymentMethods,
  pixConfig,
  onlinePaymentAvailable,
  directCheckout,
  directCheckoutReturnUrl,
  onClose,
  onChangeQty,
  onRemove,
  onShippingChange,
  onFinish,
  onPixReminder,
}: {
  catalogId: string;
  storeName: string;
  whatsappPhone: string | null;
  items: CartItem[];
  total: number;
  primary: string;
  currency: string;
  money: (value: number) => string;
  displayCurrency: string;
  conversionAvailable: boolean;
  ratesLoading: boolean;
  unavailableCurrencyCodes: string[];
  onCurrencyChange: (code: string) => void;
  deliveryMethods: string[];
  paymentMethods: PublicPaymentMethod[];
  pixConfig: PixPublicConfig | null;
  onlinePaymentAvailable: boolean;
  directCheckout: boolean;
  directCheckoutReturnUrl: string | null;
  onClose: () => void;
  onChangeQty: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onShippingChange: (cost: number) => void;
  onFinish: (
    name: string,
    phone: string,
    email: string,
    note: string,
    shipping: {
      deliveryMethod: string;
      shippingZip?: string;
      address?: CustomerAddress;
      quote?: ShippingQuote | null;
      shippingCost: number;
    },
    couponCodes: Record<string, string>,
    payment: { provider: PaymentProviderKey | "pix_manual" } | null,
  ) => Promise<boolean | PixOrderResult>;
  onPixReminder: (reminder: PixReminder | null) => void;
}) {
  const { t } = useI18n();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [observation, setObservation] = useState("");
  const [couponDrafts, setCouponDrafts] = useState<Record<string, string>>({});
  const [couponLoading, setCouponLoading] = useState(false);
  const [appliedCoupons, setAppliedCoupons] = useState<Record<string, {
    code: string;
    amount: number;
    signature: string;
  }>>({});
  const [deliveryMethod, setDeliveryMethod] = useState<string>("");
  const [cep, setCep] = useState("");
  const [quotes, setQuotes] = useState<ShippingQuote[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<string>("");
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quoteMsg, setQuoteMsg] = useState<string>("");
  const [coverageMsg, setCoverageMsg] = useState<string>("");
  /** `null` = finalizar pelo WhatsApp (apenas se a loja não tiver pagamento online). */
  const [paymentProvider, setPaymentProvider] = useState<PaymentProviderKey | "pix_manual" | null>(
    null,
  );
  const defaultOnlineProvider: PaymentProviderKey | "pix_manual" =
    pixConfig?.available ? "pix_manual" : (paymentMethods[0]?.provider ?? "pix_manual");
  /** Com pagamento online habilitado, o WhatsApp deixa de ser oferecido. */
  const effectiveProvider: PaymentProviderKey | "pix_manual" | null = onlinePaymentAvailable
    ? (paymentProvider ?? defaultOnlineProvider)
    : null;
  const [pixOrder, setPixOrder] = useState<PixOrderResult | null>(null);
  const [qrZoom, setQrZoom] = useState(false);
  const [pixDeclared, setPixDeclared] = useState(false);
  const [pixApproved, setPixApproved] = useState(false);
  const [pixCancelled, setPixCancelled] = useState(false);
  /** Contador de 5 minutos do Pix (ISO absoluto, como no retorno do MP). */
  const [pixExpiresAt, setPixExpiresAt] = useState<string | null>(null);
  const [pixNow, setPixNow] = useState(() => Date.now());
  const [pixKeyCopied, setPixKeyCopied] = useState(false);
  const quoteSignatureRef = useRef("");
  const [address, setAddress] = useState<CustomerAddress>({
    street: "",
    number: "",
    complement: "",
    district: "",
    city: "",
    state: "",
  });
  /** Endereço veio do CEP: rua/bairro/cidade/UF ficam só leitura até "Corrigir". */
  const [addressFromCep, setAddressFromCep] = useState(false);

  const subtotal = total;
  const couponProducts = [
    ...new Map(
      items.map((item) => [item.productId, { productId: item.productId, name: item.name }]),
    ).values(),
  ];
  const couponSignatureForProduct = (productId: string) =>
    `${items
      .filter((item) => item.productId === productId)
      .map(
        (item) =>
          `${item.key}:${item.quantity}:${item.priceOptionId ?? ""}:${item.variation ?? ""}`,
      )
      .join("|")}:${customerPhone.replace(/\D/g, "")}`;
  const currentCoupons = couponProducts
    .map((product) => {
      const applied = appliedCoupons[product.productId];
      return applied?.signature === couponSignatureForProduct(product.productId)
        ? { productId: product.productId, ...applied }
        : null;
    })
    .filter((coupon): coupon is NonNullable<typeof coupon> => coupon !== null);
  const couponCodes = Object.fromEntries(
    currentCoupons.map((coupon) => [coupon.productId, coupon.code]),
  );
  const couponDiscountTotal = currentCoupons.reduce((sum, coupon) => sum + coupon.amount, 0);
  const selected = quotes.find((q) => q.serviceId === selectedQuote) ?? null;
  const shippingCost = deliveryMethod === "melhor_envio" ? (selected?.price ?? 0) : 0;
  const grandTotal = fromMinorUnits(
    toMinorUnits(subtotal, currency) +
      toMinorUnits(shippingCost, currency) -
      toMinorUnits(couponDiscountTotal, currency),
    currency,
  );
  const hasMelhorEnvio = deliveryMethods.includes("melhor_envio");
  const hasDigital = items.some((i) => i.product_type === "digital");
  const hasPhysical = items.some((i) => i.product_type !== "digital");
  /** Carrinho só com produtos digitais: o link pode ser enviado por e-mail. */
  const allDigital = items.length > 0 && items.every((i) => i.product_type === "digital");
  const whatsappPaymentHelpUrl = useMemo(() => {
    if (!whatsappPhone || items.length === 0) return null;
    const cartSummary = items
      .map((item) => `• ${item.name}${item.variation ? ` — ${item.variation}` : ""}`)
      .join("\n");
    return whatsappLink(
      whatsappPhone,
      `${t("catalog.whatsapp.paymentHelpIntro", { store: storeName })}\n\n${cartSummary}`,
    );
  }, [items, storeName, t, whatsappPhone]);
  const cartWhatsappUrl = useMemo(() => {
    if (!whatsappPhone || items.length === 0) return null;
    const customerDetails = [
      `${t("catalog.whatsapp.customerLabel")}: ${customerName.trim()}`,
      `${t("catalog.whatsapp.phoneLabel")}: ${customerPhone.trim()}`,
      observation.trim()
        ? `${t("catalog.whatsapp.noteLabel")}: ${observation.trim()}`
        : null,
      hasMelhorEnvio && deliveryMethod === "melhor_envio" && !selected
        ? t("catalog.cart.whatsappShippingPending")
        : null,
      ...currentCoupons.map(
        (coupon) =>
          `${t("catalog.cart.couponDiscount", { code: coupon.code })}: −${formatMoney(coupon.amount, currency)}`,
      ),
    ]
      .filter(Boolean)
      .join("\n");
    const message = buildWhatsappMessage(
      {
        storeName,
        currency,
        items: items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          variation: item.variation,
        })),
        subtotal,
        total: grandTotal,
        shipping: {
          ...(deliveryMethod ? { deliveryMethod } : {}),
          ...(selected?.name ? { serviceName: selected.name } : {}),
          ...(shippingCost > 0 ? { cost: shippingCost } : {}),
          ...(selected?.delivery_text
            ? { etaText: selected.delivery_text }
            : deliveryMethod === "local_delivery"
              ? { etaText: t("catalog.whatsapp.localDeliveryEta") }
              : {}),
          ...(deliveryMethod === "melhor_envio" && cep
            ? { address: { ...address, zip: cep } }
            : {}),
          ...(deliveryMethod === "local_delivery" ? { address } : {}),
        },
        note: customerDetails,
      },
      {
        intro: t("catalog.whatsapp.checkoutIntro", { name: customerName.trim() }),
        product: t("catalog.whatsapp.message.product"),
        variation: t("catalog.whatsapp.message.variation"),
        quantity: t("catalog.whatsapp.message.quantity"),
        unitPrice: t("catalog.whatsapp.message.unitPrice"),
        subtotal: t("catalog.whatsapp.message.subtotal"),
        shippingDelivery: t("catalog.whatsapp.message.shippingDelivery"),
        service: t("catalog.whatsapp.message.service"),
        shippingCost: t("catalog.whatsapp.message.shippingCost"),
        estimatedDelivery: t("catalog.whatsapp.message.estimatedDelivery"),
        address: t("catalog.whatsapp.message.address"),
        zip: t("catalog.whatsapp.message.zip"),
        pickup: t("catalog.whatsapp.message.pickup"),
        localDeliveryEta: t("catalog.whatsapp.message.localDeliveryEta"),
        localDelivery: t("catalog.whatsapp.message.localDelivery"),
        orderTotal: t("catalog.whatsapp.message.orderTotal"),
        shippingIncluded: t("catalog.whatsapp.message.shippingIncluded"),
        closing: t("catalog.whatsapp.message.closing"),
      },
    );
    return whatsappLink(whatsappPhone, message);
  }, [
    address,
    cep,
    currentCoupons,
    currency,
    customerName,
    customerPhone,
    deliveryMethod,
    grandTotal,
    hasMelhorEnvio,
    items,
    observation,
    selected,
    shippingCost,
    storeName,
    subtotal,
    t,
    whatsappPhone,
  ]);
  /** A entrega por e-mail entra sozinha nas opções, sem configuração da loja. */
  const availableDeliveryMethods = useMemo(
    () =>
      allDigital && !deliveryMethods.includes(DIGITAL_DELIVERY_METHOD.key)
        ? [...deliveryMethods, DIGITAL_DELIVERY_METHOD.key]
        : deliveryMethods,
    [allDigital, deliveryMethods],
  );
  const pixCountdown = countdownParts(pixExpiresAt, pixNow);
  const itemSignature = items
    .map(
      (i) =>
        `${i.key}|${i.quantity}|${i.weight_grams ?? ""}|${i.length_cm ?? ""}|${i.width_cm ?? ""}|${i.height_cm ?? ""}`,
    )
    .join(";");

  useEffect(() => {
    if (!pixOrder || pixCancelled || pixApproved) return;
    let active = true;
    const check = async () => {
      const status = await getPixOrderStatus(pixOrder.order_id, pixOrder.checkout_token);
      if (!active || !status.success) return;
      if (status.status === "cancelado" || status.payment_status === "cancelled") {
        setPixCancelled(true);
      } else if (status.payment_status === "approved") setPixApproved(true);
      else if (status.pix_declared_at) setPixDeclared(true);
    };
    void check();
    const id = window.setInterval(() => void check(), 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [pixOrder, pixCancelled, pixApproved]);

  useEffect(() => {
    if (deliveryMethod) return;
    // Para carrinho só digital, e-mail é a opção inicial mesmo se a loja
    // também oferece envio físico. CEP/endereço só aparecem após escolha manual.
    if (allDigital) {
      setDeliveryMethod(DIGITAL_DELIVERY_METHOD.key);
      return;
    }
    // Com Melhor Envio disponível, CEP e frete aparecem na hora — inclusive
    // em carrinhos físicos ou mistos.
    if (hasMelhorEnvio) {
      setDeliveryMethod("melhor_envio");
      return;
    }
    if (availableDeliveryMethods.length === 1) setDeliveryMethod(availableDeliveryMethods[0]!);
  }, [allDigital, availableDeliveryMethods, deliveryMethod, hasMelhorEnvio]);

  // Carrinho deixou de ser só digital (ou a modalidade saiu da lista): limpa a
  // escolha para o comprador não finalizar com uma entrega que não existe mais.
  useEffect(() => {
    if (deliveryMethod && !availableDeliveryMethods.includes(deliveryMethod)) {
      setDeliveryMethod("");
    }
  }, [availableDeliveryMethods, deliveryMethod]);

  useEffect(() => {
    onShippingChange(shippingCost);
  }, [onShippingChange, shippingCost]);

  // Carrinho esvaziado (pedido finalizado) não pode deixar frete no total.
  useEffect(() => {
    if (items.length === 0) {
      setQuotes([]);
      setSelectedQuote("");
      setQuoteMsg("");
      setCoverageMsg("");
    }
  }, [items.length]);

  // Alterou quantidade/peso/dimensões? Recalcula o frete com o mesmo CEP.
  useEffect(() => {
    if (!hasMelhorEnvio || !isValidCep(cep) || !itemSignature) return;
    if (quoteSignatureRef.current === itemSignature) return;
    quoteSignatureRef.current = itemSignature;
    void handleQuote();
    // handleQuote lê apenas o estado acima; incluí-lo recalcula a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cep, hasMelhorEnvio, itemSignature]);

  useEffect(() => {
    if (!pixExpiresAt || pixApproved || pixCancelled || pixDeclared) return;
    setPixNow(Date.now());
    const id = window.setInterval(() => setPixNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pixExpiresAt, pixApproved, pixCancelled, pixDeclared]);

  async function handleQuote(zip = cep) {
    if (!isValidCep(zip)) {
      toast.error(t("catalog.shippingErrors.invalidCep"));
      return;
    }
    if (items.length === 0) {
      setQuotes([]);
      setSelectedQuote("");
      return;
    }
    quoteSignatureRef.current = itemSignature;
    setQuoting(true);
    setQuoteMsg("");
    setQuotes([]);
    setSelectedQuote("");
    const res = await quoteShipping({
      catalogId,
      destinationZip: zip,
      items: items.map((i) => ({
        key: i.key,
        product_type: i.product_type ?? null,
        weight_grams: i.weight_grams ?? null,
        length_cm: i.length_cm ?? null,
        width_cm: i.width_cm ?? null,
        height_cm: i.height_cm ?? null,
        quantity: i.quantity,
        unit_price: i.unitPrice,
      })),
    });
    setQuoting(false);
    console.log(
      "[ME quote] cep=",
      zip,
      "| items=",
      items.map((i) => ({
        name: i.name,
        qty: i.quantity,
        type: i.product_type ?? "fisico",
        weight_grams: i.weight_grams ?? null,
        dims: [i.length_cm, i.width_cm, i.height_cm].some((v) => v != null)
          ? `${i.length_cm ?? "?"}x${i.width_cm ?? "?"}x${i.height_cm ?? "?"}cm`
          : null,
      })),
      "| =>",
      res.success && Array.isArray(res.quotes)
        ? res.quotes.map((q) => ({
            id: q.serviceId,
            name: q.name,
            price: q.price,
            delivery: q.delivery_text,
          }))
        : { error: res.error, type: res.error_type, http: res.http_status },
    );
    setCoverageMsg(res.coverage_message ?? "");
    if (res.success && Array.isArray(res.quotes) && res.quotes.length) {
      setQuotes(res.quotes as ShippingQuote[]);
    } else {
      setQuoteMsg(
        res.error === "not_connected"
          ? t("catalog.shippingErrors.notConnected")
          : res.error === "needs_reconnect"
            ? (res.message ?? t("catalog.shippingErrors.needsReconnect"))
            : res.error === "no_origin"
              ? (res.message ?? t("catalog.shippingErrors.noOrigin"))
              : res.error === "products_no_dimensions"
                ? (res.message ?? t("catalog.shippingErrors.noDimensions"))
                : res.error === "no_options"
                  ? res.coverage_message
                    ? t("catalog.shippingErrors.noOptionsWithCoverage", {
                        coverage: res.coverage_message,
                      })
                    : t("catalog.shippingErrors.noOptionsRetry")
                  : res.error && res.error.length > 60
                    ? res.error
                    : res.error && res.error !== "no_options"
                      ? res.error
                      : t("catalog.shippingErrors.noOptionsCheck"),
      );
    }
  }

  async function lookupCep(autoFill = true, zip = cep) {
    const clean = zip.replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.erro) {
        if (autoFill) {
          setAddressFromCep(false);
          toast.error(t("catalog.shippingErrors.cepNotFound"));
        }
        return;
      }
      if (autoFill) {
        setCep(data.cep || zip);
        setAddress((prev) => ({
          ...prev,
          street: data.logradouro ?? prev.street,
          district: data.bairro ?? prev.district,
          city: data.localidade ?? prev.city,
          state: data.uf ?? prev.state,
        }));
        setAddressFromCep(true);
      }
    } catch {
      /* silencioso */
    }
  }

  function handleCepChange(value: string) {
    const formatted = formatCep(value);
    setCep(formatted);
    if (formatted.replace(/\D/g, "").length === 8) {
      void lookupCep(true, formatted);
      // Não depende da modalidade já selecionada: digitou CEP com frete
      // disponível, cota na hora (usa o valor recém-digitado).
      if (hasMelhorEnvio) {
        void handleQuote(formatted);
      }
    } else {
      setAddressFromCep(false);
      setAddress((prev) => ({
        ...prev,
        street: "",
        district: "",
        city: "",
        state: "",
      }));
      setQuotes([]);
      setSelectedQuote("");
      setQuoteMsg("");
      setCoverageMsg("");
    }
  }

  function selectDeliveryMethod(method: string) {
    setDeliveryMethod(method);
    if (method !== DIGITAL_DELIVERY_METHOD.key) return;
    // Se o comprador escolheu envio físico e voltou para e-mail, descartamos
    // CEP/endereço ocultos e não os enviamos junto do pedido digital.
    setCep("");
    setQuotes([]);
    setSelectedQuote("");
    setQuoteMsg("");
    setCoverageMsg("");
    setAddressFromCep(false);
    setAddress({
      street: "",
      number: "",
      complement: "",
      district: "",
      city: "",
      state: "",
    });
    quoteSignatureRef.current = "";
  }

  async function applyCoupon(productId: string) {
    const code = String(couponDrafts[productId] ?? "").trim().toUpperCase();
    const productItems = items.filter((item) => item.productId === productId);
    if (!code || couponLoading || productItems.length === 0) return;
    setCouponLoading(true);
    try {
      const result = await validateCoupon({
        catalogId,
        couponCode: code,
        customerPhone,
        items: productItems.map((item) => ({
          product_id: item.productId,
          quantity: item.quantity,
          variation: item.variation ?? null,
          price_option_id: item.priceOptionId ?? null,
        })),
      });
      if (!result.success) {
        setAppliedCoupons((current) => {
          const next = { ...current };
          delete next[productId];
          return next;
        });
        toast.error(result.error || t("catalog.cart.couponInvalid"));
        return;
      }
      setAppliedCoupons((current) => ({
        ...current,
        [productId]: {
          code: String(result.coupon_code),
          amount: Number(result.discount_amount),
          signature: couponSignatureForProduct(productId),
        },
      }));
      setCouponDrafts((current) => ({
        ...current,
        [productId]: String(result.coupon_code),
      }));
    } catch {
      setAppliedCoupons((current) => {
        const next = { ...current };
        delete next[productId];
        return next;
      });
      toast.error(t("catalog.cart.couponInvalid"));
    } finally {
      setCouponLoading(false);
    }
  }

  async function submit(shipping: {
    deliveryMethod: string;
    shippingZip?: string;
    address?: CustomerAddress;
    quote?: ShippingQuote | null;
    shippingCost: number;
  }) {
    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await onFinish(
        customerName,
        customerPhone,
        hasDigital ? customerEmail : "",
        observation,
        shipping,
        couponCodes,
        effectiveProvider ? { provider: effectiveProvider } : null,
      );
      if (result && typeof result === "object" && result.pix) {
        setQrZoom(false);
        setPixKeyCopied(false);
        const expiresAt = new Date(Date.now() + PAYMENT_WINDOW_MS).toISOString();
        setPixDeclared(false);
        setPixApproved(false);
        setPixCancelled(false);
        setPixExpiresAt(expiresAt);
        setPixOrder(result);
        // O lembrete fica na vitrine mesmo se a janela de pagamento for fechada.
        onPixReminder({
          orderId: result.order_id,
          token: result.checkout_token,
          keyValue: result.pix.keyValue ?? null,
          keyType: result.pix.keyType ?? null,
          holderName: result.pix.holderName ?? null,
          total: result.total,
          expiresAt,
          declared: false,
          at: Date.now(),
        });
      } else if (result) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleFinish() {
    // Trava anti-duplo clique: evita dois pedidos iguais.
    if (submitting) return;
    if (!customerName.trim()) {
      toast.error(t("catalog.errors.nameRequired"));
      return;
    }
    const phoneDigits = customerPhone.replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      toast.error(
        directCheckout && allDigital
          ? t("catalog.errors.directCheckoutPhoneRequired")
          : t("catalog.errors.phoneRequired"),
      );
      return;
    }
    if (
      (deliveryMethod === "melhor_envio" || deliveryMethod === "local_delivery") &&
      !address.number.trim()
    ) {
      toast.error(t("catalog.errors.numberRequired"));
      return;
    }
    if (hasDigital) {
      const email = customerEmail.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        toast.error(t("catalog.errors.emailRequired"));
        return;
      }
      if (email !== confirmEmail.trim().toLowerCase()) {
        toast.error(t("catalog.errors.emailMismatch"));
        return;
      }
    }
    if (hasMelhorEnvio && deliveryMethod === "melhor_envio") {
      if (!isValidCep(cep)) {
        toast.error(t("catalog.shippingErrors.cepRequired"));
        return;
      }
      if (quotes.length === 0) {
        toast.error(t("catalog.shippingErrors.noOptionsFinish"));
        return;
      }
      if (!selected) {
        toast.error(t("catalog.shippingErrors.chooseMethod"));
        return;
      }
    }
      const needsAddress =
        deliveryMethod === "melhor_envio" || deliveryMethod === "local_delivery";
      void submit({
        deliveryMethod,
        ...(deliveryMethod === "melhor_envio" && cep ? { shippingZip: cep } : {}),
        ...(needsAddress ? { address } : {}),
        quote: deliveryMethod === "melhor_envio" ? selected : null,
        shippingCost: deliveryMethod === "melhor_envio" ? shippingCost : 0,
      });
  }

  function handleSendCartToWhatsapp() {
    if (submitting || !cartWhatsappUrl) return;
    if (!customerName.trim()) {
      toast.error(t("catalog.errors.nameRequired"));
      return;
    }
    const phoneDigits = customerPhone.replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      toast.error(t("catalog.errors.phoneRequired"));
      return;
    }
    if (hasDigital) {
      const email = customerEmail.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        toast.error(t("catalog.errors.emailRequired"));
        return;
      }
      if (email !== confirmEmail.trim().toLowerCase()) {
        toast.error(t("catalog.errors.emailMismatch"));
        return;
      }
    }
    const opened = window.open(cartWhatsappUrl, "_blank", "noopener,noreferrer");
    if (!opened) window.location.href = cartWhatsappUrl;
  }

  function closePix() {
    setQrZoom(false);
    setPixOrder(null);
    setPixExpiresAt(null);
    onClose();
  }

  async function handleDeclarePix() {
    if (!pixOrder) return;
    const result = await declarePixPaid(pixOrder.order_id, pixOrder.checkout_token);
    if (result.success) {
      setPixDeclared(true);
      toast.success(t("catalog.pix.declared"));
    } else {
      toast.error(String(result.error ?? t("catalog.pix.invalid")));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-foreground/40 md:items-center md:p-6">
      <div className="relative flex h-full w-full max-w-[30rem] flex-col rounded-t-3xl bg-background shadow-xl md:h-auto md:max-h-[calc(100dvh-3rem)] md:max-w-[34rem] md:rounded-2xl">
        <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-foreground">
              {t("catalog.cart.title")}
            </h2>
            {directCheckoutReturnUrl && (
              <a
                href={directCheckoutReturnUrl}
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
              >
                <ChevronLeft className="size-3.5" />
                {t("catalog.cart.directCheckoutBackToSales")}
              </a>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-border"
          >
            <X className="size-4" />
          </button>
        </header>

        {pixOrder && (
          <div className="absolute inset-0 z-10 flex flex-col bg-background">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <h3 className="text-lg font-bold text-foreground">{t("catalog.pix.title")}</h3>
              <p className="text-sm text-muted-foreground">
                {money(pixOrder.total)} · {pixOrder.pix.holderName
                  ? `${t("catalog.pix.holder")}: ${pixOrder.pix.holderName}`
                  : ""}
              </p>
              {pixOrder.coupon_code && Number(pixOrder.discount_amount ?? 0) > 0 && (
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {t("catalog.cart.couponDiscount", { code: pixOrder.coupon_code })}: −
                  {money(Number(pixOrder.discount_amount))}
                </p>
              )}

              {pixExpiresAt && !pixApproved && !pixDeclared && (
                <div
                  className={`rounded-xl border p-3 text-sm ${
                    pixCountdown.expired
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-primary/30 bg-primary/5 text-foreground"
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  <p className="font-semibold">
                    {pixCountdown.expired
                      ? t("catalog.paymentCountdown.expired")
                      : t("catalog.paymentCountdown.running", {
                          time: formatCountdown(pixCountdown.total),
                        })}
                  </p>
                  {pixCountdown.expired && (
                    <button
                      type="button"
                      onClick={closePix}
                      className="mt-2 rounded-lg border border-current/30 px-3 py-1.5 text-xs font-semibold"
                    >
                      {t("catalog.paymentCountdown.newOrder")}
                    </button>
                  )}
                </div>
              )}

              {pixOrder.pix.qrUrl && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">
                    {t("catalog.pix.qrTitle")}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t("catalog.pix.scanQr")}
                  </p>
                  <button
                    type="button"
                    onClick={() => setQrZoom(true)}
                    aria-label={t("catalog.pix.qrTitle")}
                    className="mx-auto block w-full max-w-[19rem] rounded-2xl border border-border bg-white p-3 shadow-sm transition hover:border-primary"
                  >
                    <img
                      src={pixOrder.pix.qrUrl}
                      alt={t("catalog.pix.qrTitle")}
                      loading="eager"
                      decoding="async"
                      className="mx-auto aspect-square w-full object-contain"
                    />
                    <span className="mt-2 block text-center text-xs font-medium text-primary">
                      {t("catalog.pix.qrZoomHint")}
                    </span>
                  </button>
                </div>
              )}

              {pixOrder.pix.keyValue && (
                <div className="rounded-2xl border border-[var(--shop-primary)]/30 bg-[var(--shop-accent)]/40 p-5 text-center shadow-sm">
                  <p className="text-sm font-bold text-foreground">
                    {t("catalog.pix.keyTitle")} ({pixOrder.pix.keyType})
                  </p>
                  <p className="mt-1 break-all font-mono text-base font-bold text-foreground">
                    {pixOrder.pix.keyValue}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void copyText(String(pixOrder.pix.keyValue)).then(() => {
                        setPixKeyCopied(true);
                        toast.success(t("catalog.pix.copied"));
                        window.setTimeout(() => setPixKeyCopied(false), 2000);
                      });
                    }}
                    className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-md transition-all active:scale-[0.98] ${
                      pixKeyCopied ? "bg-emerald-500" : "hover:brightness-110"
                    }`}
                    style={pixKeyCopied ? undefined : { background: "var(--shop-primary)" }}
                  >
                    {pixKeyCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
                    {pixKeyCopied ? t("catalog.pix.copied") : t("catalog.pix.copyKey")}
                  </button>
                </div>
              )}

              {pixCancelled ? (
                <p className="rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive">
                  {t("catalog.pix.cancelled")}
                </p>
              ) : pixApproved ? (
                <p className="rounded-xl bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-700">
                  {t("catalog.pix.approved")}
                </p>
              ) : pixDeclared ? (
                <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700">
                  {t("catalog.pix.declared")}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">{t("catalog.pix.waiting")}</p>
              )}
            </div>

            <div className="space-y-2 border-t border-border p-4">
              <button
                type="button"
                disabled={pixDeclared || pixApproved || pixCancelled}
                onClick={() => void handleDeclarePix()}
                className="w-full rounded-2xl bg-primary py-3.5 font-semibold text-primary-foreground disabled:opacity-50"
              >
                {t("catalog.pix.declarePaid")}
              </button>
              <button
                type="button"
                onClick={closePix}
                className="w-full rounded-2xl border border-border py-3 text-sm font-semibold text-muted-foreground"
              >
                {t("common.close")}
              </button>
            </div>

            {qrZoom && pixOrder.pix.qrUrl && (
              <div
                className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/95 p-5"
                onClick={() => setQrZoom(false)}
              >
                <button
                  type="button"
                  onClick={() => setQrZoom(false)}
                  aria-label={t("common.close")}
                  className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/20 text-white backdrop-blur-sm"
                >
                  <X className="size-5" />
                </button>
                <img
                  src={pixOrder.pix.qrUrl}
                  alt={t("catalog.pix.qrTitle")}
                  loading="eager"
                  className="max-h-[75vh] max-w-full rounded-xl bg-white object-contain p-3"
                />
                <p className="text-center text-sm text-white/80">{t("catalog.pix.scanQr")}</p>
              </div>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pt-4 pb-4">
          {directCheckout && allDigital && onlinePaymentAvailable && (
            <p className="rounded-xl border border-[var(--shop-primary)]/25 bg-[var(--shop-accent)]/50 px-3 py-2.5 text-sm leading-relaxed text-foreground">
              {t("catalog.cart.directCheckoutOnlineHint")}
            </p>
          )}
          <div className="space-y-2">
            {items.length === 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {t("catalog.cart.empty")}
              </p>
            )}
            {items.map((item) => (
              <div
                key={item.key}
                className="flex gap-3 rounded-2xl border border-border bg-card p-3"
              >
                <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-muted">
                  {item.image && (
                    <img
                      src={optimizedImageUrl(item.image, IMAGE_WIDTHS.thumb) ?? item.image}
                      alt={item.name}
                      width={IMAGE_WIDTHS.thumb}
                      height={IMAGE_WIDTHS.thumb}
                      loading="lazy"
                      decoding="async"
                      onError={imageFallback(item.image)}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="whitespace-normal break-words font-semibold text-foreground">
                    {item.name}
                  </p>
                  {item.variation && (
                    <p className="truncate text-xs text-muted-foreground">{item.variation}</p>
                  )}
                  <p className="text-sm font-semibold" style={{ color: primary }}>
                    {money(item.unitPrice * item.quantity)}
                  </p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex items-center gap-3 rounded-full border border-border px-3 py-1">
                      <button
                        onClick={() => onChangeQty(item.key, -1)}
                        aria-label={t("catalog.product.decrease")}
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-5 text-center text-sm font-semibold">{item.quantity}</span>
                      <button
                        onClick={() => onChangeQty(item.key, 1)}
                        aria-label={t("catalog.product.increase")}
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <button
                      onClick={() => onRemove(item.key)}
                      aria-label={t("catalog.cart.removeItem")}
                      className="text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {items.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-border p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {t("catalog.cart.couponLabel")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("catalog.cart.couponOnePerProductHint")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("catalog.cart.couponPhoneRequired")}
                </p>
              </div>
              {couponProducts.map((product) => {
                const applied = currentCoupons.find((coupon) => coupon.productId === product.productId);
                const draft = couponDrafts[product.productId] ?? "";
                return (
                  <div
                    key={product.productId}
                    className="space-y-2 rounded-xl border border-[var(--shop-primary)]/25 bg-[var(--shop-accent)]/30 p-3"
                  >
                    <label
                      htmlFor={`checkout-coupon-${product.productId}`}
                      className="block text-sm font-semibold text-foreground"
                    >
                      {t("catalog.cart.couponForProduct", { product: product.name })}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id={`checkout-coupon-${product.productId}`}
                        value={draft}
                        onChange={(event) => {
                          const value = event.target.value.toUpperCase();
                          setCouponDrafts((current) => ({
                            ...current,
                            [product.productId]: value,
                          }));
                          setAppliedCoupons((current) => {
                            const next = { ...current };
                            delete next[product.productId];
                            return next;
                          });
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void applyCoupon(product.productId);
                          }
                        }}
                        autoComplete="off"
                        maxLength={32}
                        placeholder={t("catalog.cart.couponPlaceholder")}
                        className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => void applyCoupon(product.productId)}
                        disabled={couponLoading || !draft.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        style={{ background: primary }}
                      >
                        {couponLoading && <Loader2 className="size-4 animate-spin" />}
                        {t("catalog.cart.couponApply")}
                      </button>
                    </div>
                    {applied && (
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {t("catalog.cart.couponApplied", {
                          code: applied.code,
                          amount: money(applied.amount),
                        })}
                      </p>
                    )}
                  </div>
                );
              })}
              {availableDeliveryMethods.length > 1 && (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-foreground">
                    {t("catalog.cart.deliveryQuestion")}
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {availableDeliveryMethods.map((m) => {
                      const meta = DELIVERY_METHODS.find((d) => d.key === m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => selectDeliveryMethod(m)}
                          className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                            deliveryMethod === m
                              ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                              : "border-border bg-card text-muted-foreground"
                          }`}
                        >
                          <span className="text-lg">{deliveryMethodIcon(m)}</span>
                          {deliveryMethodLabel(m, t, meta?.label)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {availableDeliveryMethods.length === 1 && (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground">
                  <span className="text-lg">{deliveryMethodIcon(deliveryMethod)}</span>
                  {deliveryMethodLabel(deliveryMethod, t)}
                </div>
              )}
              {deliveryMethod === DIGITAL_DELIVERY_METHOD.key && hasDigital && (
                <p className="rounded-xl bg-[var(--shop-accent)]/60 px-3 py-2 text-xs text-foreground/80">
                  {t("catalog.cart.digitalDeliveryHint")}
                </p>
              )}

              {deliveryMethod === "melhor_envio" && (
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-foreground">
                    {t("catalog.cart.cepLabel")} <span className="text-destructive">*</span>
                  </label>
                  <p className="text-xs text-muted-foreground">{t("catalog.cart.cepHint")}</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      value={cep}
                      onChange={(e) => handleCepChange(e.target.value)}
                      placeholder="00000-000"
                      maxLength={9}
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                    />
                    {hasMelhorEnvio && (
                      <button
                        type="button"
                        onClick={() => void handleQuote()}
                        disabled={quoting}
                        className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-50"
                        style={{ background: primary }}
                      >
                        {quoting ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          t("catalog.cart.calculateShipping")
                        )}
                      </button>
                    )}
                  </div>

                  {quoteMsg && <p className="text-xs text-muted-foreground">{quoteMsg}</p>}

                  {quotes.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 pt-1">
                      {quotes.map((q) => (
                        <button
                          key={q.serviceId}
                          type="button"
                          onClick={() => setSelectedQuote(q.serviceId)}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm transition-colors ${
                            selectedQuote === q.serviceId
                              ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                              : "border-border bg-card text-muted-foreground"
                          }`}
                        >
                          <span className="font-semibold">{q.name}</span>
                          <span className="text-right">
                            <span className="block font-bold text-foreground">
                              {money(q.price)}
                            </span>
                            {q.delivery_text && (
                              <span className="block text-xs text-muted-foreground">
                                {q.delivery_text}
                              </span>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {quotes.length > 0 && coverageMsg && (
                    <p className="rounded-lg bg-[var(--shop-accent)]/60 px-3 py-2 text-xs font-medium text-foreground/80">
                      {coverageMsg}
                    </p>
                  )}
                </div>
              )}

              {(deliveryMethod === "melhor_envio" || deliveryMethod === "local_delivery") && (
                <div className="space-y-2 border-t border-dashed border-border pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-foreground">
                      {t("catalog.cart.addressTitle")}
                    </p>
                    {addressFromCep && (
                      <button
                        type="button"
                        onClick={() => setAddressFromCep(false)}
                        className="text-xs font-semibold underline underline-offset-2"
                        style={{ color: primary }}
                      >
                        {t("catalog.cart.editAddress")}
                      </button>
                    )}
                  </div>
                  {addressFromCep && (
                    <p className="text-xs text-muted-foreground">
                      {t("catalog.cart.addressAutofilled")}
                    </p>
                  )}
                  <div>
                    <input
                      type="text"
                      readOnly={addressFromCep}
                      value={address.street}
                      onChange={(e) => setAddress((p) => ({ ...p, street: e.target.value }))}
                      placeholder={t("catalog.cart.street")}
                      className={`w-full rounded-xl border border-border px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)] ${
                        addressFromCep ? "bg-muted text-muted-foreground" : "bg-card"
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <input
                        type="text"
                        value={address.number}
                        onChange={(e) => setAddress((p) => ({ ...p, number: e.target.value }))}
                        placeholder={`${t("catalog.cart.number")} *`}
                        className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                      />
                    </div>
                    <input
                      type="text"
                      value={address.complement}
                      onChange={(e) => setAddress((p) => ({ ...p, complement: e.target.value }))}
                      placeholder={t("catalog.cart.complement")}
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      readOnly={addressFromCep}
                      value={address.district}
                      onChange={(e) => setAddress((p) => ({ ...p, district: e.target.value }))}
                      placeholder={t("catalog.cart.district")}
                      className={`w-full rounded-xl border border-border px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)] ${
                        addressFromCep ? "bg-muted text-muted-foreground" : "bg-card"
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <input
                      type="text"
                      readOnly={addressFromCep}
                      value={address.city}
                      onChange={(e) => setAddress((p) => ({ ...p, city: e.target.value }))}
                      placeholder={t("catalog.cart.city")}
                      className={`w-full rounded-xl border border-border px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)] ${
                        addressFromCep ? "bg-muted text-muted-foreground" : "bg-card"
                      }`}
                    />
                    <input
                      type="text"
                      readOnly={addressFromCep}
                      value={address.state}
                      onChange={(e) => setAddress((p) => ({ ...p, state: e.target.value }))}
                      placeholder={t("catalog.cart.state")}
                      maxLength={2}
                      className={`w-16 rounded-xl border border-border px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)] ${
                        addressFromCep ? "bg-muted text-muted-foreground" : "bg-card"
                      }`}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-semibold text-foreground">
                  {t("catalog.cart.nameLabel")} <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t("catalog.cart.namePlaceholder")}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-foreground">
                  {directCheckout && allDigital
                    ? t("catalog.cart.directCheckoutPhoneLabel")
                    : t("catalog.cart.phoneLabel")}{" "}
                  <span className="text-destructive">*</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={t("catalog.cart.phonePlaceholder")}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                />
                {directCheckout && allDigital && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("catalog.cart.directCheckoutPhoneHint")}
                  </p>
                )}
              </div>
              {hasDigital && (
                <>
              <div>
                <label className="mb-1 block text-sm font-semibold text-foreground">
                  {t("catalog.cart.emailLabel")} <span className="text-destructive">*</span>
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder={t("catalog.cart.emailPlaceholder")}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-foreground">
                  {t("catalog.cart.confirmEmailLabel")} <span className="text-destructive">*</span>
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  placeholder={t("catalog.cart.confirmEmailPlaceholder")}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("catalog.cart.digitalEmailHint")}
                </p>
              </div>
                </>
              )}
              <div>
                <label className="mb-1 block text-sm font-semibold text-foreground">
                  {t("catalog.cart.noteLabel")}
                </label>
                <textarea
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                  placeholder={t("catalog.cart.notePlaceholder")}
                  rows={2}
                  className="w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-[var(--shop-primary)]"
                />
              </div>

              {onlinePaymentAvailable && (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-foreground">
                    {t("catalog.cart.paymentQuestion")}
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {pixConfig?.available && (
                      <button
                        type="button"
                        onClick={() => setPaymentProvider("pix_manual")}
                        className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors ${
                          effectiveProvider === "pix_manual"
                            ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        <span className="text-lg">⚡</span>
                        <span>
                          {t("catalog.pix.payWith")}
                          <span className="block text-xs font-normal text-muted-foreground">
                            {t("catalog.paymentMethods.pix")}
                          </span>
                        </span>
                      </button>
                    )}
                    {paymentMethods.map((method) => (
                      <button
                        key={method.provider}
                        type="button"
                        onClick={() => setPaymentProvider(method.provider)}
                        className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors ${
                          effectiveProvider === method.provider
                            ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        <span className="text-lg">💳</span>
                        <span>
                          {method.provider === "mercadopago"
                            ? t("catalog.cart.mercadoPagoPixOrCard")
                            : method.label}
                          <span className="block text-xs font-normal text-muted-foreground">
                            {t("catalog.cart.payOnlineIn", { currency: method.currency })}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("catalog.cart.paymentNotice")}
                  </p>
                  {hasPhysical && cartWhatsappUrl ? (
                    <div className="mt-3 border-t border-border pt-3">
                      <button
                        type="button"
                        onClick={handleSendCartToWhatsapp}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3 py-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-600/15 dark:text-emerald-300"
                      >
                        <MessageCircle className="size-4" />
                        {t("catalog.cart.sendCartWhatsapp")}
                      </button>
                      <p className="mt-1 text-center text-[11px] leading-relaxed text-muted-foreground">
                        {t("catalog.cart.sendCartWhatsappHint")}
                      </p>
                    </div>
                  ) : whatsappPaymentHelpUrl ? (
                    <div className="mt-3 border-t border-border pt-2 text-center">
                      <a
                        href={whatsappPaymentHelpUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
                      >
                        <MessageCircle className="size-3.5 text-emerald-700 dark:text-emerald-400" />
                        {directCheckout && allDigital
                          ? t("catalog.cart.directCheckoutWhatsappOptional")
                          : t("catalog.cart.whatsappPaymentHelp")}
                      </a>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {directCheckout && allDigital
                          ? t("catalog.cart.directCheckoutWhatsappHint")
                          : t("catalog.cart.whatsappPaymentHelpHint")}
                      </p>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t border-border px-4 py-2.5">
          <div className="flex items-center gap-2" title={t("catalog.cart.currencyHint")}>
            <span className="shrink-0 text-[11px] font-semibold text-foreground">
              {t("catalog.cart.currencyLabel")}
            </span>
            <CurrencyPicker
              value={displayCurrency}
              onChange={onCurrencyChange}
              unavailableCodes={unavailableCurrencyCodes}
              compact
              className="min-w-0 flex-1"
            />
            {ratesLoading && (
              <span className="shrink-0 text-[10px] text-muted-foreground">
                {t("catalog.cart.currencyLoading")}
              </span>
            )}
          </div>
          <p className="text-[10px] leading-tight text-muted-foreground">
            {conversionAvailable
              ? t("catalog.cart.currencyChargedIn", {
                  display: displayCurrency,
                  charge: currency,
                })
              : t("catalog.cart.currencyNoRate", {
                  display: displayCurrency,
                  charge: currency,
                })}
          </p>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("common.subtotal")}</span>
            <span>{money(subtotal)}</span>
          </div>
          {currentCoupons.map((coupon) => (
            <div
              key={coupon.productId}
              className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
            >
              <span className="truncate">
                {t("catalog.cart.couponDiscount", { code: coupon.code })}
              </span>
              <span className="shrink-0">−{money(coupon.amount)}</span>
            </div>
          ))}
          {deliveryMethod === "melhor_envio" && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {t("catalog.cart.shipping")} {selected ? `(${selected.name})` : ""}
              </span>
              <span>{shippingCost > 0 ? money(shippingCost) : "—"}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-sm font-bold text-foreground">
            <span>{t("common.total")}</span>
            <span>{money(grandTotal)}</span>
          </div>
          <button
            onClick={handleFinish}
            disabled={items.length === 0 || submitting}
            className="btn-shimmer btn-elevated flex w-full items-center justify-center gap-2 rounded-2xl py-3 font-semibold text-white disabled:opacity-50 transition-transform hover:scale-[1.02]"
            style={{ background: primary }}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting
              ? effectiveProvider
                ? t("catalog.cart.openingPayment")
                : t("catalog.cart.submittingOrder")
              : effectiveProvider === "pix_manual"
                ? t("catalog.pix.payWith")
                : effectiveProvider
                  ? t("catalog.cart.payWith", {
                      provider: PROVIDER_LABELS[effectiveProvider] ?? "Mercado Pago",
                    })
                  : t("catalog.cart.finishWhatsapp")}
          </button>
        </div>
      </div>
    </div>
  );
}

function StorefrontDetails({
  catalog,
  primary,
  accent,
  bgColor,
}: {
  catalog: Catalog;
  primary: string;
  accent: string;
  bgColor: string;
}) {
  const { t } = useI18n();
  const hasOwnerInfo =
    catalog.owner_photo_url || catalog.owner_name || catalog.owner_bio || catalog.owner_hours;

  return (
    <div className="mt-8 space-y-8 px-5">
      <section>
        <h2
          className="text-center text-lg font-bold"
          style={{ fontFamily: getFontFamily(catalog.store_font ?? "moderna"), color: primary }}
        >
          {t("catalog.welcome.howItWorks")}
        </h2>
        <div className="mt-4 space-y-3">
          {[
            {
              number: "1",
              title: t("catalog.welcome.step1Title"),
              description: t("catalog.welcome.step1Text"),
            },
            {
              number: "2",
              title: t("catalog.welcome.step2Title"),
              description: t("catalog.welcome.step2Text"),
            },
          ].map((step) => (
            <div
              key={step.number}
              className="flex items-start gap-4 rounded-2xl border p-4"
              style={{
                borderColor: `${primary}20`,
                backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
              }}
            >
              <div
                className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ background: primary }}
              >
                {step.number}
              </div>
              <div>
                <p className="font-semibold text-foreground">{step.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {hasOwnerInfo && (
        <section>
          <h2
            className="text-center text-lg font-bold"
            style={{ fontFamily: getFontFamily(catalog.store_font ?? "moderna"), color: primary }}
          >
            {t("catalog.welcome.about")}
          </h2>
          <div
            className="mt-4 flex flex-col items-center gap-4 rounded-2xl border p-5 text-center"
            style={{
              borderColor: `${primary}20`,
              backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
            }}
          >
            {catalog.owner_photo_url && (
              <img
                src={
                  optimizedImageUrl(catalog.owner_photo_url, IMAGE_WIDTHS.thumb) ??
                  catalog.owner_photo_url
                }
                alt={catalog.owner_name ?? t("catalog.welcome.ownerPhotoAlt")}
                loading="lazy"
                decoding="async"
                onError={imageFallback(catalog.owner_photo_url)}
                className="size-20 rounded-full border-3 object-cover"
                style={{ borderColor: primary }}
              />
            )}
            {catalog.owner_name && (
              <p className="text-base font-bold" style={{ color: primary }}>
                {catalog.owner_name}
              </p>
            )}
            {catalog.owner_bio && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {catalog.owner_bio}
              </p>
            )}
            {catalog.owner_hours && (
              <div
                className="mt-1 flex items-center gap-2 rounded-xl px-4 py-2 text-sm text-muted-foreground"
                style={{ background: `${primary}0A` }}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="size-4 shrink-0"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                {catalog.owner_hours}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/* ─── Welcome Page ──────────────────────────────────────────────── */

function WelcomePage({
  catalog,
  banners,
  bannerAutoplay,
  bannerInterval,
  bannerIndicators,
  highlights,
  products,
  isOwner,
  forceEditable = false,
  theme,
  logoSizeClass,
  logoJustify,
  onEnter,
  onOpenProduct,
}: {
  catalog: Catalog;
  banners: Banner[];
  bannerAutoplay: boolean;
  bannerInterval: number;
  bannerIndicators: boolean;
  highlights: CatalogHighlight[];
  products: Product[];
  isOwner: boolean;
  forceEditable?: boolean;
  theme: React.CSSProperties;
  logoSizeClass: string;
  logoJustify: string;
  onEnter: () => void;
  onOpenProduct: (product: Product) => void;
}) {
  const { t } = useI18n();
  const primary = catalog.primary_color ?? "#8b5cf6";
  const accent = catalog.accent_color ?? "#f3eefc";
  const bgColor = catalog.background_color ?? "#FFFFFF";
  const whatsappColor = catalog.whatsapp_button_color ?? "#8b5cf6";
  const socialLinks = resolveStoreSocialLinks(catalog.instagram_url, catalog.facebook_url);
  const activePayments = Array.isArray(catalog.payment_methods)
    ? PAYMENT_METHODS.filter((m) => (catalog.payment_methods as string[]).includes(m.key))
    : [];
  const hasOwnerInfo =
    catalog.owner_photo_url || catalog.owner_name || catalog.owner_bio || catalog.owner_hours;

  return (
    <div
      className="app-shell pb-[calc(8rem+env(safe-area-inset-bottom))]"
      style={{ ...theme, backgroundColor: bgColor }}
    >
      {/* Seletor de idioma: disponível já na capa, antes de entrar no catálogo. */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-end px-4 pt-3">
        <div className="pointer-events-auto">
          <LanguageSelector align="end" />
        </div>
      </div>
      {/* ── Cover + Logo + Name ── */}
      <header className="relative">
        <div
          className="relative h-40 w-full bg-cover bg-center"
          style={{ backgroundColor: accent }}
        >
          {catalog.cover_url && (
            <img
              src={optimizedImageUrl(catalog.cover_url, IMAGE_WIDTHS.card) ?? catalog.cover_url}
              alt=""
              aria-hidden="true"
              loading="eager"
              decoding="async"
              onError={imageFallback(catalog.cover_url)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div className="cover-glass h-full w-full" />
        </div>
        <div className="px-5">
          <div className="mt-2 flex items-end gap-3" style={{ justifyContent: logoJustify }}>
            <div className="relative isolate shrink-0">
              {/* halo com o mesmo blur da capa, atrás do círculo, sem cobrir a foto */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-5 -z-10 rounded-full bg-white/25 backdrop-blur-md"
              />
              <div
                className={`${logoSizeClass} overflow-hidden rounded-full border-4 border-background bg-muted`}
                style={{ backgroundColor: accent }}
              >
                {catalog.logo_url && (
                  <img
                    src={optimizedImageUrl(catalog.logo_url, IMAGE_WIDTHS.card) ?? catalog.logo_url}
                    alt={catalog.store_name}
                    loading="eager"
                    decoding="async"
                    onError={imageFallback(catalog.logo_url)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>
          <h1
            className="mt-3 text-2xl font-bold text-center"
            style={{
              fontFamily: getFontFamily(catalog.store_font ?? "moderna"),
              color: primary,
            }}
          >
            {catalog.store_name}
          </h1>
          {catalog.store_description && (
            <p className="mt-2 text-center text-sm leading-relaxed text-muted-foreground">
              {catalog.store_description}
            </p>
          )}
          <div className="mt-3 flex items-center justify-center gap-2">
            <CartIcon style={catalog.cart_style ?? "carrinho"} className="size-5" color={primary} />
            <span className="text-sm text-muted-foreground">{t("catalog.header.cart")}</span>
          </div>
        </div>
      </header>

      {banners.length > 0 && (
        <StorefrontBannerCarousel
          banners={banners}
          autoplay={bannerAutoplay}
          interval={bannerInterval}
          indicators={bannerIndicators}
        />
      )}

      <StorefrontHighlights
        highlights={highlights}
        products={products}
        primary={primary}
        onOpenProduct={(product) => {
          onEnter();
          onOpenProduct(product);
        }}
      />

      {/* ── Entrar button (primeiro) ── */}
      <div className="mt-6 px-5">
        <button
          onClick={onEnter}
          className="btn-shimmer btn-elevated w-full rounded-2xl py-4 font-semibold text-white transition-transform hover:scale-[1.02]"
          style={{ background: primary }}
        >
          {t("catalog.welcome.enter")}
        </button>
      </div>

      {/* ── Instagram button ── */}
      {socialLinks.instagramUrl && (
        <div className="px-5 mt-3">
          <a
            href={socialLinks.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-shimmer btn-elevated flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f09433] via-[#e6683c] to-[#bc1888] py-4 font-semibold text-white transition-transform hover:scale-[1.02]"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="size-5">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
            </svg>
            {t("catalog.welcome.followInstagram")}
          </a>
        </div>
      )}

      {socialLinks.facebookUrl && (
        <div className="px-5 mt-3">
          <a
            href={socialLinks.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-shimmer btn-elevated flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1877f2] py-4 font-semibold text-white transition-transform hover:scale-[1.02]"
          >
            <span aria-hidden="true" className="text-xl font-bold leading-none">
              f
            </span>
            {t("catalog.welcome.followFacebook")}
          </a>
        </div>
      )}

      {/* ── WhatsApp button ── */}
      {catalog.whatsapp && (
        <div className="px-5 mt-3">
          <a
            href={whatsappLink(
              catalog.whatsapp,
              t("catalog.whatsapp.helloStore", { store: catalog.store_name }),
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-shimmer btn-elevated flex w-full items-center justify-center gap-2 rounded-2xl py-4 font-semibold text-white transition-transform hover:scale-[1.02]"
            style={{ background: whatsappColor }}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="size-5">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
            </svg>
            {t("catalog.whatsapp.contactStore")}
          </a>
        </div>
      )}

      {/* ── Como Funciona ── */}
      <section className="mt-8 px-5">
        <h2
          className="text-lg font-bold text-center"
          style={{ fontFamily: getFontFamily(catalog.store_font ?? "moderna"), color: primary }}
        >
          {t("catalog.welcome.howItWorks")}
        </h2>
        <div className="mt-4 space-y-3">
          <div
            className="flex items-start gap-4 rounded-2xl border p-4"
            style={{
              borderColor: `${primary}20`,
              backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
            }}
          >
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ background: primary }}
            >
              1
            </div>
            <div>
              <p className="font-semibold text-foreground">{t("catalog.welcome.step1Title")}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {t("catalog.welcome.step1Text")}
              </p>
            </div>
          </div>
          <div
            className="flex items-start gap-4 rounded-2xl border p-4"
            style={{
              borderColor: `${primary}20`,
              backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
            }}
          >
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ background: primary }}
            >
              2
            </div>
            <div>
              <p className="font-semibold text-foreground">{t("catalog.welcome.step2Title")}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {t("catalog.welcome.step2Text")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Formas de pagamento ── */}
      {activePayments.length > 0 && (
        <section className="mt-8 px-5">
          <h2
            className="text-lg font-bold text-center"
            style={{ fontFamily: getFontFamily(catalog.store_font ?? "moderna"), color: primary }}
          >
            {t("catalog.paymentMethods.title")}
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {activePayments.map((m) => (
              <div
                key={m.key}
                className="flex items-center gap-3 rounded-2xl border p-4"
                style={{
                  borderColor: `${primary}20`,
                  backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
                }}
              >
                <div
                  className="flex size-9 items-center justify-center rounded-full text-base"
                  style={{ background: `${primary}15` }}
                >
                  {m.key === "pix" && "⚡"}
                  {m.key === "credit_card" && "💳"}
                  {m.key === "debit_card" && "💳"}
                  {m.key === "pix_auto" && "🔄"}
                  {m.key === "cash" && "💵"}
                </div>
                <span className="text-sm font-medium text-foreground">
                  {paymentMethodLabel(m.key, t, m.label)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Apresentação da dona ── */}
      {hasOwnerInfo && (
        <section className="mt-8 px-5">
          <h2
            className="text-lg font-bold text-center"
            style={{ fontFamily: getFontFamily(catalog.store_font ?? "moderna"), color: primary }}
          >
            {t("catalog.welcome.about")}
          </h2>
          <div
            className="mt-4 flex flex-col items-center gap-4 rounded-2xl border p-5 text-center"
            style={{
              borderColor: `${primary}20`,
              backgroundColor: bgColor === "#FFFFFF" || !bgColor ? `${primary}06` : accent,
            }}
          >
            {catalog.owner_photo_url && (
              <img
                src={
                  optimizedImageUrl(catalog.owner_photo_url, IMAGE_WIDTHS.thumb) ??
                  catalog.owner_photo_url
                }
                alt={catalog.owner_name ?? t("catalog.welcome.ownerPhotoAlt")}
                loading="lazy"
                decoding="async"
                onError={imageFallback(catalog.owner_photo_url)}
                className="size-20 rounded-full border-3 object-cover"
                style={{ borderColor: primary }}
              />
            )}
            {catalog.owner_name && (
              <p className="text-base font-bold" style={{ color: primary }}>
                {catalog.owner_name}
              </p>
            )}
            {catalog.owner_bio && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {catalog.owner_bio}
              </p>
            )}
            {catalog.owner_hours && (
              <div
                className="mt-1 flex items-center gap-2 rounded-xl px-4 py-2 text-sm text-muted-foreground"
                style={{ background: `${primary}0A` }}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="size-4 shrink-0"
                >
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                {catalog.owner_hours}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── WhatsApp floating (always on welcome) ── */}
      {catalog.whatsapp && (
        <DraggableWhatsappButton
          catalogId={catalog.id}
          isOwner={isOwner}
          forceEditable={forceEditable}
          phone={catalog.whatsapp}
          storeName={catalog.store_name}
          color={whatsappColor}
          positionX={catalog.whatsapp_button_position_x ?? null}
          positionY={catalog.whatsapp_button_position_y ?? null}
        />
      )}

      <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-[30rem] -translate-x-1/2 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="flex flex-col items-center justify-center py-3">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            <LayoutGrid className="size-4" />
            {t("catalog.footer.backHome")}
          </Link>
          <PublicLegalFooter className="mt-2" />
        </div>
      </nav>
    </div>
  );
}

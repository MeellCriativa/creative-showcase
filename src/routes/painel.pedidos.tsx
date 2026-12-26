import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Loader2,
  MessageCircle,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog } from "@/hooks/useCatalog";
import { useOrderNotifications } from "@/hooks/useOrderNotifications";
import { useI18n, type MessageKey } from "@/i18n";
import { formatMoney, resolveOrderCurrency, resolveStoreCurrency } from "@/lib/currency";
import { whatsappLink } from "@/lib/whatsapp";
import {
  listDigitalDeliveries,
  runDeliveryAction,
  type DeliveryAction,
} from "@/lib/digitalDelivery";
import type { DigitalDelivery } from "@/lib/catalog";
import { meApi } from "@/lib/shipping";
import { confirmPixPayment, discardOrderRequest } from "@/lib/pixManual";
import { confirmOfflineOrderPayment } from "@/lib/payments";
import { OrderPushOptIn } from "@/components/OrderPushOptIn";
import { getAffiliateOrderIdentities, type AffiliateOrderIdentity } from "@/lib/affiliateOrders";
import { EmptyCatalog } from "./painel.categorias";

export const Route = createFileRoute("/painel/pedidos")({
  component: PedidosPage,
});

type OrderItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  variation?: string;
  weight_grams?: number | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
};
type OrderRow = {
  id: string;
  catalog_id: string;
  customer_name: string;
  customer_phone: string | null;
  customer_email?: string | null;
  affiliate_ref?: string | null;
  affiliate_click_id?: string | null;
  payment_status?: string | null;
  payment_provider?: string | null;
  payment_method?: string | null;
  is_test_order?: boolean | null;
  pix_declared_at?: string | null;
  pix_confirmed_at?: string | null;
  items: OrderItem[];
  note: string | null;
  total: number;
  subtotal: number | null;
  coupon_code?: string | null;
  discount_amount?: number | null;
  delivery_method: string | null;
  shipping_zip: string | null;
  customer_street: string | null;
  customer_number: string | null;
  customer_complement: string | null;
  customer_district: string | null;
  customer_city: string | null;
  customer_state: string | null;
  shipping_service: string | null;
  shipping_service_name: string | null;
  shipping_cost: number | null;
  shipping_eta_text: string | null;
  me_order_id: string | null;
  me_status: string | null;
  me_tracking: string | null;
  me_protocol: string | null;
  me_label_url: string | null;
  status: string;
  created_at: string;
  /** Moeda do pedido no momento da compra. NULL = pedido anterior à Etapa 1. */
  currency: string | null;
};
type NativeAffiliateSale = {
  commission_amount: number;
  currency: string;
  product_name: string;
  status: "pending_payment" | "payable" | "paid" | "void" | "review";
  affiliate_name: string;
};

const STATUSES = [
  "novo",
  "confirmado",
  "em_preparacao",
  "pronto",
  "finalizado",
  "cancelado",
] as const;

/** Chave de tradução de cada status; o valor técnico do banco não muda. */
const STATUS_LABEL_KEYS: Record<string, MessageKey> = {
  novo: "orders.status.novo",
  confirmado: "orders.status.confirmado",
  em_preparacao: "orders.status.emPreparacao",
  pronto: "orders.status.pronto",
  finalizado: "orders.status.finalizado",
  cancelado: "orders.status.cancelado",
};

const STATUS_CLASSES: Record<string, string> = {
  novo: "bg-blue-100 text-blue-700",
  confirmado: "bg-green-100 text-green-700",
  em_preparacao: "bg-purple-100 text-purple-700",
  pronto: "bg-green-100 text-green-700",
  finalizado: "bg-muted text-muted-foreground",
  cancelado: "bg-red-100 text-destructive",
};

type Filter = "todos" | "hoje" | "pendentes" | "finalizados";

const PENDING_STATUSES = ["novo", "confirmado", "em_preparacao", "pronto"];

function isToday(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function PedidosPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog } = useMyCatalog(user?.id);
  const { notifications, unreadCount, markAllAsRead } = useOrderNotifications();
  const [filter, setFilter] = useState<Filter>("todos");
  const [markingRead, setMarkingRead] = useState(false);

  const { data: orders, isLoading } = useQuery<OrderRow[]>({
    queryKey: ["orders", catalog?.id],
    enabled: !!catalog,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("catalog_id", catalog!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as OrderRow[];
    },
  });

  const affiliateOrderIds = (orders ?? [])
    .filter((order) => !!order.affiliate_ref)
    .map((order) => order.id);
  const affiliateIdentityQuery = useQuery<AffiliateOrderIdentity[]>({
    queryKey: ["affiliate-order-identities", catalog?.id, affiliateOrderIds.join(",")],
    enabled: catalog?.slug === "meell-criativa" && affiliateOrderIds.length > 0,
    retry: false,
    queryFn: () => getAffiliateOrderIdentities(affiliateOrderIds),
  });
  const affiliateIdentityByOrder = new Map(
    (affiliateIdentityQuery.data ?? []).map((identity) => [identity.order_id, identity]),
  );
  const nativeAffiliateCommissionsQuery = useQuery({
    queryKey: ["native-affiliate-order-commissions", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_commissions")
        .select("order_id,catalog_affiliate_id,product_name,currency,commission_amount,status")
        .eq("catalog_id", catalog!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const commissionAffiliateIds = [
    ...new Set(
      (nativeAffiliateCommissionsQuery.data ?? []).map((commission) =>
        commission.catalog_affiliate_id,
      ),
    ),
  ];
  const nativeAffiliateMembershipsQuery = useQuery({
    queryKey: ["native-affiliate-order-memberships", catalog?.id, commissionAffiliateIds.join(",")],
    enabled: !!catalog?.id && commissionAffiliateIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalog_affiliates")
        .select("id,affiliate_user_id")
        .in("id", commissionAffiliateIds);
      if (error) throw error;
      return data ?? [];
    },
  });
  const commissionAffiliateUserIds = [
    ...new Set(
      (nativeAffiliateMembershipsQuery.data ?? []).map(
        (membership) => membership.affiliate_user_id,
      ),
    ),
  ];
  const nativeAffiliateProfilesQuery = useQuery({
    queryKey: [
      "native-affiliate-order-profiles",
      catalog?.id,
      commissionAffiliateUserIds.join(","),
    ],
    enabled: !!catalog?.id && commissionAffiliateUserIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_profiles")
        .select("user_id,name")
        .in("user_id", commissionAffiliateUserIds);
      if (error) throw error;
      return data ?? [];
    },
  });
  const profileNameByUser = new Map(
    (nativeAffiliateProfilesQuery.data ?? []).map((profile) => [profile.user_id, profile.name]),
  );
  const userByMembership = new Map(
    (nativeAffiliateMembershipsQuery.data ?? []).map((membership) => [
      membership.id,
      membership.affiliate_user_id,
    ]),
  );
  const nativeAffiliateSalesByOrder = new Map<string, NativeAffiliateSale[]>();
  for (const commission of nativeAffiliateCommissionsQuery.data ?? []) {
    const userId = userByMembership.get(commission.catalog_affiliate_id);
    const sale: NativeAffiliateSale = {
      commission_amount: Number(commission.commission_amount),
      currency: commission.currency,
      product_name: commission.product_name,
      status: commission.status as NativeAffiliateSale["status"],
      affiliate_name: userId ? (profileNameByUser.get(userId) ?? "") : "",
    };
    nativeAffiliateSalesByOrder.set(commission.order_id, [
      ...(nativeAffiliateSalesByOrder.get(commission.order_id) ?? []),
      sale,
    ]);
  }

  // O e-mail do comprador e os detalhes das entregas vêm de uma Edge Function
  // autenticada: RLS direta não expõe hash de token nem dados a anônimos.
  const { data: deliveries } = useQuery<DigitalDelivery[]>({
    queryKey: ["digital-deliveries", catalog?.id],
    enabled: !!catalog,
    queryFn: async () => (catalog ? await listDigitalDeliveries(catalog.id) : []),
  });

  const filtered = (orders ?? []).filter((o) => {
    if (filter === "hoje") return isToday(o.created_at);
    if (filter === "pendentes") return PENDING_STATUSES.includes(o.status);
    if (filter === "finalizados") return o.status === "finalizado";
    return true;
  });

  const todayCount = (orders ?? []).filter((o) => isToday(o.created_at)).length;
  const pendingCount = (orders ?? []).filter((o) => PENDING_STATUSES.includes(o.status)).length;
  const finishedCount = (orders ?? []).filter((o) => o.status === "finalizado").length;

  /**
   * Faturamento por moeda: cada pedido entra na moeda em que foi feito.
   * Pedidos históricos (sem `currency`) são BRL e não mudam se a loja trocar
   * de moeda depois.
   */
  const storeCurrency = resolveStoreCurrency(catalog?.currency);
  const revenueByCurrency = new Map<string, number>();
  for (const order of orders ?? []) {
    if (order.status === "cancelado") continue;
    const code = resolveOrderCurrency(order.currency);
    revenueByCurrency.set(code, (revenueByCurrency.get(code) ?? 0) + (order.total ?? 0));
  }
  const revenueEntries = [...revenueByCurrency.entries()].sort((a, b) => b[1] - a[1]);

  /** Vendas de hoje por moeda, com a mesma regra do faturamento total. */
  const todayRevenueByCurrency = new Map<string, number>();
  for (const order of orders ?? []) {
    if (!isToday(order.created_at) || order.status === "cancelado") continue;
    const code = resolveOrderCurrency(order.currency);
    todayRevenueByCurrency.set(code, (todayRevenueByCurrency.get(code) ?? 0) + (order.total ?? 0));
  }
  const todaySales =
    [...todayRevenueByCurrency.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code, value]) => formatMoney(value, code))
      .join(" · ") || formatMoney(0, storeCurrency);

  async function updateStatus(orderId: string, status: string): Promise<boolean> {
    const { error } = await supabase.from("orders").update({ status }).eq("id", orderId);
    if (error) {
      toast.error(t("orders.updateError"));
      return false;
    } else {
      void queryClient.invalidateQueries({ queryKey: ["orders", catalog?.id] });
      return true;
    }
  }

  async function discardOrder(orderId: string): Promise<boolean> {
    try {
      const result = await discardOrderRequest(orderId);
      if (!result.success) {
        toast.error(String(result.error ?? t("orders.updateError")));
        return false;
      }
      void queryClient.invalidateQueries({ queryKey: ["orders", catalog?.id] });
      toast.success(t("orders.actions.discarded"));
      return true;
    } catch {
      toast.error(t("orders.updateError"));
      return false;
    }
  }

  if (!catalog) return <EmptyCatalog />;

  return (
    <div className="px-5 pb-10 pt-10">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
        {t("orders.title")}
        {unreadCount > 0 && (
          <span
            className="grid min-w-[22px] place-items-center rounded-full bg-destructive px-1.5 py-0.5 text-xs font-bold text-destructive-foreground"
            aria-label={`${unreadCount} ${t("orders.notification.newBadge")}`}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("orders.subtitle")}</p>

      <OrderPushOptIn />

      {unreadCount > 0 && (
        <div className="mt-4 rounded-2xl border border-primary/30 bg-primary/10 p-4">
          <p className="text-sm font-semibold text-foreground">
            🎉 {t("orders.notification.bannerTitle")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("orders.notification.bannerBody", { count: unreadCount })}
          </p>
          {notifications[0] && (
            <p className="mt-1 text-xs text-muted-foreground">
              {notifications[0].customer_name || t("orders.notification.newBadge")}
            </p>
          )}
          <button
            type="button"
            disabled={markingRead}
            onClick={async () => {
              setMarkingRead(true);
              await markAllAsRead();
              setMarkingRead(false);
            }}
            className="mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {markingRead ? "…" : t("orders.notification.markRead")}
          </button>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <StatCard
          label={t("orders.stats.today")}
          value={String(todayCount)}
          caption={todaySales}
          icon={CalendarDays}
          tone="brand"
        />
        <StatCard
          label={t("orders.stats.pending")}
          value={String(pendingCount)}
          icon={Clock3}
          tone="pending"
        />
        <StatCard
          label={t("orders.stats.finished")}
          value={String(finishedCount)}
          icon={CheckCircle2}
          tone="finished"
        />
        {revenueEntries.length === 0 ? (
          <StatCard
            label={t("orders.stats.total", { currency: storeCurrency })}
            value={formatMoney(0, storeCurrency)}
            icon={Wallet}
            tone="revenue"
          />
        ) : (
          revenueEntries.map(([code, value]) => (
            <StatCard
              key={code}
              label={t("orders.stats.total", { currency: code })}
              value={formatMoney(value, code)}
              icon={Wallet}
              tone="revenue"
            />
          ))
        )}
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { key: "todos", label: t("orders.filters.all") },
            { key: "hoje", label: t("orders.filters.today") },
            { key: "pendentes", label: t("orders.filters.pending") },
            { key: "finalizados", label: t("orders.filters.finished") },
          ] as const satisfies readonly { key: Filter; label: string }[]
        ).map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
              filter === f.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-accent"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {isLoading && <Loader2 className="mx-auto size-5 animate-spin text-primary" />}
        {!isLoading && filtered.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("orders.empty")}
          </p>
        )}
        {filtered.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            showAffiliateIdentity={catalog?.slug === "meell-criativa"}
            affiliateIdentity={affiliateIdentityByOrder.get(order.id) ?? null}
            affiliateIdentityUnavailable={affiliateIdentityQuery.isError}
            nativeAffiliateSales={nativeAffiliateSalesByOrder.get(order.id) ?? []}
            deliveries={(deliveries ?? []).filter((d) => d.order_id === order.id)}
            onStatusChange={updateStatus}
            onDiscardOrder={discardOrder}
            onDeliveryChanged={() => {
              void queryClient.invalidateQueries({
                queryKey: ["digital-deliveries", catalog?.id],
              });
            }}
          />
        ))}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  caption,
  icon,
  tone = "brand",
}: {
  label: string;
  value: string;
  caption?: string;
  icon: LucideIcon;
  tone?: "brand" | "pending" | "finished" | "revenue";
}) {
  const cardTones = {
    brand:
      "border-primary/20 bg-gradient-to-br from-primary/10 via-accent/60 to-card dark:border-primary/30",
    pending:
      "border-amber-200/80 bg-gradient-to-br from-amber-50 via-background to-card dark:border-amber-900/60 dark:from-amber-950/30",
    finished:
      "border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-background to-card dark:border-emerald-900/60 dark:from-emerald-950/30",
    revenue:
      "border-fuchsia-200/80 bg-gradient-to-br from-fuchsia-50 via-primary/5 to-card dark:border-fuchsia-900/60 dark:from-fuchsia-950/30",
  };
  const iconTones = {
    brand: "bg-primary/12 text-primary",
    pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    finished: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    revenue: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300",
  };
  const Icon = icon;

  return (
    <article
      className={`min-w-0 rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5 ${cardTones[tone]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 pt-1 text-xs font-semibold text-muted-foreground sm:text-sm">
          {label}
        </p>
        <span
          aria-hidden="true"
          className={`grid size-9 shrink-0 place-items-center rounded-xl ${iconTones[tone]}`}
        >
          <Icon className="size-[18px]" />
        </span>
      </div>
      <p className="mt-3 break-words text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
        {value}
      </p>
      {caption && (
        <p className="mt-1 truncate text-xs font-semibold text-muted-foreground">{caption}</p>
      )}
    </article>
  );
}

function OrderCard({
  order,
  showAffiliateIdentity,
  affiliateIdentity,
  affiliateIdentityUnavailable,
  nativeAffiliateSales,
  deliveries,
  onStatusChange,
  onDiscardOrder,
  onDeliveryChanged,
}: {
  order: OrderRow;
  showAffiliateIdentity: boolean;
  affiliateIdentity: AffiliateOrderIdentity | null;
  affiliateIdentityUnavailable: boolean;
  nativeAffiliateSales: NativeAffiliateSale[];
  deliveries: DigitalDelivery[];
  onStatusChange: (id: string, status: string) => Promise<boolean>;
  onDiscardOrder: (id: string) => Promise<boolean>;
  onDeliveryChanged: () => void;
}) {
  const { t, formatDate, formatDateTime } = useI18n();
  const orderCurrency = resolveOrderCurrency(order.currency);
  const money = (value: number) => formatMoney(value, orderCurrency);
  const dt = new Date(order.created_at);
  const formattedDate = formatDate(dt, { day: "2-digit", month: "2-digit", year: "numeric" });
  const formattedTime = formatDateTime(dt, { hour: "2-digit", minute: "2-digit" });
  const [meBusy, setMeBusy] = useState<string | null>(null);
  const [deliveryBusy, setDeliveryBusy] = useState<string | null>(null);
  const [orderActionBusy, setOrderActionBusy] = useState<"confirm" | "discard" | "payment" | null>(
    null,
  );
  const [testBusy, setTestBusy] = useState(false);
  const cardQueryClient = useQueryClient();

  const isMeShipping = order.delivery_method === "melhor_envio";

  async function toggleTest() {
    if (testBusy) return;
    setTestBusy(true);
    try {
      const next = !order.is_test_order;
      const { error } = await supabase
        .from("orders")
        .update({ is_test_order: next })
        .eq("id", order.id);
      if (error) {
        toast.error(error.message || t("orders.actions.deleteError"));
        return;
      }
      toast.success(next ? t("orders.actions.marked") : t("orders.actions.unmarked"));
      await cardQueryClient.invalidateQueries({ queryKey: ["orders", order.catalog_id] });
    } finally {
      setTestBusy(false);
    }
  }

  async function deleteTest() {
    if (testBusy) return;
    if (!window.confirm(t("orders.actions.confirmDeleteTest"))) return;
    setTestBusy(true);
    try {
      const { data, error } = await supabase
        .from("orders")
        .delete()
        .eq("id", order.id)
        .eq("catalog_id", order.catalog_id)
        .select("id");
      if (error) {
        console.error("[pedidos] falha ao excluir pedido de teste:", error);
        toast.error(t("orders.actions.deleteError"));
        return;
      }
      // RLS pode barrar a exclusão sem devolver erro (0 linhas afetadas).
      // Sem esta checagem o painel mostrava "excluído" e o pedido continuava lá.
      if (!data?.length) {
        toast.error(t("orders.actions.deleteError"));
        return;
      }
      toast.success(t("orders.actions.deleted"));
      await Promise.all([
        cardQueryClient.invalidateQueries({ queryKey: ["orders", order.catalog_id] }),
        cardQueryClient.invalidateQueries({
          queryKey: ["seller-order-notifications", order.catalog_id],
        }),
      ]);
    } finally {
      setTestBusy(false);
    }
  }

  async function runDelivery(action: DeliveryAction, deliveryId: string) {
    setDeliveryBusy(`${action}:${deliveryId}`);
    try {
      const result = await runDeliveryAction(action, deliveryId);
      if (!result.success) {
        toast.error(String(result.error ?? t("orders.digital.actionFailed")));
        return;
      }
      toast.success(t("orders.digital.actionDone"));
      onDeliveryChanged();
    } catch {
      toast.error(t("orders.digital.actionFailed"));
    } finally {
      setDeliveryBusy(null);
    }
  }

  function deliveryStatusLabel(status: string): MessageKey {
    if (status === "sent") return "orders.digital.statusSent";
    if (status === "failed") return "orders.digital.statusFailed";
    if (status === "revoked") return "orders.digital.statusRevoked";
    return "orders.digital.statusPending";
  }
  const statusLabelKey = STATUS_LABEL_KEYS[order.status];
  const pendingManualPix =
    order.payment_method === "pix_manual" &&
    order.payment_status === "pending" &&
    order.status !== "cancelado";
  const pendingOfflinePayment =
    order.payment_status === "pending" &&
    !order.payment_provider &&
    order.payment_method !== "pix_manual" &&
    order.status !== "cancelado";
  const showDecisionActions = order.status === "novo" || pendingManualPix;
  const pixStatusClass =
    order.payment_status === "approved"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : order.status === "cancelado"
        ? "border-red-200 bg-red-50 text-red-900"
        : "border-amber-200 bg-amber-50 text-amber-900";

  async function confirmOrder() {
    if (orderActionBusy) return;
    setOrderActionBusy("confirm");
    try {
      if (order.payment_method === "pix_manual" && order.payment_status !== "approved") {
        const res = await confirmPixPayment(order.id);
        if (!res.success) {
          toast.error(String(res.error ?? t("orders.updateError")));
          return;
        }
      }
      const nextStatus = order.status === "novo" ? "confirmado" : order.status;
      if (await onStatusChange(order.id, nextStatus)) {
        toast.success(t("orders.actions.confirmed"));
        if (order.payment_method === "pix_manual") onDeliveryChanged();
      }
    } catch {
      toast.error(t("orders.updateError"));
    } finally {
      setOrderActionBusy(null);
    }
  }

  async function discardOrder() {
    if (orderActionBusy || !window.confirm(t("orders.actions.confirmDiscard"))) return;
    setOrderActionBusy("discard");
    try {
      await onDiscardOrder(order.id);
    } catch {
      toast.error(t("orders.updateError"));
    } finally {
      setOrderActionBusy(null);
    }
  }

  async function confirmOfflinePayment() {
    if (orderActionBusy) return;
    setOrderActionBusy("payment");
    try {
      const result = await confirmOfflineOrderPayment(order.id);
      if (!result.success) {
        toast.error(String(result.error ?? t("orders.updateError")));
        return;
      }
      toast.success(t("orders.actions.offlinePaymentConfirmed"));
      await Promise.all([
        cardQueryClient.invalidateQueries({ queryKey: ["orders", order.catalog_id] }),
        cardQueryClient.invalidateQueries({ queryKey: ["digital-deliveries", order.catalog_id] }),
      ]);
    } catch {
      toast.error(t("orders.updateError"));
    } finally {
      setOrderActionBusy(null);
    }
  }

  async function runMe(action: string) {
    if (!order.catalog_id) return;
    setMeBusy(action);
    try {
      let res: {
        success: boolean;
        error?: string;
        url?: string | null;
        me_order_id?: string | null;
        me_protocol?: string | null;
        data?: unknown;
      };
      const opt = order.catalog_id;
      if (action === "cart") {
        const sender = await meApi.status(opt);
        if (!sender.success) {
          toast.error(String(sender.error || t("orders.toast.connectFirst")));
          return;
        }
        const s = sender.sender;
        if (!s || !s.complete) {
          toast.error(t("orders.toast.senderIncomplete"));
          return;
        }
        res = await meApi.cart(opt, {
          service_id: order.shipping_service,
          sender: {
            name: s.name,
            phone: s.phone,
            email: s.email,
            document: s.document,
            street: s.street,
            number: s.number,
            complement: s.complement,
            district: s.district,
            city: s.city,
            state: s.state,
            zip: s.zip,
          },
          recipient: {
            name: order.customer_name,
            phone: order.customer_phone || "",
            email: "",
            document: "",
            street: order.customer_street,
            number: order.customer_number,
            complement: order.customer_complement,
            district: order.customer_district,
            city: order.customer_city,
            state: order.customer_state,
            zip: order.shipping_zip,
          },
          products: (order.items || []).map((it) => ({
            name: it.name,
            quantity: it.quantity,
            unitary_value: it.unitPrice,
            width_cm: it.width_cm ?? 0,
            height_cm: it.height_cm ?? 0,
            length_cm: it.length_cm ?? 0,
            weight_grams: it.weight_grams ?? 0,
          })),
          agency_id: undefined,
          non_commercial: true,
        });
      } else if (order.me_order_id) {
        if (action === "checkout") res = await meApi.checkout(opt, order.me_order_id);
        else if (action === "generate") res = await meApi.generate(opt, order.me_order_id);
        else if (action === "print") res = await meApi.print(opt, order.me_order_id);
        else if (action === "tracking") res = await meApi.tracking(opt, order.me_order_id);
        else res = { success: false };
      } else {
        res = { success: false, error: t("orders.toast.createFirst") };
      }

      if (!res.success) {
        toast.error(String(res.error || t("orders.toast.operationFailed")));
        return;
      }

      if (action === "cart") {
        toast.success(t("orders.toast.created"));
      } else if (action === "checkout") {
        toast.success(t("orders.toast.paid"));
      } else if (action === "generate") {
        toast.success(t("orders.toast.labelGenerated"));
      } else if (action === "print" && res.url) {
        window.open(String(res.url), "_blank");
      } else if (action === "tracking") {
        toast.success(t("orders.toast.trackingInfo"));
      }

      // refetch orders to update ME fields
      await new Promise((r) => setTimeout(r, 400));
      try {
        const { data: updated } = await supabase
          .from("orders")
          .select("me_order_id, me_status, me_tracking, me_protocol, me_label_url")
          .eq("id", order.id)
          .single();
        if (updated) {
          // update local row via callback is complex; just inform user to refresh
        }
      } catch {
        /* ignore */
      }
    } catch {
      toast.error(t("orders.toast.unexpected"));
    } finally {
      setMeBusy(null);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-foreground">{order.customer_name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {order.customer_phone && (
              <span className="inline-flex items-center gap-1.5">
                {order.customer_phone}
                <a
                  href={whatsappLink(
                    order.customer_phone,
                    t("orders.contact.whatsappMessage", {
                      name: order.customer_name,
                      order: order.id.slice(0, 8).toUpperCase(),
                    }),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("orders.contact.whatsapp")}
                  title={t("orders.contact.whatsapp")}
                  className="inline-flex size-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 transition hover:bg-emerald-200"
                >
                  <MessageCircle className="size-4" />
                </a>
              </span>
            )}
            {order.customer_email && <span>{order.customer_email}</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {order.is_test_order && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              {t("orders.status.test")}
            </span>
          )}
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CLASSES[order.status] ?? "bg-muted text-muted-foreground"}`}
          >
            {statusLabelKey ? t(statusLabelKey) : order.status}
          </span>
        </div>
      </div>

      {order.affiliate_ref && (
        <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
          <p className="font-semibold">Indicação de afiliado · {order.affiliate_ref}</p>
          {affiliateIdentity ? (
            <p className="mt-1">
              Afiliado: <b>{affiliateIdentity.name}</b> · {affiliateIdentity.email}
            </p>
          ) : showAffiliateIdentity ? (
            <p className="mt-1 text-violet-700">
              {affiliateIdentityUnavailable
                ? "Não foi possível consultar a identidade do afiliado."
                : "Consultando identidade do afiliado…"}
            </p>
          ) : null}
          {order.affiliate_click_id && (
            <p className="mt-1 break-all font-mono text-[10px]">
              aff_click: {order.affiliate_click_id}
            </p>
          )}
        </div>
      )}

      {nativeAffiliateSales.length > 0 && (
        <div className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
          {nativeAffiliateSales.map((sale, index) => (
            <div key={`${sale.product_name}:${index}`}>
              <p className="font-semibold">
                {t("affiliates.commissionAffiliate")}: {sale.affiliate_name || "—"}
              </p>
              <p className="mt-0.5">
                {sale.product_name} · {t("affiliates.commission")}:{" "}
                {formatMoney(sale.commission_amount, sale.currency)}
              </p>
              <p className="mt-0.5 text-emerald-800 dark:text-emerald-200">
                {t(
                  sale.status === "payable"
                    ? "affiliates.payable"
                    : sale.status === "paid"
                      ? "affiliates.paid"
                      : sale.status === "void"
                        ? "affiliates.void"
                        : sale.status === "review"
                          ? "affiliates.review"
                          : "affiliates.pendingPayment",
                )}
              </p>
            </div>
          ))}
        </div>
      )}

      {order.payment_method === "pix_manual" && (
        <div className={`mt-3 space-y-2 rounded-xl border p-3 text-xs ${pixStatusClass}`}>
          <p className="font-semibold">Pix manual · {money(order.total)}</p>
          {order.payment_status === "approved" ? (
            <p className="font-medium text-emerald-700">{t("orders.pix.paymentConfirmed")}</p>
          ) : order.status === "cancelado" ? (
            <p className="font-medium text-destructive">{t("orders.pix.orderDiscarded")}</p>
          ) : order.pix_declared_at ? (
            <p>
              {t("orders.pix.buyerDeclared", {
                time: new Date(order.pix_declared_at).toLocaleString(),
              })}
            </p>
          ) : (
            <p>{t("orders.pix.verifyBeforeConfirm")}</p>
          )}
        </div>
      )}

      <ul className="mt-3 space-y-1">
        {order.items.map((item, idx) => (
          <li key={idx} className="text-sm text-foreground">
            <span className="font-medium">{item.quantity}x</span> {item.name}
            {item.variation && <span className="text-muted-foreground"> ({item.variation})</span>}
            <span className="ml-1 text-muted-foreground">
              — {money(item.unitPrice * item.quantity)}
            </span>
          </li>
        ))}
      </ul>

      {order.delivery_method && (
        <div className="mt-3 rounded-xl bg-accent/50 px-3 py-2 text-xs text-muted-foreground space-y-1">
          {order.delivery_method === "melhor_envio" && (
            <p className="font-semibold text-foreground">{t("orders.shipping.melhorEnvio")}</p>
          )}
          {order.delivery_method === "local_pickup" && (
            <p className="font-semibold text-foreground">{t("orders.shipping.localPickup")}</p>
          )}
          {order.delivery_method === "local_delivery" && (
            <p className="font-semibold text-foreground">{t("orders.shipping.localDelivery")}</p>
          )}
          {order.delivery_method === "digital_email" && (
            <p className="font-semibold text-foreground">{t("orders.shipping.digitalEmail")}</p>
          )}
          {order.shipping_service_name && (
            <p>{t("orders.shipping.service", { name: order.shipping_service_name })}</p>
          )}
          {order.shipping_cost != null && order.shipping_cost > 0 && (
            <p>{t("orders.shipping.cost", { value: money(order.shipping_cost) })}</p>
          )}
          {order.shipping_eta_text && (
            <p>{t("orders.shipping.eta", { eta: order.shipping_eta_text })}</p>
          )}
          {order.shipping_zip && <p>{t("orders.shipping.zip", { zip: order.shipping_zip })}</p>}
          {(order.customer_street || order.customer_city) && (
            <p>
              {[order.customer_street, order.customer_number].filter(Boolean).join(", ")}
              {order.customer_complement ? ` - ${order.customer_complement}` : ""}
              {[order.customer_district, order.customer_city, order.customer_state]
                .filter(Boolean)
                .join(" - ") && (
                <>
                  <br />
                  {[order.customer_district, order.customer_city, order.customer_state]
                    .filter(Boolean)
                    .join(" - ")}
                </>
              )}
            </p>
          )}
          {isMeShipping && order.me_tracking && (
            <p className="pt-1">
              {t("orders.shipping.tracking")}{" "}
              <span className="font-semibold text-foreground">{order.me_tracking}</span>
            </p>
          )}
          {isMeShipping && order.me_protocol && (
            <p>{t("orders.shipping.protocol", { protocol: order.me_protocol })}</p>
          )}
        </div>
      )}

      {isMeShipping && (
        <div className="mt-3 flex flex-wrap gap-2">
          {!order.me_order_id ? (
            <button
              onClick={() => void runMe("cart")}
              disabled={meBusy === "cart"}
              className="flex items-center gap-1 rounded-xl border border-border bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              {meBusy === "cart" ? <Loader2 className="size-3 animate-spin" /> : null}
              {t("orders.actions.create")}
            </button>
          ) : (
            <>
              <button
                onClick={() => void runMe("checkout")}
                disabled={meBusy === "checkout"}
                className="flex items-center gap-1 rounded-xl border border-border bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
              >
                {meBusy === "checkout" ? <Loader2 className="size-3 animate-spin" /> : null}
                {t("orders.actions.pay")}
              </button>
              <button
                onClick={() => void runMe("generate")}
                disabled={meBusy === "generate"}
                className="flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground disabled:opacity-50"
              >
                {meBusy === "generate" ? <Loader2 className="size-3 animate-spin" /> : null}
                {t("orders.actions.generateLabel")}
              </button>
              <button
                onClick={() => void runMe("tracking")}
                disabled={meBusy === "tracking"}
                className="flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground disabled:opacity-50"
              >
                {meBusy === "tracking" ? <Loader2 className="size-3 animate-spin" /> : null}
                {t("orders.actions.track")}
              </button>
              {order.me_label_url ? (
                <a
                  href={order.me_label_url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
                >
                  {t("orders.actions.printLabel")}
                </a>
              ) : (
                <button
                  onClick={() => void runMe("print")}
                  disabled={meBusy === "print"}
                  className="flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground disabled:opacity-50"
                >
                  {meBusy === "print" ? <Loader2 className="size-3 animate-spin" /> : null}
                  {t("orders.actions.printLabel")}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {deliveries.length > 0 && (
        <div className="mt-3 space-y-2 rounded-xl border border-border bg-accent/40 px-3 py-3">
          <p className="text-xs font-bold text-foreground">{t("orders.digital.title")}</p>
          {deliveries.map((delivery) => {
            const busy = deliveryBusy;
            return (
              <div
                key={delivery.id}
                className="space-y-1.5 rounded-lg bg-card px-3 py-2.5 text-xs text-muted-foreground"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {delivery.products?.name ?? t("orders.digital.unknownProduct")}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 font-medium">
                    {t(deliveryStatusLabel(delivery.status))}
                  </span>
                </div>
                <p>
                  {t("orders.digital.buyerEmail")}:{" "}
                  <span className="font-medium text-foreground">{delivery.customer_email}</span>
                </p>
                {delivery.approved_at && (
                  <p>
                    {t("orders.digital.approvedAt")}:{" "}
                    {formatDateTime(new Date(delivery.approved_at))}
                  </p>
                )}
                {delivery.sent_at && (
                  <p>
                    {t("orders.digital.sentAt")}: {formatDateTime(new Date(delivery.sent_at))}
                  </p>
                )}
                <p>
                  {t("orders.digital.attempts")}: {delivery.attempts}
                  {delivery.token
                    ? ` · ${t("orders.digital.downloads")}: ${delivery.token.used_count}/${delivery.token.max_uses}`
                    : ""}
                </p>
                {delivery.token?.expires_at && (
                  <p>
                    {t("orders.digital.expiresAt")}:{" "}
                    {formatDateTime(new Date(delivery.token.expires_at))}
                    {delivery.token.revoked_at ? ` · ${t("orders.digital.statusRevoked")}` : ""}
                  </p>
                )}
                {delivery.last_error && (
                  <p className="text-destructive">{t("orders.digital.lastError")}</p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void runDelivery("retry", delivery.id)}
                    className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-foreground disabled:opacity-50"
                  >
                    {busy === `retry:${delivery.id}` ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : null}
                    {t("orders.digital.resend")}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void runDelivery("regenerate", delivery.id)}
                    className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-foreground disabled:opacity-50"
                  >
                    {busy === `regenerate:${delivery.id}` ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : null}
                    {t("orders.digital.newLink")}
                  </button>
                  {!delivery.revoked_at && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void runDelivery("revoke", delivery.id)}
                      className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-destructive disabled:opacity-50"
                    >
                      {busy === `revoke:${delivery.id}` ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : null}
                      {t("orders.digital.revoke")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between">
        <p className="text-sm font-bold text-foreground">
          {t("orders.total", { value: money(order.total) })}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("orders.dateAt", { date: formattedDate, time: formattedTime })}
        </p>
      </div>
      {order.coupon_code && Number(order.discount_amount ?? 0) > 0 && (
        <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {t("orders.couponApplied", {
            code: order.coupon_code,
            value: money(Number(order.discount_amount)),
          })}
        </p>
      )}

      {order.note && (
        <p className="mt-2 rounded-xl bg-accent/50 px-3 py-2 text-xs text-muted-foreground">
          {order.note}
        </p>
      )}

      {showDecisionActions ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={orderActionBusy !== null}
            onClick={() => void confirmOrder()}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {orderActionBusy === "confirm" && <Loader2 className="size-4 animate-spin" />}
            {t("orders.actions.confirmOrder")}
          </button>
          <button
            type="button"
            disabled={orderActionBusy !== null}
            onClick={() => void discardOrder()}
            className="flex items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm font-semibold text-destructive disabled:opacity-50"
          >
            {orderActionBusy === "discard" && <Loader2 className="size-4 animate-spin" />}
            {t("orders.actions.discardOrder")}
          </button>
        </div>
      ) : order.status !== "cancelado" ? (
        <div className="mt-3">
          <select
            value={order.status}
            onChange={(e) => void onStatusChange(order.id, e.target.value)}
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary"
          >
            {STATUSES.filter((status) => status !== "novo").map((status) => {
              const labelKey = STATUS_LABEL_KEYS[status];
              return (
                <option key={status} value={status}>
                  {labelKey ? t(labelKey) : status}
                </option>
              );
            })}
          </select>
        </div>
      ) : null}

      {pendingOfflinePayment && (
        <button
          type="button"
          disabled={orderActionBusy !== null}
          onClick={() => void confirmOfflinePayment()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800 disabled:opacity-50"
        >
          {orderActionBusy === "payment" && <Loader2 className="size-4 animate-spin" />}
          {t("orders.actions.confirmOfflinePayment")}
        </button>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={testBusy}
          onClick={() => void toggleTest()}
          className="rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted-foreground disabled:opacity-50"
        >
          {order.is_test_order ? t("orders.actions.unmarkTest") : t("orders.actions.markTest")}
        </button>
        {order.is_test_order && (
          <button
            type="button"
            disabled={testBusy}
            onClick={() => void deleteTest()}
            className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive disabled:opacity-50"
          >
            {t("orders.actions.deleteTest")}
          </button>
        )}
      </div>
    </div>
  );
}

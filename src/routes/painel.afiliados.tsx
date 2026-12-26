import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clipboard, Copy, Handshake, Loader2, UserRoundCheck, Wallet } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog, useProducts } from "@/hooks/useCatalog";
import { useI18n } from "@/i18n";
import { formatMoney } from "@/lib/currency";
import { writeToClipboard } from "@/lib/clipboard";
import { SITE_URL } from "@/lib/site";
import type { Catalog } from "@/lib/catalog";
import { EmptyCatalog } from "./painel.categorias";

export const Route = createFileRoute("/painel/afiliados")({
  component: StoreAffiliatesPage,
});

type Membership = {
  id: string;
  catalog_id: string;
  affiliate_user_id: string;
  status: "pending" | "approved" | "rejected" | "suspended";
  applied_at: string;
  reviewed_at: string | null;
};

type AffiliateProfile = {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  pix_key: string;
};

type Commission = {
  id: string;
  order_id: string;
  catalog_id: string;
  catalog_affiliate_id: string;
  product_name: string;
  currency: string;
  product_amount: number;
  commission_percent: number;
  commission_amount: number;
  status: "pending_payment" | "payable" | "paid" | "void" | "review";
  created_at: string;
};
type AffiliateOrder = {
  id: string;
  payment_method: string | null;
  payment_provider: string | null;
  payment_status: string | null;
  status: string;
};

function StoreAffiliatesPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog, isLoading: catalogLoading } = useMyCatalog(user?.id);
  const { data: products } = useProducts(catalog?.id);
  const [programEnabled, setProgramEnabled] = useState(false);
  const [approvalMode, setApprovalMode] = useState<"manual" | "automatic">("manual");
  const [reference, setReference] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const membershipsQuery = useQuery({
    queryKey: ["store-affiliates", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalog_affiliates")
        .select("*")
        .eq("catalog_id", catalog!.id)
        .order("applied_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Membership[];
    },
  });
  const affiliateUserIds = [
    ...new Set((membershipsQuery.data ?? []).map((item) => item.affiliate_user_id)),
  ];
  const profilesQuery = useQuery({
    queryKey: ["store-affiliate-profiles", catalog?.id, affiliateUserIds.join(",")],
    enabled: !!catalog?.id && affiliateUserIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_profiles")
        .select("user_id,name,email,phone,pix_key")
        .in("user_id", affiliateUserIds);
      if (error) throw error;
      return (data ?? []) as AffiliateProfile[];
    },
  });
  const commissionsQuery = useQuery({
    queryKey: ["store-affiliate-commissions", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_commissions")
        .select("*")
        .eq("catalog_id", catalog!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Commission[];
    },
  });
  const commissionOrderIds = [
    ...new Set((commissionsQuery.data ?? []).map((commission) => commission.order_id)),
  ];
  const commissionOrdersQuery = useQuery({
    queryKey: ["store-affiliate-orders", catalog?.id, commissionOrderIds.join(",")],
    enabled: !!catalog?.id && commissionOrderIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("id,payment_method,payment_provider,payment_status,status")
        .eq("catalog_id", catalog!.id)
        .in("id", commissionOrderIds);
      if (error) throw error;
      return (data ?? []) as AffiliateOrder[];
    },
  });

  useEffect(() => {
    if (!catalog) return;
    setProgramEnabled(catalog.affiliates_enabled ?? false);
    setApprovalMode(catalog.affiliate_approval_mode ?? "manual");
  }, [catalog]);

  const profileByUser = new Map(
    (profilesQuery.data ?? []).map((profile) => [profile.user_id, profile]),
  );
  const commissionsByAffiliate = useMemo(() => {
    const grouped = new Map<string, Commission[]>();
    for (const commission of commissionsQuery.data ?? []) {
      const current = grouped.get(commission.catalog_affiliate_id) ?? [];
      current.push(commission);
      grouped.set(commission.catalog_affiliate_id, current);
    }
    return grouped;
  }, [commissionsQuery.data]);
  const orderById = new Map((commissionOrdersQuery.data ?? []).map((order) => [order.id, order]));

  if (catalogLoading) {
    return (
      <div className="grid min-h-60 place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!catalog || !user) return <EmptyCatalog />;

  const activeCatalog = catalog;
  const activeUser = user;
  const affiliateSchemaAvailable = Object.hasOwn(activeCatalog, "affiliates_enabled");

  async function saveProgram(event: React.FormEvent) {
    event.preventDefault();
    setBusyId("program");
    try {
      const { error } = await supabase
        .from("catalogs")
        .update({
          affiliates_enabled: programEnabled,
          affiliate_approval_mode: approvalMode,
        })
        .eq("id", activeCatalog.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["my-catalog", activeUser.id] });
      await queryClient.invalidateQueries({ queryKey: ["affiliate-marketplace-products"] });
      toast.success(t("affiliates.programSaved"));
    } catch {
      toast.error(t("affiliates.programSaveError"));
    } finally {
      setBusyId(null);
    }
  }

  async function setMembershipStatus(membership: Membership, status: Membership["status"]) {
    setBusyId(membership.id);
    try {
      const { error } = await supabase
        .from("catalog_affiliates")
        .update({ status, reviewed_at: new Date().toISOString() })
        .eq("id", membership.id)
        .eq("catalog_id", activeCatalog.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["store-affiliates", activeCatalog.id] });
      await queryClient.invalidateQueries({ queryKey: ["affiliate-memberships"] });
      toast.success(t("affiliates.affiliateUpdated"));
    } catch {
      toast.error(t("affiliates.affiliateUpdateError"));
    } finally {
      setBusyId(null);
    }
  }

  async function copyPix(profile: AffiliateProfile | undefined) {
    if (!profile?.pix_key) {
      toast.error(t("affiliates.pixMissing"));
      return;
    }
    if (await writeToClipboard(profile.pix_key)) toast.success(t("affiliates.pixCopied"));
    else toast.error(t("panel.dashboard.copyError"));
  }

  async function markPayableAsPaid(membership: Membership, rows: Commission[]) {
    const payable = rows.filter((row) => row.status === "payable");
    if (payable.length === 0) {
      toast.error(t("affiliates.noPayableCommissions"));
      return;
    }
    setBusyId(membership.id);
    try {
      const { error } = await supabase.rpc("mark_affiliate_commissions_paid", {
        p_catalog_id: activeCatalog.id,
        p_commission_ids: payable.map((row) => row.id),
        p_reference: reference,
      });
      if (error) throw error;
      setReference("");
      await queryClient.invalidateQueries({
        queryKey: ["store-affiliate-commissions", activeCatalog.id],
      });
      await queryClient.invalidateQueries({ queryKey: ["affiliate-commissions-own"] });
      toast.success(t("affiliates.commissionsPaid"));
    } catch {
      toast.error(t("affiliates.commissionPayError"));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmOfflineSale(commission: Commission) {
    const order = orderById.get(commission.order_id);
    if (
      !order ||
      order.payment_method !== null ||
      order.payment_provider !== null ||
      (order.payment_status ?? "pending") !== "pending" ||
      order.status === "cancelado"
    ) {
      toast.error(t("affiliates.commissionPayError"));
      return;
    }
    if (
      !window.confirm(
        t("affiliates.confirmOfflineSaleQuestion", {
          order: commission.order_id.slice(0, 8),
        }),
      )
    ) {
      return;
    }
    setBusyId(commission.id);
    try {
      const { data, error } = await supabase.rpc("confirm_affiliate_offline_sale_received", {
        p_commission_id: commission.id,
      });
      if (error || !data) throw error ?? new Error("commission_not_confirmed");
      await queryClient.invalidateQueries({
        queryKey: ["store-affiliate-commissions", activeCatalog.id],
      });
      toast.success(t("affiliates.offlineSaleConfirmed"));
    } catch {
      toast.error(t("affiliates.commissionPayError"));
    } finally {
      setBusyId(null);
    }
  }

  const marketplaceUrl = `${SITE_URL}/afiliados`;
  const pendingCount = (membershipsQuery.data ?? []).filter(
    (item) => item.status === "pending",
  ).length;
  const approvedCount = (membershipsQuery.data ?? []).filter(
    (item) => item.status === "approved",
  ).length;

  return (
    <main className="px-5 pb-10 pt-7">
      <header className="mb-5 flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Handshake className="size-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("affiliates.sellerTitle")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("affiliates.sellerSubtitle")}</p>
        </div>
      </header>

      {!affiliateSchemaAvailable ? (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          {t("affiliates.errors.migration")}
        </section>
      ) : (
        <div className="space-y-5">
          <section className="rounded-2xl border border-border bg-card p-4">
            <form onSubmit={saveProgram} className="space-y-4">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={programEnabled}
                  onChange={(event) => setProgramEnabled(event.target.checked)}
                  className="mt-1 size-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    {t("affiliates.programEnabled")}
                  </span>
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-foreground">
                  {t("affiliates.approvalMode")}
                </span>
                <select
                  value={approvalMode}
                  onChange={(event) =>
                    setApprovalMode(event.target.value as "manual" | "automatic")
                  }
                  className="input-base"
                >
                  <option value="manual">{t("affiliates.manualApproval")}</option>
                  <option value="automatic">{t("affiliates.automaticApproval")}</option>
                </select>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {t(
                    approvalMode === "manual"
                      ? "affiliates.manualHint"
                      : "affiliates.automaticHint",
                  )}
                </span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={busyId === "program"}
                  className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {busyId === "program" ? t("common.saving") : t("common.save")}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (await writeToClipboard(marketplaceUrl)) {
                      toast.success(t("affiliates.marketplaceLinkCopied"));
                    }
                  }}
                  className="flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground"
                >
                  <Copy className="size-4" />
                  {t("affiliates.copyMarketplaceLink")}
                </button>
              </div>
              <p className="break-all rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
                {marketplaceUrl}
              </p>
            </form>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">{t("affiliates.applications")}</p>
              <p className="mt-1 text-2xl font-bold text-foreground">{pendingCount}</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">{t("affiliates.approvedAffiliates")}</p>
              <p className="mt-1 text-2xl font-bold text-foreground">{approvedCount}</p>
            </div>
          </section>

          {membershipsQuery.isError || profilesQuery.isError || commissionsQuery.isError ? (
            <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
              {t("affiliates.errors.migration")}
            </p>
          ) : (
            <section className="space-y-3">
              {(membershipsQuery.data ?? []).length === 0 ? (
                <p className="rounded-2xl border border-dashed border-border p-7 text-center text-sm text-muted-foreground">
                  {t("affiliates.noAffiliates")}
                </p>
              ) : (
                membershipsQuery.data!.map((membership) => {
                  const profile = profileByUser.get(membership.affiliate_user_id);
                  const rows = commissionsByAffiliate.get(membership.id) ?? [];
                  const payable = rows.filter((row) => row.status === "payable");
                  const payableTotal = payable.reduce(
                    (sum, row) => sum + Number(row.commission_amount),
                    0,
                  );
                  return (
                    <article
                      key={membership.id}
                      className="space-y-4 rounded-2xl border border-border bg-card p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                            <UserRoundCheck className="size-5" />
                          </span>
                          <div className="min-w-0">
                            <h2 className="truncate font-bold text-foreground">
                              {profile?.name ?? t("affiliates.name")}
                            </h2>
                            <p className="truncate text-xs text-muted-foreground">
                              {profile?.phone || "—"} · {profile?.email || "—"}
                            </p>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {t(
                                membership.status === "approved"
                                  ? "affiliates.applicationApproved"
                                  : membership.status === "rejected"
                                    ? "affiliates.applicationRejected"
                                    : membership.status === "suspended"
                                      ? "affiliates.applicationSuspended"
                                      : "affiliates.applicationPending",
                              )}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyPix(profile)}
                          className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:text-primary"
                          title={t("affiliates.copyPix")}
                          aria-label={t("affiliates.copyPix")}
                        >
                          <Clipboard className="size-4" />
                        </button>
                      </div>

                      <div className="rounded-xl bg-muted/50 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {t("affiliates.pixKeyLabel")}
                        </p>
                        <p className="mt-1 break-all font-mono text-xs text-foreground">
                          {profile?.pix_key || t("affiliates.pixMissing")}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {membership.status === "pending" && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === membership.id}
                              onClick={() => void setMembershipStatus(membership, "approved")}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              {t("affiliates.approve")}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === membership.id}
                              onClick={() => void setMembershipStatus(membership, "rejected")}
                              className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50"
                            >
                              {t("affiliates.reject")}
                            </button>
                          </>
                        )}
                        {membership.status === "approved" && (
                          <button
                            type="button"
                            disabled={busyId === membership.id}
                            onClick={() => void setMembershipStatus(membership, "suspended")}
                            className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50"
                          >
                            {t("affiliates.suspend")}
                          </button>
                        )}
                        {(membership.status === "suspended" ||
                          membership.status === "rejected") && (
                          <button
                            type="button"
                            disabled={busyId === membership.id}
                            onClick={() => void setMembershipStatus(membership, "approved")}
                            className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50"
                          >
                            {t("affiliates.reactivate")}
                          </button>
                        )}
                      </div>

                      {rows.length > 0 && (
                        <div className="border-t border-border pt-3">
                          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <Wallet className="size-4 text-primary" />
                            {t("affiliates.commissions")}
                          </div>
                          <div className="mt-2 space-y-2">
                            {rows.slice(0, 6).map((row) => {
                              const order = orderById.get(row.order_id);
                              const manualReceiptCanBeConfirmed =
                                row.status === "pending_payment" &&
                                order?.payment_method === null &&
                                order.payment_provider === null &&
                                (order.payment_status ?? "pending") === "pending" &&
                                order.status !== "cancelado";
                              return (
                                <div
                                  key={row.id}
                                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-muted-foreground">
                                      {row.product_name} · {t("affiliates.commissionOrder")}{" "}
                                      {row.order_id.slice(0, 8)}
                                    </p>
                                    {manualReceiptCanBeConfirmed && (
                                      <button
                                        type="button"
                                        disabled={busyId === row.id}
                                        onClick={() => void confirmOfflineSale(row)}
                                        className="mt-1 text-left font-semibold text-primary underline underline-offset-2 disabled:opacity-50"
                                      >
                                        {t("affiliates.confirmOfflineSale")}
                                      </button>
                                    )}
                                  </div>
                                  <span
                                    className={`font-semibold ${
                                      row.status === "payable"
                                        ? "text-emerald-700 dark:text-emerald-300"
                                        : row.status === "review"
                                          ? "text-amber-700 dark:text-amber-300"
                                          : "text-muted-foreground"
                                    }`}
                                  >
                                    {formatMoney(Number(row.commission_amount), row.currency)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                          {rows.some((row) => row.status === "review") && (
                            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                              {t("affiliates.approvalWarning")}
                            </p>
                          )}
                          {payable.length > 0 && (
                            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                              <input
                                value={reference}
                                onChange={(event) => setReference(event.target.value)}
                                maxLength={120}
                                placeholder={t("affiliates.paymentReference")}
                                aria-label={t("affiliates.paymentReference")}
                                className="input-base min-w-0 flex-1 text-xs"
                              />
                              <button
                                type="button"
                                disabled={busyId === membership.id}
                                onClick={() => void markPayableAsPaid(membership, rows)}
                                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                <Check className="size-4" />
                                {t("affiliates.payCommissions")} ·{" "}
                                {formatMoney(payableTotal, rows[0]!.currency)}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </section>
          )}
        </div>
      )}
    </main>
  );
}

import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pause, Pencil, Play, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog, useProducts } from "@/hooks/useCatalog";
import { useI18n } from "@/i18n";
import type { Product } from "@/lib/catalog";
import { EmptyCatalog } from "./painel.categorias";

export const Route = createFileRoute("/painel/cupons")({
  component: CuponsPage,
});

type CouponProduct = Pick<
  Product,
  | "id"
  | "name"
  | "price_options"
  | "coupon_active"
  | "coupon_code"
  | "coupon_discount_percent"
  | "coupon_price_option_id"
>;

type CouponDraft = {
  productId: string;
  code: string;
  percent: string;
  priceOptionId: string;
  active: boolean;
};

const EMPTY_DRAFT: CouponDraft = {
  productId: "",
  code: "",
  percent: "",
  priceOptionId: "",
  active: true,
};

function productHasCoupon(product: CouponProduct) {
  return Boolean(product.coupon_active || product.coupon_code?.trim());
}

function CuponsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog, isLoading: catalogLoading } = useMyCatalog(user?.id);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CouponDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ["coupon-products", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(
          "id,name,price,sale_price,price_options,coupon_active,coupon_code,coupon_discount_percent,coupon_price_option_id",
        )
        .eq("catalog_id", catalog!.id)
        .order("position")
        .order("created_at");
      if (error) throw error;
      return ((data ?? []) as unknown as CouponProduct[]).map((product) => ({
        ...product,
        price_options: Array.isArray(product.price_options) ? product.price_options : [],
      }));
    },
  });

  const products = productsQuery.data ?? [];
  const coupons = products.filter(productHasCoupon);
  const selectedProduct = products.find((product) => product.id === draft.productId) ?? null;

  function openCreateForm() {
    setEditingProductId(null);
    setDraft(EMPTY_DRAFT);
    setFormOpen(true);
  }

  function openEditForm(product: CouponProduct) {
    setEditingProductId(product.id);
    setDraft({
      productId: product.id,
      code: product.coupon_code ?? "",
      percent:
        product.coupon_discount_percent == null ? "" : String(product.coupon_discount_percent),
      priceOptionId: product.coupon_price_option_id ?? "",
      active: Boolean(product.coupon_active),
    });
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingProductId(null);
    setDraft(EMPTY_DRAFT);
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["coupon-products", catalog?.id] }),
      queryClient.invalidateQueries({ queryKey: ["products", catalog?.id] }),
      queryClient.invalidateQueries({ queryKey: ["public-catalog", catalog?.slug] }),
    ]);
  }

  async function saveCoupon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!catalog || saving) return;

    const product = products.find((item) => item.id === draft.productId);
    const code = draft.code.trim().toUpperCase();
    const percent = Number(draft.percent);
    const priceOptionId = draft.priceOptionId || null;
    const validCode = /^[A-Z0-9_-]{3,32}$/.test(code);
    const validPercent = Number.isInteger(percent) && percent >= 1 && percent <= 90;
    const validOption =
      !priceOptionId ||
      Boolean(product?.price_options?.some((option) => option.id === priceOptionId));

    if (!product || !validCode || !validPercent || !validOption) {
      toast.error(t("panel.coupons.invalid"));
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from("products")
        .update({
          coupon_active: draft.active,
          coupon_code: code,
          coupon_discount_percent: percent,
          coupon_price_option_id: priceOptionId,
        })
        .eq("id", product.id)
        .eq("catalog_id", catalog.id)
        .select("id")
        .maybeSingle();
      if (error || !data) throw error ?? new Error("No product was updated.");
      await refresh();
      closeForm();
      toast.success(t("panel.coupons.saved"));
    } catch (error) {
      console.error("[coupons] save failed:", error);
      toast.error(t("panel.coupons.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleCoupon(product: CouponProduct) {
    if (!catalog || busyProductId) return;
    setBusyProductId(product.id);
    try {
      const { data, error } = await supabase
        .from("products")
        .update({ coupon_active: !product.coupon_active })
        .eq("id", product.id)
        .eq("catalog_id", catalog.id)
        .select("id")
        .maybeSingle();
      if (error || !data) throw error ?? new Error("No product was updated.");
      await refresh();
      toast.success(
        t(product.coupon_active ? "panel.coupons.pausedToast" : "panel.coupons.activatedToast"),
      );
    } catch (error) {
      console.error("[coupons] status update failed:", error);
      toast.error(t("panel.coupons.saveError"));
    } finally {
      setBusyProductId(null);
    }
  }

  async function removeCoupon(product: CouponProduct) {
    if (!catalog || busyProductId) return;
    if (!window.confirm(t("panel.coupons.removeConfirm", { code: product.coupon_code ?? "" })))
      return;

    setBusyProductId(product.id);
    try {
      const { data, error } = await supabase
        .from("products")
        .update({
          coupon_active: false,
          coupon_code: null,
          coupon_discount_percent: null,
          coupon_price_option_id: null,
        })
        .eq("id", product.id)
        .eq("catalog_id", catalog.id)
        .select("id")
        .maybeSingle();
      if (error || !data) throw error ?? new Error("No product was updated.");
      await refresh();
      toast.success(t("panel.coupons.removed"));
    } catch (error) {
      console.error("[coupons] remove failed:", error);
      toast.error(t("panel.coupons.saveError"));
    } finally {
      setBusyProductId(null);
    }
  }

  if (catalogLoading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" aria-label={t("common.loading")} />
      </div>
    );
  }
  if (!catalog) return <EmptyCatalog />;
  if (Object.hasOwn(catalog, "product_coupons_enabled")) {
    return <MultiProductCouponsPage catalogId={catalog.id} />;
  }

  return (
    <div className="px-5 pb-10 pt-10">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("panel.coupons.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("panel.coupons.subtitle")}</p>
        </div>
        {!formOpen && (
          <button
            type="button"
            onClick={openCreateForm}
            disabled={products.length === 0}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="size-4" />
            <span>{t("panel.coupons.create")}</span>
          </button>
        )}
      </header>

      <div className="mt-5 flex items-center gap-3 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-accent/60 to-background p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Tag className="size-5" />
        </span>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("panel.coupons.productHint")}
        </p>
      </div>

      {productsQuery.isSuccess && products.length === 0 && (
        <div className="mt-5 rounded-2xl border border-dashed border-border p-6 text-center">
          <p className="text-sm font-semibold text-foreground">{t("panel.coupons.noProducts")}</p>
          <Link
            to="/painel/produtos"
            className="mt-3 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            {t("panel.coupons.goToProducts")}
          </Link>
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={saveCoupon}
          className="mt-5 space-y-4 rounded-2xl border border-primary/25 bg-card p-4 shadow-sm sm:p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-foreground">
              {t(editingProductId ? "panel.coupons.editTitle" : "panel.coupons.newTitle")}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-accent"
            >
              {t("panel.coupons.cancel")}
            </button>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-foreground">
              {t("panel.coupons.product")}
            </span>
            <select
              required
              value={draft.productId}
              disabled={Boolean(editingProductId)}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  productId: event.target.value,
                  priceOptionId: "",
                }))
              }
              className="input-base disabled:opacity-70"
            >
              <option value="">{t("panel.coupons.selectProduct")}</option>
              {products.map((product) => {
                const hasCoupon = productHasCoupon(product);
                const disabled = hasCoupon && product.id !== editingProductId;
                return (
                  <option key={product.id} value={product.id} disabled={disabled}>
                    {product.name}
                    {disabled ? ` — ${t("panel.coupons.productAlreadyHasCoupon")}` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
            <label className="min-w-0">
              <span className="mb-1 block text-sm font-semibold text-foreground">
                {t("panel.coupons.code")}
              </span>
              <input
                required
                autoComplete="off"
                maxLength={32}
                value={draft.code}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    code: event.target.value.toUpperCase().replace(/\s/g, ""),
                  }))
                }
                placeholder={t("panel.coupons.codePlaceholder")}
                className="input-base"
              />
            </label>
            <label>
              <span className="mb-1 block text-sm font-semibold text-foreground">
                {t("panel.coupons.percent")}
              </span>
              <div className="relative">
                <input
                  required
                  inputMode="numeric"
                  value={draft.percent}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      percent: event.target.value.replace(/\D/g, "").slice(0, 3),
                    }))
                  }
                  placeholder={t("panel.coupons.percentPlaceholder")}
                  className="input-base pr-7"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  %
                </span>
              </div>
            </label>
          </div>

          {(selectedProduct?.price_options?.length ?? 0) > 0 && (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-foreground">
                {t("panel.coupons.scope")}
              </span>
              <select
                value={draft.priceOptionId}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, priceOptionId: event.target.value }))
                }
                className="input-base"
              >
                <option value="">{t("panel.coupons.allOptions")}</option>
                {(selectedProduct?.price_options ?? []).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label.trim() || t("panel.coupons.unnamedOption")}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-muted-foreground">
                {t("panel.coupons.scopeHint")}
              </span>
            </label>
          )}

          <label className="flex items-center gap-3 rounded-xl border border-border px-3 py-3">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) =>
                setDraft((current) => ({ ...current, active: event.target.checked }))
              }
              className="size-4 accent-primary"
            />
            <span className="text-sm font-medium text-foreground">{t("panel.coupons.active")}</span>
          </label>

          <button
            type="submit"
            disabled={saving || !draft.productId}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            {t(editingProductId ? "panel.coupons.save" : "panel.coupons.create")}
          </button>
        </form>
      )}

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-foreground">{t("panel.coupons.savedTitle")}</h2>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            {coupons.length}
          </span>
        </div>

        {productsQuery.isLoading ? (
          <Loader2 className="mx-auto mt-8 size-6 animate-spin text-primary" />
        ) : productsQuery.isError ? (
          <p role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
            {t("panel.coupons.loadError")}
          </p>
        ) : coupons.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("panel.coupons.empty")}
          </p>
        ) : (
          <div className="space-y-3">
            {coupons.map((product) => {
              const scopeOption = (product.price_options ?? []).find(
                (option) => option.id === product.coupon_price_option_id,
              );
              const active = Boolean(product.coupon_active);
              const busy = busyProductId === product.id;
              return (
                <article
                  key={product.id}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{product.name}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-sm font-bold tracking-wide text-primary">
                          {product.coupon_code}
                        </span>
                        <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-bold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                          {product.coupon_discount_percent}% {t("panel.coupons.off")}
                        </span>
                      </div>
                      {scopeOption && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {t("panel.coupons.appliesTo", { option: scopeOption.label.trim() })}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        active
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {t(active ? "panel.coupons.active" : "panel.coupons.paused")}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => openEditForm(product)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      <Pencil className="size-3.5" />
                      {t("panel.coupons.edit")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleCoupon(product)}
                      aria-label={t("panel.coupons.toggle")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : active ? (
                        <Pause className="size-3.5" />
                      ) : (
                        <Play className="size-3.5" />
                      )}
                      {t(active ? "panel.coupons.pause" : "panel.coupons.activate")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeCoupon(product)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/25 px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" />
                      {t("panel.coupons.remove")}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

type ProductCouponRow = {
  id: string;
  catalog_id: string;
  product_id: string;
  code: string;
  discount_percent: number;
  price_option_id: string | null;
  active: boolean;
  hidden: boolean;
};

type CouponCustomerCandidate = {
  phone: string;
  phoneNormalized: string;
  name: string;
};

type MultiCouponDraft = {
  productId: string;
  code: string;
  percent: string;
  priceOptionId: string;
  active: boolean;
  hidden: boolean;
  phoneNumbers: string[];
};

const EMPTY_MULTI_COUPON: MultiCouponDraft = {
  productId: "",
  code: "",
  percent: "",
  priceOptionId: "",
  active: true,
  hidden: false,
  phoneNumbers: [],
};

function normalizeCouponPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
    ? digits.slice(2)
    : digits;
}

function MultiProductCouponsPage({ catalogId }: { catalogId: string }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { data: products, isLoading: productsLoading } = useProducts(catalogId);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [draft, setDraft] = useState<MultiCouponDraft>(EMPTY_MULTI_COUPON);
  const [manualPhone, setManualPhone] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyCouponId, setBusyCouponId] = useState<string | null>(null);

  const couponsQuery = useQuery({
    queryKey: ["product-coupons", catalogId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_coupons")
        .select("*")
        .eq("catalog_id", catalogId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ProductCouponRow[];
    },
  });
  const customerOrdersQuery = useQuery({
    queryKey: ["coupon-customer-history", catalogId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("customer_name,customer_phone")
        .eq("catalog_id", catalogId)
        .not("customer_phone", "is", null)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const couponIds = (couponsQuery.data ?? []).map((coupon) => coupon.id);
  const couponCustomersQuery = useQuery({
    queryKey: ["product-coupon-customers", catalogId, couponIds.join(",")],
    enabled: couponIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_coupon_customers")
        .select("coupon_id,phone_normalized")
        .eq("catalog_id", catalogId)
        .in("coupon_id", couponIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const customerByPhone = new Map<string, CouponCustomerCandidate>();
  for (const order of customerOrdersQuery.data ?? []) {
    const phone = String(order.customer_phone ?? "");
    const phoneNormalized = normalizeCouponPhone(phone);
    if (phoneNormalized.length < 8) continue;
    const existing = customerByPhone.get(phoneNormalized);
    if (!existing) {
      customerByPhone.set(phoneNormalized, {
        phone,
        phoneNormalized,
        name: String(order.customer_name ?? ""),
      });
    }
  }
  const customerCandidates = [...customerByPhone.values()].filter((customer) => {
    const query = customerSearch.trim().toLocaleLowerCase();
    return (
      !query ||
      customer.name.toLocaleLowerCase().includes(query) ||
      customer.phone.includes(query) ||
      customer.phoneNormalized.includes(query)
    );
  });
  const productById = new Map((products ?? []).map((product) => [product.id, product]));
  const selectedProduct = productById.get(draft.productId) ?? null;

  function resetForm() {
    setFormOpen(false);
    setEditingCouponId(null);
    setDraft(EMPTY_MULTI_COUPON);
    setManualPhone("");
    setCustomerSearch("");
  }

  function openCreateForm() {
    setEditingCouponId(null);
    setDraft({
      ...EMPTY_MULTI_COUPON,
      productId: products?.[0]?.id ?? "",
    });
    setFormOpen(true);
  }

  function openEditForm(coupon: ProductCouponRow) {
    const recipients = (couponCustomersQuery.data ?? [])
      .filter((customer) => customer.coupon_id === coupon.id)
      .map((customer) => customer.phone_normalized);
    setEditingCouponId(coupon.id);
    setDraft({
      productId: coupon.product_id,
      code: coupon.code,
      percent: String(coupon.discount_percent),
      priceOptionId: coupon.price_option_id ?? "",
      active: coupon.active,
      hidden: coupon.hidden,
      phoneNumbers: recipients,
    });
    setFormOpen(true);
  }

  function toggleRecipient(phone: string) {
    setDraft((current) => ({
      ...current,
      phoneNumbers: current.phoneNumbers.includes(phone)
        ? current.phoneNumbers.filter((value) => value !== phone)
        : [...current.phoneNumbers, phone],
    }));
  }

  function addManualPhone() {
    const phone = normalizeCouponPhone(manualPhone);
    if (phone.length < 8 || phone.length > 15) {
      toast.error(t("panel.coupons.phoneInvalid"));
      return;
    }
    setDraft((current) => ({
      ...current,
      phoneNumbers: current.phoneNumbers.includes(phone)
        ? current.phoneNumbers
        : [...current.phoneNumbers, phone],
    }));
    setManualPhone("");
  }

  async function saveMultiCoupon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const code = draft.code.trim().toUpperCase();
    const percent = Number(draft.percent);
    const phones = [...new Set(draft.phoneNumbers.map(normalizeCouponPhone))];
    if (
      !draft.productId ||
      !/^[A-Z0-9_-]{3,32}$/.test(code) ||
      !Number.isInteger(percent) ||
      percent < 1 ||
      percent > 90 ||
      (draft.hidden && phones.length === 0)
    ) {
      toast.error(
        draft.hidden && phones.length === 0
          ? t("panel.coupons.hiddenNeedsCustomers")
          : t("panel.coupons.invalid"),
      );
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc("save_product_coupon", {
        p_catalog_id: catalogId,
        p_product_id: draft.productId,
        p_code: code,
        p_discount_percent: percent,
        p_coupon_id: editingCouponId,
        p_price_option_id: draft.priceOptionId || null,
        p_active: draft.active,
        p_hidden: draft.hidden,
        p_customer_phones: draft.hidden ? phones : [],
      });
      if (error) throw error;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-coupons", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["product-coupon-customers", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["products", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["coupon-products", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["public-catalog"] }),
      ]);
      resetForm();
      toast.success(t("panel.coupons.saved"));
    } catch (error) {
      console.error("[coupons] multi-coupon save failed:", error);
      toast.error(t("panel.coupons.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function deleteMultiCoupon(coupon: ProductCouponRow) {
    if (!window.confirm(t("panel.coupons.removeConfirm", { code: coupon.code }))) return;
    setBusyCouponId(coupon.id);
    try {
      const { data, error } = await supabase.rpc("delete_product_coupon", {
        p_coupon_id: coupon.id,
      });
      if (error || !data) throw error ?? new Error("Coupon was not deleted.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-coupons", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["product-coupon-customers", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["products", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["coupon-products", catalogId] }),
        queryClient.invalidateQueries({ queryKey: ["public-catalog"] }),
      ]);
      toast.success(t("panel.coupons.removed"));
    } catch {
      toast.error(t("panel.coupons.saveError"));
    } finally {
      setBusyCouponId(null);
    }
  }

  if (productsLoading || couponsQuery.isLoading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <main className="px-5 pb-10 pt-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("panel.coupons.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("panel.coupons.multiCouponsHint")}
          </p>
        </div>
        {!formOpen && (
          <button
            type="button"
            onClick={openCreateForm}
            disabled={!products?.length}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Plus className="size-4" />
            {t("panel.coupons.create")}
          </button>
        )}
      </header>

      {formOpen && (
        <form
          onSubmit={saveMultiCoupon}
          className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-4"
        >
          <h2 className="font-bold text-foreground">
            {t(editingCouponId ? "panel.coupons.editTitle" : "panel.coupons.newTitle")}
          </h2>
          <select
            value={draft.productId}
            onChange={(event) =>
              setDraft((current) => ({ ...current, productId: event.target.value }))
            }
            disabled={!!editingCouponId}
            className="input-base"
            required
          >
            {(products ?? []).map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            <input
              value={draft.code}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  code: event.target.value.toUpperCase().replace(/\s/g, ""),
                }))
              }
              maxLength={32}
              autoComplete="off"
              placeholder={t("panel.coupons.codePlaceholder")}
              aria-label={t("panel.coupons.code")}
              className="input-base min-w-0"
              required
            />
            <input
              inputMode="numeric"
              value={draft.percent}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  percent: event.target.value.replace(/\D/g, "").slice(0, 2),
                }))
              }
              placeholder={t("panel.coupons.percentPlaceholder")}
              aria-label={t("panel.coupons.percent")}
              className="input-base"
              required
            />
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-foreground">
              {t("panel.coupons.scope")}
            </span>
            <select
              value={draft.priceOptionId}
              onChange={(event) =>
                setDraft((current) => ({ ...current, priceOptionId: event.target.value }))
              }
              className="input-base"
            >
              <option value="">{t("panel.coupons.allOptions")}</option>
              {(selectedProduct?.price_options ?? []).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) =>
                setDraft((current) => ({ ...current, active: event.target.checked }))
              }
              className="mt-1 size-4 accent-primary"
            />
            <span className="text-sm font-semibold text-foreground">
              {t("panel.coupons.active")}
            </span>
          </label>
          <section className="space-y-3 rounded-xl border border-border bg-muted/30 p-3">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={draft.hidden}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, hidden: event.target.checked }))
                }
                className="mt-1 size-4 accent-primary"
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">
                  {t("panel.coupons.privateCoupon")}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {t("panel.coupons.privateHint")}
                </span>
              </span>
            </label>
            {draft.hidden && (
              <div className="space-y-3 border-t border-border pt-3">
                <p className="text-xs font-semibold text-foreground">
                  {t("panel.coupons.allowedPhones", {
                    count: draft.phoneNumbers.length,
                  })}
                </p>
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">
                    {t("panel.coupons.searchCustomers")}
                  </span>
                  <input
                    value={customerSearch}
                    onChange={(event) => setCustomerSearch(event.target.value)}
                    className="input-base"
                    placeholder={t("panel.coupons.searchCustomers")}
                  />
                </label>
                {customerOrdersQuery.isLoading ? (
                  <Loader2 className="size-4 animate-spin text-primary" />
                ) : customerCandidates.length ? (
                  <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-border p-2">
                    {customerCandidates.map((customer) => (
                      <label
                        key={customer.phoneNormalized}
                        className="flex items-center gap-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={draft.phoneNumbers.includes(customer.phoneNormalized)}
                          onChange={() => toggleRecipient(customer.phoneNormalized)}
                          className="size-4 accent-primary"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {customer.name || customer.phone}
                        </span>
                        <span className="text-muted-foreground">{customer.phone}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t("panel.coupons.noKnownCustomers")}
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    value={manualPhone}
                    onChange={(event) => setManualPhone(event.target.value)}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={t("panel.coupons.manualPhone")}
                    aria-label={t("panel.coupons.manualPhone")}
                    className="input-base min-w-0 flex-1"
                  />
                  <button
                    type="button"
                    onClick={addManualPhone}
                    className="rounded-xl border border-border px-3 text-sm font-semibold text-foreground"
                  >
                    {t("panel.coupons.addPhone")}
                  </button>
                </div>
                {draft.phoneNumbers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {draft.phoneNumbers.map((phone) => (
                      <button
                        key={phone}
                        type="button"
                        onClick={() => toggleRecipient(phone)}
                        className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary"
                        title={t("panel.coupons.remove")}
                      >
                        {phone} ×
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {saving ? t("common.saving") : t("panel.coupons.save")}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground"
            >
              {t("panel.coupons.cancel")}
            </button>
          </div>
        </form>
      )}

      <section className="mt-6 space-y-3">
        {(couponsQuery.data ?? []).length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("panel.coupons.empty")}
          </p>
        ) : (
          couponsQuery.data!.map((coupon) => (
            <article key={coupon.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">
                    {productById.get(coupon.product_id)?.name ?? t("panel.coupons.product")}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <code className="rounded-lg bg-primary/10 px-2 py-1 font-mono text-sm font-bold text-primary">
                      {coupon.code}
                    </code>
                    <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-bold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                      {coupon.discount_percent}% {t("panel.coupons.off")}
                    </span>
                    <span className="rounded-full border border-border px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                      {t(
                        coupon.hidden ? "panel.coupons.privateBadge" : "panel.coupons.publicBadge",
                      )}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t(coupon.active ? "panel.coupons.active" : "panel.coupons.paused")}
                    {coupon.hidden
                      ? ` · ${t("panel.coupons.selectedRecipients", {
                          count: (couponCustomersQuery.data ?? []).filter(
                            (customer) => customer.coupon_id === coupon.id,
                          ).length,
                        })}`
                      : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(coupon)}
                    className="rounded-lg border border-border p-2 text-muted-foreground hover:text-primary"
                    aria-label={t("panel.coupons.edit")}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busyCouponId === coupon.id}
                    onClick={() => void deleteMultiCoupon(coupon)}
                    className="rounded-lg border border-destructive/25 p-2 text-destructive disabled:opacity-50"
                    aria-label={t("panel.coupons.remove")}
                  >
                    {busyCouponId === coupon.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  );
}

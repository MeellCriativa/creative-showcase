import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog } from "@/hooks/useCatalog";
import { useI18n } from "@/i18n";
import { EmptyCatalog } from "./painel.categorias";

export const Route = createFileRoute("/painel/cupons")({
  component: CouponsPage,
});

type CouponRow = {
  id: string;
  catalog_id: string;
  code: string;
  discount_percent: number;
  active: boolean;
  created_at: string;
};

function CouponsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog } = useMyCatalog(user?.id);
  const [editing, setEditing] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: coupons = [], isLoading } = useQuery<CouponRow[]>({
    queryKey: ["catalog-coupons", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalog_coupons")
        .select("id, catalog_id, code, discount_percent, active, created_at")
        .eq("catalog_id", catalog!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CouponRow[];
    },
  });

  function resetForm() {
    setEditing(null);
    setCode("");
    setPercent("");
  }

  function startEdit(coupon: CouponRow) {
    setEditing(coupon.id);
    setCode(coupon.code);
    setPercent(String(coupon.discount_percent));
  }

  async function saveCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!catalog || saving) return;
    const normalizedCode = code.trim().toUpperCase();
    const normalizedPercent = Number(percent);
    if (
      !/^[A-Z0-9_-]{3,32}$/.test(normalizedCode) ||
      !Number.isInteger(normalizedPercent) ||
      normalizedPercent < 1 ||
      normalizedPercent > 90
    ) {
      toast.error(t("panel.coupons.invalid"));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: normalizedCode,
        discount_percent: normalizedPercent,
        updated_at: new Date().toISOString(),
      };
      const result = editing
        ? await supabase
            .from("catalog_coupons")
            .update(payload)
            .eq("id", editing)
            .eq("catalog_id", catalog.id)
        : await supabase.from("catalog_coupons").insert({
            ...payload,
            catalog_id: catalog.id,
          });
      if (result.error) throw result.error;
      toast.success(t("panel.coupons.saved"));
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ["catalog-coupons", catalog.id] });
    } catch (error) {
      console.error("[coupons] save failed", error);
      toast.error(t("panel.coupons.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleCoupon(coupon: CouponRow) {
    if (!catalog) return;
    const { error } = await supabase
      .from("catalog_coupons")
      .update({ active: !coupon.active, updated_at: new Date().toISOString() })
      .eq("id", coupon.id)
      .eq("catalog_id", catalog.id);
    if (error) {
      toast.error(t("panel.coupons.saveError"));
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["catalog-coupons", catalog.id] });
  }

  async function removeCoupon(coupon: CouponRow) {
    if (!catalog || !window.confirm(t("panel.coupons.removeConfirm"))) return;
    const { data, error } = await supabase
      .from("catalog_coupons")
      .delete()
      .eq("id", coupon.id)
      .eq("catalog_id", catalog.id)
      .select("id");
    if (error || !data?.length) {
      toast.error(t("panel.coupons.saveError"));
      return;
    }
    if (editing === coupon.id) resetForm();
    toast.success(t("panel.coupons.removed"));
    await queryClient.invalidateQueries({ queryKey: ["catalog-coupons", catalog.id] });
  }

  if (!catalog || !user) return <EmptyCatalog />;

  return (
    <main className="px-4 pb-10 pt-6 sm:px-5 sm:pt-10">
      <header className="mb-5">
        <Link
          to="/painel"
          className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-primary"
        >
          <ArrowLeft className="size-3.5" />
          {t("common.panel")}
        </Link>
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Tag className="size-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-foreground">{t("panel.coupons.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("panel.coupons.subtitle")}</p>
          </div>
        </div>
      </header>

      <form
        onSubmit={saveCoupon}
        className="mb-5 space-y-3 rounded-2xl border border-border bg-card p-4"
      >
        <label className="block text-sm font-semibold text-foreground">
          {t("panel.coupons.code")}
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder={t("panel.coupons.codePlaceholder")}
            maxLength={32}
            autoComplete="off"
            className="mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-normal outline-none focus:border-primary"
          />
        </label>
        <label className="block text-sm font-semibold text-foreground">
          {t("panel.coupons.percent")}
          <div className="relative mt-1.5">
            <input
              type="number"
              min={1}
              max={90}
              step={1}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
              placeholder={t("panel.coupons.percentPlaceholder")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 pr-10 font-normal outline-none focus:border-primary"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
              %
            </span>
          </div>
        </label>
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : editing ? (
              <Pencil className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
            {editing ? t("panel.coupons.save") : t("panel.coupons.create")}
          </button>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold"
            >
              {t("panel.coupons.cancel")}
            </button>
          )}
        </div>
      </form>

      <section className="space-y-3">
        {isLoading ? (
          <div className="grid place-items-center py-10">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : coupons.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("panel.coupons.empty")}
          </p>
        ) : (
          coupons.map((coupon) => (
            <article
              key={coupon.id}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-foreground">{coupon.code}</p>
                <p className="text-sm text-muted-foreground">{coupon.discount_percent}%</p>
                <span
                  className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${coupon.active ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground"}`}
                >
                  {coupon.active ? t("panel.coupons.active") : t("panel.coupons.paused")}
                </span>
              </div>
              <div className="flex flex-wrap justify-end gap-1">
                <button
                  type="button"
                  title={t("panel.coupons.toggle")}
                  onClick={() => void toggleCoupon(coupon)}
                  className="rounded-lg border border-border px-2.5 py-2 text-xs font-semibold"
                >
                  {coupon.active ? t("panel.coupons.paused") : t("panel.coupons.active")}
                </button>
                <button
                  type="button"
                  title={t("panel.coupons.edit")}
                  onClick={() => startEdit(coupon)}
                  className="grid size-9 place-items-center rounded-lg border border-border"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  title={t("panel.coupons.remove")}
                  onClick={() => void removeCoupon(coupon)}
                  className="grid size-9 place-items-center rounded-lg border border-border text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  );
}

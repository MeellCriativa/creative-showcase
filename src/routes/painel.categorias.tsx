import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCategories, useMyCatalog } from "@/hooks/useCatalog";
import { useI18n } from "@/i18n";
import { BUILT_IN_CATEGORY_FILTERS, normalizeCategoryFilterOrder } from "@/lib/categoryFilterOrder";

export const Route = createFileRoute("/painel/categorias")({
  component: CategoriasPage,
});

function CategoriasPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog } = useMyCatalog(user?.id);
  const { data: categories, isLoading } = useCategories(catalog?.id);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderSaving, setOrderSaving] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["categories", catalog?.id] });
  const categoryFilterOrder = normalizeCategoryFilterOrder(
    catalog?.category_filter_order,
    (categories ?? []).map((category) => category.id),
  );
  const orderedEntries = categoryFilterOrder.flatMap((id) => {
    const builtIn = BUILT_IN_CATEGORY_FILTERS.find((filter) => filter.id === id);
    if (builtIn) return [{ id, label: t(builtIn.key), builtIn: true }];
    const category = categories?.find((item) => item.id === id);
    return category ? [{ id, label: category.name, builtIn: false }] : [];
  });

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catalog || !name.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("categories").insert({
      catalog_id: catalog.id,
      name: name.trim(),
      position: categories?.length ?? 0,
    });
    setBusy(false);
    if (error) {
      toast.error(t("categories.errors.createFailed"));
      return;
    }
    setName("");
    void refresh();
  }

  async function remove(id: string) {
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) toast.error(t("categories.errors.deleteFailed"));
    else void refresh();
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (!catalog || target < 0 || target >= categoryFilterOrder.length || orderSaving) return;
    const next = [...categoryFilterOrder];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setOrderSaving(true);
    try {
      const { error } = await supabase
        .from("catalogs")
        .update({ category_filter_order: next })
        .eq("id", catalog.id)
        .eq("user_id", catalog.user_id);
      if (error) {
        toast.error(t("categories.errors.orderFailed"));
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["my-catalog", user?.id] });
    } catch {
      toast.error(t("categories.errors.orderFailed"));
    } finally {
      setOrderSaving(false);
    }
  }

  if (!catalog) {
    return <EmptyCatalog />;
  }

  return (
    <div className="px-5 pb-10 pt-10">
      <h1 className="text-2xl font-bold text-foreground">{t("categories.title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("categories.subtitle")}</p>

      <form onSubmit={addCategory} className="mt-6 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("categories.namePlaceholder")}
          className="min-w-0 flex-1 rounded-2xl border border-input bg-card px-4 py-3 text-base outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={busy}
          className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground disabled:opacity-60"
          aria-label={t("categories.add")}
        >
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}
        </button>
      </form>

      <div className="mt-7">
        <h2 className="text-base font-bold text-foreground">{t("categories.filterOrderTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("categories.filterOrderHint")}</p>
      </div>

      <div className="mt-3 space-y-2">
        {isLoading && <Loader2 className="mx-auto size-5 animate-spin text-primary" />}
        {categories?.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("categories.empty")}
          </p>
        )}
        {orderedEntries.map((entry, index) => (
          <div
            key={entry.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border border-border bg-card p-3"
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{entry.label}</p>
              {entry.builtIn && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("categories.builtInFilter")}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <IconBtn
                label={t("categories.moveUp")}
                disabled={orderSaving || index === 0}
                onClick={() => void move(index, -1)}
              >
                <ArrowUp className="size-4" />
              </IconBtn>
              <IconBtn
                label={t("categories.moveDown")}
                disabled={orderSaving || index === orderedEntries.length - 1}
                onClick={() => void move(index, 1)}
              >
                <ArrowDown className="size-4" />
              </IconBtn>
              {!entry.builtIn && (
                <IconBtn label={t("categories.delete")} onClick={() => void remove(entry.id)} danger>
                  <Trash2 className="size-4" />
                </IconBtn>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  label,
  danger,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`grid size-9 place-items-center rounded-xl border border-border disabled:cursor-not-allowed disabled:opacity-40 ${
        danger ? "text-destructive" : "text-muted-foreground"
      }`}
    >
      {children}
    </button>
  );
}

export function EmptyCatalog() {
  const { t } = useI18n();
  return (
    <div className="px-5 pt-16 text-center">
      <p className="text-sm text-muted-foreground">{t("categories.emptyCatalog")}</p>
    </div>
  );
}

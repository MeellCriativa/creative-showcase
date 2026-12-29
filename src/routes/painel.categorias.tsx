import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCategories, useMyCatalog, useProducts } from "@/hooks/useCatalog";
import { useI18n, type MessageKey } from "@/i18n";
import {
  moveCategoryFilterOrder,
  normalizeCategoryFilterOrder,
  STOREFRONT_FILTER_IDS,
} from "@/lib/categoryFilterOrder";

const FILTER_LABELS: Record<(typeof STOREFRONT_FILTER_IDS)[number], MessageKey> = {
  all: "catalog.filters.all",
  new: "catalog.filters.new",
  bestsellers: "catalog.filters.bestsellers",
  sales: "catalog.filters.sales",
};

export const Route = createFileRoute("/painel/categorias")({
  component: CategoriasPage,
});

function CategoriasPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog } = useMyCatalog(user?.id);
  const { data: categories, isLoading } = useCategories(catalog?.id);
  const { data: products } = useProducts(catalog?.id);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["my-catalog", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["categories", catalog?.id] }),
      queryClient.invalidateQueries({ queryKey: ["products", catalog?.id] }),
    ]);
  const orderedIds = normalizeCategoryFilterOrder(
    catalog?.category_filter_order,
    (categories ?? []).map((category) => category.id),
  );
  const orderedItems = orderedIds.map((id) => ({
    id,
    category: categories?.find((category) => category.id === id),
    filter: FILTER_LABELS[id as keyof typeof FILTER_LABELS],
  }));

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

  async function saveCategoryName(id: string) {
    if (!catalog || !editingName.trim()) return;
    setBusy(true);
    const { error } = await supabase
      .from("categories")
      .update({ name: editingName.trim() })
      .eq("id", id)
      .eq("catalog_id", catalog.id);
    setBusy(false);
    if (error) {
      toast.error(t("categories.errors.updateFailed"));
      return;
    }
    setEditingId(null);
    setEditingName("");
    toast.success(t("categories.saved"));
    void refresh();
  }

  async function assignProduct(productId: string, categoryId: string) {
    if (!catalog) return;
    const { error } = await supabase
      .from("products")
      .update({ category_id: categoryId || null })
      .eq("id", productId)
      .eq("catalog_id", catalog.id);
    if (error) {
      toast.error(t("categories.errors.assignFailed"));
      return;
    }
    void refresh();
  }

  async function move(list: string[], index: number, direction: -1 | 1) {
    if (!catalog || !user || !categories || isLoading || moving) return;
    const reordered = moveCategoryFilterOrder(list, index, direction);
    if (reordered.every((id, position) => id === list[position])) return;
    const originalPositions = categories ?? [];
    setMoving(true);
    const restoreOriginalOrder = () =>
      Promise.all(
        originalPositions.map((category) =>
          supabase
            .from("categories")
            .update({ position: category.position })
            .eq("id", category.id)
            .eq("catalog_id", catalog.id),
        ),
      );
    try {
      const categoryIds = new Set(originalPositions.map((category) => category.id));
      const reorderedCategories = reordered.filter((id) => categoryIds.has(id));
      const positionResults = await Promise.all(
        reorderedCategories.map((categoryId, position) =>
          supabase
            .from("categories")
            .update({ position })
            .eq("id", categoryId)
            .eq("catalog_id", catalog.id),
        ),
      );
      if (positionResults.some((result) => result.error))
        throw new Error("category position failed");
      const { error } = await supabase
        .from("catalogs")
        .update({ category_filter_order: reordered })
        .eq("id", catalog.id)
        .eq("user_id", user.id);
      if (error) throw error;
    } catch {
      await restoreOriginalOrder();
      toast.error(t("categories.errors.reorderFailed"));
    } finally {
      await refresh();
      setMoving(false);
    }
  }

  if (!catalog) {
    return <EmptyCatalog />;
  }

  return (
    <div className="px-5 pb-10 pt-10">
      <h1 className="text-2xl font-bold text-foreground">{t("categories.title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("categories.subtitle")}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t("categories.orderHint")}</p>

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

      <div className="mt-6 space-y-2">
        {isLoading && <Loader2 className="mx-auto size-5 animate-spin text-primary" />}
        {categories?.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("categories.empty")}
          </p>
        )}
        {orderedItems.map(({ id, category: cat, filter }, index) => (
          <div
            key={id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border border-border bg-card p-3"
          >
            {cat && editingId === cat.id ? (
              <form
                className="flex min-w-0 gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveCategoryName(cat.id);
                }}
              >
                <input
                  value={editingName}
                  onChange={(event) => setEditingName(event.target.value)}
                  aria-label={t("categories.namePlaceholder")}
                  className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  autoFocus
                />
                <IconBtn label={t("categories.save")} onClick={() => void saveCategoryName(cat.id)}>
                  <Check className="size-4" />
                </IconBtn>
                <IconBtn
                  label={t("categories.cancel")}
                  onClick={() => {
                    setEditingId(null);
                    setEditingName("");
                  }}
                >
                  <X className="size-4" />
                </IconBtn>
              </form>
            ) : (
              <>
                <div className="min-w-0">
                  <span className="mb-1 inline-flex rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                    {t("categories.positionLabel", { position: index + 1 })}
                  </span>
                  {!cat && (
                    <span className="mb-1 ml-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      {t("categories.systemFilter")}
                    </span>
                  )}
                  <p className="truncate font-medium text-foreground">
                    {cat?.name ?? (filter ? t(filter) : id)}
                  </p>
                  {cat && (
                    <p className="text-xs text-muted-foreground">
                      {t("categories.productCount", {
                        count:
                          products?.filter((product) => product.category_id === cat.id).length ?? 0,
                      })}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {cat && (
                    <IconBtn
                      label={t("categories.rename")}
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditingName(cat.name);
                      }}
                    >
                      <Pencil className="size-4" />
                    </IconBtn>
                  )}
                  <IconBtn
                    label={t("categories.moveUp")}
                    onClick={() => void move(orderedIds, index, -1)}
                    disabled={moving || isLoading || index === 0}
                  >
                    <ArrowUp className="size-4" />
                  </IconBtn>
                  <IconBtn
                    label={t("categories.moveDown")}
                    onClick={() => void move(orderedIds, index, 1)}
                    disabled={moving || isLoading || index === orderedIds.length - 1}
                  >
                    <ArrowDown className="size-4" />
                  </IconBtn>
                  {cat && (
                    <IconBtn label={t("categories.delete")} onClick={() => remove(cat.id)} danger>
                      <Trash2 className="size-4" />
                    </IconBtn>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {!!products?.filter((product) => !product.category_id).length && (
        <section className="mt-8 space-y-3">
          <div>
            <h2 className="font-semibold text-foreground">
              {t("categories.uncategorizedTitle", {
                count: products.filter((product) => !product.category_id).length,
              })}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("categories.uncategorizedHint")}
            </p>
          </div>
          <div className="space-y-2">
            {products
              .filter((product) => !product.category_id)
              .map((product) => (
                <label
                  key={product.id}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(9rem,auto)] items-center gap-3 rounded-xl border border-border bg-card p-3"
                >
                  <span className="truncate text-sm font-medium text-foreground">
                    {product.name}
                  </span>
                  <select
                    value=""
                    onChange={(event) => void assignProduct(product.id, event.target.value)}
                    aria-label={t("categories.assignProduct", { product: product.name })}
                    className="min-w-0 rounded-lg border border-input bg-background px-2 py-2 text-xs"
                  >
                    <option value="">{t("categories.assignCategory")}</option>
                    {categories?.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
          </div>
          <Link
            to="/painel/produtos"
            className="inline-flex text-sm font-semibold text-primary underline underline-offset-4"
          >
            {t("categories.goToProducts")}
          </Link>
        </section>
      )}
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
      className={`grid size-9 place-items-center rounded-xl border border-border ${
        danger ? "text-destructive" : "text-muted-foreground"
      } disabled:cursor-not-allowed disabled:opacity-30`}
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

import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, PackageCheck, Plus, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog, useProducts } from "@/hooks/useCatalog";
import { useI18n } from "@/i18n";
import {
  adjustProductInventory,
  deriveInventoryStatus,
  type OrderStockReservation,
  type ProductInventory,
  type ProductStockMovement,
} from "@/lib/inventory";
import { EmptyCatalog } from "./painel.categorias";

export const Route = createFileRoute("/painel/estoque")({
  component: InventoryPage,
});

type AdjustmentOperation = "entry" | "exit" | "adjustment";

function InventoryPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog } = useMyCatalog(user?.id);
  const { data: products, isLoading: productsLoading } = useProducts(catalog?.id);
  const [adjusting, setAdjusting] = useState<ProductInventory | null>(null);
  const [operation, setOperation] = useState<AdjustmentOperation>("entry");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: inventoryRows, isLoading: inventoryLoading } = useQuery<ProductInventory[]>({
    queryKey: ["product-inventory", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_inventory")
        .select("*")
        .eq("catalog_id", catalog!.id)
        .eq("manage_stock", true)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ProductInventory[];
    },
  });

  const { data: reservations } = useQuery<OrderStockReservation[]>({
    queryKey: ["order-stock-reservations", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("order_stock_reservations")
        .select(
          "id,order_id,product_id,product_name,requested_quantity,reserved_quantity,backordered_quantity,status,created_at,updated_at",
        )
        .eq("catalog_id", catalog!.id)
        .eq("status", "reserved")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as OrderStockReservation[];
    },
  });

  const { data: movements, isLoading: movementsLoading } = useQuery<ProductStockMovement[]>({
    queryKey: ["product-stock-movements", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_stock_movements")
        .select("*")
        .eq("catalog_id", catalog!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as ProductStockMovement[];
    },
  });

  const productById = new Map((products ?? []).map((product) => [product.id, product]));
  const reservedByProduct = new Map<string, number>();
  for (const reservation of reservations ?? []) {
    if (!reservation.product_id) continue;
    reservedByProduct.set(
      reservation.product_id,
      (reservedByProduct.get(reservation.product_id) ?? 0) + reservation.reserved_quantity,
    );
  }

  const rows = useMemo(
    () =>
      (inventoryRows ?? []).map((inventory) => {
        const product = productById.get(inventory.product_id);
        const reserved = reservedByProduct.get(inventory.product_id) ?? 0;
        const available =
          product?.available === false
            ? 0
            : Math.max(0, inventory.quantity_on_hand - reserved);
        const status = deriveInventoryStatus({
          quantityAvailable: available,
          minimumQuantity: inventory.minimum_quantity,
          readyForDelivery: inventory.ready_for_delivery,
          productAvailable: product?.available ?? true,
        });
        return { inventory, product, reserved, available, status };
      }),
    [inventoryRows, products, reservations],
  );

  const stats = {
    inStock: rows.filter((row) => row.available > 0).length,
    lowStock: rows.filter((row) => row.available > 0 && row.available <= row.inventory.minimum_quantity)
      .length,
    soldOut: rows.filter((row) => row.available === 0).length,
    ready: rows.filter((row) => row.available > 0 && row.inventory.ready_for_delivery).length,
  };

  async function saveAdjustment() {
    if (!adjusting || saving) return;
    const value = Number(quantity);
    if (!Number.isInteger(value) || value < 0 || (operation !== "adjustment" && value === 0)) {
      toast.error(t("products.inventory.invalidQuantity"));
      return;
    }
    setSaving(true);
    try {
      const result = await adjustProductInventory({
        productId: adjusting.product_id,
        operation,
        quantity: value,
        note,
        operationId: crypto.randomUUID(),
      });
      if (result.error) {
        toast.error(`${t("products.inventory.actions.failed")} ${result.error}`);
        return;
      }
      toast.success(t("products.inventory.actions.saved"));
      setAdjusting(null);
      setQuantity("");
      setNote("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-inventory", catalog?.id] }),
        queryClient.invalidateQueries({ queryKey: ["product-stock-movements", catalog?.id] }),
        queryClient.invalidateQueries({ queryKey: ["public-catalog"] }),
      ]);
    } catch {
      toast.error(t("products.inventory.actions.failed"));
    } finally {
      setSaving(false);
    }
  }

  if (!catalog || !user) return <EmptyCatalog />;

  const loading = productsLoading || inventoryLoading;
  const statusLabel = (status: string) => {
    if (status === "out_of_stock") return t("products.inventory.status.outOfStock");
    if (status === "low_stock") return t("products.inventory.status.lowStock");
    if (status === "ready_for_delivery") return t("products.inventory.status.readyForDelivery");
    return t("products.inventory.status.inStock");
  };
  const movementLabel = (type: ProductStockMovement["movement_type"]) =>
    t(`products.inventory.history.${type}` as never);

  return (
    <div className="px-4 pb-10 pt-6 sm:px-5 sm:pt-10">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to="/painel/produtos"
            className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-primary"
          >
            <ArrowLeft className="size-3.5" />
            {t("products.inventory.backToProducts")}
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <PackageCheck className="size-6 shrink-0 text-primary" />
            {t("products.inventory.titlePage")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("products.inventory.subtitle")}
          </p>
        </div>
      </header>

      <section className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          [t("products.inventory.stats.inStock"), stats.inStock, "text-emerald-700"],
          [t("products.inventory.stats.lowStock"), stats.lowStock, "text-amber-700"],
          [t("products.inventory.stats.soldOut"), stats.soldOut, "text-red-700"],
          [t("products.inventory.stats.ready"), stats.ready, "text-sky-700"],
        ].map(([label, value, color]) => (
          <div key={String(label)} className="rounded-2xl border border-border bg-card p-3 sm:p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-bold text-foreground">
          {t("products.inventory.titlePage")}
        </h2>
        {loading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-primary" />
        ) : rows.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("products.inventory.noManagedProducts")}
          </p>
        ) : (
          <div className="space-y-3">
            {rows.map(({ inventory, product, reserved, available, status }) => (
              <article
                key={inventory.product_id}
                className="rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">
                      {product?.name ?? inventory.product_id}
                    </p>
                    <span
                      className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                        status === "out_of_stock"
                          ? "bg-red-100 text-red-800"
                          : status === "low_stock"
                            ? "bg-amber-100 text-amber-900"
                            : status === "ready_for_delivery"
                              ? "bg-sky-100 text-sky-800"
                              : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {statusLabel(status)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjusting(inventory);
                      setOperation("entry");
                      setQuantity("");
                      setNote("");
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-primary"
                  >
                    <Plus className="size-3.5" />
                    {t("products.inventory.actions.adjust")}
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-muted/50 p-2">
                    <p className="text-[10px] text-muted-foreground">
                      {t("products.inventory.labels.onHand")}
                    </p>
                    <p className="font-bold text-foreground">{inventory.quantity_on_hand}</p>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-2">
                    <p className="text-[10px] text-muted-foreground">
                      {t("products.inventory.labels.reserved")}
                    </p>
                    <p className="font-bold text-foreground">{reserved}</p>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-2">
                    <p className="text-[10px] text-muted-foreground">
                      {t("products.inventory.labels.available")}
                    </p>
                    <p className="font-bold text-foreground">{available}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t("products.inventory.labels.minimum")}: {inventory.minimum_quantity}
                  {inventory.allow_oversell ? ` · ${t("products.inventory.allowOversell")}` : ""}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-foreground">
            {t("products.inventory.history.title")}
          </h2>
          <button
            type="button"
            onClick={() => {
              void Promise.all([
                queryClient.invalidateQueries({ queryKey: ["product-inventory", catalog.id] }),
                queryClient.invalidateQueries({ queryKey: ["order-stock-reservations", catalog.id] }),
                queryClient.invalidateQueries({ queryKey: ["product-stock-movements", catalog.id] }),
              ]);
            }}
            aria-label={t("common.refresh")}
            title={t("common.refresh")}
            className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground"
          >
            <RotateCcw className="size-4" />
          </button>
        </div>
        {movementsLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-primary" />
        ) : (movements ?? []).length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("products.inventory.history.empty")}
          </p>
        ) : (
          <ul className="space-y-2">
            {(movements ?? []).map((movement) => (
              <li
                key={movement.id}
                className="rounded-xl border border-border bg-card px-3 py-3 text-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">
                      {movement.product_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {movementLabel(movement.movement_type)}
                      {" · "}
                      {t("products.inventory.history.movementRef", { id: movement.id })}
                      {movement.order_id
                        ? ` · ${t("products.inventory.history.order", {
                            id: movement.order_id.slice(0, 8).toUpperCase(),
                          })}`
                        : ""}
                    </p>
                    {movement.note && (
                      <p className="mt-1 break-words text-xs text-muted-foreground">
                        {movement.note}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`font-bold ${
                        movement.delta > 0
                          ? "text-emerald-700"
                          : movement.delta < 0
                            ? "text-red-700"
                            : "text-muted-foreground"
                      }`}
                    >
                      {movement.delta > 0 ? "+" : ""}
                      {movement.delta}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {new Date(movement.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("products.inventory.history.beforeAfter", {
                    before: movement.quantity_before,
                    after: movement.quantity_after,
                  })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {adjusting && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 md:items-center md:p-6">
          <div className="w-full max-w-lg rounded-t-3xl bg-background p-5 shadow-xl md:rounded-2xl">
            <header className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-foreground">
                  {t("products.inventory.actions.adjust")}
                </h2>
                <p className="truncate text-xs text-muted-foreground">
                  {productById.get(adjusting.product_id)?.name ?? ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                aria-label={t("products.inventory.actions.cancel")}
                className="grid size-9 place-items-center rounded-full border border-border"
              >
                <X className="size-4" />
              </button>
            </header>
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-foreground">
                  {t("products.inventory.actions.adjust")}
                </span>
                <select
                  value={operation}
                  onChange={(event) => setOperation(event.target.value as AdjustmentOperation)}
                  className="input-base"
                >
                  <option value="entry">{t("products.inventory.actions.entry")}</option>
                  <option value="exit">{t("products.inventory.actions.exit")}</option>
                  <option value="adjustment">
                    {t("products.inventory.actions.setBalance")}
                  </option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-foreground">
                  {t("products.inventory.actions.quantity")}
                </span>
                <input
                  type="number"
                  min={operation === "adjustment" ? 0 : 1}
                  step={1}
                  inputMode="numeric"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="input-base"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-foreground">
                  {t("products.inventory.actions.note")}
                </span>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="input-base resize-none"
                />
              </label>
              <button
                type="button"
                onClick={() => void saveAdjustment()}
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
              >
                {saving && <Loader2 className="size-4 animate-spin" />}
                {t("products.inventory.actions.save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

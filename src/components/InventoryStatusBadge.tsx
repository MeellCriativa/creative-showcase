import type { MessageKey } from "@/i18n";
import { useI18n } from "@/i18n";
import type { InventoryStatus, PublicProductInventory } from "@/lib/inventory";

const STATUS_LABEL_KEYS: Record<InventoryStatus, MessageKey> = {
  in_stock: "catalog.inventory.inStock",
  ready_for_delivery: "catalog.inventory.readyForDelivery",
  low_stock: "catalog.inventory.lowStock",
  out_of_stock: "catalog.inventory.outOfStock",
};

const STATUS_CLASSES: Record<InventoryStatus, string> = {
  in_stock: "bg-emerald-100 text-emerald-800",
  ready_for_delivery: "bg-sky-100 text-sky-800",
  low_stock: "bg-amber-100 text-amber-900",
  out_of_stock: "bg-red-100 text-red-800",
};

export function InventoryStatusBadge({
  inventory,
  compact = false,
}: {
  inventory: PublicProductInventory | null | undefined;
  compact?: boolean;
}) {
  const { t } = useI18n();
  if (!inventory) return null;
  const label = t(STATUS_LABEL_KEYS[inventory.status]);
  const quantity =
    inventory.displayed_quantity == null
      ? ""
      : ` · ${t("catalog.inventory.quantity", { count: inventory.displayed_quantity })}`;
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span
        className={`inline-flex max-w-full items-center rounded-full font-semibold ${
          STATUS_CLASSES[inventory.status]
        } ${compact ? "px-1.5 py-0.5 text-[9px] leading-tight" : "px-2.5 py-1 text-xs"}`}
        data-inventory-status={inventory.status}
      >
        <span className="truncate">
          {label}
          {quantity}
        </span>
      </span>
      {inventory.ready_for_delivery &&
        inventory.status !== "ready_for_delivery" &&
        inventory.status !== "out_of_stock" && (
          <span
            className={`inline-flex items-center rounded-full bg-sky-100 font-semibold text-sky-800 ${
              compact ? "px-1.5 py-0.5 text-[9px] leading-tight" : "px-2.5 py-1 text-xs"
            }`}
          >
            {t("catalog.inventory.readyForDelivery")}
          </span>
        )}
    </span>
  );
}

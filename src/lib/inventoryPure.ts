export type InventoryStatus =
  | "in_stock"
  | "ready_for_delivery"
  | "low_stock"
  | "out_of_stock";

export type StockStatusInput = {
  quantityAvailable: number;
  minimumQuantity: number;
  readyForDelivery: boolean;
  productAvailable?: boolean;
  allowOversell?: boolean;
};

export type StockReservationPlan = {
  allowed: boolean;
  availableQuantity: number;
  reservedQuantity: number;
  backorderedQuantity: number;
};

/** Regra pura espelhada pela RPC/trigger atômico do banco. */
export function planInventoryReservation(input: {
  quantityOnHand: number;
  currentlyReserved: number;
  requestedQuantity: number;
  allowOversell: boolean;
}): StockReservationPlan {
  const availableQuantity = Math.max(
    0,
    Math.trunc(input.quantityOnHand) - Math.max(0, Math.trunc(input.currentlyReserved)),
  );
  const requested = Math.trunc(input.requestedQuantity);
  if (requested < 1) {
    return { allowed: false, availableQuantity, reservedQuantity: 0, backorderedQuantity: 0 };
  }
  if (!input.allowOversell && requested > availableQuantity) {
    return { allowed: false, availableQuantity, reservedQuantity: 0, backorderedQuantity: 0 };
  }
  const reservedQuantity = Math.min(requested, availableQuantity);
  return {
    allowed: true,
    availableQuantity,
    reservedQuantity,
    backorderedQuantity: requested - reservedQuantity,
  };
}

export function deriveInventoryStatus(input: StockStatusInput): InventoryStatus {
  const quantity = Math.max(0, Math.trunc(input.quantityAvailable));
  if (input.productAvailable === false || quantity === 0) return "out_of_stock";
  if (quantity <= Math.max(0, Math.trunc(input.minimumQuantity))) return "low_stock";
  if (input.readyForDelivery) return "ready_for_delivery";
  return "in_stock";
}

export function canPurchaseFromInventory(input: StockStatusInput): boolean {
  if (input.productAvailable === false) return false;
  return input.quantityAvailable > 0 || input.allowOversell === true;
}

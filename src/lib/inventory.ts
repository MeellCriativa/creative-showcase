import { supabase } from "@/integrations/supabase/client";
import type { InventoryStatus } from "./inventoryPure";

export {
  canPurchaseFromInventory,
  deriveInventoryStatus,
  planInventoryReservation,
  type InventoryStatus,
  type StockReservationPlan,
  type StockStatusInput,
} from "./inventoryPure";

export type PublicProductInventory = {
  product_id: string;
  status: InventoryStatus;
  displayed_quantity: number | null;
  can_purchase: boolean;
  ready_for_delivery: boolean;
};

export type ProductInventory = {
  product_id: string;
  catalog_id: string;
  manage_stock: boolean;
  quantity_on_hand: number;
  minimum_quantity: number;
  show_quantity: boolean;
  ready_for_delivery: boolean;
  allow_oversell: boolean;
  updated_at: string;
};

export type OrderStockReservation = {
  id: number;
  order_id: string;
  product_id: string | null;
  product_name: string;
  requested_quantity: number;
  reserved_quantity: number;
  backordered_quantity: number;
  status: "reserved" | "consumed" | "released" | "refunded";
  created_at: string;
  updated_at: string;
};

export type ProductStockMovement = {
  id: number;
  product_id: string | null;
  catalog_id: string;
  product_name: string;
  order_id: string | null;
  movement_type: "entry" | "sale" | "cancellation" | "refund" | "adjustment";
  quantity: number;
  delta: number;
  quantity_before: number;
  quantity_after: number;
  operation_key: string;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export async function getPublicProductInventory(
  catalogId: string,
): Promise<PublicProductInventory[]> {
  const { data, error } = await supabase.rpc("get_public_product_inventory", {
    p_catalog_id: catalogId,
  });
  if (error) throw error;
  return (data ?? []) as PublicProductInventory[];
}

export async function saveProductInventorySettings(input: {
  productId: string;
  enabled: boolean;
  quantityOnHand: number;
  minimumQuantity: number;
  showQuantity: boolean;
  readyForDelivery: boolean;
  allowOversell: boolean;
  operationId: string;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("save_product_inventory_settings", {
    p_product_id: input.productId,
    p_enabled: input.enabled,
    p_quantity_on_hand: input.quantityOnHand,
    p_minimum_quantity: input.minimumQuantity,
    p_show_quantity: input.showQuantity,
    p_ready_for_delivery: input.readyForDelivery,
    p_allow_oversell: input.allowOversell,
    p_operation_id: input.operationId,
  });
  return { error: error?.message ?? null };
}

export async function adjustProductInventory(input: {
  productId: string;
  operation: "entry" | "exit" | "adjustment";
  quantity: number;
  note: string;
  operationId: string;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("adjust_product_inventory", {
    p_product_id: input.productId,
    p_operation: input.operation,
    p_quantity: input.quantity,
    p_note: input.note.trim() || null,
    p_operation_id: input.operationId,
  });
  return { error: error?.message ?? null };
}

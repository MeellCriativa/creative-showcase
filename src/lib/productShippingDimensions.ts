export type ProductShippingDimensionDraft = {
  weight_grams: string;
  length_cm: string;
  width_cm: string;
  height_cm: string;
};

function toDimensionNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Keep package measurements attached to the product when its other details or
 * product type are edited. Empty inputs remain null for new digital products.
 */
export function serializeProductShippingDimensions(
  draft: ProductShippingDimensionDraft,
): {
  weight_grams: number | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
} {
  return {
    weight_grams: toDimensionNumber(draft.weight_grams),
    length_cm: toDimensionNumber(draft.length_cm),
    width_cm: toDimensionNumber(draft.width_cm),
    height_cm: toDimensionNumber(draft.height_cm),
  };
}

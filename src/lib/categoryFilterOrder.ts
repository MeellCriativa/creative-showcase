export const STOREFRONT_FILTER_IDS = ["all", "new", "bestsellers", "sales"] as const;

export type StorefrontFilterId = (typeof STOREFRONT_FILTER_IDS)[number];

/**
 * Returns a stable order containing every current user category and each
 * built-in storefront filter exactly once. Invalid/stale IDs are ignored.
 */
export function normalizeCategoryFilterOrder(
  savedOrder: unknown,
  categoryIds: readonly string[],
): string[] {
  const defaults = [...categoryIds, ...STOREFRONT_FILTER_IDS];
  const allowed = new Set(defaults);
  const seen = new Set<string>();
  const order: string[] = [];

  if (Array.isArray(savedOrder)) {
    for (const value of savedOrder) {
      if (typeof value !== "string" || !allowed.has(value) || seen.has(value)) continue;
      seen.add(value);
      order.push(value);
    }
  }

  for (const id of defaults) {
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
  }

  return order;
}

export function moveCategoryFilterOrder(
  order: readonly string[],
  index: number,
  direction: -1 | 1,
): string[] {
  const target = index + direction;
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) {
    return [...order];
  }
  const next = [...order];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

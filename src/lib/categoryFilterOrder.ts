export const BUILT_IN_CATEGORY_FILTERS = [
  { id: "all", key: "catalog.filters.all" },
  { id: "new", key: "catalog.filters.new" },
  { id: "bestsellers", key: "catalog.filters.bestsellers" },
  { id: "sales", key: "catalog.filters.sales" },
] as const;

const BUILT_IN_FILTER_IDS = BUILT_IN_CATEGORY_FILTERS.map((filter) => filter.id);

/**
 * Keeps saved order valid as categories are added or removed, while preserving
 * the familiar default order for existing catalogs without a saved preference.
 */
export function normalizeCategoryFilterOrder(savedOrder: unknown, categoryIds: string[]): string[] {
  const validIds = new Set([...BUILT_IN_FILTER_IDS, ...categoryIds]);
  const ordered: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(savedOrder)) {
    for (const rawId of savedOrder) {
      if (typeof rawId !== "string" || !validIds.has(rawId) || seen.has(rawId)) continue;
      ordered.push(rawId);
      seen.add(rawId);
    }
  }

  for (const id of [...BUILT_IN_FILTER_IDS, ...categoryIds]) {
    if (seen.has(id)) continue;
    ordered.push(id);
    seen.add(id);
  }

  return ordered;
}

export function getCatalogInitialFilter(savedOrder: unknown, categoryIds: string[]): string {
  return normalizeCategoryFilterOrder(savedOrder, categoryIds)[0] ?? "all";
}

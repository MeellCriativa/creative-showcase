/**
 * Links diretos para o checkout público de um produto (Etapa 3).
 *
 * O link abre a loja com o produto — e, quando informado, o valor escolhido —
 * já selecionado. Nenhum preço é codificado na URL: o backend continua sendo
 * a única fonte oficial de preços.
 */

export const PRODUCT_QUERY_PARAM = "produto";
export const PRICE_OPTION_QUERY_PARAM = "valor";
export const DIRECT_CHECKOUT_QUERY_PARAM = "checkout";
export const AGENDA_CREATOR_PRODUCT_ID = "687ad9e5-6fca-431d-ba4d-aa3bfac6771b";

/** Monta o link público canônico de um produto ou de uma opção de valor. */
export function buildProductCheckoutUrl(
  origin: string,
  slug: string,
  productId: string,
  priceOptionId?: string | null,
  directCheckout = false,
): string {
  const cleanOrigin = String(origin ?? "")
    .trim()
    .replace(/\/+$/, "");
  const cleanSlug = String(slug ?? "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  const params = new URLSearchParams();
  if (productId) params.set(PRODUCT_QUERY_PARAM, productId);
  if (priceOptionId) params.set(PRICE_OPTION_QUERY_PARAM, priceOptionId);
  if (directCheckout) params.set(DIRECT_CHECKOUT_QUERY_PARAM, "1");
  const query = params.toString();
  const path = cleanSlug ? `/c/${encodeURIComponent(cleanSlug)}` : "/";
  return `${cleanOrigin}${path}${query ? `?${query}` : ""}`;
}

/** Lê os parâmetros de um link de produto, ignorando quaisquer outros. */
export function parseProductCheckoutParams(search: string): {
  productId: string | null;
  priceOptionId: string | null;
  directCheckout: boolean;
} {
  const params = new URLSearchParams(String(search ?? "").replace(/^\?/, ""));
  return {
    productId: params.get(PRODUCT_QUERY_PARAM) || null,
    priceOptionId: params.get(PRICE_OPTION_QUERY_PARAM) || null,
    directCheckout: params.get(DIRECT_CHECKOUT_QUERY_PARAM) === "1",
  };
}

/** Confirma que o produto e a opção do link ainda existem no catálogo carregado. */
export function isValidDirectCheckoutTarget(
  product: {
    available?: boolean | null;
    price_options?: Array<{ id: string }> | null;
    variations?: Array<{ name: string; options: string[] }> | null;
  } | null,
  priceOptionId: string | null,
): boolean {
  if (!product || product.available === false) return false;
  const priceOptions = product.price_options ?? [];
  if (priceOptions.length > 0) {
    if (!priceOptionId || !priceOptions.some((option) => option.id === priceOptionId)) return false;
  } else if (priceOptionId) {
    return false;
  }
  return !(product.variations ?? []).some((group) => group.name.trim() && group.options.length > 0);
}

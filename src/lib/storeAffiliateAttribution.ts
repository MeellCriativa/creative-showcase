import { buildProductCheckoutUrl } from "./productLinks.ts";

export const STORE_AFFILIATE_QUERY_PARAM = "vc_af";
export const STORE_AFFILIATE_ATTRIBUTION_DAYS = 30;
const STORAGE_PREFIX = "vc_store_affiliate_v1:";
const CODE_RE = /^[a-f0-9]{32}$/i;
const PRODUCT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type StoreAffiliateAttribution = {
  productId: string;
  linkCode: string;
  capturedAt: number;
};

type AffiliateStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function storageKey(slug: string, productId: string): string {
  return `${STORAGE_PREFIX}${slug}:${productId}`;
}

export function parseStoreAffiliateAttribution(
  search: string,
  now = Date.now(),
): StoreAffiliateAttribution | null {
  const params = new URLSearchParams(search);
  const linkCode = (params.get(STORE_AFFILIATE_QUERY_PARAM) ?? "").trim().toLowerCase();
  const productId = (params.get("produto") ?? "").trim().toLowerCase();
  if (!CODE_RE.test(linkCode) || !PRODUCT_ID_RE.test(productId)) return null;
  return { productId, linkCode, capturedAt: now };
}

/** Last click wins for the referred product; other products in the cart stay independent. */
export function resolveStoreAffiliateAttribution(
  slug: string,
  search: string,
  storage: AffiliateStorage | null,
  now = Date.now(),
): StoreAffiliateAttribution | null {
  const next = parseStoreAffiliateAttribution(search, now);
  if (next) {
    try {
      storage?.setItem(storageKey(slug, next.productId), JSON.stringify(next));
    } catch {
      // The current URL can still attribute this visit when browser storage is unavailable.
    }
    return next;
  }

  const params = new URLSearchParams(search);
  if (params.has(STORE_AFFILIATE_QUERY_PARAM)) {
    const candidateProduct = (params.get("produto") ?? "").trim().toLowerCase();
    if (PRODUCT_ID_RE.test(candidateProduct)) {
      try {
        storage?.removeItem(storageKey(slug, candidateProduct));
      } catch {
        // Ignore storage errors.
      }
    }
    return null;
  }
  const productId = (params.get("produto") ?? "").trim().toLowerCase();
  if (PRODUCT_ID_RE.test(productId)) {
    return readStoredStoreAffiliateAttribution(slug, productId, storage, now);
  }
  return null;
}

export function readStoredStoreAffiliateAttribution(
  slug: string,
  productId: string,
  storage: Pick<Storage, "getItem" | "removeItem"> | null,
  now = Date.now(),
): StoreAffiliateAttribution | null {
  const key = storageKey(slug, productId.toLowerCase());
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as StoreAffiliateAttribution;
    const age = now - Number(value.capturedAt);
    if (
      !PRODUCT_ID_RE.test(String(value.productId ?? "")) ||
      value.productId.toLowerCase() !== productId.toLowerCase() ||
      !CODE_RE.test(String(value.linkCode ?? "")) ||
      !Number.isFinite(age) ||
      age < 0 ||
      age > STORE_AFFILIATE_ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000
    ) {
      storage?.removeItem(key);
      return null;
    }
    return {
      productId: value.productId.toLowerCase(),
      linkCode: value.linkCode.toLowerCase(),
      capturedAt: Number(value.capturedAt),
    };
  } catch {
    try {
      storage?.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
    return null;
  }
}

export function buildStoreAffiliateCheckoutUrl(
  origin: string,
  slug: string,
  productId: string,
  linkCode: string,
  priceOptionId?: string | null,
  directCheckout = true,
): string {
  if (!CODE_RE.test(linkCode)) throw new Error("invalid_affiliate_link");
  const url = new URL(
    buildProductCheckoutUrl(origin, slug, productId, priceOptionId, directCheckout),
  );
  url.searchParams.set(STORE_AFFILIATE_QUERY_PARAM, linkCode.toLowerCase());
  return url.toString();
}

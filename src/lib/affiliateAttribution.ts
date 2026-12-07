export type AffiliateAttribution = {
  ref: string;
  clickId: string | null;
  capturedAt: number;
};

const STORAGE_PREFIX = "vc_affiliate_attribution_v1:";
export const AFFILIATE_ATTRIBUTION_DAYS = 30;
const MAX_STORED_ATTRIBUTION_DAYS = 90;
const REF_RE = /^[A-F0-9]{8}$/i;
const CLICK_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseAffiliateAttribution(
  search: string,
  now = Date.now(),
): AffiliateAttribution | null {
  const params = new URLSearchParams(search);
  const ref = (params.get("ref") ?? "").trim().toUpperCase();
  if (!REF_RE.test(ref)) return null;
  const rawClick = (params.get("aff_click") ?? "").trim().toLowerCase();
  return {
    ref,
    clickId: CLICK_RE.test(rawClick) ? rawClick : null,
    capturedAt: now,
  };
}

export function resolveAffiliateAttribution(
  slug: string,
  search: string,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null,
  now = Date.now(),
): AffiliateAttribution | null {
  const key = STORAGE_PREFIX + slug;
  const params = new URLSearchParams(search);
  const fromUrl = parseAffiliateAttribution(search, now);
  if (params.has("ref") && !fromUrl) {
    try {
      storage?.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
    return null;
  }
  if (fromUrl) {
    try {
      storage?.setItem(key, JSON.stringify(fromUrl));
    } catch {
      // Private browsing/storage-disabled: the current visit still attributes.
    }
    return fromUrl;
  }
  return readStoredAffiliateAttribution(slug, storage, now);
}

export function readStoredAffiliateAttribution(
  slug: string,
  storage: Pick<Storage, "getItem" | "removeItem"> | null,
  now = Date.now(),
): AffiliateAttribution | null {
  const key = STORAGE_PREFIX + slug;
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as AffiliateAttribution;
    const age = now - Number(saved.capturedAt);
    if (
      !REF_RE.test(String(saved.ref ?? "")) ||
      !Number.isFinite(age) ||
      age < 0 ||
      age > MAX_STORED_ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000
    ) {
      storage?.removeItem(key);
      return null;
    }
    const clickId = String(saved.clickId ?? "").toLowerCase();
    return {
      ref: saved.ref.toUpperCase(),
      clickId: CLICK_RE.test(clickId) ? clickId : null,
      capturedAt: Number(saved.capturedAt),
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

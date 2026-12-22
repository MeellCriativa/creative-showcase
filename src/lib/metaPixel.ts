export const META_PIXEL_ID = "1444679157372640";
export const META_PIXEL_TEST_PARAM = "meta_pixel_test";
/** Nunca usar o Pixel de produção como fallback no modo de teste. */
export const META_PIXEL_TEST_ID = "META_PIXEL_TEST_ID_REQUIRED";
const META_ATTRIBUTION_KEY = "vc_meta_attribution";
let pixelInitialized = false;
let pixelInitializeBlocked = false;

export type MetaAttribution = {
  fbclid?: string;
  fbp?: string;
  fbc?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  source_url?: string;
  user_agent?: string;
};

export type MetaPurchase = {
  orderId: string;
  value: number;
  currency: string;
  contentIds: string[];
};

type PixelFunction = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: PixelFunction;
    _fbq?: PixelFunction;
  }
}

export type MetaPixelMode = "off" | "test" | "live";

export function metaPixelMode(): MetaPixelMode {
  const mode = import.meta.env?.["VITE_META_PIXEL_MODE"] ?? "off";
  return mode === "live" || mode === "test" ? mode : "off";
}

export function metaPixelTestId(): string | null {
  const id = String(import.meta.env?.["VITE_META_PIXEL_TEST_ID"] ?? "").trim();
  return /^\d{10,25}$/.test(id) && id !== META_PIXEL_ID ? id : null;
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const prefix = `${name}=`;
  const entry = document.cookie
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : undefined;
}

function readStoredAttribution(): MetaAttribution {
  try {
    const value = localStorage.getItem(META_ATTRIBUTION_KEY);
    return value ? (JSON.parse(value) as MetaAttribution) : {};
  } catch {
    return {};
  }
}

/** Captura a primeira origem do anúncio e a mantém durante o checkout externo. */
export function captureMetaAttribution(
  search = typeof window === "undefined" ? "" : window.location.search,
): MetaAttribution {
  if (typeof window === "undefined" || !metaPixelEnabled(search)) return {};

  const params = new URLSearchParams(search);
  const existing = readStoredAttribution();
  const next: MetaAttribution = { ...existing };
  const keys = [
    "fbclid",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
  ] as const;

  for (const key of keys) {
    const value = params.get(key)?.trim();
    if (value && !next[key]) next[key] = value.slice(0, 500);
  }

  const fbp = readCookie("_fbp");
  const fbc = readCookie("_fbc");
  if (fbp) next.fbp = fbp;
  if (fbc) next.fbc = fbc;
  if (!next.fbc && next.fbclid) {
    next.fbc = `fb.1.${Date.now()}.${next.fbclid}`;
    try {
      document.cookie = `_fbc=${encodeURIComponent(next.fbc)}; Path=/; Max-Age=7776000; SameSite=Lax; Secure`;
    } catch {
      /* storage/cookies can be disabled */
    }
  }
  if (!next.source_url && typeof window !== "undefined") {
    const sourceUrl = new URL(window.location.href);
    for (const key of Array.from(sourceUrl.searchParams.keys())) {
      if (!keys.includes(key as (typeof keys)[number])) sourceUrl.searchParams.delete(key);
    }
    next.source_url = sourceUrl.toString();
  }
  if (!next.user_agent && typeof navigator !== "undefined")
    next.user_agent = navigator.userAgent.slice(0, 500);

  try {
    localStorage.setItem(META_ATTRIBUTION_KEY, JSON.stringify(next));
  } catch {
    /* checkout continues if browser storage is unavailable */
  }
  return next;
}

export function readMetaAttribution(): MetaAttribution {
  return captureMetaAttribution();
}

export function activeMetaPixelId(): string | null {
  const mode = metaPixelMode();
  if (mode === "live") return META_PIXEL_ID;
  return mode === "test" ? metaPixelTestId() : null;
}

export function metaPixelEnabled(search = window.location.search): boolean {
  if (!activeMetaPixelId()) return false;
  return (
    metaPixelMode() === "live" || new URLSearchParams(search).get(META_PIXEL_TEST_PARAM) === "1"
  );
}

export function appendMetaTestParam(url: string): string {
  const parsed = new URL(url);
  if (
    activeMetaPixelId() &&
    metaPixelMode() === "test" &&
    new URLSearchParams(window.location.search).get(META_PIXEL_TEST_PARAM) === "1"
  ) {
    parsed.searchParams.set(META_PIXEL_TEST_PARAM, "1");
  }
  return parsed.toString();
}

export function appendMetaAttributionParams(url: string): string {
  const parsed = new URL(url);
  const attribution = readMetaAttribution();
  for (const key of [
    "fbclid",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
  ] as const) {
    const value = attribution[key];
    if (value && !parsed.searchParams.has(key)) parsed.searchParams.set(key, value);
  }
  return appendMetaTestParam(parsed.toString());
}

export function initializeMetaPixel(): boolean {
  if (typeof window === "undefined" || !metaPixelEnabled()) return false;
  if (pixelInitializeBlocked) return false;

  const pixelId = activeMetaPixelId();
  if (!pixelId) {
    // Falha fechada: sem dataset de teste dedicado, não existe fbq nem script.
    pixelInitializeBlocked = true;
    console.warn(
      "[meta-pixel] test build requires VITE_META_PIXEL_TEST_ID; browser tracking disabled",
    );
    return false;
  }

  if (!window.fbq) {
    const fbq = ((...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args);
      else (fbq.queue ??= []).push(args);
    }) as PixelFunction;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = fbq;

    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
  }
  if (!pixelInitialized) {
    window.fbq("init", pixelId);
    pixelInitialized = true;
  }
  return true;
}

export function trackMetaPageView(): void {
  if (initializeMetaPixel()) window.fbq?.("track", "PageView");
}

export function trackMetaInitiateCheckout(
  value: number,
  currency: string,
  contentIds: string[],
): void {
  if (currency !== "BRL" || !initializeMetaPixel()) return;
  window.fbq?.("track", "InitiateCheckout", {
    value: Number(value.toFixed(2)),
    currency: "BRL",
    content_ids: contentIds,
    content_type: "product",
  });
}

function purchaseSent(orderId: string): boolean {
  try {
    return localStorage.getItem(`vc_meta_purchase_sent:${orderId}`) === "1";
  } catch {
    return false;
  }
}

export function trackMetaPurchase(purchase: MetaPurchase): boolean {
  if (
    !purchase.orderId ||
    !Number.isFinite(purchase.value) ||
    purchase.value < 0 ||
    purchase.currency !== "BRL" ||
    !initializeMetaPixel() ||
    purchaseSent(purchase.orderId)
  ) {
    return false;
  }

  try {
    localStorage.setItem(`vc_meta_purchase_sent:${purchase.orderId}`, "1");
  } catch {
    /* fall through; eventID still deduplicates browser/server at Meta */
  }
  window.fbq?.(
    "track",
    "Purchase",
    {
      value: Number(purchase.value.toFixed(2)),
      currency: "BRL",
      content_ids: Array.from(new Set(purchase.contentIds.filter(Boolean))),
      content_type: "product",
    },
    { eventID: purchase.orderId },
  );
  return true;
}

export function saveMetaPurchaseContext(purchase: MetaPurchase): void {
  if (typeof window === "undefined" || !metaPixelEnabled()) return;
  try {
    localStorage.setItem(`vc_meta_purchase:${purchase.orderId}`, JSON.stringify(purchase));
  } catch {
    /* server-side Conversion API remains available */
  }
}

export function readMetaPurchaseContext(orderId: string): MetaPurchase | null {
  try {
    const raw = localStorage.getItem(`vc_meta_purchase:${orderId}`);
    if (!raw) return null;
    const value = JSON.parse(raw) as MetaPurchase;
    return value?.orderId === orderId && Array.isArray(value.contentIds) ? value : null;
  } catch {
    return null;
  }
}

export function clearMetaPurchaseContext(orderId: string): void {
  try {
    localStorage.removeItem(`vc_meta_purchase:${orderId}`);
  } catch {
    /* ignore */
  }
}

/**
 * Give social crawlers a new preview identity whenever the selected image
 * changes. Some services cache cards by og:url and do not provide a refresh.
 */
const SOCIAL_PREVIEW_REVISION = "2026-12-30-og-image-cache-refresh";

export function socialPreviewUrl(pageUrl: string, imageUrl: string): string {
  let hash = 2166136261;
  const identity = `${SOCIAL_PREVIEW_REVISION}:${imageUrl}`;
  for (let index = 0; index < identity.length; index += 1) {
    hash ^= identity.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const revision = (hash >>> 0).toString(36);
  return `${pageUrl}${pageUrl.includes("?") ? "&" : "?"}vc_preview=${revision}`;
}

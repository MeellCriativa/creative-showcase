/**
 * Give social crawlers a new preview identity whenever the selected image
 * changes. Some services cache cards by og:url and do not provide a refresh.
 */
export function socialPreviewUrl(pageUrl: string, imageUrl: string): string {
  let hash = 2166136261;
  for (let index = 0; index < imageUrl.length; index += 1) {
    hash ^= imageUrl.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const revision = (hash >>> 0).toString(36);
  return `${pageUrl}${pageUrl.includes("?") ? "&" : "?"}vc_preview=${revision}`;
}

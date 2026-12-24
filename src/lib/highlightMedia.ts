export type HighlightImageMedia = {
  type: "image";
  url: string;
};

export type HighlightVideoMedia = {
  type: "video";
  url: string;
  posterUrl: string;
  videoPath: string;
  posterPath: string;
};

export type HighlightMedia = HighlightImageMedia | HighlightVideoMedia;

/** Parse legacy URL arrays and new mixed image/video story media. */
export function parseHighlightMedia(
  imageUrls: unknown,
  fallbackImageUrl: string,
): HighlightMedia[] {
  const items: HighlightMedia[] = [];
  if (Array.isArray(imageUrls)) {
    for (const item of imageUrls) {
      if (typeof item === "string" && item.length > 0) {
        items.push({ type: "image", url: item });
        continue;
      }
      if (!item || typeof item !== "object") continue;
      const value = item as Record<string, unknown>;
      if (
        value["type"] === "image" &&
        typeof value["url"] === "string" &&
        value["url"].length > 0
      ) {
        items.push({ type: "image", url: value["url"] });
      } else if (
        value["type"] === "video" &&
        typeof value["url"] === "string" &&
        value["url"].length > 0 &&
        typeof value["posterUrl"] === "string" &&
        value["posterUrl"].length > 0 &&
        typeof value["videoPath"] === "string" &&
        value["videoPath"].length > 0 &&
        typeof value["posterPath"] === "string" &&
        value["posterPath"].length > 0
      ) {
        items.push({
          type: "video",
          url: value["url"],
          posterUrl: value["posterUrl"],
          videoPath: value["videoPath"],
          posterPath: value["posterPath"],
        });
      }
    }
  }
  if (items.length > 0) return items;
  return fallbackImageUrl ? [{ type: "image", url: fallbackImageUrl }] : [];
}

export function highlightMediaPoster(media: HighlightMedia): string {
  return media.type === "video" ? media.posterUrl : media.url;
}

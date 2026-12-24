export const MAX_PRODUCT_VIDEO_BYTES = 25 * 1024 * 1024;

export type ProductVideoValidationError = "unsupported-format" | "file-too-large" | "invalid-mp4";

export type ProductGalleryMedia =
  | { type: "image"; key: string; imageUrl: string; posterUrl: string }
  | {
      type: "video";
      key: "product-video";
      videoUrl: string;
      posterUrl: string | null;
    };

export function validateProductVideoMetadata(input: {
  name: string;
  type: string;
  size: number;
}): ProductVideoValidationError | null {
  if (input.size > MAX_PRODUCT_VIDEO_BYTES) {
    return "file-too-large";
  }
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return "invalid-mp4";
  }
  if (
    !input.name.toLowerCase().endsWith(".mp4") ||
    (input.type !== "" && input.type.toLowerCase() !== "video/mp4")
  ) {
    return "unsupported-format";
  }
  return null;
}

export function hasMp4FileTypeBox(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  );
}

export function clampProductVideoPosition(position: number, imageCount: number): number {
  const max = Math.max(0, Math.floor(imageCount));
  if (!Number.isFinite(position)) return max;
  return Math.max(0, Math.min(max, Math.floor(position)));
}

export function buildProductGallery(
  images: string[],
  video: { videoUrl: string; posterUrl?: string | null; position: number } | null,
): ProductGalleryMedia[] {
  const gallery: ProductGalleryMedia[] = images.map((imageUrl, index) => ({
    type: "image",
    key: `image-${index}-${imageUrl}`,
    imageUrl,
    posterUrl: imageUrl,
  }));
  if (!video?.videoUrl) return gallery;

  const position = clampProductVideoPosition(video.position, gallery.length);
  gallery.splice(position, 0, {
    type: "video",
    key: "product-video",
    videoUrl: video.videoUrl,
    posterUrl: video.posterUrl ?? null,
  });
  return gallery;
}

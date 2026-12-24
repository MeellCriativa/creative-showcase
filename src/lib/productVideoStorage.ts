import { supabase } from "@/integrations/supabase/client";

const VIDEO_BUCKET = "product-videos";
const POSTER_BUCKET = "catalog-images";
const CACHE_CONTROL = "31536000";

export type UploadedProductVideo = {
  videoPath: string;
  posterPath: string;
  checksum: string;
  sizeBytes: number;
};

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join(
    "",
  );
}

function isExistingObject(error: {
  statusCode?: string | number | undefined;
  message?: string | undefined;
}): boolean {
  return Number(error.statusCode) === 409 || /already exists|duplicate/i.test(error.message ?? "");
}

async function isReferencedByHighlight(
  field: "videoPath" | "posterPath",
  path: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("catalog_highlights")
    .select("id")
    .contains("image_urls", [{ [field]: path }])
    .limit(1);
  if (error) {
    console.warn("[product-video] Could not check highlight references", error.message);
    // Fail closed: keep the shared file if reference lookup is unavailable.
    return true;
  }
  return Boolean(data?.length);
}

export async function uploadProductVideoAssets(
  file: File,
  poster: File,
  userId: string,
): Promise<UploadedProductVideo> {
  const [checksum, posterChecksum] = await Promise.all([sha256(file), sha256(poster)]);
  const videoPath = `${userId}/${checksum}.mp4`;
  const posterPath = `${userId}/product-video-posters/${posterChecksum}.jpg`;
  let uploadedVideo = false;

  const videoResult = await supabase.storage.from(VIDEO_BUCKET).upload(videoPath, file, {
    cacheControl: CACHE_CONTROL,
    contentType: "video/mp4",
    upsert: false,
  });
  if (videoResult.error) {
    if (!isExistingObject(videoResult.error)) throw videoResult.error;
  } else {
    uploadedVideo = true;
  }

  try {
    const posterResult = await supabase.storage.from(POSTER_BUCKET).upload(posterPath, poster, {
      cacheControl: CACHE_CONTROL,
      contentType: "image/jpeg",
      upsert: false,
    });
    if (posterResult.error && !isExistingObject(posterResult.error)) throw posterResult.error;
  } catch (error) {
    if (uploadedVideo) {
      await removeProductVideoAssetsIfUnused(videoPath, null);
    }
    throw error;
  }

  return { videoPath, posterPath, checksum, sizeBytes: file.size };
}

export async function removeProductVideoAssetsIfUnused(
  videoPath: string | null | undefined,
  posterPath: string | null | undefined,
): Promise<void> {
  try {
    if (videoPath) {
      const { data, error } = await supabase
        .from("products")
        .select("id")
        .eq("video_path", videoPath)
        .limit(1);
      if (!error && !data?.length && !(await isReferencedByHighlight("videoPath", videoPath))) {
        const { error: removeError } = await supabase.storage
          .from(VIDEO_BUCKET)
          .remove([videoPath]);
        if (removeError) {
          console.warn("[product-video] Could not remove unused video", removeError.message);
        }
      }
    }
    if (posterPath) {
      const { data, error } = await supabase
        .from("products")
        .select("id")
        .eq("video_poster_path", posterPath)
        .limit(1);
      if (!error && !data?.length && !(await isReferencedByHighlight("posterPath", posterPath))) {
        const { error: removeError } = await supabase.storage
          .from(POSTER_BUCKET)
          .remove([posterPath]);
        if (removeError) {
          console.warn("[product-video] Could not remove unused poster", removeError.message);
        }
      }
    }
  } catch (error) {
    console.warn(
      "[product-video] Best-effort cleanup failed",
      error instanceof Error ? error.message : "unknown error",
    );
  }
}

export function productVideoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(VIDEO_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function productVideoPosterUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(POSTER_BUCKET).getPublicUrl(path).data.publicUrl;
}

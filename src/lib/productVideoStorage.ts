import { supabase } from "@/integrations/supabase/client";
import { r2KeyFromUrl, r2PublicUrl, removeFromR2, uploadToR2 } from "@/lib/r2Storage";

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

  try {
    await uploadToR2({
      kind: "public",
      key: videoPath,
      file,
      contentType: "video/mp4",
    });
    uploadedVideo = true;
    await uploadToR2({
      kind: "public",
      key: posterPath,
      file: poster,
      contentType: "image/jpeg",
    });
  } catch (error) {
    if (uploadedVideo) {
      await removeProductVideoAssetsIfUnused(videoPath, null);
    }
    throw error;
  }

  return { videoPath, posterPath, checksum, sizeBytes: file.size };
}

function keyOf(path: string): string {
  return r2KeyFromUrl(path) ?? path.replace(/^\/+/, "");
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
        try {
          await removeFromR2("public", keyOf(videoPath));
        } catch (removeError) {
          console.warn(
            "[product-video] Could not remove unused video",
            removeError instanceof Error ? removeError.message : "unknown error",
          );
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
        try {
          await removeFromR2("public", keyOf(posterPath));
        } catch (removeError) {
          console.warn(
            "[product-video] Could not remove unused poster",
            removeError instanceof Error ? removeError.message : "unknown error",
          );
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
  return r2PublicUrl(keyOf(path));
}

export function productVideoPosterUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return r2PublicUrl(keyOf(path));
}

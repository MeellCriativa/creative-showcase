import { hasMp4FileTypeBox, validateProductVideoMetadata } from "@/lib/productVideoPure";

export type ProductVideoPreview = {
  poster: File;
  durationSeconds: number;
};

export async function createProductVideoPreview(file: File): Promise<ProductVideoPreview> {
  const metadataError = validateProductVideoMetadata(file);
  if (metadataError) throw new Error(metadataError);
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!hasMp4FileTypeBox(header)) throw new Error("invalid-mp4");
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("preview-unavailable");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("video-processing-timeout")),
        20_000,
      );
      const cleanup = () => {
        window.clearTimeout(timeout);
        video.onloadedmetadata = null;
        video.onloadeddata = null;
        video.onerror = null;
        video.onseeked = null;
      };
      const seekForPoster = () => {
        video.onseeked = () => {
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            cleanup();
            resolve();
          } else {
            video.onloadeddata = () => {
              cleanup();
              resolve();
            };
          }
        };
        const target = Number.isFinite(video.duration)
          ? Math.min(1, Math.max(0, video.duration * 0.1))
          : 0;
        if (target < 0.05) {
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            cleanup();
            resolve();
          } else {
            video.onloadeddata = () => {
              cleanup();
              resolve();
            };
          }
        } else {
          try {
            video.currentTime = target;
          } catch {
            cleanup();
            reject(new Error("video-processing-failed"));
          }
        }
      };
      video.onloadedmetadata = seekForPoster;
      video.onerror = () => {
        cleanup();
        reject(new Error("invalid-mp4"));
      };
      video.load();
    });

    if (!videoWidthIsValid(video)) throw new Error("invalid-mp4");
    const scale = Math.min(1, 640 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("preview-unavailable");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.78),
    );
    canvas.width = canvas.height = 1;
    if (!blob || blob.type !== "image/jpeg") throw new Error("preview-unavailable");
    return {
      poster: new File([blob], `${file.name.replace(/\.mp4$/i, "")}-poster.jpg`, {
        type: "image/jpeg",
        lastModified: file.lastModified,
      }),
      durationSeconds: Number.isFinite(video.duration) ? video.duration : 0,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function videoWidthIsValid(video: HTMLVideoElement): boolean {
  return video.videoWidth > 0 && video.videoHeight > 0;
}

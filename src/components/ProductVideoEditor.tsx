import { useEffect, useRef, useState } from "react";
import { Loader2, Play, Trash2, Video } from "lucide-react";

import { useI18n } from "@/i18n";
import { productVideoPosterUrl, productVideoUrl } from "@/lib/productVideoStorage";
import { MAX_PRODUCT_VIDEO_BYTES, clampProductVideoPosition } from "@/lib/productVideoPure";
import { createProductVideoPreview } from "@/lib/productVideoPreview";

export type ProductVideoDraft = {
  path: string | null;
  posterPath: string | null;
  sizeBytes: number | null;
  checksum: string | null;
  position: number;
  file?: File | null;
  posterFile?: File | null;
};

type Props = {
  value: ProductVideoDraft | null;
  imageCount: number;
  uploading: boolean;
  onChange: (value: ProductVideoDraft | null) => void;
};

function formatSize(bytes: number | null): string {
  if (!bytes) return "";
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

export function ProductVideoEditor({ value, imageCount, uploading, onChange }: Props) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const position = clampProductVideoPosition(value?.position ?? imageCount, imageCount);

  useEffect(() => {
    if (!value?.file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value?.file]);

  useEffect(() => {
    if (!value?.posterFile) {
      setPosterPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value.posterFile);
    setPosterPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value?.posterFile]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const preview = await createProductVideoPreview(file);
      onChange({
        path: value?.path ?? null,
        posterPath: value?.posterPath ?? null,
        sizeBytes: file.size,
        checksum: value?.checksum ?? null,
        position,
        file,
        posterFile: preview.poster,
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      toastVideoError(code);
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function toastVideoError(code: string) {
    // Product-level copy is returned through a visible alert to avoid depending
    // on a global toast lifetime while the owner is selecting a large file.
    const message =
      code === "file-too-large"
        ? t("products.video.tooLarge")
        : code === "unsupported-format" || code === "invalid-mp4"
          ? t("products.video.invalidFormat")
          : t("products.video.previewFailed");
    setError(message);
  }

  const videoSource = previewUrl ?? productVideoUrl(value?.path);
  const posterSource = posterPreviewUrl ?? productVideoPosterUrl(value?.posterPath);

  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Video className="size-4" />
          {t("products.video.title")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("products.video.hint", {
            size: `${Math.round(MAX_PRODUCT_VIDEO_BYTES / 1024 / 1024)} MiB`,
          })}
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".mp4,video/mp4"
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />

      {videoSource && (
        <div className="overflow-hidden rounded-xl bg-black">
          <video
            key={videoSource}
            controls
            playsInline
            preload="metadata"
            poster={posterSource ?? undefined}
            className="aspect-video max-h-64 w-full object-contain"
          >
            <source src={videoSource} type="video/mp4" />
          </video>
        </div>
      )}

      {value && (
        <>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-foreground">
              {t("products.video.position")}
            </span>
            <select
              value={position}
              onChange={(event) => onChange({ ...value, position: Number(event.target.value) })}
              className="input-base"
            >
              {Array.from({ length: imageCount + 1 }, (_, index) => (
                <option key={index} value={index}>
                  {t("products.video.positionOption", { index: index + 1 })}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">
            {formatSize(value.sizeBytes)} · {t("products.video.savedWithProduct")}
          </p>
        </>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {(processing || uploading) && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {processing ? t("products.video.processing") : t("products.video.uploading")}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={processing || uploading}
          onClick={() => {
            setError(null);
            inputRef.current?.click();
          }}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-border px-3 py-2 text-sm font-semibold text-muted-foreground disabled:opacity-50"
        >
          {processing || uploading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Play className="size-4" />
          )}
          {value ? t("products.video.replace") : t("products.video.choose")}
        </button>
        {value && (
          <button
            type="button"
            disabled={processing || uploading}
            onClick={() => {
              setError(null);
              onChange(null);
            }}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold text-destructive disabled:opacity-50"
          >
            <Trash2 className="size-4" />
            {t("products.video.remove")}
          </button>
        )}
      </div>
    </section>
  );
}

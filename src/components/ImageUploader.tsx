import { useRef, useState } from "react";
import { Camera, Download, ImagePlus, Images, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { useI18n } from "@/i18n";
import { uploadImage } from "@/lib/catalog";
import { downloadImage } from "@/lib/imageDownload";
import { IMAGE_WIDTHS, imageFallback, optimizedImageUrl } from "@/lib/imageUrls";
import { cn } from "@/lib/utils";

type Props = {
  userId: string;
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
  label?: string;
  shape?: "square" | "wide" | "circle";
  downloadable?: boolean;
  cameraAndGallery?: boolean;
  coverUrl?: string | undefined;
  onSetCover?: (url: string) => void;
  onBusyChange?: (busy: boolean) => void;
};

export function ImageUploader({
  userId,
  value,
  onChange,
  max = 5,
  label,
  shape = "square",
  downloadable = false,
  cameraAndGallery = false,
  coverUrl,
  onSetCover,
  onBusyChange,
}: Props) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    onBusyChange?.(true);
    try {
      const remaining = max - value.length;
      const list = Array.from(files).slice(0, Math.max(remaining, 0));
      const urls: string[] = [];
      for (const file of list) urls.push(await uploadImage(file, userId));
      if (urls.length > 0) onChange([...value, ...urls]);
    } catch {
      toast.error(t("forms.uploader.uploadFailed"));
    } finally {
      setBusy(false);
      onBusyChange?.(false);
      if (inputRef.current) inputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  }

  const box =
    shape === "circle"
      ? "size-20 rounded-full"
      : shape === "wide"
        ? "h-24 w-full rounded-2xl"
        : "size-24 rounded-2xl";
  const labelText = label ?? t("forms.uploader.addLabel");

  async function handleDownload(url: string) {
    try {
      await downloadImage(url);
    } catch {
      toast.error(t("forms.uploader.downloadFailed"));
    }
  }

  return (
    <div className="flex flex-wrap gap-3">
      {value.map((url) => (
        <div key={url} className={cn("relative overflow-hidden border border-border", box)}>
          <img
            src={optimizedImageUrl(url, IMAGE_WIDTHS.thumb) ?? url}
            alt={t("forms.uploader.uploadedAlt")}
            loading="lazy"
            onError={imageFallback(url)}
            className="h-full w-full object-cover"
          />
          {downloadable && (
            <button
              type="button"
              onClick={() => void handleDownload(url)}
              className="absolute left-1 top-1 grid size-6 place-items-center rounded-full bg-foreground/70 text-background"
              aria-label={t("common.download")}
            >
              <Download className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onChange(value.filter((u) => u !== url))}
            className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-foreground/70 text-background"
            aria-label={t("forms.uploader.remove")}
          >
            <X className="size-3.5" />
          </button>
          {onSetCover &&
            value.length > 1 &&
            (coverUrl === url ? (
              <span className="absolute inset-x-1 bottom-1 rounded-md bg-primary px-1 py-1 text-center text-[9px] font-bold leading-tight text-primary-foreground">
                {t("forms.uploader.cover")}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSetCover(url)}
                aria-label={t("forms.uploader.setAsCover")}
                className="absolute inset-x-1 bottom-1 rounded-md bg-foreground/80 px-1 py-1 text-center text-[9px] font-semibold leading-tight text-background"
              >
                {t("forms.uploader.setAsCover")}
              </button>
            ))}
        </div>
      ))}

      {value.length < max &&
        (cameraAndGallery ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              {t("forms.uploader.takePhoto")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-muted/60 px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Images className="size-4" />}
              {t("forms.uploader.chooseFromGallery")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className={cn(
              "grid place-items-center gap-1 border border-dashed border-border bg-muted/60 text-[11px] font-medium text-muted-foreground",
              box,
            )}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            <span className="px-1 text-center leading-tight">{labelText}</span>
          </button>
        ))}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={max > 1}
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      {cameraAndGallery && (
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      )}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n";
import { uploadImage, type CatalogHighlight, type Product } from "@/lib/catalog";
import {
  highlightMediaPoster,
  parseHighlightMedia,
  type HighlightMedia,
  type HighlightVideoMedia,
} from "@/lib/highlightMedia";
import { IMAGE_WIDTHS, imageFallback, optimizedImageUrl } from "@/lib/imageUrls";
import {
  productVideoPosterUrl,
  productVideoUrl,
  removeProductVideoAssetsIfUnused,
  uploadProductVideoAssets,
} from "@/lib/productVideoStorage";
import {
  hasMp4FileTypeBox,
  MAX_PRODUCT_VIDEO_BYTES,
  validateProductVideoMetadata,
} from "@/lib/productVideoPure";

type ProductOption = Pick<Product, "id" | "name">;

function getHighlightMedia(highlight: CatalogHighlight): HighlightMedia[] {
  return parseHighlightMedia(highlight.image_urls, highlight.image_url);
}

async function createVideoPoster(file: File): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("Could not read the MP4 video."));
      video.src = objectUrl;
      video.load();
    });
    if (video.videoWidth <= 0 || video.videoHeight <= 0) {
      throw new Error("The MP4 video has no readable frame.");
    }
    const scale = Math.min(1, 800 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create a video preview.");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86),
    );
    if (!blob) throw new Error("Could not create a video preview.");
    return new File([blob], `${file.name.replace(/\.mp4$/i, "")}-poster.jpg`, {
      type: "image/jpeg",
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function StorefrontHighlightsManager({
  catalogId,
  userId,
}: {
  catalogId: string;
  userId: string;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const galleryInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const cameraFallbackInput = useRef<HTMLInputElement>(null);
  const videoGalleryInput = useRef<HTMLInputElement>(null);
  const videoCaptureInput = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const draftMediaRef = useRef<HighlightMedia[]>([]);
  const [title, setTitle] = useState("");
  const [mediaItems, setMediaItems] = useState<HighlightMedia[]>([]);
  const [editingHighlight, setEditingHighlight] = useState<CatalogHighlight | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [productId, setProductId] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const highlightsQuery = useQuery({
    queryKey: ["catalog-highlights", catalogId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalog_highlights")
        .select("*")
        .eq("catalog_id", catalogId)
        .order("position");
      if (error) throw error;
      return (data ?? []) as CatalogHighlight[];
    },
  });
  const productsQuery = useQuery({
    queryKey: ["highlight-products", catalogId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id,name")
        .eq("catalog_id", catalogId)
        .order("position");
      if (error) throw error;
      return (data ?? []) as ProductOption[];
    },
  });

  const highlights = highlightsQuery.data ?? [];
  const products = productsQuery.data ?? [];
  const coverChoices = editingHighlight
    ? [
        ...highlights.map((highlight) => ({
          key: `highlight-${highlight.id}`,
          label: highlight.title,
          url: highlight.image_url,
        })),
        ...getHighlightMedia(editingHighlight).map((media, index) => ({
          key: `story-media-${index}`,
          label: t("customize.highlights.coverStoryMedia", { index: index + 1 }),
          url: highlightMediaPoster(media),
        })),
      ]
    : [];

  function editHighlight(highlight: CatalogHighlight) {
    void Promise.all(
      mediaItems
        .filter((media): media is HighlightVideoMedia => media.type === "video")
        .map((media) => removeProductVideoAssetsIfUnused(media.videoPath, media.posterPath)),
    );
    setMediaItems([]);
    setEditingHighlight(highlight);
    setTitle(highlight.title);
    setProductId(highlight.product_id ?? "");
    setCoverUrl(highlight.image_url);
  }

  function cancelHighlightEdit() {
    setEditingHighlight(null);
    setTitle("");
    setProductId("");
    setCoverUrl(null);
  }

  async function uploadCoverPhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("customize.highlights.invalidImage"));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error(t("customize.highlights.imageTooLarge"));
      return;
    }
    setBusy(true);
    try {
      const url = await uploadImage(file, userId);
      setCoverUrl(url);
    } catch (error) {
      console.error("[storefront-highlights] cover upload failed:", error);
      toast.error(t("customize.highlights.coverUploadFailed"));
    } finally {
      setBusy(false);
      if (coverInput.current) coverInput.current.value = "";
    }
  }

  useEffect(() => {
    draftMediaRef.current = mediaItems;
  }, [mediaItems]);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    void videoRef.current.play().catch(() => undefined);
  }, [cameraOpen]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      void Promise.all(
        draftMediaRef.current
          .filter((media): media is HighlightVideoMedia => media.type === "video")
          .map((media) => removeProductVideoAssetsIfUnused(media.videoPath, media.posterPath)),
      );
    },
    [],
  );

  async function uploadPhotos(files: FileList | File[] | undefined) {
    if (!files?.length) return;
    const selectedFiles = Array.from(files);
    const imageFiles = selectedFiles.filter((file) => file.type.startsWith("image/"));
    const validFiles = imageFiles.filter((file) => file.size <= 20 * 1024 * 1024);
    if (imageFiles.length !== selectedFiles.length) {
      toast.error(t("customize.highlights.invalidImage"));
    }
    if (validFiles.length !== imageFiles.length) {
      toast.error(t("customize.highlights.imageTooLarge"));
    }
    if (validFiles.length === 0) {
      if (galleryInput.current) galleryInput.current.value = "";
      if (cameraFallbackInput.current) cameraFallbackInput.current.value = "";
      return;
    }

    setBusy(true);
    try {
      const results = await Promise.allSettled(validFiles.map((file) => uploadImage(file, userId)));
      const uploadedUrls = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      if (uploadedUrls.length > 0) {
        setMediaItems((current) => [
          ...current,
          ...uploadedUrls.map((url) => ({ type: "image" as const, url })),
        ]);
      }
      if (uploadedUrls.length !== validFiles.length) {
        const error = results.find((result) => result.status === "rejected");
        if (error?.status === "rejected") {
          console.error("[storefront-highlights] image upload failed:", error.reason);
        }
        toast.error(t("customize.highlights.uploadFailed"));
      }
    } finally {
      setBusy(false);
      if (galleryInput.current) galleryInput.current.value = "";
      if (cameraFallbackInput.current) cameraFallbackInput.current.value = "";
    }
  }

  async function uploadVideo(file: File | undefined) {
    if (!file) return;
    const validation = validateProductVideoMetadata({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (validation === "file-too-large") {
      toast.error(t("customize.highlights.videoTooLarge"));
      return;
    }
    if (
      validation === "unsupported-format" ||
      !hasMp4FileTypeBox(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
    ) {
      toast.error(t("customize.highlights.videoUnsupported"));
      return;
    }
    if (file.size > MAX_PRODUCT_VIDEO_BYTES) {
      toast.error(t("customize.highlights.videoTooLarge"));
      return;
    }

    setBusy(true);
    let uploaded: Awaited<ReturnType<typeof uploadProductVideoAssets>> | null = null;
    try {
      const poster = await createVideoPoster(file);
      uploaded = await uploadProductVideoAssets(file, poster, userId);
      const videoUrl = productVideoUrl(uploaded.videoPath);
      const posterUrl = productVideoPosterUrl(uploaded.posterPath);
      if (!videoUrl || !posterUrl) throw new Error("Could not create public video URLs.");
      if (
        mediaItems.some(
          (media) => media.type === "video" && media.videoPath === uploaded!.videoPath,
        )
      ) {
        uploaded = null;
        toast.info(t("customize.highlights.videoAlreadyAdded"));
        return;
      }
      setMediaItems((current) => [
        ...current,
        {
          type: "video",
          url: videoUrl,
          posterUrl,
          videoPath: uploaded!.videoPath,
          posterPath: uploaded!.posterPath,
        },
      ]);
    } catch (error) {
      if (uploaded) {
        await removeProductVideoAssetsIfUnused(uploaded.videoPath, uploaded.posterPath);
      }
      console.error("[storefront-highlights] video upload failed:", error);
      toast.error(t("customize.highlights.videoUploadFailed"));
    } finally {
      setBusy(false);
      if (videoGalleryInput.current) videoGalleryInput.current.value = "";
      if (videoCaptureInput.current) videoCaptureInput.current.value = "";
    }
  }

  async function removeMedia(index: number) {
    const removed = mediaItems[index];
    if (removed?.type === "video") {
      await removeProductVideoAssetsIfUnused(removed.videoPath, removed.posterPath);
    }
    setMediaItems((current) => current.filter((_, mediaIndex) => mediaIndex !== index));
  }

  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFallbackInput.current?.click();
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      setCameraOpen(true);
    } catch {
      cameraFallbackInput.current?.click();
    }
  }

  async function capturePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!blob) {
      toast.error(t("customize.highlights.captureFailed"));
      return;
    }
    stopCamera();
    await uploadPhotos([new File([blob], `destaque-${Date.now()}.jpg`, { type: "image/jpeg" })]);
  }

  async function saveHighlight() {
    const cleanTitle = title.trim();
    const firstMedia = mediaItems[0];
    if (!cleanTitle || saving || (!editingHighlight && !firstMedia)) return;
    const nextCoverUrl = coverUrl ?? (firstMedia ? highlightMediaPoster(firstMedia) : null);
    if (!nextCoverUrl) return;
    const isEditing = Boolean(editingHighlight);
    setSaving(true);
    try {
      const result = editingHighlight
        ? await supabase
            .from("catalog_highlights")
            .update({ title: cleanTitle, image_url: nextCoverUrl })
            .eq("id", editingHighlight.id)
            .eq("catalog_id", catalogId)
            .select("id")
            .maybeSingle()
        : await supabase
            .from("catalog_highlights")
            .insert({
              catalog_id: catalogId,
              title: cleanTitle,
              image_url: nextCoverUrl,
              image_urls: mediaItems,
              product_id: productId || null,
              position: highlights.length,
            })
            .select("id")
            .maybeSingle();
      const { data, error } = result;
      if (error || !data) throw error ?? new Error("No highlight was updated.");
      await queryClient.invalidateQueries({ queryKey: ["catalog-highlights", catalogId] });
      setEditingHighlight(null);
      setTitle("");
      setMediaItems([]);
      setProductId("");
      setCoverUrl(null);
      toast.success(t(isEditing ? "customize.highlights.updated" : "customize.highlights.saved"));
    } catch (error) {
      console.error("[storefront-highlights] save failed:", error);
      await Promise.all(
        mediaItems
          .filter((media): media is HighlightVideoMedia => media.type === "video")
          .map((media) => removeProductVideoAssetsIfUnused(media.videoPath, media.posterPath)),
      );
      toast.error(t("customize.highlights.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function removeHighlight(highlight: CatalogHighlight) {
    if (!window.confirm(t("customize.highlights.removeConfirm", { title: highlight.title })))
      return;
    const { error } = await supabase
      .from("catalog_highlights")
      .delete()
      .eq("id", highlight.id)
      .eq("catalog_id", catalogId);
    if (error) {
      toast.error(t("customize.highlights.removeFailed"));
      return;
    }
    await Promise.all(
      getHighlightMedia(highlight)
        .filter((media): media is HighlightVideoMedia => media.type === "video")
        .map((media) => removeProductVideoAssetsIfUnused(media.videoPath, media.posterPath)),
    );
    if (editingHighlight?.id === highlight.id) cancelHighlightEdit();
    await queryClient.invalidateQueries({ queryKey: ["catalog-highlights", catalogId] });
  }

  async function moveHighlight(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= highlights.length) return;
    const a = highlights[index];
    const b = highlights[target];
    if (!a || !b) return;
    const [resA, resB] = await Promise.all([
      supabase
        .from("catalog_highlights")
        .update({ position: target })
        .eq("id", a.id)
        .eq("catalog_id", catalogId),
      supabase
        .from("catalog_highlights")
        .update({ position: index })
        .eq("id", b.id)
        .eq("catalog_id", catalogId),
    ]);
    if (resA.error || resB.error) {
      toast.error(t("customize.highlights.reorderFailed"));
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["catalog-highlights", catalogId] });
  }

  return (
    <section className="mt-7 rounded-2xl border border-pink-100 bg-gradient-to-br from-pink-50/60 via-white to-rose-50/40 p-4 dark:border-pink-900/50 dark:from-pink-950/15 dark:via-card dark:to-rose-950/15">
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-pink-500" />
        <div>
          <h2 className="text-sm font-semibold text-pink-800 dark:text-pink-200">
            {t("customize.highlights.title")}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("customize.highlights.hint")}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {editingHighlight && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Pencil className="size-4 text-primary" />
              {t("customize.highlights.editTitle")}
            </p>
            <button
              type="button"
              onClick={cancelHighlightEdit}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-accent"
            >
              {t("customize.highlights.cancelEdit")}
            </button>
          </div>
        )}
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={30}
          placeholder={t("customize.highlights.titlePlaceholder")}
          aria-label={t("customize.highlights.titlePlaceholder")}
          className="input-base"
        />
        {!editingHighlight && (
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">
              {t("customize.highlights.linkProduct")}
            </span>
            <select
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              className="input-base"
            >
              <option value="">{t("customize.highlights.noProduct")}</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {editingHighlight ? (
          <section className="space-y-3 rounded-xl border border-pink-200 bg-white/70 p-3 dark:border-pink-900 dark:bg-card/70">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {t("customize.highlights.coverTitle")}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t("customize.highlights.coverHint")}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => coverInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-pink-200 bg-white px-3 py-2 text-xs font-medium text-pink-700 disabled:opacity-50 dark:border-pink-900 dark:bg-card dark:text-pink-200"
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ImagePlus className="size-4" />
              )}
              {t("customize.highlights.coverUpload")}
            </button>
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void uploadCoverPhoto(file);
              }}
            />
            {coverUrl && (
              <div className="flex items-center gap-3">
                <img
                  src={optimizedImageUrl(coverUrl, IMAGE_WIDTHS.thumb) ?? coverUrl}
                  alt={t("customize.highlights.coverTitle")}
                  onError={imageFallback(coverUrl)}
                  className="size-16 rounded-full border-2 border-background object-cover shadow-sm"
                />
                <span className="text-xs text-muted-foreground">
                  {t("customize.highlights.coverTitle")}
                </span>
              </div>
            )}
            {coverChoices.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground">
                  {t("customize.highlights.coverFromExisting")}
                </p>
                <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
                  {coverChoices.map((choice) => (
                    <button
                      type="button"
                      key={choice.key}
                      onClick={() => setCoverUrl(choice.url)}
                      aria-label={t("customize.highlights.selectCover", { title: choice.label })}
                      aria-pressed={coverUrl === choice.url}
                      className="flex w-[68px] shrink-0 flex-col items-center gap-1"
                    >
                      <span
                        className={`grid size-14 place-items-center overflow-hidden rounded-full border-2 ${
                          coverUrl === choice.url
                            ? "border-primary ring-2 ring-primary/20"
                            : "border-border"
                        }`}
                      >
                        <img
                          src={optimizedImageUrl(choice.url, IMAGE_WIDTHS.thumb) ?? choice.url}
                          alt=""
                          aria-hidden="true"
                          onError={imageFallback(choice.url)}
                          className="block size-full min-h-0 min-w-0 aspect-square object-cover"
                        />
                      </span>
                      <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                        {choice.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void openCamera()}
              className="inline-flex items-center gap-2 rounded-xl border border-pink-200 bg-white px-3 py-2 text-xs font-medium text-pink-700 disabled:opacity-50 dark:border-pink-900 dark:bg-card dark:text-pink-200"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              {t("customize.highlights.takePhoto")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => galleryInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-pink-200 bg-white px-3 py-2 text-xs font-medium text-pink-700 disabled:opacity-50 dark:border-pink-900 dark:bg-card dark:text-pink-200"
            >
              <ImagePlus className="size-4" />
              {t("customize.highlights.choosePhoto")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => videoGalleryInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-pink-200 bg-white px-3 py-2 text-xs font-medium text-pink-700 disabled:opacity-50 dark:border-pink-900 dark:bg-card dark:text-pink-200"
            >
              <Video className="size-4" />
              {t("customize.highlights.chooseVideo")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => videoCaptureInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-pink-200 bg-white px-3 py-2 text-xs font-medium text-pink-700 disabled:opacity-50 dark:border-pink-900 dark:bg-card dark:text-pink-200"
            >
              <Camera className="size-4" />
              {t("customize.highlights.recordVideo")}
            </button>
            <input
              ref={galleryInput}
              type="file"
              accept="image/*"
              className="hidden"
              multiple
              onChange={(event) => void uploadPhotos(event.target.files ?? undefined)}
            />
            <input
              ref={cameraFallbackInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(event) => void uploadPhotos(event.target.files ?? undefined)}
            />
            <input
              ref={videoGalleryInput}
              type="file"
              accept=".mp4,video/mp4"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.currentTarget.value = "";
                void uploadVideo(file);
              }}
            />
            <input
              ref={videoCaptureInput}
              type="file"
              accept=".mp4,video/mp4"
              capture="environment"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.currentTarget.value = "";
                void uploadVideo(file);
              }}
            />
          </div>
        )}

        {!editingHighlight && mediaItems.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {t("customize.highlights.mediaSelected", { count: mediaItems.length })}
          </p>
        )}

        {!editingHighlight && mediaItems.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {mediaItems.map((media, index) => {
              const previewUrl = highlightMediaPoster(media);
              return (
                <div
                  key={`${media.type}-${previewUrl}-${index}`}
                  className="relative aspect-square overflow-hidden rounded-xl border border-pink-100 dark:border-pink-900/60"
                >
                  <img
                    src={optimizedImageUrl(previewUrl, IMAGE_WIDTHS.thumb) ?? previewUrl}
                    alt={`${title || t("customize.highlights.mediaPreview")} ${index + 1}`}
                    onError={imageFallback(previewUrl)}
                    className="size-full object-cover"
                  />
                  {media.type === "video" && (
                    <span className="absolute bottom-1 left-1 grid size-6 place-items-center rounded-full bg-black/65 text-white">
                      <Play className="size-3 fill-current" />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void removeMedia(index)}
                    aria-label={t("customize.highlights.removeMedia", { index: index + 1 })}
                    className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => void saveHighlight()}
          disabled={
            saving || busy || !title.trim() || (!editingHighlight && mediaItems.length === 0)
          }
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-pink-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" />
          ) : editingHighlight ? (
            <Pencil className="size-4" />
          ) : (
            <Plus className="size-4" />
          )}
          {t(editingHighlight ? "customize.highlights.update" : "customize.highlights.add")}
        </button>
      </div>

      <div className="mt-5">
        <p className="mb-3 text-xs font-semibold text-foreground">
          {t("customize.highlights.savedTitle", { count: highlights.length })}
        </p>
        {highlightsQuery.isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-pink-500" />
        ) : highlights.length === 0 ? (
          <p className="rounded-xl border border-dashed border-pink-200 px-3 py-4 text-center text-xs text-muted-foreground dark:border-pink-900">
            {t("customize.highlights.empty")}
          </p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {highlights.map((highlight, index) => {
              const savedMedia = getHighlightMedia(highlight);
              const firstMedia = savedMedia[0];
              const coverImage =
                highlight.image_url || (firstMedia ? highlightMediaPoster(firstMedia) : "");
              return (
                <div key={highlight.id} className="w-[76px] text-center">
                  <div className="relative mx-auto size-16 rounded-full bg-gradient-to-br from-pink-400 via-rose-400 to-purple-400 p-[2px]">
                    <span className="absolute inset-[2px] block overflow-hidden rounded-full">
                      <img
                        src={optimizedImageUrl(coverImage, IMAGE_WIDTHS.thumb) ?? coverImage}
                        alt={highlight.title}
                        onError={imageFallback(coverImage)}
                        className="block size-full min-h-0 min-w-0 aspect-square rounded-full border-2 border-background object-cover"
                      />
                    </span>
                    {savedMedia.some((media) => media.type === "video") && (
                      <span className="absolute bottom-1 left-1 grid size-5 place-items-center rounded-full bg-black/65 text-white">
                        <Play className="size-2.5 fill-current" />
                      </span>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={t("customize.highlights.moreOptions", {
                            title: highlight.title,
                          })}
                          className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full border border-background bg-foreground text-background"
                        >
                          <MoreVertical className="size-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" sideOffset={6}>
                        <DropdownMenuItem onSelect={() => editHighlight(highlight)}>
                          <Pencil />
                          {t("customize.highlights.edit")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void removeHighlight(highlight)}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 />
                          {t("customize.highlights.removeAction")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <p className="mt-1 w-full whitespace-normal break-words text-[10px] font-medium leading-tight text-foreground">
                    {highlight.title}
                  </p>
                  <div className="mt-1 flex justify-center gap-1">
                    <button
                      type="button"
                      aria-label={t("customize.highlights.moveUp", { title: highlight.title })}
                      disabled={index === 0}
                      onClick={() => void moveHighlight(index, -1)}
                      className="grid size-6 place-items-center rounded-full border border-border bg-background text-foreground disabled:opacity-35"
                    >
                      <ArrowUp className="size-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("customize.highlights.moveDown", { title: highlight.title })}
                      disabled={index === highlights.length - 1}
                      onClick={() => void moveHighlight(index, 1)}
                      className="grid size-6 place-items-center rounded-full border border-border bg-background text-foreground disabled:opacity-35"
                    >
                      <ArrowDown className="size-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {cameraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("customize.highlights.cameraTitle")}
          className="fixed inset-0 z-[90] grid place-items-center bg-black p-4"
        >
          <div className="relative flex max-h-full w-full max-w-lg flex-col items-center gap-4">
            <button
              type="button"
              onClick={stopCamera}
              aria-label={t("common.close")}
              className="absolute right-0 top-0 z-10 grid size-10 place-items-center rounded-full bg-black/60 text-white"
            >
              <X className="size-5" />
            </button>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="max-h-[75dvh] w-full rounded-2xl bg-black object-contain"
            />
            <p className="text-center text-sm text-white">{t("customize.highlights.cameraHint")}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void capturePhoto()}
              className="grid size-16 place-items-center rounded-full border-4 border-white bg-pink-500 text-white disabled:opacity-50"
            >
              <Camera className="size-7" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function StorefrontHighlightsStrip({
  highlights,
  primary,
  onOpen,
}: {
  highlights: CatalogHighlight[];
  primary: string;
  onOpen: (index: number) => void;
}) {
  const { t } = useI18n();
  if (highlights.length === 0) return null;

  return (
    <section className="mt-5 px-5" aria-label={t("catalog.highlights.title")}>
      <h2 className="mb-3 text-sm font-semibold text-foreground">
        {t("catalog.highlights.title")}
      </h2>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {highlights.map((highlight, index) => {
          const media = getHighlightMedia(highlight);
          const firstMedia = media[0];
          const coverImage =
            highlight.image_url || (firstMedia ? highlightMediaPoster(firstMedia) : "");
          return (
            <button
              type="button"
              key={highlight.id}
              onClick={() => onOpen(index)}
              className="flex shrink-0 flex-col items-center gap-1 text-center"
              style={{ width: "calc((100% - 2rem) / 5)" }}
            >
              <span
                className="relative grid size-[min(3.5rem,100%)] place-items-center overflow-hidden rounded-full p-[2px]"
                style={{
                  background: `linear-gradient(135deg, ${primary}, #f472b6, #fb7185)`,
                }}
              >
                <img
                  src={optimizedImageUrl(coverImage, IMAGE_WIDTHS.thumb) ?? coverImage}
                  alt=""
                  aria-hidden="true"
                  onError={imageFallback(coverImage)}
                  className="block size-full min-h-0 min-w-0 aspect-square rounded-full border-2 border-background object-cover"
                />
                {media.some((item) => item.type === "video") && (
                  <span className="absolute bottom-1 right-1 grid size-5 place-items-center rounded-full bg-black/65 text-white">
                    <Play className="size-2.5 fill-current" />
                  </span>
                )}
              </span>
              <span className="w-full whitespace-normal break-words text-[10px] font-medium leading-tight text-foreground">
                {highlight.title}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function StorefrontHighlights({
  highlights,
  products,
  primary,
  onOpenProduct,
}: {
  highlights: CatalogHighlight[];
  products: Product[];
  primary: string;
  onOpenProduct: (product: Product) => void;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeHighlight = activeIndex === null ? null : (highlights[activeIndex] ?? null);
  const activeProduct = activeHighlight?.product_id
    ? (products.find((product) => product.id === activeHighlight.product_id) ?? null)
    : null;
  const close = useCallback(() => setActiveIndex(null), []);
  const advanceHighlight = useCallback(() => {
    setActiveIndex((current) =>
      current === null || current >= highlights.length - 1 ? null : current + 1,
    );
  }, [highlights.length]);
  const openProduct = useCallback(() => {
    if (!activeProduct) return;
    close();
    onOpenProduct(activeProduct);
  }, [activeProduct, close, onOpenProduct]);

  return (
    <>
      <StorefrontHighlightsStrip
        highlights={highlights}
        primary={primary}
        onOpen={setActiveIndex}
      />
      {activeHighlight && (
        <StorefrontHighlightViewer
          highlight={activeHighlight}
          product={activeProduct}
          onClose={close}
          onComplete={advanceHighlight}
          onOpenProduct={openProduct}
        />
      )}
    </>
  );
}

export function StorefrontHighlightViewer({
  highlight,
  product,
  onClose,
  onComplete,
  onOpenProduct,
}: {
  highlight: CatalogHighlight;
  product: Product | null;
  onClose: () => void;
  onComplete: () => void;
  onOpenProduct: () => void;
}) {
  const { t } = useI18n();
  const mediaItems = getHighlightMedia(highlight);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setMediaIndex(0);
    setProgress(0);
  }, [highlight.id]);

  const activeMedia = mediaItems[mediaIndex] ?? {
    type: "image" as const,
    url: highlight.image_url,
  };
  const advanceMedia = useCallback(() => {
    setProgress(0);
    if (mediaIndex < mediaItems.length - 1) {
      setMediaIndex((index) => Math.min(mediaItems.length - 1, index + 1));
    } else {
      onComplete();
    }
  }, [mediaIndex, mediaItems.length, onComplete]);

  useEffect(() => {
    if (activeMedia.type === "video") return;
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      const nextProgress = Math.min(100, ((Date.now() - startedAt) / 5000) * 100);
      if (nextProgress >= 100) {
        advanceMedia();
      } else {
        setProgress(nextProgress);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [activeMedia.type, advanceMedia]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") {
        setProgress(0);
        setMediaIndex((index) => Math.max(0, index - 1));
      }
      if (event.key === "ArrowRight") {
        advanceMedia();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mediaItems.length, advanceMedia, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={highlight.title}
      className="fixed inset-0 z-[80] grid place-items-center bg-black/90 p-3"
      onClick={onClose}
    >
      <div
        className="relative flex h-[min(90dvh,760px)] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-black"
        onClick={(event) => event.stopPropagation()}
      >
        {activeMedia.type === "video" ? (
          <video
            key={activeMedia.videoPath}
            src={activeMedia.url}
            poster={activeMedia.posterUrl}
            aria-label={t("catalog.highlights.videoLabel", { title: highlight.title })}
            autoPlay
            muted
            controls
            playsInline
            preload="metadata"
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (Number.isFinite(video.duration) && video.duration > 0) {
                setProgress(Math.min(100, (video.currentTime / video.duration) * 100));
              }
            }}
            onEnded={advanceMedia}
            className="absolute inset-0 size-full bg-black object-contain"
          />
        ) : (
          <img
            src={optimizedImageUrl(activeMedia.url, IMAGE_WIDTHS.card) ?? activeMedia.url}
            alt={`${highlight.title} ${mediaIndex + 1}`}
            onError={imageFallback(activeMedia.url)}
            className="absolute inset-0 size-full object-contain"
          />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1" aria-hidden="true">
          {mediaItems.map((media, index) => (
            <span
              key={`${media.type}-${media.type === "video" ? media.videoPath : media.url}-${index}`}
              className="h-1 flex-1 rounded-full bg-white/45"
            >
              <span
                className="block h-full rounded-full bg-white"
                style={{
                  width: index < mediaIndex ? "100%" : index === mediaIndex ? `${progress}%` : "0%",
                }}
              />
            </span>
          ))}
        </div>
        <div className="relative z-10 flex items-center justify-between gap-3 px-4 pb-4 pt-7 text-white">
          <p className="min-w-0 flex-1 whitespace-normal break-words text-sm font-semibold leading-snug drop-shadow">
            {highlight.title}
          </p>
          {mediaItems.length > 1 && (
            <span className="shrink-0 text-xs text-white/80">
              {t("catalog.highlights.mediaCounter", {
                current: mediaIndex + 1,
                total: mediaItems.length,
              })}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-black/45"
          >
            <X className="size-5" />
          </button>
        </div>
        {mediaItems.length > 1 && (
          <>
            <button
              type="button"
              disabled={mediaIndex === 0}
              onClick={() => {
                setProgress(0);
                setMediaIndex((index) => Math.max(0, index - 1));
              }}
              aria-label={t("catalog.highlights.previousMedia")}
              className="absolute left-2 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white disabled:opacity-30"
            >
              <ChevronLeft className="size-6" />
            </button>
            <button
              type="button"
              disabled={mediaIndex === mediaItems.length - 1}
              onClick={advanceMedia}
              aria-label={t("catalog.highlights.nextMedia")}
              className="absolute right-2 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white disabled:opacity-30"
            >
              <ChevronRight className="size-6" />
            </button>
          </>
        )}
        {product && (
          <div className="relative z-10 mt-auto bg-gradient-to-t from-black/70 to-transparent p-4 pt-14">
            <button
              type="button"
              onClick={onOpenProduct}
              className="w-full rounded-xl bg-white px-4 py-3 text-sm font-semibold text-foreground"
            >
              {t("catalog.highlights.viewProduct", { product: product.name })}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

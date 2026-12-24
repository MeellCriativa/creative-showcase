import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n";
import { uploadImage, type CatalogHighlight, type Product } from "@/lib/catalog";
import { IMAGE_WIDTHS, imageFallback, optimizedImageUrl } from "@/lib/imageUrls";

type ProductOption = Pick<Product, "id" | "name">;

function getHighlightImageUrls(highlight: CatalogHighlight): string[] {
  const urls = highlight.image_urls?.filter((url) => typeof url === "string" && url.length > 0);
  return urls?.length ? urls : [highlight.image_url];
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
  const cameraFallbackInput = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [title, setTitle] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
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
        setImageUrls((current) => [...current, ...uploadedUrls]);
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
    const firstImageUrl = imageUrls[0];
    if (!cleanTitle || !firstImageUrl || saving) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("catalog_highlights").insert({
        catalog_id: catalogId,
        title: cleanTitle,
        image_url: firstImageUrl,
        image_urls: imageUrls,
        product_id: productId || null,
        position: highlights.length,
      });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["catalog-highlights", catalogId] });
      setTitle("");
      setImageUrls([]);
      setProductId("");
      toast.success(t("customize.highlights.saved"));
    } catch (error) {
      console.error("[storefront-highlights] save failed:", error);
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
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={30}
          placeholder={t("customize.highlights.titlePlaceholder")}
          aria-label={t("customize.highlights.titlePlaceholder")}
          className="input-base"
        />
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
        </div>

        {imageUrls.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {t("customize.highlights.photosSelected", { count: imageUrls.length })}
          </p>
        )}

        {imageUrls.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {imageUrls.map((url, index) => (
              <div
                key={`${url}-${index}`}
                className="relative aspect-square overflow-hidden rounded-xl border border-pink-100 dark:border-pink-900/60"
              >
                <img
                  src={optimizedImageUrl(url, IMAGE_WIDTHS.thumb) ?? url}
                  alt={`${title || t("customize.highlights.photoPreview")} ${index + 1}`}
                  onError={imageFallback(url)}
                  className="size-full object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setImageUrls((current) =>
                      current.filter((_, photoIndex) => photoIndex !== index),
                    )
                  }
                  aria-label={t("customize.highlights.removePhoto", { index: index + 1 })}
                  className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => void saveHighlight()}
          disabled={saving || busy || !title.trim() || imageUrls.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-pink-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {t("customize.highlights.add")}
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
            {highlights.map((highlight) => {
              const coverImage = getHighlightImageUrls(highlight)[0];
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
                    <button
                      type="button"
                      onClick={() => void removeHighlight(highlight)}
                      aria-label={t("customize.highlights.remove", { title: highlight.title })}
                      className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full border border-background bg-foreground text-background"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                  <p className="mt-1 truncate text-[10px] font-medium text-foreground">
                    {highlight.title}
                  </p>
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
      <div className="no-scrollbar flex gap-4 overflow-x-auto pb-1">
        {highlights.map((highlight, index) => {
          const coverImage = getHighlightImageUrls(highlight)[0];
          return (
            <button
              type="button"
              key={highlight.id}
              onClick={() => onOpen(index)}
              className="flex w-[68px] shrink-0 flex-col items-center gap-1 text-center"
            >
              <span
                className="grid size-[66px] place-items-center overflow-hidden rounded-full p-[2px]"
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
              </span>
              <span className="w-full truncate text-[10px] font-medium text-foreground">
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
  const imageUrls = getHighlightImageUrls(highlight);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setPhotoIndex(0);
    setProgress(0);
  }, [highlight.id]);

  useEffect(() => {
    let startedAt = Date.now();
    const id = window.setInterval(() => {
      const nextProgress = Math.min(100, ((Date.now() - startedAt) / 5000) * 100);
      if (nextProgress >= 100) {
        startedAt = Date.now();
        setProgress(0);
        if (photoIndex < imageUrls.length - 1) {
          setPhotoIndex((index) => Math.min(imageUrls.length - 1, index + 1));
        } else {
          onComplete();
        }
      } else {
        setProgress(nextProgress);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [imageUrls.length, onComplete, photoIndex]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") {
        setProgress(0);
        setPhotoIndex((index) => Math.max(0, index - 1));
      }
      if (event.key === "ArrowRight") {
        setProgress(0);
        setPhotoIndex((index) => Math.min(imageUrls.length - 1, index + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imageUrls.length, onClose]);

  const imageUrl = imageUrls[photoIndex] ?? highlight.image_url;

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
        <img
          src={optimizedImageUrl(imageUrl, IMAGE_WIDTHS.card) ?? imageUrl}
          alt={`${highlight.title} ${photoIndex + 1}`}
          onError={imageFallback(imageUrl)}
          className="absolute inset-0 size-full object-contain"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1" aria-hidden="true">
          {imageUrls.map((url, index) => (
            <span key={`${url}-${index}`} className="h-1 flex-1 rounded-full bg-white/45">
              <span
                className="block h-full rounded-full bg-white"
                style={{
                  width: index < photoIndex ? "100%" : index === photoIndex ? `${progress}%` : "0%",
                }}
              />
            </span>
          ))}
        </div>
        <div className="relative z-10 flex items-center justify-between gap-3 px-4 pb-4 pt-7 text-white">
          <p className="truncate text-sm font-semibold drop-shadow">{highlight.title}</p>
          {imageUrls.length > 1 && (
            <span className="shrink-0 text-xs text-white/80">
              {t("catalog.highlights.photoCounter", {
                current: photoIndex + 1,
                total: imageUrls.length,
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
        {imageUrls.length > 1 && (
          <>
            <button
              type="button"
              disabled={photoIndex === 0}
              onClick={() => {
                setProgress(0);
                setPhotoIndex((index) => Math.max(0, index - 1));
              }}
              aria-label={t("catalog.highlights.previousPhoto")}
              className="absolute left-2 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white disabled:opacity-30"
            >
              <ChevronLeft className="size-6" />
            </button>
            <button
              type="button"
              disabled={photoIndex === imageUrls.length - 1}
              onClick={() => {
                setProgress(0);
                setPhotoIndex((index) => Math.min(imageUrls.length - 1, index + 1));
              }}
              aria-label={t("catalog.highlights.nextPhoto")}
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

import { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";

import { useI18n } from "@/i18n";
import type { Banner } from "@/lib/catalog";
import { verticalObjectPosition } from "@/lib/imagePosition";
import { IMAGE_WIDTHS, imageFallback, optimizedImageUrl } from "@/lib/imageUrls";

export function StorefrontBannerCarousel({
  banners,
  autoplay,
  interval,
  indicators,
}: {
  banners: Banner[];
  autoplay: boolean;
  interval: number;
  indicators: boolean;
}) {
  const { t } = useI18n();
  const listRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  function scrollTo(index: number) {
    const list = listRef.current;
    const slide = list?.children[index] as HTMLElement | undefined;
    if (!list || !slide) return;
    list.scrollTo({ left: slide.offsetLeft, behavior: "smooth" });
    setActiveIndex(index);
  }

  useEffect(() => {
    if (!autoplay || paused || banners.length < 2) return;
    const id = window.setInterval(
      () => scrollTo((activeIndex + 1) % banners.length),
      Math.max(2, interval) * 1000,
    );
    return () => window.clearInterval(id);
  }, [activeIndex, autoplay, banners.length, interval, paused]);

  function onScroll() {
    const list = listRef.current;
    if (!list) return;
    let closestIndex = 0;
    let closestDistance = Infinity;
    Array.from(list.children).forEach((child, index) => {
      const distance = Math.abs(list.scrollLeft - (child as HTMLElement).offsetLeft);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });
    setActiveIndex(closestIndex);
  }

  function onTouchStart(event: React.TouchEvent) {
    touchStart.current = {
      x: event.touches[0]?.clientX ?? 0,
      y: event.touches[0]?.clientY ?? 0,
    };
    setPaused(true);
  }

  function onTouchEnd(event: React.TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const dx = (event.changedTouches[0]?.clientX ?? start.x) - start.x;
    const dy = (event.changedTouches[0]?.clientY ?? start.y) - start.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 30 && banners.length > 1) {
      const next = dx < 0
        ? (activeIndex + 1) % banners.length
        : (activeIndex - 1 + banners.length) % banners.length;
      scrollTo(next);
    }
    window.setTimeout(() => setPaused(false), 200);
  }

  if (banners.length === 0) return null;

  return (
    <section aria-label={t("catalog.banner.title")} className="mt-5 px-5">
      <h2 className="sr-only">{t("catalog.banner.title")}</h2>
      <div className="relative overflow-hidden rounded-2xl">
        <div
          ref={listRef}
          onScroll={onScroll}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
        >
          {banners.map((banner, index) => (
            <div key={banner.id} className="w-full shrink-0 snap-center">
              {banner.href ? (
                <a href={banner.href} target="_blank" rel="noopener noreferrer">
                  <img
                    src={optimizedImageUrl(banner.image_url, IMAGE_WIDTHS.card) ?? banner.image_url}
                    alt={t("catalog.banner.imageAlt", { index: index + 1 })}
                    loading={index === 0 ? "eager" : "lazy"}
                    decoding="async"
                    onError={imageFallback(banner.image_url)}
                    className="h-44 w-full rounded-2xl object-cover sm:h-56"
                    style={{ objectPosition: verticalObjectPosition(banner.object_position) }}
                  />
                </a>
              ) : (
                <img
                  src={optimizedImageUrl(banner.image_url, IMAGE_WIDTHS.card) ?? banner.image_url}
                  alt={t("catalog.banner.imageAlt", { index: index + 1 })}
                  loading={index === 0 ? "eager" : "lazy"}
                  decoding="async"
                  onError={imageFallback(banner.image_url)}
                  className="h-44 w-full rounded-2xl object-cover sm:h-56"
                  style={{ objectPosition: verticalObjectPosition(banner.object_position) }}
                />
              )}
            </div>
          ))}
        </div>
        {banners.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => scrollTo((activeIndex - 1 + banners.length) % banners.length)}
              aria-label={t("catalog.banner.previous")}
              className="absolute left-3 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur sm:grid"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollTo((activeIndex + 1) % banners.length)}
              aria-label={t("catalog.banner.next")}
              className="absolute right-3 top-1/2 hidden size-9 -translate-y-1/2 rotate-180 place-items-center rounded-full bg-black/40 text-white backdrop-blur sm:grid"
            >
              <ChevronLeft className="size-5" />
            </button>
          </>
        )}
      </div>
      {indicators && banners.length > 1 && (
        <div className="mt-2 flex justify-center gap-1.5" aria-label={t("catalog.banner.position")}>
          {banners.map((banner, index) => (
            <button
              type="button"
              key={banner.id}
              onClick={() => scrollTo(index)}
              aria-label={t("catalog.banner.goTo", { index: index + 1 })}
              aria-current={index === activeIndex}
              className={`h-1.5 rounded-full transition-all ${
                index === activeIndex ? "w-5 bg-[var(--shop-primary)]" : "w-1.5 bg-border"
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

/**
 * Full-screen photo viewer for the hotel's and each room's photos: the page stays visible
 * behind a dark, blurred glass; the photo fills the screen with arrows; thumbnails run along
 * the bottom. Arrow keys and swipes move between photos, Escape closes.
 */
import { useEffect, useRef, useState } from "react";
import type { Photo as PhotoData } from "@/types/engine";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { Icon } from "../ui/Icon";
import { Photo } from "./Photo";

export function GalleryOverlay({
  open,
  onClose,
  photos,
  title,
  start = 0,
}: {
  open: boolean;
  onClose: () => void;
  photos: PhotoData[];
  title: string;
  start?: number;
}) {
  const t = useT();
  const [index, setIndex] = useState(Math.min(start, Math.max(0, photos.length - 1)));
  const count = photos.length;
  const current = photos[index];
  const strip = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setIndex((i) => (i + 1) % count);
      if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + count) % count);
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, count]);

  // keep the chosen thumbnail in view
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [index]);

  if (!open) return null;
  const go = (step: number) => setIndex((i) => (i + step + count) % count);
  const arrow = "absolute top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur-md transition hover:bg-white/30";

  return (
    <div role="dialog" aria-modal="true" aria-label={title || t("Gallery")} className="ez-fade-in fixed inset-0 z-[70] flex flex-col bg-[#00142d]/80 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-4 px-5 py-4 text-white sm:px-8">
        <div className="min-w-0">
          <p className="truncate text-lg font-medium">{title}</p>
          {current?.caption ? <p className="truncate text-[13px] text-white/70">{current.caption}</p> : null}
        </div>
        <div className="flex items-center gap-4">
          {count ? (
            <span className="text-sm text-white/80 tabular-nums" aria-live="polite">
              {index + 1} / {count}
            </span>
          ) : null}
          <button type="button" onClick={onClose} aria-label={t("Close")} className="grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30">
            <Icon name="x" size={20} />
          </button>
        </div>
      </div>

      {count === 0 ? (
        <p className="grid flex-1 place-items-center text-white/80">{t("The hotel hasn't added photos yet.")}</p>
      ) : (
        <>
          <div
            className="relative min-h-0 flex-1 px-4 sm:px-20"
            onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
            onTouchEnd={(e) => {
              const from = touchX.current;
              const to = e.changedTouches[0]?.clientX;
              if (from !== null && to !== undefined && Math.abs(to - from) > 40) go(to < from ? 1 : -1);
              touchX.current = null;
            }}
          >
            <div key={index} className="ez-photo-in relative h-full w-full">
              <Photo photo={current} alt={current?.caption ?? title} className="h-full w-full bg-transparent!" fit="contain" sizes="100vw" priority rounded="rounded-xl" />
            </div>
            {count > 1 ? (
              <>
                <button type="button" onClick={() => go(-1)} aria-label={t("Previous photo")} className={cn(arrow, "left-2 sm:left-6")}>
                  <Icon name="chevron-left" size={22} />
                </button>
                <button type="button" onClick={() => go(1)} aria-label={t("Next photo")} className={cn(arrow, "right-2 sm:right-6")}>
                  <Icon name="chevron-right" size={22} />
                </button>
              </>
            ) : null}
          </div>
          {count > 1 ? (
            <div ref={strip} className="flex gap-2.5 overflow-x-auto px-5 py-4 sm:justify-center sm:px-8" role="tablist" aria-label={t("Photos")}>
              {photos.map((p, i) => (
                <button
                  key={`${p.url}-${i}`}
                  data-i={i}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={t("Photo {n}", { n: i + 1 })}
                  onClick={() => setIndex(i)}
                  className={cn("shrink-0 overflow-hidden rounded-lg ring-2 transition", i === index ? "opacity-100 ring-white" : "opacity-55 ring-transparent hover:opacity-90")}
                >
                  <Photo photo={p} alt="" className="h-16 w-24 sm:h-20 sm:w-32" sizes="128px" rounded="rounded-lg" />
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

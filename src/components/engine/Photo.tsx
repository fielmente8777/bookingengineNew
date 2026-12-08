"use client";

/**
 * A hotel photo that fills its box. If the link is broken (it happens with old uploads),
 * a calm placeholder is shown instead of a broken-image icon.
 */
import Image from "next/image";
import { isOptimizable } from "@/lib/image-hosts";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Photo as PhotoData } from "@/types/engine";
import { Icon } from "../ui/Icon";

export function Photo({
  photo,
  alt,
  className,
  sizes = "100vw",
  priority,
  rounded = "rounded-xl",
  fit = "cover",
  zoom = false,
}: {
  photo?: PhotoData;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  rounded?: string;
  /** "contain" shows the whole photo (the full-screen viewer) */
  fit?: "cover" | "contain";
  /** gentle zoom on hover, for clickable photos */
  zoom?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-chip", rounded, className)}>
      {photo && !failed ? (
        <Image src={photo.url} alt={alt} fill sizes={sizes} priority={priority} unoptimized={!isOptimizable(photo.url)} className={cn(fit === "contain" ? "object-contain" : "object-cover", zoom && "transition-transform duration-700 ease-out group-hover:scale-[1.06]")} onError={() => setFailed(true)} />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-hint" role="img" aria-label={`${alt} (photo not available)`}>
          <Icon name="images" size={28} />
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect } from "react";
import type { Property } from "@/types/engine";

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Applies the hotel's own brand colour (its name in the header) and the page title.
 * Only a plain #rrggbb value is accepted, so hotel data can never inject CSS.
 */
export function PropertyThemeStyle({ property }: { property: Property }) {
  useEffect(() => {
    const root = document.documentElement;
    if (property.brandColor && HEX.test(property.brandColor)) root.style.setProperty("--brand", property.brandColor);
    else root.style.removeProperty("--brand");
    document.title = `Book direct · ${property.name}`;
  }, [property.brandColor, property.name]);

  // the tab shows the hotel's own logo, fitted on a square tile so a wide logo stays readable;
  // Eazotel's icon comes back when the hotel has none
  useEffect(() => {
    const logo = property.logoUrl;
    if (!logo || !/^https:\/\//.test(logo)) return;
    const links = [...document.querySelectorAll<HTMLLinkElement>("link[rel~='icon']")];
    const saved = links.map((l) => l.href);
    let live = true;
    const show = (href: string) => live && links.forEach((l) => (l.href = href));
    squareIcon(logo).then((tile) => show(tile ?? logo));
    return () => {
      live = false;
      links.forEach((l, i) => (l.href = saved[i]!));
    };
  }, [property.logoUrl]);
  return null;
}

/**
 * Draws the logo centred on a white 64×64 tile and returns it as a data URL. The logo is read
 * through the site's own image server (same origin, so the canvas may read it); when that or the
 * drawing fails, null, and the plain logo is used.
 */
function squareIcon(logo: string): Promise<string | null> {
  const sources = [`/_next/image?url=${encodeURIComponent(logo)}&w=64&q=75`, logo];
  const tryOne = (src: string) =>
    new Promise<string | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const size = 64;
          const pad = 4;
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext("2d");
          if (!ctx || !img.naturalWidth) return resolve(null);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.roundRect(0, 0, size, size, 12);
          ctx.fill();
          const scale = Math.min((size - pad * 2) / img.naturalWidth, (size - pad * 2) / img.naturalHeight);
          const w = img.naturalWidth * scale;
          const h = img.naturalHeight * scale;
          ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
          resolve(canvas.toDataURL("image/png"));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  return sources.reduce<Promise<string | null>>((done, src) => done.then((r) => r ?? tryOne(src)), Promise.resolve(null));
}

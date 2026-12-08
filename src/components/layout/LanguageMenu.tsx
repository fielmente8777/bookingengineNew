"use client";

/** Globe button in the header: the guest picks the engine's language. */
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { LANGUAGES } from "@/i18n/languages";
import { cn } from "@/lib/cn";
import { Icon } from "../ui/Icon";

export function LanguageMenu({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        data-language-menu
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("Language: {name}. Change", { name: current.label })}
        className={cn(
          "inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-[13px]",
          tone === "dark" ? "text-white/80 hover:text-white" : "text-muted hover:text-title",
        )}
      >
        <Icon name="globe" size={16} />
        {current.short}
        <Icon name="chevron-down" size={14} />
      </button>
      {open ? (
        <ul role="listbox" aria-label={t("Language")} className="absolute right-0 z-50 mt-1 w-44 overflow-hidden rounded-lg border border-line bg-card py-1">
          {LANGUAGES.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                role="option"
                aria-selected={l.code === lang}
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                className={cn("flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-chip", l.code === lang ? "font-medium text-title" : "text-body")}
              >
                {l.label}
                {l.code === lang ? <Icon name="check" size={14} className="text-link" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

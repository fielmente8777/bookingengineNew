"use client";

/**
 * The currency prices are shown in, next to the language. It follows the language on its own;
 * the guest can pick another here. Bookings are still charged in Indian rupees.
 */
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { CURRENCIES } from "@/i18n/currency";
import { cn } from "@/lib/cn";
import { Icon } from "../ui/Icon";

export function CurrencyMenu({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const { currency, setCurrency, t } = useI18n();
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
  const current = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];
  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        data-currency-menu
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("Currency: {name}. Change", { name: current.code })}
        className={cn(
          "inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-[13px]",
          tone === "dark" ? "text-white/80 hover:text-white" : "text-muted hover:text-title",
        )}
      >
        {current.code} {current.symbol === current.code ? "" : current.symbol}
        <Icon name="chevron-down" size={14} />
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-1 w-56 overflow-hidden rounded-lg border border-line bg-card">
          <ul role="listbox" aria-label={t("Currency")} className="max-h-72 overflow-y-auto py-1">
            {CURRENCIES.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.code === currency}
                  onClick={() => {
                    setCurrency(c.code);
                    setOpen(false);
                  }}
                  className={cn("flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-chip", c.code === currency ? "font-medium text-title" : "text-body")}
                >
                  <span>
                    <span className="inline-block w-10 font-medium">{c.code}</span>
                    {c.label}
                  </span>
                  {c.code === currency ? <Icon name="check" size={14} className="text-link" /> : null}
                </button>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-3 py-2 text-[12px] text-muted">{t("Prices are converted for you. You pay in Indian rupees (₹).")}</p>
        </div>
      ) : null}
    </div>
  );
}

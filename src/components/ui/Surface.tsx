/**
 * Cards, price rows, notices, skeletons and the full-screen overlay used by
 * "Choose your dates", "Rooms & guests", "Room details", "Gallery" and "Choose a location".
 */
"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

export function Card({
  children,
  className,
  tone = "plain",
  as: Tag = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  tone?: "plain" | "soft" | "overview";
  as?: "section" | "div" | "article" | "aside";
} & React.HTMLAttributes<HTMLElement>) {
  const tones = {
    plain: "bg-card border-line-soft",
    soft: "bg-primary-soft border-primary-soft-line",
    overview: "bg-overview border-overview-line",
  };
  return (
    <Tag className={cn("rounded-[14px] border p-5 sm:p-6", tones[tone], className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardTitle({ children, className, as: Tag = "h2" }: { children: ReactNode; className?: string; as?: "h2" | "h3" }) {
  return <Tag className={cn("text-lg font-medium tracking-[-0.01em] text-title sm:text-xl", className)}>{children}</Tag>;
}

export function PriceRow({ label, value, strong, className }: { label: ReactNode; value: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", className)}>
      <span className={strong ? "text-base font-semibold text-title" : "text-[15px] text-body"}>{label}</span>
      <span className={cn("tabular-nums", strong ? "text-xl font-semibold text-title sm:text-2xl" : "text-[15px] font-medium text-title")}>{value}</span>
    </div>
  );
}

export function Notice({
  children,
  tone = "info",
  icon,
  title,
  className,
}: {
  children?: ReactNode;
  tone?: "info" | "success" | "warning" | "danger";
  icon?: IconName;
  title?: ReactNode;
  className?: string;
}) {
  const tones = {
    info: "bg-primary-soft border-primary-soft-line text-body",
    success: "bg-card border-success text-body",
    warning: "bg-overview border-overview-line text-body",
    danger: "bg-chip border-line text-body",
  };
  const iconTone = { info: "text-link", success: "text-success-text", warning: "text-warning", danger: "text-danger-text" };
  const fallback: Record<typeof tone, IconName> = { info: "info", success: "check-circle", warning: "alert", danger: "x-circle" };
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border p-4 text-sm", tones[tone], className)}>
      <Icon name={icon ?? fallback[tone]} size={20} className={iconTone[tone]} />
      <div className="flex flex-col gap-1">
        {title ? <p className="font-semibold text-title">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("ez-skeleton rounded-md", className)} />;
}

export function Spinner({ label = "Loading", size = 28 }: { label?: string; size?: number }) {
  return (
    <span role="status" className="inline-flex items-center text-link">
      <Icon name="loader" size={size} className="animate-spin" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** A single field holding the 6-digit code, filled by the phone's SMS autofill. */
export function OtpInput({
  value,
  onChange,
  label,
  error,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  error?: string | null;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[13px] font-medium text-body">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        autoFocus={autoFocus}
        aria-invalid={!!error || undefined}
        placeholder="••••••"
        className={cn(
          "min-h-12 w-full rounded-md border bg-field px-4 font-mono text-lg font-semibold tracking-[0.6em] text-title outline-none placeholder:tracking-[0.6em] placeholder:text-hint focus:border-primary",
          error ? "border-danger-text" : "border-line",
        )}
      />
      {error ? <p className="text-[13px] text-danger-text">{error}</p> : null}
    </div>
  );
}

/** Escape closes, focus moves in and returns to the opener, the page behind doesn't scroll. */
function useDialog(open: boolean, onClose: () => void, panel: React.RefObject<HTMLDivElement | null>, lockScroll: boolean) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    if (lockScroll) document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [open, lockScroll, panel]);
}

function DialogHeader({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
      <h2 id={id} className="text-lg font-semibold tracking-[-0.01em] text-title">
        {title}
      </h2>
      <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-md text-body hover:bg-chip hover:text-title">
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}

/**
 * A window over the page: centred on wide screens, a sheet from the bottom on phones.
 * Clicking outside or pressing Escape closes it.
 */
export function Overlay({
  open,
  onClose,
  title,
  children,
  width = "narrow",
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: "narrow" | "wide";
  footer?: ReactNode;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useDialog(open, onClose, panel, true);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-scrim" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "ez-sheet-in relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-page outline-none sm:max-h-[88dvh] sm:rounded-2xl",
          width === "narrow" ? "sm:max-w-[560px]" : "sm:max-w-[1040px]",
        )}
      >
        <DialogHeader id={titleId} title={title} onClose={onClose} />
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer ? <div className="border-t border-line bg-page px-5 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}

/**
 * A small panel under the field that opened it (dates, guests): drops down on wide screens,
 * a bottom sheet on phones. Its parent must be `relative`. Click outside or Escape closes it.
 */
export function Popover({
  onClose,
  title,
  children,
  className,
}: {
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  useDialog(true, onClose, panel, phone);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) onClose();
    };
    // after the click that opened it
    const t = setTimeout(() => document.addEventListener("mousedown", onDown), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);
  return (
    <>
      <div className="fixed inset-0 z-40 bg-scrim sm:hidden" aria-hidden />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-labelledby={titleId}
        className={cn(
          "ez-sheet-in fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col overflow-hidden rounded-t-2xl border border-line bg-card outline-none",
          "sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:left-0 sm:mt-2 sm:max-h-none sm:w-[400px] sm:rounded-xl",
          className,
        )}
      >
        <DialogHeader id={titleId} title={title} onClose={onClose} />
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </>
  );
}

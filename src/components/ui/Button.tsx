/**
 * Buttons from the "Controls / state library" in the design:
 * primary (solid blue), soft (pale blue chip), outline (selected), quiet (text link),
 * danger (soft red). Disabled is grey. Flat: no shadows.
 */
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

type Variant = "primary" | "soft" | "outline" | "quiet" | "danger" | "danger-outline" | "navy" | "success";
type Size = "lg" | "md" | "sm";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover border border-transparent",
  soft: "bg-primary-soft text-link border border-primary-soft-line hover:border-primary",
  outline: "bg-card text-title border border-line hover:border-title",
  quiet: "bg-transparent text-link border border-transparent hover:opacity-75 transition-opacity px-0!",
  danger: "bg-danger text-white border border-transparent hover:opacity-90",
  "danger-outline": "bg-card text-danger-text border border-danger/40 hover:border-danger",
  navy: "bg-inverse text-on-inverse border border-transparent hover:bg-inverse-raised",
  success: "bg-success text-white border border-transparent hover:opacity-90",
};

const sizes: Record<Size, string> = {
  lg: "min-h-12 px-5 text-[15px]",
  md: "min-h-11 px-4 text-sm",
  sm: "min-h-9 px-3.5 text-[13px]",
};

const disabledStyle = "disabled:bg-chip disabled:text-hint disabled:border-line disabled:cursor-not-allowed aria-disabled:bg-chip aria-disabled:text-hint aria-disabled:border-line aria-disabled:pointer-events-none";

interface CommonProps {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  className?: string;
  children?: ReactNode;
}

function classes({ variant = "primary", size = "md", block, className }: CommonProps) {
  return cn(
    "inline-flex items-center gap-2 rounded-lg font-medium transition-colors select-none",
    block ? "w-full justify-center" : "justify-center",
    variants[variant],
    sizes[size],
    disabledStyle,
    className,
  );
}

function Content({ icon, iconRight, loading, children }: CommonProps) {
  return (
    <>
      {loading ? <Icon name="loader" className="animate-spin" /> : icon ? <Icon name={icon} /> : null}
      {children}
      {iconRight ? <Icon name={iconRight} /> : null}
    </>
  );
}

export function Button({
  variant,
  size,
  block,
  icon,
  iconRight,
  loading,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={classes({ variant, size, block, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <Content icon={icon} iconRight={iconRight} loading={loading}>
        {children}
      </Content>
    </button>
  );
}

export function ButtonLink({
  href,
  external,
  variant,
  size,
  block,
  icon,
  iconRight,
  className,
  children,
  disabled,
  onClick,
}: CommonProps & { href: string; external?: boolean; disabled?: boolean; onClick?: () => void }) {
  const cls = classes({ variant, size, block, className });
  const content = (
    <Content icon={icon} iconRight={iconRight}>
      {children}
    </Content>
  );
  if (external) {
    return (
      <a href={href} className={cls} target="_blank" rel="noopener noreferrer" aria-disabled={disabled || undefined} onClick={onClick}>
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className={cls} aria-disabled={disabled || undefined} onClick={onClick}>
      {content}
    </Link>
  );
}

/** Small label: "Instant booking", "Selected", "Confirmed", "Sold out". */
export function Chip({ children, tone = "info", icon, className }: { children: ReactNode; tone?: "info" | "warning" | "danger" | "success" | "neutral"; icon?: IconName; className?: string }) {
  const tones = {
    info: "text-link border-primary",
    warning: "bg-overview text-warning border-overview-line",
    danger: "bg-danger-soft text-danger-text border-danger/30",
    success: "bg-success-soft text-success-text border-success/30",
    neutral: "bg-card text-title border-line",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[12px] font-medium", tones[tone], className)}>
      {icon ? <Icon name={icon} size={13} /> : null}
      {children}
    </span>
  );
}

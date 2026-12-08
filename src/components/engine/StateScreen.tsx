"use client";

/**
 * One layout for the design's state screens (23–33): a status chip, a short title,
 * what happened, what the guest can do, and what is safe (nothing charged, search kept).
 */
import type { ReactNode } from "react";
import { Button, ButtonLink, Chip } from "../ui/Button";
import { Card } from "../ui/Surface";
import { Icon, type IconName } from "../ui/Icon";

export interface StateAction {
  label: string;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  icon?: IconName;
  variant?: "primary" | "soft" | "outline";
  loading?: boolean;
}

export function StateScreen({
  icon,
  chip,
  chipTone = "info",
  title,
  body,
  children,
  actions = [],
  footnote,
  framed = true,
}: {
  icon: IconName;
  chip?: string;
  chipTone?: "info" | "danger" | "success" | "warning";
  title: string;
  body?: ReactNode;
  children?: ReactNode;
  actions?: StateAction[];
  footnote?: ReactNode;
  framed?: boolean;
}) {
  const inner = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-primary-soft text-link">
          <Icon name={icon} size={22} />
        </span>
        {chip ? (
          <Chip tone={chipTone === "warning" ? "warning" : chipTone}>{chip}</Chip>
        ) : null}
      </div>
      <h2 className="text-2xl font-medium tracking-[-0.01em] text-title">{title}</h2>
      {body ? <div className="text-[15px] leading-relaxed text-body">{body}</div> : null}
      {children}
      {actions.length ? (
        <div className="flex flex-wrap gap-3">
          {actions.map((a, i) => {
            const variant = a.variant ?? (i === 0 ? "primary" : "outline");
            return a.href ? (
              <ButtonLink key={a.label} href={a.href} external={a.external} onClick={a.onClick} variant={variant} icon={a.icon}>
                {a.label}
              </ButtonLink>
            ) : (
              <Button key={a.label} onClick={a.onClick} variant={variant} icon={a.icon} loading={a.loading}>
                {a.label}
              </Button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4">
      {framed ? <Card className="p-6! sm:p-8!">{inner}</Card> : inner}
      {footnote ? <p className="text-[13px] text-muted">{footnote}</p> : null}
    </div>
  );
}

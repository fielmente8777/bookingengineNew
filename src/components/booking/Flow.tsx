"use client";

/**
 * The booking flow: Select stay → Add-ons → Details & payment → Confirmed. When the hotel has
 * no add-ons that step disappears (3 steps, design state A) and "Continue" goes straight to
 * details. Also the rate-hold clock ("Rate held for 14:52") and the guard every checkout page
 * runs first: nothing chosen, or the hold ran out (design state D).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useEngine } from "@/hooks/useEngine";
import { useCartQuote, useExtras } from "@/hooks/useStay";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { HOLD_MINUTES, holdStarted, isHoldExpired, roomsSelected } from "@/store/slices/cart";
import { apiErrorCode } from "@/services/api/errors";
import { useT } from "@/i18n/I18nProvider";
import { useMoney } from "@/i18n/useMoney";
import { cn } from "@/lib/cn";
import { Icon } from "../ui/Icon";
import { Button, ButtonLink } from "../ui/Button";
import { Card, Skeleton } from "../ui/Surface";
import { EngineShell } from "../layout/Shell";

export type FlowStep = "stay" | "addons" | "details" | "confirmed";

/** Whether this hotel has add-ons, and where "Continue" goes from each step. */
export function useBookingFlow() {
  const extras = useExtras();
  const hasAddons = (extras.data?.length ?? 0) > 0;
  const steps: FlowStep[] = hasAddons ? ["stay", "addons", "details", "confirmed"] : ["stay", "details", "confirmed"];
  return { hasAddons, steps, ready: !extras.isLoading, afterStay: hasAddons ? "/book/addons" : "/book/checkout" };
}

/** Starts the rate hold and goes to the next step. */
export function useContinueFromStay() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { href } = useEngine();
  const { afterStay } = useBookingFlow();
  return () => {
    dispatch(holdStarted(new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString()));
    router.push(href(afterStay));
  };
}

const LABEL: Record<FlowStep, string> = { stay: "Select stay", addons: "Add-ons", details: "Details & payment", confirmed: "Confirmed" };
const PATH: Partial<Record<FlowStep, string>> = { stay: "/", addons: "/book/addons", details: "/book/checkout" };

export function Steps({ current }: { current: FlowStep }) {
  const t = useT();
  const { href } = useEngine();
  const { steps } = useBookingFlow();
  const at = steps.indexOf(current);
  return (
    <nav aria-label={t("Booking steps")}>
      <ol className="hidden items-center gap-3 text-sm lg:flex">
        {steps.map((s, i) => {
          const done = i < at;
          const label = t(LABEL[s]);
          return (
            <li key={s} className="flex items-center gap-3">
              {i > 0 ? <span aria-hidden className="h-px w-8 bg-line" /> : null}
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid size-6 place-items-center rounded-full text-[12px]",
                    done ? "bg-success-soft text-success" : i === at ? "bg-primary text-on-primary" : "border border-line text-muted",
                  )}
                >
                  {done ? <Icon name="check" size={13} strokeWidth={2.5} /> : i + 1}
                </span>
                {done && PATH[s] ? (
                  <Link href={href(PATH[s]!)} className="text-success hover:opacity-75 transition-opacity">
                    {label}
                  </Link>
                ) : (
                  <span aria-current={i === at ? "step" : undefined} className={i === at ? "font-medium text-title" : "text-muted"}>
                    {label}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-2 lg:hidden">
        <p className="text-[13px] text-muted">
          {t("Step {n} of {total}", { n: at + 1, total: steps.length })} · <span className="font-medium text-title">{t(LABEL[current])}</span>
        </p>
        <div className="h-1 overflow-hidden rounded-full bg-line-soft">
          <div className="h-full rounded-full bg-primary" style={{ width: `${((at + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
    </nav>
  );
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** "Rate held for 14:52" */
export function HoldClock() {
  const t = useT();
  const hold = useAppSelector((s) => s.cart.holdExpiresAt);
  const now = useNow();
  if (!hold) return null;
  const left = Math.max(0, Math.floor((new Date(hold).getTime() - now) / 1000));
  return (
    <span className="text-[13px] text-muted tabular-nums">
      {t("Rate held for {time}", { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` })}
    </span>
  );
}

/**
 * Wraps a checkout page. Nothing chosen: back to rooms. Hold ran out: price checked again
 * ("it's still yours" or the new price) and the guest continues without starting over.
 */
export function CheckoutFrame({ step, children }: { step: FlowStep; children: ReactNode }) {
  const { money } = useMoney();
  const t = useT();
  const { href } = useEngine();
  const dispatch = useAppDispatch();
  const { data: quote, error, cart, refetch, isFetching } = useCartQuote();
  const now = useNow();
  const shell = (content: ReactNode, right?: ReactNode) => (
    <EngineShell header="checkout" steps={<Steps current={step} />} headerRight={right} tone="alt" footer={false}>
      {content}
    </EngineShell>
  );

  if (roomsSelected(cart.selections) === 0) {
    return shell(
      <Card className="mx-auto flex max-w-xl flex-col items-start gap-4">
        <h1 className="text-2xl font-medium text-title">{t("Choose a room to start your booking.")}</h1>
        <p className="text-body">{t("Your dates and guests are kept. Pick a room and rate to continue.")}</p>
        <ButtonLink href={`${href("/")}#rooms`} iconRight="arrow-right">
          {t("See rooms")}
        </ButtonLink>
      </Card>,
    );
  }

  if (isHoldExpired(cart.holdExpiresAt, now) || apiErrorCode(error) === "QUOTE_EXPIRED") {
    const roomLine = quote?.lines.find((l) => l.kind === "room");
    return shell(
      <Card className="mx-auto flex max-w-xl flex-col gap-4">
        <p className="text-xs font-medium tracking-wide text-link uppercase">{t("Rate hold expired")}</p>
        <h1 className="text-2xl font-medium text-title">{quote && !error ? t("We checked again — it's still yours") : t("Checking your room again…")}</h1>
        {quote && !error ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-success-soft px-4 py-3">
            <span className="text-title">{roomLine?.label}</span>
            <span className="font-medium text-title tabular-nums">{money(quote.total)}</span>
          </div>
        ) : (
          <Skeleton className="h-12 rounded-lg" />
        )}
        <p className="text-sm text-body">{t("Prices and availability are checked live. If they changed, you see the new total before paying.")}</p>
        <div className="flex flex-wrap gap-3">
          <Button
            loading={isFetching}
            onClick={async () => {
              await refetch();
              dispatch(holdStarted(new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString()));
            }}
          >
            {t("Continue checkout")}
          </Button>
          <ButtonLink href={`${href("/")}#rooms`} variant="outline">
            {t("Change room")}
          </ButtonLink>
        </div>
      </Card>,
    );
  }

  return shell(children, <HoldClock />);
}

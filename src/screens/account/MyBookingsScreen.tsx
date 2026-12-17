"use client";

/**
 * Design 14 · My bookings: menu on the left, Upcoming / Past / Cancelled, booking cards with
 * their actions, and "Cancel this booking?" in a panel on the right (with a code by email).
 */
import { useState } from "react";
import { useEngine } from "@/hooks/useEngine";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { signedOut } from "@/store/slices/auth";
import { useCancelBookingMutation, useGetCancellationQuery, useMyBookingsQuery, useRequestCancelOtpMutation, type OtpSent } from "@/services/api/engineApi";
import { apiErrorMessage } from "@/services/api/errors";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { compareISO, todayIn } from "@/lib/dates";
import { useMoney } from "@/i18n/useMoney";
import { cn } from "@/lib/cn";
import type { BookingStatus, BookingSummary } from "@/types/engine";
import { EngineShell } from "@/components/layout/Shell";
import { RequireGuest, useSignOutOn } from "@/components/account/RequireGuest";
import { OtpStep } from "@/components/account/OtpStep";
import { Photo } from "@/components/engine/Photo";
import { Button, ButtonLink, Chip } from "@/components/ui/Button";
import { Card, Notice, Skeleton } from "@/components/ui/Surface";
import { SelectField } from "@/components/ui/Form";

type Tab = "upcoming" | "past" | "cancelled";

export function tabOf(b: BookingSummary, today: string): Tab {
  if (b.status === "cancelled" || b.status === "expired" || b.status === "payment_failed") return "cancelled";
  return compareISO(b.checkOut, today) < 0 ? "past" : "upcoming";
}

export const STATUS_CHIP: Record<BookingStatus, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  confirmed: { label: "Confirmed", tone: "success" },
  pending_payment: { label: "Payment pending", tone: "warning" },
  payment_failed: { label: "Payment failed · not booked", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  expired: { label: "Not completed", tone: "neutral" },
};

export function MyBookingsScreen() {
  return (
    <RequireGuest next="/bookings">
      <MyBookings />
    </RequireGuest>
  );
}

function MyBookings() {
  const t = useT();
  const { href, property } = useEngine();
  const dispatch = useAppDispatch();
  const phone = useAppSelector((s) => s.auth.session?.phone);
  const { data, isLoading, error, refetch, isFetching } = useMyBookingsQuery();
  useSignOutOn(error);
  const [tab, setTab] = useState<Tab>("upcoming");
  const [cancelling, setCancelling] = useState<BookingSummary | null>(null);
  const today = todayIn(property.timezone);
  const count = (x: Tab) => (data ?? []).filter((b) => tabOf(b, today) === x).length;
  const list = (data ?? []).filter((b) => tabOf(b, today) === tab).sort((a, b) => (tab === "upcoming" ? compareISO(a.checkIn, b.checkIn) : compareISO(b.checkIn, a.checkIn)));
  const tabs: { id: Tab; label: string }[] = [
    { id: "upcoming", label: t("Upcoming") },
    { id: "past", label: t("Past") },
    { id: "cancelled", label: t("Cancelled") },
  ];

  return (
    <EngineShell tone="alt">
      <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)_360px]">
        <nav aria-label={t("Account")} className="flex gap-2 overflow-x-auto lg:flex-col">
          <span className="rounded-lg bg-inverse px-3 py-2.5 text-on-inverse">{t("My bookings")}</span>
          <ButtonLink href={href("/")} variant="quiet" className="justify-start! px-3!">
            {t("Book a stay")}
          </ButtonLink>
          <button type="button" onClick={() => dispatch(signedOut())} className="rounded-lg px-3 py-2.5 text-left text-danger-text hover:bg-danger-soft">
            {t("Log out")}
          </button>
        </nav>

        <div className="flex min-w-0 flex-col gap-5">
          <h1 className="text-[28px] font-medium text-title sm:text-[32px]">{t("My bookings")}</h1>
          <div role="tablist" className="flex gap-2 overflow-x-auto">
            {tabs.map((x) => (
              <button
                key={x.id}
                role="tab"
                aria-selected={tab === x.id}
                onClick={() => setTab(x.id)}
                className={cn("min-h-10 shrink-0 rounded-full border px-4 text-[14px]", tab === x.id ? "border-inverse bg-inverse text-on-inverse" : "border-line bg-card text-title hover:border-title")}
              >
                {x.label} ({data ? count(x.id) : "·"})
              </button>
            ))}
          </div>

          {isLoading ? (
            <Skeleton className="h-48 rounded-[14px]" />
          ) : error ? (
            <Card className="flex flex-col items-start gap-3">
              <p className="text-lg font-medium text-title">{t("We couldn't load your bookings.")}</p>
              <p className="text-body">{apiErrorMessage(error)}</p>
              <Button variant="outline" icon="refresh" onClick={() => refetch()} loading={isFetching}>
                {t("Try again")}
              </Button>
            </Card>
          ) : list.length === 0 ? (
            <Card className="flex flex-col items-start gap-3">
              <p className="text-lg font-medium text-title">{tab === "upcoming" ? t("No upcoming stays yet.") : tab === "past" ? t("No past stays.") : t("No cancelled bookings.")}</p>
              {tab === "upcoming" ? (
                <ButtonLink href={href("/")} iconRight="arrow-right">
                  {t("Find a room")}
                </ButtonLink>
              ) : null}
            </Card>
          ) : (
            <ul className="flex flex-col gap-4">
              {list.map((b) => (
                <li key={b.bookingRef}>
                  <BookingCard booking={b} today={today} onCancel={() => setCancelling(b)} />
                </li>
              ))}
            </ul>
          )}
          <Notice icon="shield-check">{t("Only bookings made with your verified number{phone} appear here.", { phone: phone ? ` (${phone})` : "" })}</Notice>
        </div>

        <div className="lg:sticky lg:top-6">
          {cancelling ? <CancelPanel key={cancelling.bookingRef} booking={cancelling} onClose={() => setCancelling(null)} /> : null}
        </div>
      </div>
    </EngineShell>
  );
}

function BookingCard({ booking: b, today, onCancel }: { booking: BookingSummary; today: string; onCancel: () => void }) {
  const { charged } = useMoney();
  const t = useT();
  const f = useFmt();
  const { href } = useEngine();
  const chip = STATUS_CHIP[b.status];
  const live = b.status === "confirmed" || b.status === "pending_payment";
  const canCancel = b.status === "confirmed" && compareISO(b.checkIn, today) > 0;
  return (
    <article className="overflow-hidden rounded-[14px] border border-line-soft bg-card">
      <div className="grid sm:grid-cols-[236px_minmax(0,1fr)]">
        <Photo photo={b.photo} alt={b.propertyName} className="aspect-[3/2] h-full w-full sm:aspect-auto sm:min-h-[180px]" sizes="236px" rounded="rounded-none" />
        <div className="flex flex-col gap-2 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-lg font-medium text-title">
              {b.propertyName} · {b.roomsLabel}
            </h2>
            <Chip tone={chip.tone}>{t(chip.label)}</Chip>
          </div>
          <p className="text-body">
            {f.weekday(b.checkIn)} → {f.weekday(b.checkOut)} · {b.guestsLabel}
          </p>
          <p className="text-[13px] text-muted">
            {t("Booking ID")} <span className="font-mono">{b.bookingRef}</span>
          </p>
          <p className="text-[14px] text-title">
            {live ? t("Paid {paid} · {due} due at check-in", { paid: charged(b.paid), due: charged(b.due) }) : t("Total {total}", { total: charged(b.total) })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 border-t border-line-soft px-5 py-4">
        <ButtonLink href={href("/bookings/detail", { ref: b.bookingRef })} variant="outline">
          {t("View & print")}
        </ButtonLink>
        {canCancel ? (
          <Button variant="danger-outline" onClick={onCancel}>
            {t("Cancel booking")}
          </Button>
        ) : null}
      </div>
    </article>
  );
}

const REASONS = ["Change of plans", "Found another stay", "Booked by mistake", "Travel restrictions", "Other"];

function CancelPanel({ booking, onClose }: { booking: BookingSummary; onClose: () => void }) {
  const { charged } = useMoney();
  const t = useT();
  const { data: p, error, isLoading } = useGetCancellationQuery(booking.bookingRef);
  const [requestOtp, requesting] = useRequestCancelOtpMutation();
  const [cancel, cancelling] = useCancelBookingMutation();
  const [reason, setReason] = useState(REASONS[0]);
  const [sent, setSent] = useState<(OtpSent & { at: number }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function ask() {
    setProblem(null);
    try {
      setSent({ ...(await requestOtp(booking.bookingRef).unwrap()), at: Date.now() });
    } catch (e) {
      setProblem(apiErrorMessage(e as never));
    }
  }
  async function confirm(code: string) {
    setProblem(null);
    try {
      await cancel({ ref: booking.bookingRef, code, reason }).unwrap();
      setDone(true);
    } catch (e) {
      setProblem(apiErrorMessage(e as never));
    }
  }

  if (done) {
    return (
      <Card className="flex flex-col gap-3">
        <Chip tone="success" icon="check" className="self-start">
          {t("Cancelled")}
        </Chip>
        <p className="text-lg font-medium text-title">{t("Your booking is cancelled.")}</p>
        <p className="text-body">{t("A confirmation has been sent to {email}.", { email: booking.guestEmail })}</p>
        <Button variant="outline" onClick={onClose}>
          {t("Close")}
        </Button>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-xl font-medium text-title">{t("Cancel this booking?")}</h2>
      {isLoading ? (
        <Skeleton className="h-28 rounded-lg" />
      ) : error || !p ? (
        <Notice tone="danger">{apiErrorMessage(error)}</Notice>
      ) : (
        <>
          <p className={cn("rounded-lg px-3 py-2.5 text-[14px]", p.withinFreeWindow ? "bg-success-soft text-success-text" : "bg-overview text-title")}>
            {p.withinFreeWindow ? t("You're inside free cancellation.") : p.note}
          </p>
          <div className="flex flex-col gap-2 text-[15px]">
            <div className="flex justify-between">
              <span className="text-body">{t("Amount paid")}</span>
              <span className="tabular-nums">{charged(p.amountPaid)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-body">{t("Cancellation fee")}</span>
              <span className="tabular-nums">{charged(p.fee)}</span>
            </div>
            <div className="flex justify-between border-t border-line-soft pt-2 text-[17px] font-medium text-title">
              <span>{t("Refund")}</span>
              <span className="tabular-nums">{charged(p.refund)}</span>
            </div>
          </div>
          {sent ? (
            <OtpStep
              title={t("One last step to cancel")}
              sentTo={sent.sentTo}
              resendAfter={sent.resendAfterSeconds}
              sentAt={sent.at}
              onVerify={confirm}
              onResend={ask}
              resending={requesting.isLoading}
              verifying={cancelling.isLoading}
              error={problem}
              submitLabel={t("Confirm cancellation")}
            />
          ) : (
            <>
              <SelectField label={t("Reason (optional)")} value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS.map((r) => ({ value: r, label: t(r) }))} />
              {problem ? <Notice tone="danger">{problem}</Notice> : null}
              <Button variant="danger" size="lg" block onClick={ask} loading={requesting.isLoading}>
                {t("Confirm cancellation")}
              </Button>
              <p className="text-[12px] text-muted">{t("We'll email you a code to confirm. This can't be undone.")}</p>
            </>
          )}
        </>
      )}
      <Button variant="outline" size="lg" block onClick={onClose}>
        {t("Keep my booking")}
      </Button>
    </Card>
  );
}

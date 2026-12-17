"use client";

import { useT } from "@/i18n/I18nProvider";
/**
 * Design screens 16 · Cancel booking → 17 · Confirm cancellation · OTP → 18 · Booking cancelled.
 * The fee and refund come from the server; the cancel itself needs a fresh code by SMS.
 */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import {
  useCancelBookingMutation,
  useGetCancellationQuery,
  useGetMyBookingQuery,
  useRequestCancelOtpMutation,
  type OtpSent,
} from "@/services/api/engineApi";
import { apiErrorCode, apiErrorMessage } from "@/services/api/errors";
import { formatDeadline, formatRange, todayIn, tzLabel } from "@/lib/dates";
import { useMoney } from "@/i18n/useMoney";
import type { BookingSummary, CancellationPreview } from "@/types/engine";
import { BackLink, EngineShell, PageTitle } from "@/components/layout/Shell";
import { RequireGuest, useSignOutOn } from "@/components/account/RequireGuest";
import { FormError, OtpStep } from "@/components/account/OtpStep";
import { StateScreen } from "@/components/engine/StateScreen";
import { Button, ButtonLink, Chip } from "@/components/ui/Button";
import { Card, CardTitle, Notice, PriceRow, Skeleton } from "@/components/ui/Surface";
import { Checkbox, TextField } from "@/components/ui/Form";
import { canCancel } from "./BookingDetailScreen";

export function CancelBookingScreen() {
  return (
    <RequireGuest next="/bookings">
      <CancelBooking />
    </RequireGuest>
  );
}

function CancelBooking() {
  const t = useT();
  const { href, property } = useEngine();
  const ref = useSearchParams().get("ref") ?? "";
  const [done, setDone] = useState<CancellationPreview | null>(null);
  const booking = useGetMyBookingQuery(ref, { skip: !ref });
  const preview = useGetCancellationQuery(ref, { skip: !ref || !!done });
  useSignOutOn(booking.error ?? preview.error);

  const back = href("/bookings/detail", { ref });
  const b = booking.data;

  if (done && b) return <Cancelled booking={b} result={done} />;

  if (!ref || apiErrorCode(booking.error) === "BOOKING_NOT_FOUND") {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="search"
          chip={t("Not found")}
          title={t("We couldn't find that booking.")}
          actions={[{ label: t("Back to my bookings"), icon: "ticket", href: href("/bookings") }]}
        />
      </EngineShell>
    );
  }
  if (b && (b.status === "cancelled" || apiErrorCode(preview.error) === "CANCELLED")) {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="check-circle"
          chip={t("Already cancelled")}
          title={t("This booking is already cancelled.")}
          actions={[{ label: t("Back to my bookings"), icon: "ticket", href: href("/bookings") }]}
        />
      </EngineShell>
    );
  }
  if (b && !canCancel(b, todayIn(property.timezone))) {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="phone"
          chip={t("Contact the hotel")}
          chipTone="warning"
          title={t("This booking can't be cancelled online.")}
          body={t("Stays that have started, or payments still being confirmed, are handled by the hotel directly.")}
          actions={[
            ...(b.contact.phone ? [{ label: t("Call hotel"), icon: "phone" as const, href: `tel:${b.contact.phone}`, external: true }] : []),
            { label: t("Back to booking"), href: back },
          ]}
        />
      </EngineShell>
    );
  }
  const err = booking.error ?? preview.error;
  if (err && (!b || !preview.data)) {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="wifi-off"
          chip={t("Couldn't load")}
          chipTone="danger"
          title={t("We couldn't load the cancellation terms.")}
          body={apiErrorMessage(err)}
          actions={[
            {
              label: "Try again",
              icon: "refresh",
              onClick: () => {
                booking.refetch();
                preview.refetch();
              },
            },
            { label: t("Keep my booking"), href: back },
          ]}
        />
      </EngineShell>
    );
  }
  if (!b || !preview.data) {
    return (
      <EngineShell width="narrow">
        <div className="flex flex-col gap-4" aria-busy>
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </EngineShell>
    );
  }
  return <CancelSteps booking={b} preview={preview.data} back={back} onCancelled={setDone} />;
}

function CancelSteps({
  booking: b,
  preview: p,
  back,
  onCancelled,
}: {
  booking: BookingSummary;
  preview: CancellationPreview;
  back: string;
  onCancelled: (r: CancellationPreview) => void;
}) {
  const { charged } = useMoney();
  const t = useT();
  const { property } = useEngine();
  const [reason, setReason] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [understoodError, setUnderstoodError] = useState<string | null>(null);
  const [sent, setSent] = useState<(OtpSent & { at: number }) | null>(null);
  const [requestOtp, requesting] = useRequestCancelOtpMutation();
  const [cancel, cancelling] = useCancelBookingMutation();
  const [error, setError] = useState<string | null>(null);
  const extras = b.extrasLabel.length ? ` and ${b.extrasLabel.map((e) => e.split(" · ")[0].toLowerCase()).join(", ")}` : "";

  async function askCode() {
    if (!understood) {
      setUnderstoodError("Please confirm you understand.");
      return;
    }
    setError(null);
    try {
      const res = await requestOtp(b.bookingRef).unwrap();
      setSent({ ...res, at: Date.now() });
    } catch (e) {
      setError(apiErrorMessage(e as never));
    }
  }

  async function confirm(code: string) {
    setError(null);
    try {
      const res = await cancel({ ref: b.bookingRef, code, reason: reason.trim() || undefined }).unwrap();
      onCancelled(res);
    } catch (e) {
      setError(apiErrorMessage(e as never));
    }
  }

  const terms = p.withinFreeWindow && p.freeUntil
    ? `Cancel before ${formatDeadline(p.freeUntil, property.timezone)}${tzLabel(property.timezone)} for a full refund of the amount paid.`
    : p.note;

  if (sent) {
    return (
      <EngineShell width="narrow">
        <div className="flex flex-col gap-6">
          <PageTitle>{t("Confirm cancellation · OTP")}</PageTitle>
          <OtpStep
            title={t("One last step to cancel")}
            sentTo={`${sent.sentTo} to cancel booking ${b.bookingRef}`}
            resendAfter={sent.resendAfterSeconds}
            sentAt={sent.at}
            onVerify={confirm}
            onResend={askCode}
            resending={requesting.isLoading}
            verifying={cancelling.isLoading}
            error={error}
            submitLabel="Confirm cancellation"
          >
            <Card className="flex flex-col gap-1">
              <p className="text-2xl font-semibold text-title tabular-nums">{charged(p.refund)} refund</p>
              <p className="text-sm text-body">
                Cancellation fee {charged(p.fee)} · No balance due
              </p>
            </Card>
            <p className="text-sm text-body">This cancels your stay{extras} and cannot be undone.</p>
          </OtpStep>
          <ButtonLink href={back} variant="soft" size="lg" block icon="arrow-left">
            {t("Keep my booking")}
          </ButtonLink>
        </div>
      </EngineShell>
    );
  }

  return (
    <EngineShell width="narrow">
      <div className="flex flex-col gap-6">
        <BackLink href={back}>{t("Booking detail")}</BackLink>
        <PageTitle>{t("Cancel booking")}</PageTitle>
        <Card className="flex flex-col gap-5">
          <CardTitle>{t("We’re sorry your plans changed.")}</CardTitle>
          <p className="text-[15px] text-body">
            {b.propertyName} · <span className="font-mono">{b.bookingRef}</span>
            <br />
            {formatRange(b.checkIn, b.checkOut)} · {b.roomsLabel} · {b.guestsLabel}
          </p>
          <Notice tone={p.withinFreeWindow ? "success" : "warning"} title={p.withinFreeWindow ? "You're within the free-cancellation window." : p.note}>
            {p.withinFreeWindow ? terms : null}
          </Notice>
          <div className="flex flex-col gap-3 border-t border-line pt-5">
            <PriceRow label={t("Amount paid")} value={charged(p.amountPaid)} />
            <PriceRow label={t("Cancellation fee")} value={charged(p.fee)} />
            <PriceRow label={t("Refund to original payment method")} value={charged(p.refund)} strong />
          </div>
          {p.balanceWaived > 0 ? (
            <p className="text-sm text-body">
              The remaining {charged(p.balanceWaived)} will no longer be due. The booking{extras} will {extras ? "both " : ""}be cancelled.
            </p>
          ) : null}
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              askCode();
            }}
          >
            <TextField label={t("Reason")} optional placeholder={t("My travel plans changed")} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
            <Checkbox
              checked={understood}
              onChange={(v) => {
                setUnderstood(v);
                setUnderstoodError(null);
              }}
              error={understoodError}
            >
              {t("I understand this cancellation cannot be undone.")}
            </Checkbox>
            <FormError message={error} />
            <Button type="submit" size="lg" block loading={requesting.isLoading} icon="smartphone">
              {t("Continue · verify with OTP")}
            </Button>
          </form>
        </Card>
        <ButtonLink href={back} variant="soft" size="lg" block icon="arrow-left">
          {t("Keep my booking")}
        </ButtonLink>
      </div>
    </EngineShell>
  );
}

function Cancelled({ booking: b, result: r }: { booking: BookingSummary; result: CancellationPreview }) {
  const { charged } = useMoney();
  const t = useT();
  const { href } = useEngine();
  const extras = b.extrasLabel.length ? ` and ${b.extrasLabel.map((e) => e.split(" · ")[0].toLowerCase()).join(", ")}` : "";
  return (
    <EngineShell width="narrow">
      <div className="flex flex-col gap-6">
        <PageTitle>{t("Booking cancelled")}</PageTitle>
        <Card className="flex flex-col gap-5">
          <div>
            <Chip tone="success" icon="check">
              {t("Cancelled")}
            </Chip>
          </div>
          <CardTitle>{t("Your booking is cancelled.")}</CardTitle>
          <p className="text-[15px] text-body">
            <span className="font-mono">{b.bookingRef}</span> · {b.propertyName}
            <br />
            {formatRange(b.checkIn, b.checkOut)} · {b.roomsLabel}
            <br />
            Stay{extras} cancelled.
          </p>
          {r.refund > 0 ? (
            <Card tone="soft" className="flex flex-col gap-1">
              <p className="text-xl font-semibold text-title tabular-nums">{charged(r.refund)} refund initiated</p>
              <p className="text-sm text-body">{t("To your original payment method. Refunds usually take 5–7 working days. Your bank may take longer.")}</p>
            </Card>
          ) : null}
          <p className="text-sm text-body">
            Cancellation fee: {charged(r.fee)}
            <br />
            Balance due: {charged(0)}
          </p>
          <p className="text-sm text-body">A cancellation confirmation has been sent to {b.guestEmail}.</p>
        </Card>
        <div className="flex flex-col gap-3">
          <ButtonLink href={href("/bookings")} size="lg" block icon="ticket">
            {t("Back to my bookings")}
          </ButtonLink>
          <ButtonLink href={href("/")} variant="soft" size="lg" block iconRight="arrow-right">
            {t("Plan another stay")}
          </ButtonLink>
        </div>
      </div>
    </EngineShell>
  );
}

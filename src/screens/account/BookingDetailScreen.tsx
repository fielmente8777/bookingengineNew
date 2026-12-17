"use client";

import { useT } from "@/i18n/I18nProvider";
/** Design screen 15 · Booking detail. */
import { WHATSAPP_URL } from "@/config";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useEngine } from "@/hooks/useEngine";
import { useGetMyBookingQuery } from "@/services/api/engineApi";
import { apiErrorCode, apiErrorMessage } from "@/services/api/errors";
import { compareISO, formatDate, formatDeadline, formatTime, todayIn, tzLabel } from "@/lib/dates";
import { useMoney } from "@/i18n/useMoney";
import type { BookingSummary } from "@/types/engine";
import { BackLink, EngineShell, PageTitle } from "@/components/layout/Shell";
import { RequireGuest, useSignOutOn } from "@/components/account/RequireGuest";
import { StateScreen } from "@/components/engine/StateScreen";
import { InvoiceButton } from "@/components/booking/InvoiceButton";
import { Button, ButtonLink, Chip } from "@/components/ui/Button";
import { Card, CardTitle, Notice, PriceRow, Skeleton } from "@/components/ui/Surface";
import { STATUS_CHIP } from "./MyBookingsScreen";

export function BookingDetailScreen() {
  return (
    <RequireGuest next="/bookings">
      <BookingDetail />
    </RequireGuest>
  );
}

/** A booking can be cancelled online while it is live and the stay hasn't started. */
export function canCancel(b: BookingSummary, today: string): boolean {
  return b.status === "confirmed" && compareISO(b.checkIn, today) > 0;
}

function BookingDetail() {
  const { charged } = useMoney();
  const t = useT();
  const { href, property } = useEngine();
  const ref = useSearchParams().get("ref") ?? "";
  const { data: b, isLoading, error, refetch, isFetching } = useGetMyBookingQuery(ref, { skip: !ref });
  useSignOutOn(error);
  const [openedAt] = useState(() => Date.now());

  if (!ref || apiErrorCode(error) === "BOOKING_NOT_FOUND") {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="search"
          chip={t("Not found")}
          title={t("We couldn't find that booking.")}
          body={t("Only bookings made with the mobile number you logged in with can be opened here.")}
          actions={[{ label: t("Back to my bookings"), icon: "ticket", href: href("/bookings") }]}
        />
      </EngineShell>
    );
  }
  if (error && !b) {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="wifi-off"
          chip={t("Couldn't load")}
          chipTone="danger"
          title={t("We couldn't load this booking.")}
          body={apiErrorMessage(error)}
          actions={[
            { label: t("Try again"), icon: "refresh", onClick: () => refetch(), loading: isFetching },
            { label: t("Back to my bookings"), href: href("/bookings") },
          ]}
        />
      </EngineShell>
    );
  }
  if (isLoading || !b) {
    return (
      <EngineShell width="narrow">
        <div className="flex flex-col gap-4" aria-busy>
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </EngineShell>
    );
  }

  const chip = STATUS_CHIP[b.status];
  const live = b.status === "confirmed" || b.status === "pending_payment";
  const today = todayIn(property.timezone);
  const wa = b.contact.whatsapp?.replace(/\D/g, "");
  const freeUntil = b.cancellation.freeUntil;
  const freeNow = b.cancellation.refundable && !!freeUntil && new Date(freeUntil).getTime() > openedAt;

  return (
    <EngineShell width="narrow">
      <div className="flex flex-col gap-6">
        <div className="print:hidden">
          <BackLink href={href("/bookings")}>{t("My bookings")}</BackLink>
        </div>
        <PageTitle>{t("Booking detail")}</PageTitle>

        <Card className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Chip tone={chip.tone}>{chip.label}</Chip>
            <span className="font-mono text-sm tracking-wide text-body">{b.bookingRef}</span>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xl font-semibold text-title">
              {b.propertyName} · {b.city}
            </p>
            <p className="text-[15px] text-body">
              {formatDate(b.checkIn)}, {formatTime(b.checkInTime)} → {formatDate(b.checkOut)}, {formatTime(b.checkOutTime)}
            </p>
            <p className="text-[15px] text-body">
              {b.nights} {b.nights === 1 ? "night" : "nights"} · {b.roomsLabel} · {b.guestsLabel}
            </p>
            <p className="text-[15px] text-body">Guest: {b.guestName}</p>
            {b.extrasLabel.map((e) => (
              <p key={e} className="text-[15px] text-body">
                {e}
              </p>
            ))}
          </div>
          <div className="flex flex-col gap-3 border-t border-line pt-5">
            {b.lines.map((l, i) => (
              <PriceRow key={i} label={l.label} value={charged(l.amount)} />
            ))}
            <PriceRow label={`Taxes · ${b.taxLabel}`} value={charged(b.tax)} />
            <PriceRow label={t("Total")} value={charged(b.total)} strong />
            {live ? (
              <>
                <PriceRow label={t("Paid")} value={charged(b.paid)} />
                <PriceRow label={t("Due at hotel")} value={charged(b.due)} />
              </>
            ) : null}
          </div>
          {b.status === "confirmed" ? (
            <div className="print:hidden">
              <Button size="lg" block icon="download" onClick={() => window.print()}>
                {t("Download voucher")}
              </Button>
            </div>
          ) : null}
          {b.paid > 0 ? <InvoiceButton bookingRef={b.bookingRef} /> : null}
        </Card>

        {b.status === "confirmed" ? (
          <Card tone={freeNow ? "soft" : "overview"} className="flex flex-col gap-2">
            <CardTitle as="h3" className="text-lg! sm:text-xl!">
              {freeNow && freeUntil
                ? t("Free cancellation until {date}", { date: formatDeadline(freeUntil, property.timezone).split(",")[0] })
                : b.cancellation.refundable
                  ? t("Free cancellation has ended")
                  : t("Non-refundable rate")}
            </CardTitle>
            <p className="text-sm text-body">
              {freeUntil && b.cancellation.refundable
                ? `Before ${formatDeadline(freeUntil, property.timezone)}${tzLabel(property.timezone)}: full refund of the amount paid.${
                    b.cancellation.chargeAfterDeadline ? ` Afterwards: one-night charge of ${charged(b.cancellation.chargeAfterDeadline)} including tax.` : ""
                  }`
                : b.cancellation.text}
            </p>
          </Card>
        ) : null}

        {b.status === "pending_payment" ? (
          <Notice tone="warning" title={t("We're waiting for the payment to be confirmed.")}>
            {t("This usually takes a minute. Nothing is charged twice. Refresh this page to check again.")}
          </Notice>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 print:hidden">
          {b.contact.phone ? (
            <ButtonLink href={`tel:${b.contact.phone}`} external variant="soft" size="lg" block icon="phone">
              {t("Contact hotel")}
            </ButtonLink>
          ) : wa ? (
            <ButtonLink href={`${WHATSAPP_URL}/${wa}?text=${encodeURIComponent(`Hello, about my booking ${b.bookingRef}`)}`} external variant="soft" size="lg" block icon="message">
              {t("WhatsApp hotel")}
            </ButtonLink>
          ) : null}
          {canCancel(b, today) ? (
            <ButtonLink href={href("/bookings/cancel", { ref: b.bookingRef })} variant="danger" size="lg" block icon="x-circle">
              {t("Cancel booking")}
            </ButtonLink>
          ) : null}
        </div>
        {b.status === "confirmed" && !canCancel(b, today) ? (
          <p className="text-[13px] text-muted">{t("This stay has started, so it can't be cancelled online. Please contact the hotel.")}</p>
        ) : null}
      </div>
    </EngineShell>
  );
}

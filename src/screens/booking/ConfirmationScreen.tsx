"use client";

/** Design 05 · Confirmed: navy banner with the booking ID, the stay, what happens next, payment and actions. */
import { useEngine } from "@/hooks/useEngine";
import { useAppSelector } from "@/store/hooks";
import { useGetBookingByTokenQuery } from "@/services/api/engineApi";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { formatTime } from "@/lib/dates";
import { useMoney } from "@/i18n/useMoney";
import { buildIcs } from "@/lib/ics";
import { WHATSAPP_URL } from "@/config";
import { EngineShell } from "@/components/layout/Shell";
import { StateScreen } from "@/components/engine/StateScreen";
import { Photo } from "@/components/engine/Photo";
import { InvoiceButton } from "@/components/booking/InvoiceButton";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, Skeleton } from "@/components/ui/Surface";
import { Icon } from "@/components/ui/Icon";

export function ConfirmationScreen() {
  const { charged } = useMoney();
  const t = useT();
  const f = useFmt();
  const { href, property } = useEngine();
  const last = useAppSelector((s) => s.cart.lastBooking);
  const { data: booking, isLoading, error, refetch } = useGetBookingByTokenQuery(last ?? { ref: "", token: "" }, { skip: !last });

  if (!last || (error && !booking)) {
    return (
      <EngineShell width="narrow">
        <StateScreen
          icon="ticket"
          chip={t("Find your booking")}
          title={t("Your confirmation is in your email.")}
          body={t("Booking details show here right after paying, in the same browser tab. To see a booking later, log in with the mobile number you booked with.")}
          actions={[
            { label: t("Go to my bookings"), icon: "ticket", href: href("/bookings") },
            ...(last ? [{ label: t("Try again"), icon: "refresh" as const, onClick: () => refetch() }] : []),
          ]}
        />
      </EngineShell>
    );
  }

  if (isLoading || !booking) {
    return (
      <EngineShell tone="alt">
        <div className="mx-auto flex max-w-[1080px] flex-col gap-4">
          <Skeleton className="h-32 rounded-[20px]" />
          <Skeleton className="h-72 rounded-[14px]" />
        </div>
      </EngineShell>
    );
  }

  const firstName = booking.guestName.split(" ")[0];
  const wa = booking.contact.whatsapp?.replace(/\D/g, "");
  const ics = () => {
    const file = buildIcs({
      bookingRef: booking.bookingRef,
      propertyName: booking.propertyName,
      address: property.address,
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      checkInTime: formatTime(booking.checkInTime),
      checkOutTime: formatTime(booking.checkOutTime),
    });
    const url = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${booking.bookingRef}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const plan = booking.lines.filter((l) => l.kind === "room").map((l) => l.label.split(" · ").slice(1).join(" · ") || l.label)[0];

  const next = [
    { when: t("Now"), text: t("Booking confirmed and the room blocked, so your dates can't be sold twice."), tone: "bg-success" },
    { when: t("Before you arrive"), text: t("The hotel may contact you for ID details and your arrival time."), tone: "bg-primary" },
    ...(wa ? [{ when: t("During your stay"), text: t("Ask for anything on WhatsApp."), tone: "bg-primary" }] : []),
    { when: t("After check-out"), text: t("Your invoice from the hotel."), tone: "bg-line" },
  ];

  return (
    <EngineShell tone="alt">
      <div className="mx-auto flex max-w-[1080px] flex-col gap-6">
        <section className="flex flex-col gap-5 rounded-[20px] bg-inverse p-6 text-on-inverse sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex items-center gap-5">
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-success">
              <Icon name="check" size={28} strokeWidth={2.5} />
            </span>
            <div>
              <h1 className="text-[26px] font-medium sm:text-[30px]">{t("You're booked, {name}.", { name: firstName })}</h1>
              <p className="text-white/80">{t("Confirmation sent to {email}", { email: booking.guestEmail })}</p>
            </div>
          </div>
          <div className="rounded-xl bg-inverse-raised px-5 py-3">
            <p className="text-[13px] text-white/70">{t("Booking ID")}</p>
            <p className="font-mono text-[22px] font-medium tracking-wide">{booking.bookingRef}</p>
          </div>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex flex-col gap-6">
            <Card className="overflow-hidden p-0!">
              <div className="grid sm:grid-cols-[290px_minmax(0,1fr)]">
                <Photo photo={booking.photo} alt={booking.propertyName} className="aspect-[3/2] h-full w-full sm:aspect-auto" sizes="290px" rounded="rounded-none" />
                <div className="flex flex-col gap-4 p-5">
                  <h2 className="text-xl font-medium text-title">
                    {booking.propertyName} · {booking.roomsLabel}
                  </h2>
                  <dl className="grid grid-cols-2 gap-4 text-[14px]">
                    <div>
                      <dt className="text-muted">{t("Check-in")}</dt>
                      <dd className="text-title">
                        {f.weekday(booking.checkIn)} · {t("from {time}", { time: f.time(booking.checkInTime) })}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("Check-out")}</dt>
                      <dd className="text-title">
                        {f.weekday(booking.checkOut)} · {t("by {time}", { time: f.time(booking.checkOutTime) })}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("Guests")}</dt>
                      <dd className="text-title">{booking.guestsLabel}</dd>
                    </div>
                    {plan ? (
                      <div>
                        <dt className="text-muted">{t("Plan")}</dt>
                        <dd className="text-title">{plan}</dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              </div>
              {property.address ? (
                <div className="flex flex-col gap-3 border-t border-line-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-body">{property.address}</p>
                  {booking.contact.mapsUrl ? (
                    <ButtonLink href={booking.contact.mapsUrl} external variant="outline" className="print:hidden">
                      {t("Get directions")}
                    </ButtonLink>
                  ) : null}
                </div>
              ) : null}
            </Card>

            <Card className="flex flex-col gap-4 print:hidden">
              <h2 className="text-xl font-medium text-title">{t("What happens next")}</h2>
              <ol className="flex flex-col gap-4">
                {next.map((n) => (
                  <li key={n.when} className="flex gap-3">
                    <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${n.tone}`} aria-hidden />
                    <span>
                      <span className="block text-title">{n.when}</span>
                      <span className="text-body">{n.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>

          <div className="flex flex-col gap-4">
            <Card className="flex flex-col gap-3">
              <h2 className="text-lg font-medium text-title">{t("Payment")}</h2>
              <div className="flex justify-between text-title">
                <span>{t("Total")}</span>
                <span className="tabular-nums">{charged(booking.total)}</span>
              </div>
              {booking.paid ? (
                <div className="flex justify-between text-success-text">
                  <span>{t("Paid now")}</span>
                  <span className="tabular-nums">{charged(booking.paid)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-line-soft pt-3 text-[17px] font-medium text-title">
                <span>{t("Due at check-in")}</span>
                <span className="tabular-nums">{charged(booking.due)}</span>
              </div>
              {booking.paid ? (
                <InvoiceButton bookingRef={booking.bookingRef} token={last.token} />
              ) : (
                <button type="button" onClick={() => window.print()} className="self-start text-link hover:opacity-75 transition-opacity print:hidden">
                  {t("Download receipt")}
                </button>
              )}
            </Card>
            <div className="flex flex-col gap-3 print:hidden">
              {wa ? (
                <ButtonLink href={`${WHATSAPP_URL}/${wa}?text=${encodeURIComponent(`Hello, about my booking ${booking.bookingRef}`)}`} external variant="success" size="lg" block icon="whatsapp">
                  {t("Chat with the host on WhatsApp")}
                </ButtonLink>
              ) : booking.contact.phone ? (
                <ButtonLink href={`tel:${booking.contact.phone}`} external variant="outline" size="lg" block icon="phone">
                  {t("Call the hotel")}
                </ButtonLink>
              ) : null}
              <Button variant="outline" size="lg" block icon="calendar-plus" onClick={ics}>
                {t("Add to calendar")}
              </Button>
              <ButtonLink href={href("/bookings")} variant="outline" size="lg" block>
                {t("Manage or cancel booking")}
              </ButtonLink>
            </div>
            {property.hasOtherLocations ? (
              <div className="rounded-[14px] border border-overview-line bg-overview p-4 print:hidden">
                <p className="font-medium text-title">{t("Planning another trip?")}</p>
                <p className="text-[14px] text-body">{t("See our other properties and their dates.")}</p>
                <ButtonLink href={href("/")} variant="quiet" iconRight="arrow-right">
                  {t("Explore properties")}
                </ButtonLink>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </EngineShell>
  );
}

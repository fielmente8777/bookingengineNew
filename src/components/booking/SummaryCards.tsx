"use client";

/**
 * The navy cards from the design.
 *   StaySearchCard     property page: dates, guests, the chosen room's price, "Continue"
 *   CheckoutSummary    add-ons and checkout: the stay, price lines, coupon, due now
 *   StayStrip          phones: the dates / guests box above the rooms
 *   MobileTotalBar     phones: total + Continue fixed at the bottom
 */
import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import { useEngine } from "@/hooks/useEngine";
import { useCartQuote, useStay } from "@/hooks/useStay";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { promoSet, roomsSelected } from "@/store/slices/cart";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { apiErrorMessage } from "@/services/api/errors";
import { useMoney } from "@/i18n/useMoney";
import { cn } from "@/lib/cn";
import type { PaymentPlan, Quote } from "@/types/engine";
import { WHATSAPP_URL } from "@/config";
import { Button } from "../ui/Button";
import { Icon, type IconName } from "../ui/Icon";
import { Skeleton } from "../ui/Surface";
import { DatePickerOverlay } from "../engine/DatePickerOverlay";
import { GuestPickerOverlay } from "../engine/GuestPickerOverlay";
import { LocationOverlay } from "../engine/LocationOverlay";
import { Photo } from "../engine/Photo";
import { useContinueFromStay } from "./Flow";

function usePickers() {
  const [open, setOpen] = useState<"dates" | "guests" | null>(null);
  const close = useCallback(() => setOpen(null), []);
  return { open, setOpen, close };
}

function DarkField({ label, value, icon, onClick }: { label: string; value: string; icon: IconName; onClick: () => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[13px] text-white/75">{label}</span>
      <button
        type="button"
        onClick={onClick}
        aria-label={`${label}: ${value}`}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-inverse-line bg-inverse-raised px-3 text-left text-[14px] text-white transition-colors hover:border-white/60"
      >
        <Icon name={icon} size={16} className="shrink-0 text-white/70" />
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <Icon name="chevron-down" size={14} className="shrink-0 text-white/50" />
      </button>
    </div>
  );
}

/** "Pay just 25% now · No booking fee · Best rate when you book direct" */
function usePaymentNote() {
  const t = useT();
  const { property } = useEngine();
  const parts: string[] = [];
  if (property.payment.options.includes("part")) parts.push(t("Pay just {p}% now", { p: property.payment.partPercent ?? 25 }));
  else if (property.payment.options.includes("hotel")) parts.push(t("Pay at the hotel available"));
  parts.push(t("No booking fee"), t("Best rate when you book direct"));
  return parts.join(" · ");
}

function PriceLines({ quote, dark }: { quote: Quote; dark: boolean }) {
  const { money } = useMoney();
  const t = useT();
  const sub = dark ? "text-white/75" : "text-body";
  return (
    <div className="flex flex-col gap-2 text-[15px]">
      {quote.lines.map((l, i) => (
        <div key={i} className="flex justify-between gap-4">
          <span className={l.kind === "room" ? "" : sub}>{l.label}</span>
          <span className="tabular-nums">{l.amount === 0 ? t("Free") : money(l.amount)}</span>
        </div>
      ))}
      {quote.tax ? (
        <div className={cn("flex justify-between gap-4", sub)}>
          <span>{t("Taxes & fees")}</span>
          <span className="tabular-nums">{money(quote.tax)}</span>
        </div>
      ) : null}
      {quote.discount ? (
        <div className="flex justify-between gap-4 text-[#4ade80]">
          <span>{t("You save")}</span>
          <span className="tabular-nums">−{money(quote.discount)}</span>
        </div>
      ) : null}
    </div>
  );
}

export function StaySearchCard() {
  const { money } = useMoney();
  const t = useT();
  const f = useFmt();
  const stay = useStay();
  const { property } = useEngine();
  const { open, setOpen, close } = usePickers();
  const { data: quote, error, isFetching, cart } = useCartQuote();
  const go = useContinueFromStay();
  const note = usePaymentNote();
  const selected = roomsSelected(cart.selections);
  const missing = stay.rooms.length - selected;
  const ready = selected > 0 && missing === 0 && !!quote && !error;

  return (
    <aside aria-label={t("Booking summary")} className="relative flex flex-col gap-4 rounded-[18px] bg-inverse p-6 text-on-inverse">
      <span className="flex items-center gap-2 self-start rounded-full border border-inverse-line px-3.5 py-1.5 text-[14px]">
        <Icon name="ticket" size={15} className="text-white/80" />
        {t("Booking summary")}
      </span>
      <div className="relative flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <DarkField label={t("Check-in")} icon="calendar" value={stay.checkIn ? f.day(stay.checkIn) : t("Add date")} onClick={() => setOpen("dates")} />
          <DarkField label={t("Check-out")} icon="calendar" value={stay.checkOut ? f.day(stay.checkOut) : t("Add date")} onClick={() => setOpen("dates")} />
        </div>
        <DarkField label={t("Guests")} icon="users" value={f.guests(stay.rooms, stay.rooms.length > 1)} onClick={() => setOpen("guests")} />
        {open === "dates" ? <DatePickerOverlay mode="popover" align="end" open onClose={close} checkIn={stay.checkIn} checkOut={stay.checkOut} /> : null}
        {open === "guests" ? <GuestPickerOverlay mode="popover" align="end" open onClose={close} rooms={stay.rooms} /> : null}
      </div>

      {selected === 0 ? (
        <p className="border-t border-inverse-line pt-4 text-[14px] text-white/75">
          {property.bookingsEnabled ? t("Choose a room and rate to see your total.") : t("Direct bookings are paused for this property.")}
        </p>
      ) : missing > 0 ? (
        <p className="border-t border-inverse-line pt-4 text-[14px] text-white/80">{t("{done} of {all} rooms chosen · choose {left} more", { done: selected, all: stay.rooms.length, left: missing })}</p>
      ) : error ? (
        <p className="border-t border-inverse-line pt-4 text-[14px] text-[#fca5a5]">{apiErrorMessage(error)}</p>
      ) : quote ? (
        <div className="flex flex-col gap-3 border-t border-inverse-line pt-4">
          <PriceLines quote={quote} dark />
          <div className="flex items-baseline justify-between pt-1">
            <span className="flex items-center gap-2 text-lg font-medium">
              <Icon name="card" size={17} className="text-white/70" />
              {t("Total")}
            </span>
            <span className="text-2xl font-medium tabular-nums">{money(quote.total)}</span>
          </div>
        </div>
      ) : (
        <Skeleton className="h-24 rounded-lg opacity-20" />
      )}

      <Button
        size="lg"
        block
        onClick={go}
        disabled={!ready}
        loading={isFetching && selected > 0 && !quote}
        className={ready ? "ez-shine" : "disabled:border-transparent! disabled:bg-primary/35! disabled:text-white/70!"}
      >
        {t("Continue")}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-center text-[12px] text-white/70">
        <Icon name="lock" size={12} className="shrink-0" />
        {note}
      </p>
    </aside>
  );
}

/** Phones: the dates and guests box above the rooms. */
export function StayStrip() {
  const t = useT();
  const f = useFmt();
  const stay = useStay();
  const { open, setOpen, close } = usePickers();
  return (
    <div className="relative">
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line">
        <button type="button" onClick={() => setOpen("dates")} aria-label={t("Dates")} className="flex flex-col gap-0.5 px-4 py-3 text-left">
          <span className="text-[13px] text-muted">{t("Dates")}</span>
          <span className="text-[15px] text-title">{stay.checkIn && stay.checkOut ? `${f.day(stay.checkIn)} – ${f.day(stay.checkOut)}` : t("Add dates")}</span>
        </button>
        <button type="button" onClick={() => setOpen("guests")} aria-label={t("Guests")} className="flex flex-col gap-0.5 border-l border-line px-4 py-3 text-left">
          <span className="text-[13px] text-muted">{t("Guests")}</span>
          <span className="truncate text-[15px] text-title">{f.guests(stay.rooms, stay.rooms.length > 1)}</span>
        </button>
      </div>
      {open === "dates" ? <DatePickerOverlay mode="popover" open onClose={close} checkIn={stay.checkIn} checkOut={stay.checkOut} /> : null}
      {open === "guests" ? <GuestPickerOverlay mode="popover" open onClose={close} rooms={stay.rooms} /> : null}
    </div>
  );
}

/** Phones: total and Continue, fixed at the bottom once a room is chosen. */
export function MobileTotalBar() {
  const { money } = useMoney();
  const t = useT();
  const f = useFmt();
  const stay = useStay();
  const note = usePaymentNote();
  const { data: quote, error, cart } = useCartQuote();
  const go = useContinueFromStay();
  const selected = roomsSelected(cart.selections);
  if (selected === 0) return null;
  const ready = selected === stay.rooms.length && !!quote && !error;
  return (
    <>
      <div className="h-24 lg:hidden" aria-hidden />
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-4 bg-inverse px-5 py-4 text-on-inverse lg:hidden">
        <div className="min-w-0">
          <p className="text-xl font-medium tabular-nums">{quote && ready ? money(quote.total) : t("{done} of {all} rooms", { done: selected, all: stay.rooms.length })}</p>
          <p className="truncate text-[12px] text-white/70">
            {f.nights(stay.nights)} · {t("incl. taxes")} · {note.split(" · ")[0]}
          </p>
        </div>
        <Button size="lg" onClick={go} disabled={!ready}>
          {t("Continue")}
        </Button>
      </div>
    </>
  );
}

/** A check-in / check-out tile on the checkout card; clicking it opens the dates. */
function DateTile({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: ${value}`}
      className="group flex flex-col items-start rounded-lg border border-transparent bg-inverse-raised px-3 py-2.5 text-left transition-colors hover:border-white/40"
    >
      <span className="flex w-full items-center justify-between gap-2 text-[13px] text-white/70">
        {label}
        <Icon name="calendar" size={13} className="text-white/50 group-hover:text-white/80" />
      </span>
      <span className="text-[14px]">{value}</span>
    </button>
  );
}

/**
 * Add-ons and checkout: the stay, the price, the coupon and what is due now.
 * Dates, guests and location change right here: the chosen room is kept where it still
 * fits and re-priced, so the guest doesn't start over.
 */
export function CheckoutSummary({ plan, action, footer }: { plan?: PaymentPlan; action?: ReactNode; footer?: ReactNode }) {
  const { money } = useMoney();
  const t = useT();
  const f = useFmt();
  const { property, href } = useEngine();
  const stay = useStay();
  const { data: quote, error, isFetching } = useCartQuote();
  const { open, setOpen, close } = usePickers();
  const [locations, setLocations] = useState(false);
  const wa = property.contact.whatsapp?.replace(/\D/g, "");
  return (
    <aside aria-label={t("Booking summary")} className="flex flex-col gap-4 rounded-[18px] bg-inverse p-6 text-on-inverse">
      <div className="flex items-center gap-3">
        <Photo photo={property.photos[0]} alt={property.name} className="size-[72px] shrink-0 rounded-lg" sizes="72px" />
        <div className="min-w-0">
          <p className="truncate text-[16px] font-medium">{property.name}</p>
          <p className="text-[14px] text-white/75">
            {property.city}
            {property.hasOtherLocations ? (
              <>
                {" · "}
                <button type="button" onClick={() => setLocations(true)} className="text-[#93b4ff] transition-opacity hover:opacity-75">
                  {t("Change")}
                </button>
              </>
            ) : null}
          </p>
        </div>
      </div>
      {stay.checkIn && stay.checkOut ? (
        <div className="grid grid-cols-2 gap-2">
          <DateTile label={t("Check-in")} value={`${f.weekday(stay.checkIn)} · ${f.time(property.policies.checkInTime)}`} onClick={() => setOpen("dates")} />
          <DateTile label={t("Check-out")} value={`${f.weekday(stay.checkOut)} · ${f.time(property.policies.checkOutTime)}`} onClick={() => setOpen("dates")} />
        </div>
      ) : null}
      <p className="text-[14px] text-white/80">
        {f.guests(stay.rooms, stay.rooms.length > 1)} · {f.nights(stay.nights)} ·{" "}
        <button type="button" onClick={() => setOpen("guests")} className="text-[#93b4ff] transition-opacity hover:opacity-75">
          {t("Edit")}
        </button>
      </p>
      {open === "dates" ? <DatePickerOverlay open keepRooms onClose={close} checkIn={stay.checkIn} checkOut={stay.checkOut} /> : null}
      {open === "guests" ? <GuestPickerOverlay open keepRooms onClose={close} rooms={stay.rooms} /> : null}
      {locations ? <LocationOverlay onClose={() => setLocations(false)} /> : null}
      <div className="border-t border-inverse-line pt-4">
        {error && !isFetching ? (
          <div className="flex flex-col gap-2 text-[14px]">
            <p className="text-[#fca5a5]">{apiErrorMessage(error)}</p>
            <Link href={`${href("/")}#rooms`} className="self-start text-[#93b4ff] transition-opacity hover:opacity-75">
              {t("Choose another room")}
            </Link>
          </div>
        ) : quote ? (
          <div className="flex flex-col gap-3">
            <PriceLines quote={quote} dark />
            <div className="flex items-baseline justify-between pt-1">
              <span className="flex items-center gap-2 text-lg font-medium">
              <Icon name="card" size={17} className="text-white/70" />
              {t("Total")}
            </span>
              <span className="text-2xl font-medium tabular-nums">{money(quote.total)}</span>
            </div>
          </div>
        ) : (
          <Skeleton className="h-24 rounded-lg opacity-20" />
        )}
      </div>
      {property.promoEnabled ? <Coupon quote={quote} /> : null}
      {plan && quote && plan.payNow < quote.total ? (
        <div className="flex flex-col gap-1.5 rounded-lg bg-inverse-raised px-4 py-3">
          <div className="flex justify-between text-[16px] font-medium">
            <span>{t("Due now")}</span>
            <span className="tabular-nums">{money(plan.payNow)}</span>
          </div>
          <div className="flex justify-between text-[14px] text-white/75">
            <span>{t("Due at property")}</span>
            <span className="tabular-nums">{money(plan.dueAtHotel)}</span>
          </div>
        </div>
      ) : null}
      {action}
      {footer}
      {wa ? (
        <p className="text-[13px] text-white/70">
          {t("Questions?")}{" "}
          <a href={`${WHATSAPP_URL}/${wa}`} target="_blank" rel="noopener noreferrer" className="text-[#93b4ff] hover:opacity-75 transition-opacity">
            {t("Chat on WhatsApp")}
          </a>
        </p>
      ) : null}
    </aside>
  );
}

function Coupon({ quote }: { quote?: Quote }) {
  const t = useT();
  const dispatch = useAppDispatch();
  const { property } = useEngine();
  const applied = useAppSelector((s) => s.cart.promoCode);
  const [code, setCode] = useState(applied ?? "");
  const promo = quote?.promo;
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch(promoSet(code.trim() ? code.trim().toUpperCase() : null));
        }}
      >
        <label className="sr-only" htmlFor="coupon">
          {t("Coupon code")}
        </label>
        <input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t("Coupon code")}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-inverse-line bg-inverse-raised px-3 text-[14px] text-white uppercase placeholder:text-white/50 placeholder:normal-case focus:border-white/70 focus:outline-none"
        />
        <button type="submit" className="min-h-11 rounded-lg bg-white px-4 text-[14px] font-medium text-title hover:bg-white/90">
          {t("Apply")}
        </button>
      </form>
      {promo ? <p className={cn("text-[13px]", promo.applied ? "text-[#4ade80]" : "text-[#fca5a5]")}>{promo.message}</p> : null}
      {property.offers?.length && !promo?.applied ? (
        <div className="flex flex-wrap gap-2">
          {property.offers.map((o) => (
            <button
              key={o.code}
              type="button"
              onClick={() => {
                setCode(o.code);
                dispatch(promoSet(o.code));
              }}
              className="rounded-md border border-dashed border-white/40 px-2.5 py-1 text-[12px] text-white/90 hover:border-white"
              title={o.text}
            >
              {o.code} · {o.text}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}


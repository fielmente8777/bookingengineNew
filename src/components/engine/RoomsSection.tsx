"use client";

/**
 * "Choose your stay": one card per room type with its rate plans underneath, as in the design,
 * and every state of the search: no dates yet, loading, a date problem, an error, sold out
 * (other dates, other properties, ask the host), and bookings paused.
 */
import { useMemo, useState } from "react";
import type { AvailabilityResponse, RatePlan, RoomAvailability } from "@/types/engine";
import { useEngine } from "@/hooks/useEngine";
import { useAvailability, useStay } from "@/hooks/useStay";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { datesChosen, guestsChosen } from "@/store/slices/search";
import { quantitySet, roomsSelected, selectionsCleared } from "@/store/slices/cart";
import { apiErrorCode, apiErrorMessage } from "@/services/api/errors";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { PricingCalculator } from "@/lib/pricing";
import { useMoney } from "@/i18n/useMoney";
import { addDays } from "@/lib/dates";
import { fits, spreadGuests } from "@/lib/occupancy";
import { cn } from "@/lib/cn";
import { WHATSAPP_URL } from "@/config";
import { Button, ButtonLink, Chip } from "../ui/Button";
import { Stepper } from "../ui/Form";
import { Icon, amenityIcon } from "../ui/Icon";
import { Card, Notice, Skeleton } from "../ui/Surface";
import { Photo } from "./Photo";
import { GalleryOverlay } from "./GalleryOverlay";
import { RoomDetailsOverlay } from "./RoomDetailsOverlay";
import { LocationOverlay } from "./LocationOverlay";

export function RoomsSection() {
  const t = useT();
  const f = useFmt();
  const { property } = useEngine();
  const dispatch = useAppDispatch();
  const { data, error, isLoading, isFetching, refetch, skipped, stay } = useAvailability();

  const header = (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="flex items-center gap-2.5 text-[22px] font-medium tracking-[-0.01em] text-title">
        <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-link">
          <Icon name="bed" size={18} />
        </span>
        {t("Choose your stay")}
      </h2>
      {stay.checkIn && stay.checkOut ? (
        <span className="text-muted">
          {f.range(stay.checkIn, stay.checkOut)} · {f.nights(stay.nights)} · {f.guests(stay.rooms)}
        </span>
      ) : null}
    </div>
  );

  let body: React.ReactNode;
  if (!property.bookingsEnabled) {
    body = <BookingsPaused />;
  } else if (skipped) {
    body = <Notice icon="calendar">{t("Choose your dates and guests to see rooms and prices.")}</Notice>;
  } else if (isLoading || (isFetching && !data)) {
    body = (
      <div className="flex flex-col gap-4" aria-busy>
        <span className="sr-only">{t("Finding your next stay…")}</span>
        <Skeleton className="h-64 rounded-[14px]" />
        <Skeleton className="h-64 rounded-[14px]" />
      </div>
    );
  } else if (error) {
    const code = apiErrorCode(error);
    if (code === "MIN_STAY" && stay.checkIn) {
      const nights = Number(/(\d+) nights/.exec(apiErrorMessage(error))?.[1] ?? 2);
      body = (
        <Notice icon="calendar" title={t("Stay a little longer")}>
          <p>{apiErrorMessage(error)}</p>
          <div className="mt-3">
            <Button variant="outline" size="sm" onClick={() => dispatch(datesChosen({ checkIn: stay.checkIn!, checkOut: addDays(stay.checkIn!, nights) }))}>
              {t("Search {n} nights", { n: nights })}
            </Button>
          </div>
        </Notice>
      );
    } else if (code === "INVALID_DATES" || code === "INVALID_GUESTS") {
      body = (
        <Notice tone="danger" title={t("Let's fix the search")}>
          {apiErrorMessage(error)}
        </Notice>
      );
    } else {
      body = (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-lg font-medium text-title">{t("We couldn't load the rooms.")}</p>
          <p className="text-body">{t("Your dates and guests are saved. Check your connection and try again. You have not been charged.")}</p>
          <Button variant="outline" icon="refresh" onClick={() => refetch()} loading={isFetching}>
            {t("Try again")}
          </Button>
        </Card>
      );
    }
  } else if (data) {
    const open = data.rooms.filter((r) => r.unitsLeft > 0);
    const sold = data.rooms.filter((r) => r.unitsLeft === 0);
    body = open.length ? (
      <div className="flex flex-col gap-4">
        {open.map((item) => (
          <RoomCard key={item.room.id} item={item} />
        ))}
        {sold.map((item) => (
          <RoomCard key={item.room.id} item={item} />
        ))}
      </div>
    ) : (
      <SoldOut data={data} />
    );
  }

  return (
    <section id="rooms" aria-label={t("Choose your stay")} className="flex scroll-mt-24 flex-col gap-3.5">
      {header}
      {body}
    </section>
  );
}

function BookingsPaused() {
  const t = useT();
  const { property, href } = useEngine();
  const wa = property.contact.whatsapp?.replace(/\D/g, "");
  return (
    <Card className="flex flex-col items-start gap-3">
      <p className="text-lg font-medium text-title">{t("Direct bookings are paused for this property.")}</p>
      <p className="text-body">{t("Please contact the hotel to book your stay.")}</p>
      <div className="flex flex-wrap gap-3">
        {property.contact.phone ? (
          <ButtonLink href={`tel:${property.contact.phone}`} external variant="outline" icon="phone">
            {t("Call the hotel")}
          </ButtonLink>
        ) : null}
        {wa ? (
          <ButtonLink href={`${WHATSAPP_URL}/${wa}`} external variant="success" icon="whatsapp">
            {t("Ask the host on WhatsApp")}
          </ButtonLink>
        ) : null}
        {property.enquiriesEnabled ? (
          <ButtonLink href={href("/enquiry")} variant="outline" icon="mail">
            {t("Send an enquiry")}
          </ButtonLink>
        ) : null}
      </div>
    </Card>
  );
}

/** Design state B: no rooms for these dates, so offer the next best thing. */
function SoldOut({ data }: { data: AvailabilityResponse }) {
  const t = useT();
  const f = useFmt();
  const dispatch = useAppDispatch();
  const { property } = useEngine();
  const [locations, setLocations] = useState(false);
  const wa = property.contact.whatsapp?.replace(/\D/g, "");
  return (
    <Card className="flex flex-col gap-4">
      <p className="text-xs font-medium tracking-wide text-link uppercase">{t("Sold out for these dates")}</p>
      <h3 className="text-xl font-medium text-title">{t("No rooms {range} — here's the next best thing", { range: f.range(data.checkIn, data.checkOut) })}</h3>
      {data.alternatives.length ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {data.alternatives.map((alt) => (
            <button
              key={alt.checkIn}
              type="button"
              onClick={() => dispatch(datesChosen(alt))}
              className="rounded-[10px] border border-line px-4 py-3 text-left hover:border-primary hover:bg-primary-soft"
            >
              <span className="block font-medium text-title">{f.range(alt.checkIn, alt.checkOut)}</span>
              <span className="text-[13px] text-link">{t("See rooms")}</span>
            </button>
          ))}
        </div>
      ) : null}
      {property.hasOtherLocations ? (
        <button type="button" onClick={() => setLocations(true)} className="flex items-center justify-between rounded-[10px] border border-line px-4 py-3 text-left hover:border-title">
          <span className="text-title">{t("Our other properties may have rooms on your dates")}</span>
          <span className="flex items-center gap-1 text-link">
            {t("See")} <Icon name="arrow-right" size={14} />
          </span>
        </button>
      ) : null}
      {wa ? (
        <div>
          <ButtonLink
            href={`${WHATSAPP_URL}/${wa}?text=${encodeURIComponent(`Hello, do you have rooms ${data.checkIn} to ${data.checkOut}?`)}`}
            external
            variant="success"
            icon="whatsapp"
          >
            {t("Ask the host on WhatsApp")}
          </ButtonLink>
        </div>
      ) : null}
      {locations ? <LocationOverlay onClose={() => setLocations(false)} /> : null}
    </Card>
  );
}

function RoomCard({ item }: { item: RoomAvailability }) {
  const t = useT();
  const f = useFmt();
  const { room, unitsLeft } = item;
  const [photo, setPhoto] = useState(0);
  const [gallery, setGallery] = useState(false);
  const [details, setDetails] = useState(false);
  const soldOut = unitsLeft === 0;
  const photos = room.photos;
  const amenities = room.amenities.flat().slice(0, 6);
  return (
    <article id={`room-${room.id}`} className={cn("overflow-hidden rounded-[14px] border border-line", soldOut && "opacity-70")}>
      <div className="grid md:grid-cols-[340px_minmax(0,1fr)]">
        <div className="relative p-3 pb-0 md:pr-0 md:pb-3">
          <button type="button" onClick={() => photos.length && setGallery(true)} className="group block h-full w-full overflow-hidden rounded-xl" aria-label={t("View photos of {name}", { name: room.name })}>
            <Photo photo={photos[photo]} alt={room.name} className="aspect-[3/2] h-full w-full md:aspect-auto md:min-h-[230px]" sizes="(min-width: 768px) 340px, 100vw" rounded="rounded-xl" zoom />
            {photos.length ? (
              <span className="absolute top-5 right-5 flex items-center gap-1 rounded-md bg-white/90 px-2 py-1 text-[12px] text-title opacity-0 transition-opacity group-hover:opacity-100">
                <Icon name="images" size={13} /> {t("View all {n} photos", { n: photos.length })}
              </span>
            ) : null}
          </button>
          {photos.length > 1 ? (
            <div className="absolute bottom-3 left-6 flex items-center gap-1 rounded-md bg-inverse/80 px-1 text-[12px] text-white md:bottom-6">
              <button type="button" onClick={() => setPhoto((photo - 1 + photos.length) % photos.length)} aria-label={t("Previous photo")} className="grid size-7 place-items-center">
                <Icon name="chevron-left" size={14} />
              </button>
              <span className="tabular-nums">
                {photo + 1} / {photos.length}
              </span>
              <button type="button" onClick={() => setPhoto((photo + 1) % photos.length)} aria-label={t("Next photo")} className="grid size-7 place-items-center">
                <Icon name="chevron-right" size={14} />
              </button>
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="text-[20px] font-medium text-title">{room.name}</h3>
            {soldOut ? (
              <span className="text-[13px] text-danger-text">
                {item.nextAvailable ? t("Sold out · next free {date}", { date: f.day(item.nextAvailable) }) : t("Sold out for your dates")}
              </span>
            ) : unitsLeft <= 3 ? (
              <span className="text-[13px] text-warning">{unitsLeft === 1 ? t("Only 1 left for your dates") : t("Only {n} left for your dates", { n: unitsLeft })}</span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 text-[13px]">
            {room.beds ? (
              <span className="flex items-center gap-1 rounded-md bg-chip px-2.5 py-1 text-title">
                <Icon name="bed" size={13} /> {room.beds}
              </span>
            ) : null}
            <span className="flex items-center gap-1 rounded-md bg-primary-soft px-2.5 py-1 text-link">
              <Icon name="users" size={13} /> {t("Up to {n} guests", { n: room.maxOccupancy })}
            </span>
            {room.sizeSqm ? <span className="rounded-md bg-chip px-2.5 py-1 text-title">{room.sizeSqm} m²</span> : null}
            {room.tag ? <span className="rounded-md bg-chip px-2.5 py-1 text-title">{room.tag}</span> : null}
          </div>
          {amenities.length ? (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] text-body sm:grid-cols-3">
              {amenities.map((a) => (
                <li key={a} className="flex items-start gap-1.5">
                  <Icon name={amenityIcon(a)} size={14} className="mt-0.5 text-muted" />
                  {a}
                </li>
              ))}
            </ul>
          ) : null}
          <button type="button" onClick={() => setDetails(true)} className="self-start text-[13px] text-link hover:opacity-75 transition-opacity">
            {t("Room details & all amenities")}
          </button>
        </div>
      </div>
      {!soldOut ? (
        <div className="border-t border-line-soft">
          {item.ratePlans.map((rate) => (
            <RateRow key={rate.id} item={item} rate={rate} />
          ))}
        </div>
      ) : null}
      {gallery ? <GalleryOverlay open onClose={() => setGallery(false)} photos={photos} title={room.name} start={photo} /> : null}
      {details ? <RoomDetailsOverlay room={room} onClose={() => setDetails(false)} /> : null}
    </article>
  );
}

function RateRow({ item, rate }: { item: RoomAvailability; rate: RatePlan }) {
  const { money } = useMoney();
  const t = useT();
  const dispatch = useAppDispatch();
  const stay = useStay();
  const { property } = useEngine();
  const selections = useAppSelector((s) => s.cart.selections);
  const calc = useMemo(() => new PricingCalculator(property.taxSlabs, property.extrasTaxRate), [property.taxSlabs, property.extrasTaxRate]);

  const qty = selections.find((s) => s.roomTypeId === item.room.id && s.ratePlanId === rate.id)?.qty ?? 0;
  const others = selections.filter((s) => !(s.roomTypeId === item.room.id && s.ratePlanId === rate.id) && s.qty > 0);
  const sameRoomOthers = others.filter((s) => s.roomTypeId === item.room.id).reduce((n, s) => n + s.qty, 0);
  const othersTotal = roomsSelected(others);
  // as many as are left, within the hotel's online limit
  const max = Math.max(0, Math.min(item.unitsLeft - sameRoomOthers, property.limits.maxRooms - othersTotal));
  const group = stay.rooms.find((g) => fits(item.room, g));
  const tooSmall = !group && stay.rooms.length === 1 && stay.guests.adults + stay.guests.children > item.room.maxOccupancy * Math.max(1, item.unitsLeft);
  const price = calc.roomStay(rate, group ?? stay.rooms[0]);
  const nights = Math.max(1, rate.nightly.length);
  const perNight = Math.round(price.subtotal / nights);
  const taxPerNight = Math.round(price.tax / nights);
  const strikePerNight = price.strikeSubtotal && price.strikeSubtotal > price.subtotal ? Math.round(price.strikeSubtotal / nights) : null;
  const free = rate.cancellation.refundable && !!rate.cancellation.freeUntil;

  /** Sets how many rooms of this rate; the search's rooms follow, with the guests spread over them. */
  function set(next: number, keepOthers: boolean) {
    const kept = keepOthers ? others : [];
    const total = roomsSelected(kept) + next;
    if (total > 0 && total !== stay.rooms.length) {
      dispatch(guestsChosen(spreadGuests(stay.rooms, total)));
      for (const s of kept) dispatch(quantitySet(s));
    } else if (!keepOthers) {
      dispatch(selectionsCleared());
    }
    dispatch(quantitySet({ roomTypeId: item.room.id, ratePlanId: rate.id, qty: next }));
  }

  return (
    <div className={cn("flex flex-col gap-4 border-b border-line-soft px-5 py-4 last:border-b-0 sm:flex-row sm:items-stretch sm:justify-between", qty > 0 && "border-l-[3px] border-l-primary bg-primary-soft")}>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="flex flex-wrap items-center gap-2 text-[16px] text-title">
          {rate.name}
          {qty > 0 ? <Chip>{t("Selected")}</Chip> : rate.badge ? <Chip tone="neutral">{rate.badge}</Chip> : null}
        </p>
        <p className={cn("flex items-center gap-1.5 text-[13px] font-medium", free ? "text-success-text" : "text-title")}>
          <Icon name={free ? "check-circle" : "ban"} size={14} className={free ? "" : "text-muted"} />
          {free ? t("Free cancellation") : t("Non-refundable rate")}
        </p>
        {rate.cancellation.text ? (
          <p className="line-clamp-2 max-w-[52ch] text-[13px] text-body" title={rate.cancellation.text}>
            {rate.cancellation.text}
          </p>
        ) : null}
        {tooSmall ? <p className="text-[13px] text-danger-text">{t("Fits up to {n} guests — too small for your group", { n: item.room.maxOccupancy })}</p> : null}
      </div>
      {/* price on top, the button (or how many rooms) under it */}
      <div className="flex shrink-0 flex-col gap-3 sm:w-[224px] sm:items-end sm:justify-between">
        <div className="flex items-baseline justify-between gap-3 sm:flex-col sm:items-end sm:gap-0">
          <div className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
            {strikePerNight ? <span className="text-[12px] text-hint line-through">{money(strikePerNight)}</span> : null}
            <span className="text-[22px] leading-tight font-medium text-title tabular-nums">{money(perNight)}</span>
          </div>
          <span className="text-[12px] whitespace-nowrap text-muted">{taxPerNight ? t("+{tax} taxes & fees / night", { tax: money(taxPerNight) }) : t("per night")}</span>
        </div>
        {qty > 0 ? (
          <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-card py-1.5 pr-1.5 pl-2.5">
            <span className="flex items-center gap-1.5 text-[13px] whitespace-nowrap text-body">
              <Icon name="bed" size={15} />
              {qty === 1 ? t("1 room") : t("{n} rooms", { n: qty })}
            </span>
            <Stepper label={t("Rooms of {name}", { name: `${item.room.name}, ${rate.name}` })} value={qty} min={0} max={Math.max(qty, max)} size="sm" onChange={(v) => set(v, true)} />
          </div>
        ) : (
          <Button block onClick={() => set(Math.min(Math.max(1, stay.rooms.length - othersTotal), max), othersTotal < stay.rooms.length)} disabled={max === 0 || tooSmall}>
            {t("Select")}
          </Button>
        )}
      </div>
    </div>
  );
}

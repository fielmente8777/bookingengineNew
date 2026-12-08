"use client";

import { useMemo } from "react";
import { useAppSelector } from "@/store/hooks";
import { encodeRooms, guestProblems, guestSummary, totals } from "@/lib/occupancy";
import { formatRange, nightsBetween } from "@/lib/dates";
import { useEngine } from "./useEngine";
import { useGetAvailabilityQuery, useGetExtrasQuery, useGetQuoteQuery } from "@/services/api/engineApi";
import type { QuoteRequest } from "@/types/engine";

/** The searched stay with everything screens print about it. */
export function useStay() {
  const search = useAppSelector((s) => s.search);
  return useMemo(() => {
    const { checkIn, checkOut, rooms } = search;
    const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
    const guests = totals(rooms);
    return {
      checkIn,
      checkOut,
      rooms,
      nights,
      guests,
      hasDates: !!checkIn && !!checkOut && nights > 0,
      guestsOk: guestProblems(rooms).length === 0,
      roomsParam: encodeRooms(rooms),
      guestText: guestSummary(rooms),
      guestTextNoRooms: guestSummary(rooms, { withRooms: false }),
      rangeText: checkIn && checkOut ? formatRange(checkIn, checkOut) : "",
      shortRangeText: checkIn && checkOut ? formatRange(checkIn, checkOut, false) : "",
      nightsText: `${nights} ${nights === 1 ? "night" : "nights"}`,
    };
  }, [search]);
}

/** Live availability for the searched stay. Skipped until dates and guests are complete. */
export function useAvailability() {
  const { ids, property } = useEngine();
  const stay = useStay();
  const skip = !stay.hasDates || !stay.guestsOk || !property.bookingsEnabled;
  const result = useGetAvailabilityQuery(
    { hid: ids.hid, checkIn: stay.checkIn ?? "", checkOut: stay.checkOut ?? "", rooms: stay.roomsParam },
    { skip },
  );
  return { ...result, skipped: skip, stay };
}

/** The server's price for the cart, re-asked whenever the cart changes. */
export function useCartQuote() {
  const { ids } = useEngine();
  const stay = useStay();
  const cart = useAppSelector((s) => s.cart);
  const request: QuoteRequest | null = useMemo(() => {
    if (!stay.checkIn || !stay.checkOut || cart.selections.length === 0) return null;
    return {
      hid: ids.hid,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      rooms: stay.rooms,
      selections: [...cart.selections].sort((a, b) => (a.roomTypeId + a.ratePlanId).localeCompare(b.roomTypeId + b.ratePlanId)),
      extras: [...cart.extras].sort(),
      promoCode: cart.promoCode ?? undefined,
    };
  }, [ids.hid, stay.checkIn, stay.checkOut, stay.rooms, cart.selections, cart.extras, cart.promoCode]);
  const result = useGetQuoteQuery(request ?? ({} as QuoteRequest), { skip: !request });
  return { ...result, request, stay, cart };
}

export function useExtras() {
  const { ids } = useEngine();
  return useGetExtrasQuery({ hid: ids.hid });
}

"use client";

/** Dates, counts and guest summaries in the guest's language (Intl), never hand-built English. */
import { useMemo } from "react";
import type { ISODate, RoomGuests } from "@/types/engine";
import { useI18n } from "./I18nProvider";
import { LANGUAGES } from "./languages";

const utc = (iso: ISODate) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

export function useFmt() {
  const { lang, t } = useI18n();
  return useMemo(() => {
    const locale = LANGUAGES.find((l) => l.code === lang)?.html ?? "en-IN";
    const dm = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
    const wdm = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    const dmy = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const plural = (n: number, one: string, many: string) => t(n === 1 ? one : many, { n });
    return {
      /** "18 Mar" */
      day: (iso: ISODate) => dm.format(utc(iso)),
      /** "Wed, 18 Mar" */
      weekday: (iso: ISODate) => wdm.format(utc(iso)),
      /** "18 Mar 2026" */
      date: (iso: ISODate) => dmy.format(utc(iso)),
      /** "18 Mar → 19 Mar" */
      range: (a: ISODate, b: ISODate) => `${dm.format(utc(a))} → ${dm.format(utc(b))}`,
      nights: (n: number) => plural(n, "1 night", "{n} nights"),
      rooms: (n: number) => plural(n, "1 room", "{n} rooms"),
      adults: (n: number) => plural(n, "1 adult", "{n} adults"),
      children: (n: number) => plural(n, "1 child", "{n} children"),
      infants: (n: number) => plural(n, "1 infant", "{n} infants"),
      /** "2 adults, 1 child, 1 infant" */
      guests: (rooms: RoomGuests[], withRooms = false) => {
        const a = rooms.reduce((s, r) => s + r.adults, 0);
        const c = rooms.reduce((s, r) => s + r.children, 0);
        const i = rooms.reduce((s, r) => s + r.infants, 0);
        const parts = [plural(a, "1 adult", "{n} adults")];
        if (c) parts.push(plural(c, "1 child", "{n} children"));
        if (i) parts.push(plural(i, "1 infant", "{n} infants"));
        if (withRooms) parts.unshift(plural(rooms.length, "1 room", "{n} rooms"));
        return parts.join(", ");
      },
      /** "2:00 PM" from "14:00" */
      time: (hhmm: string) => {
        const [h, m] = hhmm.split(":").map(Number);
        return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
      },
    };
  }, [lang, t]);
}

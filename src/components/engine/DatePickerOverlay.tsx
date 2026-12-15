"use client";

/**
 * Design screen 09 · Choose your dates.
 * Past days are disabled, fully booked nights are struck through (from the hotel's
 * calendar), a check-in date's minimum stay is enforced, and a stay can't run across
 * a fully booked night. The check-out day itself may be a booked day.
 */
import { useMemo, useState } from "react";
import type { ISODate } from "@/types/engine";
import { useEngine } from "@/hooks/useEngine";
import { useAppDispatch } from "@/store/hooks";
import { datesChosen, stayEdited } from "@/store/slices/search";
import { useGetCalendarQuery } from "@/services/api/engineApi";
import {
  addDays,
  formatDayLong,
  formatDayShort,
  monthGrid,
  monthLabel,
  monthOf,
  nightsBetween,
  shiftMonth,
  stayNights,
  todayIn,
} from "@/lib/dates";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/I18nProvider";
import { Notice } from "../ui/Surface";
import { PickerFrame } from "./PickerFrame";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
/** The band joining check-in to check-out. */
const BAND = "color-mix(in srgb, var(--color-primary) 12%, transparent)";

export function DatePickerOverlay({
  open,
  onClose,
  checkIn: initialIn,
  checkOut: initialOut,
  mode = "dialog",
  align,
  keepRooms,
  onApply,
}: {
  /** Set: the dates go here instead of the page's search (the booking chat asks with them). */
  onApply?: (checkIn: ISODate, checkOut: ISODate) => void;
  /** Checkout: keep the chosen rooms (the server re-prices them), instead of going back to choose again. */
  keepRooms?: boolean;
  mode?: "popover" | "dialog";
  align?: "start" | "end";
  open: boolean;
  onClose: () => void;
  checkIn: ISODate | null;
  checkOut: ISODate | null;
}) {
  const t = useT();
  const { property, ids } = useEngine();
  const dispatch = useAppDispatch();
  const today = todayIn(property.timezone);
  const [start, setStart] = useState<ISODate | null>(initialIn);
  const [end, setEnd] = useState<ISODate | null>(initialOut);
  const [view, setView] = useState(() => monthOf(initialIn ?? today));
  const [problem, setProblem] = useState<string | null>(null);

  const grid = useMemo(() => monthGrid(view.year, view.month0), [view]);
  const from = grid.flat().find(Boolean)!;
  const to = [...grid.flat()].reverse().find(Boolean)!;
  // Ask a little past the month, so a stay ending next month can be checked too.
  const calendar = useGetCalendarQuery({ hid: ids.hid, from, to: addDays(to, 31) }, { skip: !open });
  const byDate = useMemo(() => new Map((calendar.data ?? []).map((d) => [d.date, d])), [calendar.data]);

  const isClosed = (d: ISODate) => byDate.get(d)?.available === false;
  const minNights = start ? (byDate.get(start)?.minNights ?? 1) : 1;
  const nights = start && end ? nightsBetween(start, end) : 0;
  const tooShort = !!start && !!end && nights < minNights;
  const tooLong = nights > property.limits.maxNights;
  const atMinMonth = view.year * 12 + view.month0 <= monthOf(today).year * 12 + monthOf(today).month0;

  function pick(day: ISODate) {
    setProblem(null);
    if (!start || end || day <= start) {
      if (isClosed(day)) {
        setProblem(t("That night is fully booked. Choose another check-in date."));
        return;
      }
      setStart(day);
      setEnd(null);
      return;
    }
    const blocked = stayNights(start, day).find(isClosed);
    if (blocked) {
      setProblem(t("{date} is fully booked, so a stay can't run across it.", { date: formatDayShort(blocked) }));
      return;
    }
    setEnd(day);
  }

  function apply() {
    if (!start || !end) return;
    if (onApply) {
      onApply(start, end);
      onClose();
      return;
    }
    dispatch(keepRooms ? stayEdited({ checkIn: start, checkOut: end }) : datesChosen({ checkIn: start, checkOut: end }));
    onClose();
  }

  const navBtn =
    "grid size-8 place-items-center rounded-full text-title transition-colors hover:bg-chip disabled:text-hint disabled:hover:bg-transparent";

  return (
    <PickerFrame mode={mode} align={align} onClose={onClose} title={t("Choose your dates")}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <button type="button" className={navBtn} onClick={() => setView(shiftMonth(view.year, view.month0, -1))} disabled={atMinMonth} aria-label={t("Previous month")}>
            <Icon name="chevron-left" size={16} />
          </button>
          <h2 className="text-[15px] font-semibold text-title" aria-live="polite">
            {monthLabel(view.year, view.month0)}
          </h2>
          <button type="button" className={navBtn} onClick={() => setView(shiftMonth(view.year, view.month0, 1))} aria-label={t("Next month")}>
            <Icon name="chevron-right" size={16} />
          </button>
        </div>

        <table className="w-full table-fixed border-collapse" role="grid" aria-label={monthLabel(view.year, view.month0)}>
          <thead>
            <tr>
              {WEEK.map((d, i) => (
                <th key={i} scope="col" className="pb-1.5 text-[11px] font-medium text-muted">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((week, w) => (
              <tr key={w}>
                {week.map((day, i) => {
                  if (!day) return <td key={i} />;
                  const past = day < today;
                  const closed = !past && isClosed(day);
                  const isStart = day === start;
                  const isEnd = day === end;
                  const between = !!start && !!end && day > start && day < end;
                  const label = `${formatDayLong(day)}${past ? ", unavailable" : closed ? ", fully booked" : ""}${isStart ? ", check-in" : isEnd ? ", check-out" : ""}`;
                  return (
                    <td key={i} className="p-0 py-0.5" style={between ? { background: BAND } : isStart && end ? { background: `linear-gradient(to right, transparent 50%, ${BAND} 50%)` } : isEnd ? { background: `linear-gradient(to left, transparent 50%, ${BAND} 50%)` } : undefined}>
                      <button
                        type="button"
                        onClick={() => pick(day)}
                        disabled={past}
                        aria-label={label}
                        aria-pressed={isStart || isEnd || between}
                        className={cn(
                          "mx-auto flex size-9 items-center justify-center rounded-full text-[13px] tabular-nums transition-colors",
                          isStart || isEnd
                            ? "bg-primary font-semibold text-on-primary"
                            : between
                              ? "font-medium text-title hover:bg-white/70"
                              : past
                                ? "text-hint/70"
                                : closed
                                  ? "text-danger-text line-through hover:bg-chip"
                                  : day === today
                                    ? "font-semibold text-title ring-1 ring-line hover:bg-primary-soft"
                                    : "font-medium text-title hover:bg-primary-soft",
                        )}
                      >
                        {Number(day.slice(8))}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        {minNights > 1 ? (
          <Notice tone="info" icon="calendar" title={t("Stay a little longer")}>
            {t("A minimum stay of {n} nights applies to these dates.", { n: minNights })}
          </Notice>
        ) : null}
        {tooLong ? <Notice tone="danger">{t("Stays can be up to {n} nights. For longer stays, send the hotel an enquiry.", { n: property.limits.maxNights })}</Notice> : null}

        <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-line text-[13px]">
          <div className="flex flex-col gap-0.5 px-3 py-2">
            <span className="text-muted">{t("Check-in")}</span>
            <span className="font-medium text-title">{start ? formatDayShort(start) : t("Choose a date")}</span>
          </div>
          <div className="flex flex-col gap-0.5 border-l border-line px-3 py-2">
            <span className="text-muted">{t("Check-out")}</span>
            <span className="font-medium text-title">{end ? formatDayShort(end) : start ? t("Choose a date") : "—"}</span>
          </div>
        </div>

        <Button block onClick={apply} disabled={!start || !end || tooShort || tooLong}>
          {!start || !end
            ? start
              ? t("Choose your check-out date")
              : t("Choose your check-in date")
            : tooShort
              ? t("Choose at least {n} nights", { n: minNights })
              : t(nights === 1 ? "Apply dates · 1 night" : "Apply dates · {n} nights", { n: nights })}
        </Button>
        <p className="text-center text-[11px] text-muted">
          {t("Past dates unavailable · Struck-through dates sold out")} · {t("Times are shown in the hotel's local time.")}
        </p>
      </div>
    </PickerFrame>
  );
}

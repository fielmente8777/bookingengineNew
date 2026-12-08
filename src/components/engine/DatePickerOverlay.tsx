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
import { datesChosen } from "@/store/slices/search";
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

export function DatePickerOverlay({
  open,
  onClose,
  checkIn: initialIn,
  checkOut: initialOut,
  mode = "dialog",
  align,
}: {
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
    dispatch(datesChosen({ checkIn: start, checkOut: end }));
    onClose();
  }

  return (
    <PickerFrame mode={mode} align={align} onClose={onClose} title={t("Choose your dates")}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            className="grid size-10 place-items-center rounded-md border border-primary-soft-line bg-primary-soft text-link disabled:bg-chip disabled:text-hint"
            onClick={() => setView(shiftMonth(view.year, view.month0, -1))}
            disabled={atMinMonth}
            aria-label={t("Previous month")}
          >
            <Icon name="chevron-left" size={16} />
          </button>
          <h2 className="flex-1 text-xl font-semibold text-title" aria-live="polite">
            {monthLabel(view.year, view.month0)}
          </h2>
          <button
            type="button"
            className="grid size-10 place-items-center rounded-md border border-primary-soft-line bg-primary-soft text-link"
            onClick={() => setView(shiftMonth(view.year, view.month0, 1))}
            aria-label={t("Next month")}
          >
            <Icon name="chevron-right" size={16} />
          </button>
        </div>

        <table className="w-full table-fixed border-separate border-spacing-[3px]" role="grid" aria-label={monthLabel(view.year, view.month0)}>
          <thead>
            <tr>
              {WEEK.map((d, i) => (
                <th key={i} scope="col" className="pb-2 text-xs font-medium text-body">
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
                  const inRange = !!start && (day === start || (!!end && day > start && day <= end));
                  const edge = day === start || day === end;
                  const label = `${formatDayLong(day)}${past ? ", unavailable" : closed ? ", fully booked" : ""}${day === start ? ", check-in" : day === end ? ", check-out" : ""}`;
                  return (
                    <td key={i} className="p-0">
                      <button
                        type="button"
                        onClick={() => pick(day)}
                        disabled={past}
                        aria-label={label}
                        aria-pressed={inRange}
                        className={cn(
                          "flex h-10 w-full items-center justify-center rounded-md text-[13px] font-medium tabular-nums transition-colors",
                          inRange
                            ? cn("bg-primary text-on-primary", !edge && "bg-primary/85")
                            : past
                              ? "text-hint"
                              : closed
                                ? "text-danger-text line-through hover:bg-chip"
                                : "text-title hover:bg-primary-soft",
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

        <p className="text-xs text-muted">{t("Past dates unavailable · Struck-through dates sold out")}</p>

        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        {minNights > 1 ? (
          <Notice tone="info" icon="calendar" title={t("Stay a little longer")}>
            {t("A minimum stay of {n} nights applies to these dates.", { n: minNights })}
          </Notice>
        ) : null}

        <dl className="flex flex-col gap-3 text-[15px]">
          <div className="flex justify-between">
            <dt className="text-body">{t("Check-in")}</dt>
            <dd className="font-medium text-title">{start ? formatDayShort(start) : t("Choose a date")}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-body">{t("Check-out")}</dt>
            <dd className="font-medium text-title">{end ? formatDayShort(end) : start ? t("Choose a date") : "—"}</dd>
          </div>
        </dl>

        {tooLong ? <Notice tone="danger">{t("Stays can be up to {n} nights. For longer stays, send the hotel an enquiry.", { n: property.limits.maxNights })}</Notice> : null}

        <Button size="lg" block onClick={apply} disabled={!start || !end || tooShort || tooLong}>
          {!start || !end
            ? start
              ? t("Choose your check-out date")
              : t("Choose your check-in date")
            : tooShort
              ? t("Choose at least {n} nights", { n: minNights })
              : t(nights === 1 ? "Apply dates · 1 night" : "Apply dates · {n} nights", { n: nights })}
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted">{t("Times are shown in the hotel's local time.")}</p>
    </PickerFrame>
  );
}

"use client";

/**
 * Design screen 10 · Rooms & guests. Guests per room, with each child's age, because
 * children's ages decide their rate. Nothing changes until "Apply guests".
 */
import { useState } from "react";
import type { RoomGuests } from "@/types/engine";
import { useEngine } from "@/hooks/useEngine";
import { useAppDispatch } from "@/store/hooks";
import { guestsChosen, stayEdited } from "@/store/slices/search";
import { emptyRoom, guestProblems, guestSummary, withChildren } from "@/lib/occupancy";
import { useT } from "@/i18n/I18nProvider";
import { Notice } from "../ui/Surface";
import { PickerFrame } from "./PickerFrame";
import { Button } from "../ui/Button";
import { SelectField, Stepper } from "../ui/Form";

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col">
        <span className="text-[14px] font-medium text-title">{title}</span>
        <span className="text-xs text-muted">{hint}</span>
      </div>
      {children}
    </div>
  );
}

export function GuestPickerOverlay({
  onClose,
  rooms: initial,
  mode = "dialog",
  align,
  keepRooms,
}: {
  /** Checkout: keep the chosen rooms where they still fit, instead of going back to choose again. */
  keepRooms?: boolean;
  open: boolean;
  onClose: () => void;
  rooms: RoomGuests[];
  mode?: "popover" | "dialog";
  align?: "start" | "end";
}) {
  const t = useT();
  const { property } = useEngine();
  const dispatch = useAppDispatch();
  const limits = property.limits;
  const [rooms, setRooms] = useState<RoomGuests[]>(initial);
  const [showProblems, setShowProblems] = useState(false);
  const problems = guestProblems(rooms);

  const update = (i: number, room: RoomGuests) => setRooms(rooms.map((r, k) => (k === i ? room : r)));

  function apply() {
    if (problems.length) {
      setShowProblems(true);
      return;
    }
    dispatch(keepRooms ? stayEdited({ rooms }) : guestsChosen(rooms));
    onClose();
  }

  const ages = Array.from({ length: limits.childAgeMax - limits.childAgeMin + 1 }, (_, i) => limits.childAgeMin + i);

  return (
    <PickerFrame mode={mode} align={align} onClose={onClose} title={t("Rooms & guests")}>
      <p className="mb-3 text-[13px] text-muted">{t("Add the guests in each room. Children's ages are used to find the right rates.")}</p>
      <div className="flex flex-col gap-3">
        {rooms.map((room, i) => (
          <section key={i} aria-labelledby={`room-${i}`} className="flex flex-col gap-3 rounded-lg border border-line px-3 py-3">
            <div className="flex items-center justify-between">
              <h2 id={`room-${i}`} className="text-[14px] font-semibold text-title">
                {t("Room {n}", { n: i + 1 })}
              </h2>
              {rooms.length > 1 ? (
                <Button variant="soft" size="sm" onClick={() => setRooms(rooms.filter((_, k) => k !== i))}>
                  {t("Remove")}
                </Button>
              ) : null}
            </div>
            <Row title={t("Adults")} hint={t("Age {n} and above", { n: limits.childAgeMax + 1 })}>
              <Stepper size="sm" label={t("Adults in room {n}", { n: i + 1 })} value={room.adults} min={1} max={limits.maxAdultsPerRoom} onChange={(v) => update(i, { ...room, adults: v })} />
            </Row>
            <Row title={t("Children")} hint={t("Age {a}–{b}", { a: limits.childAgeMin, b: limits.childAgeMax })}>
              <Stepper size="sm" label={t("Children in room {n}", { n: i + 1 })} value={room.children} min={0} max={limits.maxChildrenPerRoom} onChange={(v) => update(i, withChildren(room, v))} />
            </Row>
            <Row title={t("Infants")} hint={t("Under {n} years", { n: limits.childAgeMin })}>
              <Stepper size="sm" label={t("Infants in room {n}", { n: i + 1 })} value={room.infants} min={0} max={limits.maxInfantsPerRoom} onChange={(v) => update(i, { ...room, infants: v })} />
            </Row>
            {room.childAges.map((age, c) => (
              <SelectField
                key={c}
                label={t("Child {n} age at check-in", { n: c + 1 })}
                value={age === null ? "" : String(age)}
                placeholder={t("Choose age")}
                error={showProblems && age === null ? t("Choose this child's age.") : null}
                options={ages.map((a) => ({ value: String(a), label: `${a} ${a === 1 ? "year" : "years"}` }))}
                onChange={(e) => {
                  const next = [...room.childAges];
                  next[c] = Number(e.target.value);
                  update(i, { ...room, childAges: next });
                }}
              />
            ))}
          </section>
        ))}

        {rooms.length < limits.maxRooms ? (
          <Button variant="soft" size="sm" block icon="plus" onClick={() => setRooms([...rooms, emptyRoom(2)])}>
            {t("Add another room")}
          </Button>
        ) : (
          <p className="text-[13px] text-muted">Up to {limits.maxRooms} rooms can be booked online. For more, send the hotel a group enquiry.</p>
        )}

        <p className="text-[13px] font-medium text-title" aria-live="polite">
          {guestSummary(rooms)}
        </p>
        {showProblems && problems.length ? <Notice tone="danger">{problems[0].message}</Notice> : null}
        <Button block onClick={apply}>
          {t("Apply guests")}
        </Button>
      </div>
    </PickerFrame>
  );
}

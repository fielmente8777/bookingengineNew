"use client";

/**
 * The cards under an assistant message. Every figure here comes from the booking engine
 * (gian-new re-reads it), never from the AI's text. Only the newest message's cards can be
 * used: older ones are shown for reference with their buttons switched off.
 */
import type { ReactNode } from "react";
import { WHATSAPP_URL } from "@/config";
import { useT, type Translate } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/money";
import type { AgentAction, AgentCard } from "@/types/agent";
import type { PaymentOption } from "@/types/engine";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";

export interface CardHandlers {
  /** false on older messages and while a request runs */
  live: boolean;
  busy: boolean;
  paying: boolean;
  send: (input: { message?: string; action?: AgentAction; label?: string }) => void;
  pay: (card: Extract<AgentCard, { type: "payment" }>) => void;
}

function paymentLabel(t: Translate, option: PaymentOption): string {
  if (option === "full") return t("Pay in full now");
  if (option === "part") return t("Pay part now");
  return t("Pay at property");
}

function Box({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-line-soft bg-card p-3.5 text-sm", className)}>{children}</div>;
}

function Line({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={strong ? "font-semibold text-title" : "text-body"}>{label}</span>
      <span className={cn("tabular-nums", strong ? "font-semibold text-title" : "text-title")}>{value}</span>
    </div>
  );
}

function ChipButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-9 rounded-full border border-line bg-card px-3.5 text-[13px] text-title hover:border-title disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function RoomsCard({ card, h }: { card: Extract<AgentCard, { type: "rooms" }>; h: CardHandlers }) {
  const t = useT();
  const fmt = useFmt();
  const off = !h.live || h.busy;
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-xs text-muted">
        {fmt.range(card.checkIn, card.checkOut)} · {fmt.nights(card.nights)}
        {card.roomsNeeded > 1 ? ` · ${fmt.rooms(card.roomsNeeded)}` : ""}
      </p>
      {card.rooms.map((room) => (
        <Box key={room.roomTypeId} className="flex flex-col gap-2.5 p-0">
          {room.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- room photos come from the hotel's CDN
            <img
              src={room.photo}
              alt={room.name}
              loading="lazy"
              className="h-28 w-full rounded-t-xl object-cover"
              // a photo removed from the hotel's storage: no empty box
              onError={(e) => (e.currentTarget.style.display = "none")}
            />
          ) : null}
          <div className="flex flex-col gap-2 px-3.5 pb-3.5">
            <div className={room.photo ? "" : "pt-3.5"}>
              <p className="font-medium text-title">{room.name}</p>
              <p className="text-xs text-muted">
                {[room.beds, t("Sleeps {n}", { n: room.maxOccupancy })].filter(Boolean).join(" · ")}
                {room.unitsLeft > 0 && room.unitsLeft <= 3 ? ` · ${t("{n} left", { n: room.unitsLeft })}` : ""}
              </p>
              {!room.fits ? <p className="mt-1 text-xs text-danger-text">{t("Doesn't fit your group")}</p> : null}
            </div>
            {room.ratePlans.map((plan) => (
              <div key={plan.ratePlanId} className="flex items-center justify-between gap-3 border-t border-line-soft pt-2">
                <div className="min-w-0">
                  <p className="text-[13px] text-title">{plan.name}</p>
                  <p className="text-xs text-muted">
                    {plan.mealLabel}
                    {plan.refundable ? ` · ${t("Free cancellation")}` : ` · ${t("Non-refundable")}`}
                  </p>
                  <p className="font-semibold text-title tabular-nums">{formatINR(plan.stayPrice)}</p>
                </div>
                <Button
                  size="sm"
                  variant="soft"
                  disabled={off || !room.fits}
                  onClick={() =>
                    h.send({ action: { type: "select_room", roomTypeId: room.roomTypeId, ratePlanId: plan.ratePlanId }, label: `${room.name} · ${plan.name}` })
                  }
                >
                  {t("Choose")}
                </Button>
              </div>
            ))}
          </div>
        </Box>
      ))}
    </div>
  );
}

function SummaryCard({ card, h }: { card: Extract<AgentCard, { type: "summary" }>; h: CardHandlers }) {
  const t = useT();
  const fmt = useFmt();
  const off = !h.live || h.busy;
  return (
    <Box className="flex flex-col gap-2">
      <p className="font-medium text-title">{card.hotelName}</p>
      <p className="text-xs text-muted">
        {fmt.weekday(card.checkIn)} → {fmt.weekday(card.checkOut)} · {fmt.nights(card.nights)} · {card.guestsLabel}
      </p>
      <p className="text-[13px] text-title">
        {card.roomsCount > 1 ? `${card.roomsCount} × ` : ""}
        {card.roomName} · {card.ratePlanName}
      </p>
      <div className="flex flex-col gap-1 border-t border-line-soft pt-2">
        {card.lines.map((l, i) => (
          <Line key={i} label={l.quantity && l.quantity > 1 ? `${l.label} × ${l.quantity}` : l.label} value={formatINR(l.amount)} />
        ))}
        {card.discount > 0 ? <Line label={t("Discount")} value={`− ${formatINR(card.discount)}`} /> : null}
        <Line label={card.taxLabel || t("Taxes")} value={formatINR(card.tax)} />
        <Line label={t("Total")} value={formatINR(card.total)} strong />
        {card.payNow > 0 && card.payNow !== card.total ? <Line label={t("Pay now")} value={formatINR(card.payNow)} /> : null}
        {card.dueAtHotel > 0 ? <Line label={t("Due at the hotel")} value={formatINR(card.dueAtHotel)} /> : null}
      </div>
      <div className="flex flex-col gap-0.5 border-t border-line-soft pt-2 text-xs text-muted">
        <span>{card.guest.fullName}</span>
        <span>
          {card.guest.phone} · <span className="break-all">{card.guest.email}</span>
        </span>
        <span>{paymentLabel(t, card.paymentOption)}</span>
        {card.cancellationText ? <span>{card.cancellationText}</span> : null}
      </div>
      {h.live ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            loading={h.busy}
            disabled={off}
            onClick={() => h.send({ action: { type: "confirm_booking", confirmationId: card.confirmationId }, label: t("Confirm booking") })}
          >
            {t("Confirm booking")}
          </Button>
          <Button size="sm" variant="outline" disabled={off} onClick={() => h.send({ action: { type: "reject_booking" }, label: t("Change something") })}>
            {t("Change something")}
          </Button>
        </div>
      ) : null}
    </Box>
  );
}

function PaymentCard({ card, h }: { card: Extract<AgentCard, { type: "payment" }>; h: CardHandlers }) {
  const t = useT();
  return (
    <Box className="flex flex-col gap-2">
      <p className="text-xs text-muted">
        {t("Booking")} <b className="font-semibold text-title">{card.bookingRef}</b>
      </p>
      <Line label={t("To pay now")} value={formatINR(card.order.amount)} strong />
      {h.live ? (
        <Button size="sm" icon="lock" loading={h.paying} disabled={h.busy || h.paying} onClick={() => h.pay(card)}>
          {t("Pay securely")}
        </Button>
      ) : null}
    </Box>
  );
}

function BookingCard({ card }: { card: Extract<AgentCard, { type: "booking" }> }) {
  const t = useT();
  const fmt = useFmt();
  return (
    <Box className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <b className="font-semibold text-title">{card.bookingRef}</b>
        <span className="rounded-full bg-page-alt px-2.5 py-0.5 text-xs text-title capitalize">{card.status.replace(/_/g, " ")}</span>
      </div>
      <p className="text-xs text-muted">{fmt.range(card.checkIn, card.checkOut)}</p>
      <Line label={t("Total")} value={formatINR(card.total)} />
      <Line label={t("Paid")} value={formatINR(card.paid)} />
      {card.due > 0 ? <Line label={t("Due")} value={formatINR(card.due)} strong /> : null}
    </Box>
  );
}

function HandoverCard({ card }: { card: Extract<AgentCard, { type: "handover" }> }) {
  const t = useT();
  const wa = card.contact.whatsapp?.replace(/\D/g, "");
  const link = "flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-[13px] text-title hover:border-title";
  return (
    <div className="flex flex-wrap gap-2">
      {card.contact.phone ? (
        <a className={link} href={`tel:${card.contact.phone}`}>
          <Icon name="phone" size={15} /> {t("Call the hotel")}
        </a>
      ) : null}
      {wa ? (
        <a className={link} href={`${WHATSAPP_URL}/${wa}`} target="_blank" rel="noopener noreferrer">
          <Icon name="whatsapp" size={15} /> WhatsApp
        </a>
      ) : null}
      {card.contact.email ? (
        <a className={link} href={`mailto:${card.contact.email}`}>
          <Icon name="mail" size={15} /> {t("Email")}
        </a>
      ) : null}
    </div>
  );
}

export function AgentCardView({ card, h }: { card: AgentCard; h: CardHandlers }) {
  const t = useT();
  const fmt = useFmt();
  const off = !h.live || h.busy;
  switch (card.type) {
    case "rooms":
      return <RoomsCard card={card} h={h} />;
    case "summary":
      return <SummaryCard card={card} h={h} />;
    case "payment":
      return <PaymentCard card={card} h={h} />;
    case "booking":
      return <BookingCard card={card} />;
    case "handover":
      return <HandoverCard card={card} />;
    case "alternatives":
      return h.live ? (
        <div className="flex flex-wrap gap-2">
          {card.dates.map((d) => {
            const text = `${fmt.date(d.checkIn)} → ${fmt.date(d.checkOut)}`;
            return (
              <ChipButton key={d.checkIn + d.checkOut} disabled={off} onClick={() => h.send({ message: t("Check {dates}", { dates: text }) })}>
                {fmt.range(d.checkIn, d.checkOut)}
              </ChipButton>
            );
          })}
        </div>
      ) : null;
    case "payment_options":
      return h.live ? (
        <div className="flex flex-col gap-2">
          {card.options.map((o) => (
            <button
              key={o.option}
              type="button"
              disabled={off}
              onClick={() => h.send({ action: { type: "choose_payment", paymentOption: o.option }, label: paymentLabel(t, o.option) })}
              className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2 text-left text-sm hover:border-title disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="text-title">{paymentLabel(t, o.option)}</span>
              <span className="text-right text-xs text-muted tabular-nums">
                {o.payNow > 0 ? formatINR(o.payNow) : ""}
                {o.dueAtHotel > 0 ? <span className="block">{t("{amount} at the hotel", { amount: formatINR(o.dueAtHotel) })}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null;
    case "quick_replies":
      return h.live ? (
        <div className="flex flex-wrap gap-2">
          {card.options.map((o) => (
            <ChipButton key={o} disabled={off} onClick={() => h.send({ message: o })}>
              {o}
            </ChipButton>
          ))}
        </div>
      ) : null;
  }
}

"use client";

/**
 * The cards under an assistant message. Every figure here comes from the booking engine
 * (gian-new re-reads it), never from the AI's text. Only the newest message's cards can be
 * used: older ones are shown for reference with their buttons switched off.
 */
import { useState, type ReactNode } from "react";
import { WHATSAPP_URL } from "@/config";
import { useT, type Translate } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { useMoney } from "@/i18n/useMoney";
import type { AgentAction, AgentCard } from "@/types/agent";
import type { PaymentOption } from "@/types/engine";
import { Icon } from "../ui/Icon";

export interface CardHandlers {
  /** false on older messages and while a request runs */
  live: boolean;
  busy: boolean;
  paying: boolean;
  send: (input: { message?: string; action?: AgentAction; label?: string }) => void;
  pay: (card: Extract<AgentCard, { type: "payment" }>) => void;
  /** downloads the invoice of the chat's booking; false when it couldn't */
  invoice: (bookingRef: string) => Promise<boolean>;
}

function paymentLabel(t: Translate, option: PaymentOption): string {
  if (option === "full") return t("Pay in full now");
  if (option === "part") return t("Pay part now");
  return t("Pay at property");
}

/** A card in the chat: white on the chat's grey, like the bot's bubbles. */
function Box({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl bg-white p-3.5 text-[13px] text-gray-700 shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-black/[0.04]", className)}>
      {children}
    </div>
  );
}

/** A button in the hotel's chatbot colours: filled (main step) or outlined. */
function ThemedButton({
  children,
  onClick,
  disabled,
  loading,
  outline,
  icon,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  outline?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={loading || undefined}
      className="flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      style={
        outline
          ? { borderColor: "var(--eb-accent)", color: "var(--eb-accent)", background: "#ffffff" }
          : { borderColor: "var(--eb-accent)", background: "var(--eb-accent)", color: "var(--eb-on-accent)" }
      }
    >
      {loading ? <Icon name="loader" size={15} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

/** A quick reply: an outlined pill in the hotel's button colour (as in the hotel widget). */
export function ChatPill({ children, onClick, disabled, icon }: { children: ReactNode; onClick: () => void; disabled?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-full border bg-white px-3.5 py-2 text-[13px] font-medium shadow-sm transition hover:brightness-95 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
      style={{ borderColor: "var(--eb-accent)", color: "var(--eb-accent)" }}
    >
      {icon}
      {children}
    </button>
  );
}


function Line({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={strong ? "font-semibold text-gray-900" : "text-gray-600"}>{label}</span>
      <span className={cn("tabular-nums", strong ? "font-semibold text-gray-900" : "text-gray-800")}>{value}</span>
    </div>
  );
}

function RoomsCard({ card, h }: { card: Extract<AgentCard, { type: "rooms" }>; h: CardHandlers }) {
  const { money } = useMoney();
  const t = useT();
  const fmt = useFmt();
  const off = !h.live || h.busy;
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-xs font-medium text-gray-500">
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
              className="h-32 w-full object-cover"
              // a photo removed from the hotel's storage: no empty box
              onError={(e) => (e.currentTarget.style.display = "none")}
            />
          ) : null}
          <div className="flex flex-col gap-2 px-3.5 pb-3.5">
            <div className={room.photo ? "" : "pt-3.5"}>
              <p className="text-[14px] font-semibold text-gray-900">{room.name}</p>
              <p className="text-xs text-gray-500">
                {[room.beds, t("Sleeps {n}", { n: room.maxOccupancy })].filter(Boolean).join(" · ")}
                {room.unitsLeft > 0 && room.unitsLeft <= 3 ? ` · ${t("{n} left", { n: room.unitsLeft })}` : ""}
              </p>
              {!room.fits ? <p className="mt-1 text-xs text-danger-text">{t("Doesn't fit your group")}</p> : null}
            </div>
            {room.ratePlans.map((plan) => (
              <div key={plan.ratePlanId} className="flex items-center justify-between gap-3 border-t border-gray-100 pt-2">
                <div className="min-w-0">
                  <p className="text-[13px] text-gray-800">{plan.name}</p>
                  <p className="text-xs text-gray-500">
                    {plan.mealLabel}
                    {plan.refundable ? ` · ${t("Free cancellation")}` : ` · ${t("Non-refundable")}`}
                  </p>
                  <p className="font-semibold text-gray-900 tabular-nums">{money(plan.stayPrice)}</p>
                </div>
                <ThemedButton
                  disabled={off || !room.fits}
                  onClick={() =>
                    h.send({ action: { type: "select_room", roomTypeId: room.roomTypeId, ratePlanId: plan.ratePlanId }, label: `${room.name} · ${plan.name}` })
                  }
                >
                  {t("Choose")}
                </ThemedButton>
              </div>
            ))}
          </div>
        </Box>
      ))}
    </div>
  );
}

function SummaryCard({ card, h }: { card: Extract<AgentCard, { type: "summary" }>; h: CardHandlers }) {
  const { money } = useMoney();
  const t = useT();
  const fmt = useFmt();
  const off = !h.live || h.busy;
  return (
    <Box className="flex flex-col gap-2">
      <p className="text-[14px] font-semibold text-gray-900">{card.hotelName}</p>
      <p className="text-xs text-gray-500">
        {fmt.weekday(card.checkIn)} → {fmt.weekday(card.checkOut)} · {fmt.nights(card.nights)} · {card.guestsLabel}
      </p>
      <p className="text-[13px] text-gray-800">
        {card.roomsCount > 1 ? `${card.roomsCount} × ` : ""}
        {card.roomName} · {card.ratePlanName}
      </p>
      <div className="flex flex-col gap-1 border-t border-gray-100 pt-2">
        {card.lines.map((l, i) => (
          <Line key={i} label={l.quantity && l.quantity > 1 ? `${l.label} × ${l.quantity}` : l.label} value={money(l.amount)} />
        ))}
        {card.discount > 0 ? <Line label={t("Discount")} value={`− ${money(card.discount)}`} /> : null}
        <Line label={card.taxLabel || t("Taxes")} value={money(card.tax)} />
        <Line label={t("Total")} value={money(card.total)} strong />
        {card.payNow > 0 && card.payNow !== card.total ? <Line label={t("Pay now")} value={money(card.payNow)} /> : null}
        {card.dueAtHotel > 0 ? <Line label={t("Due at the hotel")} value={money(card.dueAtHotel)} /> : null}
      </div>
      <div className="flex flex-col gap-0.5 border-t border-gray-100 pt-2 text-xs text-gray-500">
        <span>{card.guest.fullName}</span>
        <span>
          {card.guest.phone} · <span className="break-all">{card.guest.email}</span>
        </span>
        <span>{paymentLabel(t, card.paymentOption)}</span>
        {card.cancellationText ? <span>{card.cancellationText}</span> : null}
      </div>
      {h.live ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <ThemedButton
            loading={h.busy}
            disabled={off}
            onClick={() => h.send({ action: { type: "confirm_booking", confirmationId: card.confirmationId }, label: t("Confirm booking") })}
          >
            {t("Confirm booking")}
          </ThemedButton>
          <ThemedButton outline disabled={off} onClick={() => h.send({ action: { type: "reject_booking" }, label: t("Change something") })}>
            {t("Change something")}
          </ThemedButton>
        </div>
      ) : null}
    </Box>
  );
}

function PaymentCard({ card, h }: { card: Extract<AgentCard, { type: "payment" }>; h: CardHandlers }) {
  const { charged } = useMoney();
  const t = useT();
  return (
    <Box className="flex flex-col gap-2">
      <p className="text-xs text-gray-500">
        {t("Booking")} <b className="font-semibold text-gray-900">{card.bookingRef}</b>
      </p>
      <Line label={t("To pay now")} value={charged(card.order.amount)} strong />
      {h.live ? (
        <ThemedButton icon={<Icon name="lock" size={15} />} loading={h.paying} disabled={h.busy || h.paying} onClick={() => h.pay(card)}>
          {t("Pay securely")}
        </ThemedButton>
      ) : null}
    </Box>
  );
}

function BookingCard({ card, h }: { card: Extract<AgentCard, { type: "booking" }>; h: CardHandlers }) {
  const { charged } = useMoney();
  const t = useT();
  const fmt = useFmt();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setLoading(true);
    setFailed(false);
    const ok = await h.invoice(card.bookingRef);
    setLoading(false);
    setFailed(!ok);
  }
  return (
    <Box className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <b className="font-semibold text-gray-900">{card.bookingRef}</b>
        <span className="rounded-full px-2.5 py-0.5 text-xs font-medium capitalize" style={{ background: "var(--eb-primary-soft)", color: "var(--eb-primary)" }}>
          {card.status.replace(/_/g, " ")}
        </span>
      </div>
      <p className="text-xs text-gray-500">{fmt.range(card.checkIn, card.checkOut)}</p>
      <Line label={t("Total")} value={charged(card.total)} />
      <Line label={t("Paid")} value={charged(card.paid)} />
      {card.due > 0 ? <Line label={t("Due")} value={charged(card.due)} strong /> : null}
      {card.invoice ? (
        <div className="mt-1.5 flex flex-col gap-1">
          <ThemedButton outline loading={loading} disabled={loading} icon={<Icon name="download" size={15} />} onClick={() => void download()}>
            {t("Download invoice")}
          </ThemedButton>
          {failed ? (
            <p role="alert" className="text-xs text-danger-text">
              {t("We couldn't download the invoice. Please try again.")}
            </p>
          ) : null}
        </div>
      ) : null}
    </Box>
  );
}

function HandoverCard({ card }: { card: Extract<AgentCard, { type: "handover" }> }) {
  const t = useT();
  const wa = card.contact.whatsapp?.replace(/\D/g, "");
  const link = "flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[13px] font-medium shadow-sm ring-1 ring-black/[0.06] transition hover:brightness-95";
  const accent = { color: "var(--eb-accent)" };
  return (
    <div className="flex flex-wrap gap-2">
      {card.contact.phone ? (
        <a className={link} style={accent} href={`tel:${card.contact.phone}`}>
          <Icon name="phone" size={15} /> {t("Call the hotel")}
        </a>
      ) : null}
      {wa ? (
        <a className={link} style={accent} href={`${WHATSAPP_URL}/${wa}`} target="_blank" rel="noopener noreferrer">
          <Icon name="whatsapp" size={15} /> WhatsApp
        </a>
      ) : null}
      {card.contact.email ? (
        <a className={link} style={accent} href={`mailto:${card.contact.email}`}>
          <Icon name="mail" size={15} /> {t("Email")}
        </a>
      ) : null}
    </div>
  );
}

export function AgentCardView({ card, h }: { card: AgentCard; h: CardHandlers }) {
  const { money } = useMoney();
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
      return <BookingCard card={card} h={h} />;
    case "handover":
      return <HandoverCard card={card} />;
    case "alternatives":
      return h.live ? (
        <div className="flex flex-wrap gap-2">
          {card.dates.map((d) => {
            const text = `${fmt.date(d.checkIn)} → ${fmt.date(d.checkOut)}`;
            return (
              <ChatPill key={d.checkIn + d.checkOut} disabled={off} onClick={() => h.send({ message: t("Check {dates}", { dates: text }) })}>
                {fmt.range(d.checkIn, d.checkOut)}
              </ChatPill>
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
              className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border bg-white px-3.5 py-2 text-left text-[13px] shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ borderColor: "var(--eb-accent)" }}
            >
              <span className="font-semibold" style={{ color: "var(--eb-accent)" }}>
                {paymentLabel(t, o.option)}
              </span>
              <span className="text-right text-xs text-gray-500 tabular-nums">
                {o.payNow > 0 ? money(o.payNow) : ""}
                {o.dueAtHotel > 0 ? <span className="block">{t("{amount} at the hotel", { amount: money(o.dueAtHotel) })}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null;
    case "quick_replies":
      return h.live ? (
        <div className="flex flex-wrap gap-2">
          {card.options.map((o) => (
            <ChatPill key={o} disabled={off} onClick={() => h.send({ message: o })}>
              {o}
            </ChatPill>
          ))}
        </div>
      ) : null;
  }
}

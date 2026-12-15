"use client";

/**
 * The booking assistant on the hotel's engine pages. It looks like the website chatbot hotels
 * set up in their dashboard (same name, photo, colours, welcome text, call and email buttons;
 * gian-new GET /public/booking-agent/profile), and books through gian-new's AI booking agent.
 *
 * - No button at all when the chat can't answer (switched off, no AI key, paused by staff, or
 *   the backend doesn't have it): guests never open a chat that only shows an error.
 * - Desktop: the round button stays in the corner and opens / closes a window above it.
 *   Phones: the chat fills the screen and closes from its header.
 * - Every price and status in the cards comes from the booking engine, never the AI's text.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { BRAND_URL } from "@/config";
import { useEngine } from "@/hooks/useEngine";
import { useT } from "@/i18n/I18nProvider";
import { useFmt } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { nightsBetween, todayIn } from "@/lib/dates";
import { useAgentProfileQuery } from "@/services/api/engineApi";
import { useAppSelector } from "@/store/hooks";
import type { AgentProfile, AgentState } from "@/types/agent";
import type { ISODate, Property } from "@/types/engine";
import { DatePickerOverlay } from "../engine/DatePickerOverlay";
import { Icon } from "../ui/Icon";
import { AgentCardView, ChatPill } from "./AgentCards";
import { useBookingAssistant } from "./useBookingAssistant";

const MAX_LENGTH = 1000;
/** The small "Need help booking?" bubble shows once per visit, after this long. */
const TEASER_DELAY_MS = 8000;
const TEASER_KEY = "ez-agent-teaser";

/** How far the booking has got, for the thin bar under the header (like the hotel widget's). */
const PROGRESS: Record<AgentState["step"], number | null> = {
  collecting_stay: 0.15,
  choosing_room: 0.35,
  collecting_guest: 0.55,
  awaiting_confirmation: 0.75,
  awaiting_payment: 0.9,
  confirmed: 1,
  handed_over: null,
};

/** The hotel's four chatbot colours as CSS variables; without them, the engine's own. */
function themeVars(theme: AgentProfile["theme"]): CSSProperties {
  const v = theme
    ? { "--eb-primary": theme.primary, "--eb-on-primary": theme.onPrimary, "--eb-accent": theme.accent, "--eb-on-accent": theme.onAccent }
    : {
        "--eb-primary": "var(--color-primary)",
        "--eb-on-primary": "var(--color-on-primary)",
        "--eb-accent": "var(--color-primary)",
        "--eb-on-accent": "var(--color-on-primary)",
      };
  return {
    ...v,
    "--eb-primary-soft": "color-mix(in srgb, var(--eb-primary) 12%, #ffffff)",
    "--eb-accent-soft": "color-mix(in srgb, var(--eb-accent) 10%, #ffffff)",
  } as CSSProperties;
}

function ChatIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M4.804 21.644A6.707 6.707 0 006 21.75a6.721 6.721 0 003.583-1.029c.774.182 1.584.279 2.417.279 5.322 0 9.75-3.97 9.75-9 0-5.03-4.428-9-9.75-9s-9.75 3.97-9.75 9c0 2.409 1.025 4.587 2.674 6.192.232.226.277.428.254.543a3.73 3.73 0 01-.814 1.686.75.75 0 00.44 1.223zM8.25 10.875a1.125 1.125 0 100 2.25 1.125 1.125 0 000-2.25zM10.875 12a1.125 1.125 0 112.25 0 1.125 1.125 0 01-2.25 0zm4.875-1.125a1.125 1.125 0 100 2.25 1.125 1.125 0 000-2.25z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width={17} height={17} viewBox="0 0 24 24" fill="currentColor" aria-hidden className="translate-x-px">
      <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
    </svg>
  );
}

/** A hotel concierge bell: the assistant's sign when the hotel has no bot photo or logo. */
function ConciergeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 6.5V5M10.5 5h3" />
      <path d="M4.5 16.5a7.5 7.5 0 0 1 15 0" />
      <path d="M3 16.5h18v1.25a.75.75 0 0 1-.75.75H3.75a.75.75 0 0 1-.75-.75z" fill="currentColor" stroke="none" />
      <path d="M8.2 12.6a4.6 4.6 0 0 1 2.6-2.3" strokeWidth={1.5} opacity={0.7} />
    </svg>
  );
}

/**
 * The bot's photo from the dashboard (fills the circle), else the hotel logo (shown whole on
 * white, as logos are rarely square), else a concierge bell on the theme colour.
 */
function Avatar({ photo, logo, className }: { photo: string | null; logo: string | null; className: string }) {
  const [broken, setBroken] = useState<string[]>([]);
  const url = [photo, logo].find((u): u is string => Boolean(u) && !broken.includes(u!)) ?? null;
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the photo can be on any host the dashboard uploads to
      <img
        src={url}
        alt=""
        onError={() => setBroken((b) => [...b, url])}
        className={cn(className, "shrink-0 rounded-full bg-white", url === photo ? "object-cover" : "object-contain p-[3px]")}
      />
    );
  }
  return (
    <span className={cn(className, "flex shrink-0 items-center justify-center rounded-full")} style={{ background: "var(--eb-primary)", color: "var(--eb-on-primary)" }}>
      <ConciergeIcon className="size-[62%]" />
    </span>
  );
}

function TypingDots({ avatar }: { avatar: { photo: string | null; logo: string | null } }) {
  const t = useT();
  return (
    <div className="ez-chat-pop mt-3 flex items-end gap-2" role="status" aria-label={t("The assistant is typing")}>
      <Avatar {...avatar} className="size-7" />
      <span className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-3.5 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-black/[0.04]">
        {[0, 150, 300].map((d) => (
          <span key={d} className="size-1.5 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: `${d}ms` }} />
        ))}
      </span>
    </div>
  );
}

export function BookingAssistant() {
  const { property, ids } = useEngine();
  const profile = useAgentProfileQuery(ids);
  // nothing until the backend says the chat can answer (an older backend answers 404: no chat)
  if (!profile.data?.available) return null;
  return <AssistantWidget property={property} profile={profile.data} />;
}

function AssistantWidget({ property, profile }: { property: Property; profile: AgentProfile }) {
  const { ids } = useEngine();
  const t = useT();
  const fmt = useFmt();
  const search = useAppSelector((s) => s.search);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [datesOpen, setDatesOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [isPhone, setIsPhone] = useState(false);
  const chat = useBookingAssistant(ids, open);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const busy = chat.sending || chat.restoring;

  const name = profile.botName || property.name;
  const avatar = { photo: profile.avatarUrl || null, logo: property.logoUrl || null };
  const phone = profile.contact.phone || property.contact.phone || null;
  const email = profile.contact.email || property.contact.email || null;
  const vars = useMemo(() => themeVars(profile.theme), [profile.theme]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // a small "Need help booking?" bubble once per visit, unless the guest already opened the chat
  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(TEASER_KEY) === "1";
    } catch {
      /* private mode */
    }
    if (seen) return;
    const timer = window.setTimeout(() => setTeaser(true), TEASER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const hideTeaser = () => {
    setTeaser(false);
    try {
      window.sessionStorage.setItem(TEASER_KEY, "1");
    } catch {
      /* private mode */
    }
  };

  const openChat = () => {
    hideTeaser();
    setOpen(true);
  };
  const closeChat = () => {
    setOpen(false);
    launcherRef.current?.focus();
  };

  // newest message in view
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [chat.messages.length, chat.sending, open]);

  // the box gets focus on open (not on phones, where the keyboard would cover the chat); Escape closes
  useEffect(() => {
    if (!open) return;
    if (!isPhone) inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !datesOpen) {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isPhone, datesOpen]);

  // phones: the chat covers the page, so the page behind must not scroll
  useEffect(() => {
    if (!open || !isPhone) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, isPhone]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    void chat.send({ message: text });
  };

  /** Dates from the engine's calendar (sold-out nights and minimum stays apply), sent as clear ISO dates. */
  const sendDates = (checkIn: ISODate, checkOut: ISODate) =>
    void chat.send({ message: `Check-in ${checkIn}, check-out ${checkOut}`, label: `${fmt.range(checkIn, checkOut)} · ${fmt.nights(nightsBetween(checkIn, checkOut))}` });

  // the stay already chosen on the page is the first suggestion
  const starters = useMemo(() => {
    const list: { label: string; message: string }[] = [];
    if (search.checkIn && search.checkOut) {
      const guests = fmt.guests(search.rooms, search.rooms.length > 1);
      list.push({
        label: t("Rooms for {dates}", { dates: fmt.range(search.checkIn, search.checkOut) }),
        message: `Show rooms from ${search.checkIn} to ${search.checkOut} for ${guests}`,
      });
    } else {
      list.push({ label: t("Rooms for this weekend"), message: t("Rooms for this weekend") });
    }
    list.push({ label: t("Is breakfast included?"), message: t("Is breakfast included?") });
    list.push({ label: t("What are the check-in times?"), message: t("What are the check-in times?") });
    return list;
  }, [search, fmt, t]);

  const lastAgent = chat.messages.reduce((last, m, i) => (m.role === "agent" ? i : last), -1);
  const progress = chat.state ? PROGRESS[chat.state.step] : null;
  const wantsDates = !chat.state || (chat.state.step === "collecting_stay" && !chat.state.checkIn);
  const welcome =
    profile.welcomeMessage ||
    t("Hi! I can check availability, show you rooms and prices, and book your stay at {name}. When would you like to come?", { name: property.name });

  const headerButton = "flex size-9 items-center justify-center rounded-full transition hover:bg-white/15 disabled:opacity-50";

  return (
    <div style={vars} className="print:hidden">
      {open ? (
        <div className={cn("fixed z-50", isPhone ? "inset-0" : "right-6 bottom-[92px] h-[min(640px,calc(100dvh-116px))] w-[390px]")}>
          <div
            role="dialog"
            aria-modal={isPhone}
            aria-label={t("Booking assistant")}
            className={cn(
              "ez-chat-pop relative flex h-full w-full flex-col overflow-hidden bg-[#F5F6F8]",
              !isPhone && "rounded-2xl shadow-[0_4px_14px_rgba(16,24,40,0.16)] ring-1 ring-black/5",
            )}
          >
            <header className="relative shrink-0 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5" style={{ background: "var(--eb-primary)", color: "var(--eb-on-primary)" }}>
              <div className="flex items-center gap-3">
                <span className="relative shrink-0">
                  <Avatar {...avatar} className="size-10 ring-2 ring-white/30" />
                  <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-400 ring-2" style={{ ["--tw-ring-color" as string]: "var(--eb-primary)" }} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] leading-tight font-semibold">{name}</p>
                  <p className="mt-0.5 truncate text-xs opacity-80">{profile.description || t("Online · live rooms and prices")}</p>
                </div>
                <div className="flex shrink-0 items-center">
                  {phone ? (
                    <a href={`tel:${phone}`} aria-label={t("Call the hotel")} title={t("Call the hotel")} className={headerButton}>
                      <Icon name="phone" size={17} />
                    </a>
                  ) : null}
                  {email ? (
                    <a href={`mailto:${email}`} aria-label={t("Email")} title={t("Email")} className={headerButton}>
                      <Icon name="mail" size={17} />
                    </a>
                  ) : null}
                  {chat.messages.length ? (
                    <button type="button" onClick={chat.reset} disabled={busy} className={headerButton} aria-label={t("Start a new chat")} title={t("Start a new chat")}>
                      <Icon name="refresh" size={17} />
                    </button>
                  ) : null}
                  <button type="button" onClick={closeChat} className={headerButton} aria-label={t("Close")}>
                    <Icon name="x" size={20} />
                  </button>
                </div>
              </div>
              {progress !== null ? (
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/10" aria-hidden>
                  <div className="h-full transition-[width] duration-500 ease-out" style={{ width: `${progress * 100}%`, background: "var(--eb-on-primary)", opacity: 0.85 }} />
                </div>
              ) : null}
            </header>

            <div ref={listRef} className="ez-chat-scroll flex flex-1 flex-col overflow-y-auto overscroll-contain px-3.5 py-4" aria-live="polite" aria-relevant="additions">
              <p className="mx-auto mb-3 rounded-full bg-black/[0.04] px-3 py-1 text-[11px] font-medium text-gray-500">{fmt.date(todayIn(property.timezone))}</p>

              <div className="ez-chat-pop flex items-end gap-2">
                <Avatar {...avatar} className="size-7" />
                <div className="max-w-[80%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[14px] leading-relaxed text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-black/[0.04]">
                  {welcome}
                </div>
              </div>
              {!chat.messages.length && !chat.restoring ? (
                <div className="ez-chat-pop mt-2.5 flex flex-wrap gap-2 pl-9">
                  <ChatPill disabled={busy} onClick={() => setDatesOpen(true)} icon={<Icon name="calendar" size={14} />}>
                    {t("Choose dates")}
                  </ChatPill>
                  {starters.map((s) => (
                    <ChatPill key={s.label} disabled={busy} onClick={() => void chat.send({ message: s.message, label: s.label })}>
                      {s.label}
                    </ChatPill>
                  ))}
                </div>
              ) : null}

              {chat.messages.map((m, i) => {
                const startsGroup = i === 0 || chat.messages[i - 1]!.role !== m.role;
                if (m.role === "guest") {
                  return (
                    <div
                      key={i}
                      className={cn("ez-chat-pop max-w-[80%] self-end rounded-2xl rounded-br-md px-3.5 py-2.5 text-[14px] leading-relaxed break-words whitespace-pre-line", startsGroup ? "mt-3" : "mt-1")}
                      style={{ background: "var(--eb-primary)", color: "var(--eb-on-primary)" }}
                    >
                      {m.text}
                    </div>
                  );
                }
                return (
                  <div key={i} className={cn("ez-chat-pop flex flex-col gap-2", startsGroup ? "mt-3" : "mt-1")}>
                    {m.text ? (
                      <div className="flex items-end gap-2">
                        <Avatar {...avatar} className="size-7" />
                        <div className="max-w-[80%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[14px] leading-relaxed break-words whitespace-pre-line text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-black/[0.04]">
                          {m.text}
                        </div>
                      </div>
                    ) : null}
                    {m.cards?.length ? (
                      <div className="flex flex-col gap-2 pl-9">
                        {m.cards.map((card, j) => (
                          <AgentCardView
                            key={j}
                            card={card}
                            h={{ live: i === lastAgent, busy, paying: chat.paying, send: (input) => void chat.send(input), pay: (c) => void chat.pay(c), invoice: chat.invoice }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {busy ? <TypingDots avatar={avatar} /> : null}
            </div>

            <div className="shrink-0 bg-white px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-1px_0_rgba(16,24,40,0.06)]">
              {chat.note ? (
                <div
                  role={chat.note.kind === "error" ? "alert" : "status"}
                  className={cn(
                    "mb-2 flex items-start gap-2 rounded-xl px-3 py-2 text-[13px]",
                    chat.note.kind === "error" ? "bg-red-50 text-red-700" : "bg-[var(--eb-primary-soft)] text-gray-700",
                  )}
                >
                  <Icon name={chat.note.kind === "error" ? "alert" : "info"} size={16} />
                  <span className="flex-1">{chat.note.text}</span>
                  <button type="button" onClick={chat.dismissNote} aria-label={t("Dismiss")} className="opacity-70 hover:opacity-100">
                    <Icon name="x" size={14} />
                  </button>
                </div>
              ) : null}

              <form onSubmit={submit} className="flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 py-1 pr-1 pl-1 transition focus-within:border-[var(--eb-primary)] focus-within:shadow-[0_0_0_3px_var(--eb-primary-soft)]">
                <button
                  type="button"
                  onClick={() => setDatesOpen(true)}
                  disabled={busy}
                  aria-label={t("Choose dates")}
                  title={t("Choose dates")}
                  className={cn("flex size-9 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40", wantsDates ? "" : "text-gray-400 hover:bg-gray-100")}
                  style={wantsDates ? { background: "var(--eb-primary-soft)", color: "var(--eb-primary)" } : undefined}
                >
                  <Icon name="calendar" size={17} />
                </button>
                <label htmlFor="booking-assistant-input" className="sr-only">
                  {t("Message")}
                </label>
                <input
                  id="booking-assistant-input"
                  ref={inputRef}
                  value={draft}
                  maxLength={MAX_LENGTH}
                  enterKeyHint="send"
                  autoComplete="off"
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t("Type your message…")}
                  className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-[14px] text-gray-800 outline-none placeholder:text-gray-400"
                />
                <button
                  type="submit"
                  disabled={busy || !draft.trim()}
                  aria-label={t("Send")}
                  aria-busy={chat.sending || undefined}
                  className="flex size-9 shrink-0 items-center justify-center rounded-full transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
                  style={{ background: "var(--eb-primary)", color: "var(--eb-on-primary)" }}
                >
                  {chat.sending ? <Icon name="loader" size={17} className="animate-spin" /> : <SendIcon />}
                </button>
              </form>

              {profile.showBranding ? (
                <a href={BRAND_URL} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center justify-center gap-1 text-[11px] font-medium text-gray-400 transition hover:text-gray-500">
                  {t("Powered by Eazotel")}
                </a>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* the round button: stays in the corner on desktop and opens / closes the window above it */}
      {!open || !isPhone ? (
        <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
          {teaser && !open ? (
            <div className="ez-chat-pop relative max-w-[260px] rounded-2xl rounded-br-md bg-white py-3 pr-8 pl-3.5 text-[13px] leading-snug text-gray-700 shadow-[0_4px_14px_rgba(16,24,40,0.16)] ring-1 ring-black/5">
              <button type="button" onClick={openChat} className="text-left">
                <span className="block font-semibold text-gray-900">{name}</span>
                {t("Need help booking? Ask me about rooms, prices and dates.")}
              </button>
              <button type="button" onClick={hideTeaser} aria-label={t("Dismiss")} className="absolute top-2 right-2 text-gray-400 hover:text-gray-600">
                <Icon name="x" size={14} />
              </button>
            </div>
          ) : null}
          <button
            ref={launcherRef}
            type="button"
            onClick={() => (open ? closeChat() : openChat())}
            aria-label={open ? t("Close") : t("Chat with us to book")}
            aria-expanded={open}
            className="relative flex size-14 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105 active:scale-95"
            style={{ background: "var(--eb-primary)", color: "var(--eb-on-primary)" }}
          >
            {!open ? <span aria-hidden className="ez-chat-ring pointer-events-none absolute inset-0 rounded-full" style={{ background: "var(--eb-primary)" }} /> : null}
            {teaser && !open ? <span aria-hidden className="absolute -top-0.5 -right-0.5 size-3.5 rounded-full bg-red-500 ring-2 ring-white" /> : null}
            <span key={open ? "close" : "chat"} className="ez-chat-swap relative">
              {open ? <Icon name="x" size={26} /> : <ChatIcon />}
            </span>
          </button>
        </div>
      ) : null}

      {datesOpen ? (
        <DatePickerOverlay
          open
          onClose={() => setDatesOpen(false)}
          checkIn={chat.state?.checkIn ?? search.checkIn}
          checkOut={chat.state?.checkOut ?? search.checkOut}
          onApply={sendDates}
        />
      ) : null}
    </div>
  );
}

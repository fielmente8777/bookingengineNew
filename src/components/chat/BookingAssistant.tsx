"use client";

/**
 * The booking assistant: a chat button at the bottom right of the hotel's pages that opens a
 * panel (full screen on phones). The guest can ask questions, search, choose a room and book;
 * the AI runs in gian-new (/api/v1/public/booking-agent) and every price, room and booking
 * status it shows comes from the booking engine itself.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useEngine } from "@/hooks/useEngine";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { Icon } from "../ui/Icon";
import { AgentCardView } from "./AgentCards";
import { useBookingAssistant } from "./useBookingAssistant";

const MAX_LENGTH = 1000;

function ChatIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12Z" />
      <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" />
    </svg>
  );
}

function Typing() {
  const t = useT();
  return (
    <div className="flex items-center gap-1 self-start rounded-2xl rounded-bl-md bg-page-alt px-4 py-3" role="status" aria-label={t("The assistant is typing")}>
      {[0, 150, 300].map((d) => (
        <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
      ))}
    </div>
  );
}

export function BookingAssistant() {
  const { property, ids } = useEngine();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const chat = useBookingAssistant(ids, open);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const busy = chat.sending || chat.restoring;

  // newest message in view
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages.length, chat.sending, open]);

  // focus the box on open; Escape closes and gives focus back to the launcher
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // phones: the panel covers the page, so the page behind must not scroll
  useEffect(() => {
    if (!open || window.matchMedia("(min-width: 640px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    void chat.send({ message: text });
  };

  const lastAgent = chat.messages.reduce((last, m, i) => (m.role === "agent" ? i : last), -1);
  const starters = [t("Rooms for this weekend"), t("What are the check-in times?"), t("Is breakfast included?")];

  return (
    <>
      {!open ? (
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("Chat with us to book")}
          className="fixed right-4 bottom-4 z-40 flex min-h-14 items-center gap-2 rounded-full bg-primary px-4 text-on-primary shadow-lg transition-transform hover:scale-[1.03] sm:right-6 sm:bottom-6 print:hidden"
        >
          <ChatIcon />
          <span className="hidden text-sm font-medium sm:inline">{t("Book with chat")}</span>
        </button>
      ) : null}

      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={t("Booking assistant")}
          className="fixed inset-0 z-50 flex flex-col bg-page sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(640px,calc(100dvh-48px))] sm:w-[400px] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl print:hidden"
        >
          <header className="flex items-center gap-3 border-b border-line-soft bg-primary px-4 py-3 text-on-primary">
            <ChatIcon size={22} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{property.name}</p>
              <p className="text-xs opacity-80">{t("Booking assistant · prices from the hotel's live rates")}</p>
            </div>
            {chat.messages.length ? (
              <button
                type="button"
                onClick={chat.reset}
                disabled={busy}
                className="grid size-10 place-items-center rounded-full hover:bg-white/15 disabled:opacity-50"
                aria-label={t("Start a new chat")}
                title={t("Start a new chat")}
              >
                <Icon name="refresh" size={18} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                launcherRef.current?.focus();
              }}
              className="grid size-10 place-items-center rounded-full hover:bg-white/15"
              aria-label={t("Close")}
            >
              <Icon name="x" size={20} />
            </button>
          </header>

          <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite" aria-relevant="additions">
            {!chat.messages.length && !chat.restoring ? (
              <div className="flex flex-col gap-3">
                <div className="self-start rounded-2xl rounded-bl-md bg-page-alt px-4 py-2.5 text-[15px] text-title">
                  {t("Hi! I can check availability, show you rooms and prices, and book your stay at {name}. When would you like to come?", { name: property.name })}
                </div>
                <div className="flex flex-wrap gap-2">
                  {starters.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => void chat.send({ message: s })}
                      className="min-h-9 rounded-full border border-line bg-card px-3.5 text-[13px] text-title hover:border-title disabled:opacity-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {chat.messages.map((m, i) =>
              m.role === "guest" ? (
                <div key={i} className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] break-words whitespace-pre-wrap text-on-primary">
                  {m.text}
                </div>
              ) : (
                <div key={i} className="flex max-w-[92%] flex-col gap-2 self-start">
                  {m.text ? <div className="rounded-2xl rounded-bl-md bg-page-alt px-4 py-2.5 text-[15px] break-words whitespace-pre-wrap text-title">{m.text}</div> : null}
                  {m.cards?.map((card, j) => (
                    <AgentCardView
                      key={j}
                      card={card}
                      h={{ live: i === lastAgent, busy, paying: chat.paying, send: (input) => void chat.send(input), pay: (c) => void chat.pay(c) }}
                    />
                  ))}
                </div>
              ),
            )}

            {chat.sending || chat.restoring ? <Typing /> : null}
          </div>

          {chat.note ? (
            <div
              role={chat.note.kind === "error" ? "alert" : "status"}
              className={cn("mx-4 mb-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px]", chat.note.kind === "error" ? "border-line bg-chip text-body" : "border-primary-soft-line bg-primary-soft text-body")}
            >
              <Icon name={chat.note.kind === "error" ? "x-circle" : "info"} size={16} className={chat.note.kind === "error" ? "text-danger-text" : "text-link"} />
              <span className="flex-1">{chat.note.text}</span>
              <button type="button" onClick={chat.dismissNote} aria-label={t("Dismiss")} className="text-muted hover:text-title">
                <Icon name="x" size={14} />
              </button>
            </div>
          ) : null}

          <form onSubmit={submit} className="flex items-end gap-2 border-t border-line-soft bg-page px-3 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <label htmlFor="booking-assistant-input" className="sr-only">
              {t("Message")}
            </label>
            <textarea
              id="booking-assistant-input"
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={MAX_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={t("Type your message…")}
              className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-line bg-card px-3.5 py-2.5 text-[15px] text-title placeholder:text-hint focus:border-title focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              aria-label={t("Send")}
              aria-busy={chat.sending || undefined}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-on-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              {chat.sending ? <Icon name="loader" size={18} className="animate-spin" /> : <SendIcon />}
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}

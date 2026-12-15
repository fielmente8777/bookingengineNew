"use client";

/**
 * The booking assistant's chat: messages, the session token (one per hotel, kept in this
 * browser), sending, and the payment window.
 *
 * One request at a time: while the assistant answers, sending is off (the server also refuses a
 * second message with AGENT_BUSY). Nothing polls: the guest asks for the payment status, or
 * the payment window reports back once.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAgentChatMutation, useLazyAgentHistoryQuery } from "@/services/api/engineApi";
import { apiErrorCode, type AnyApiError } from "@/services/api/errors";
import { useT, type Translate } from "@/i18n/I18nProvider";
import { API_URL, IS_DEMO } from "@/config";
import { paymentGateway } from "@/services/payments/gateway";
import type { AgentAction, AgentCard, AgentMessage, AgentState } from "@/types/agent";
import type { EngineIds } from "@/lib/engine-link";

const tokenKey = (ids: EngineIds) => `ez-agent:${ids.ndid}:${ids.hid}`;

function readToken(ids: EngineIds): string | null {
  try {
    return window.localStorage.getItem(tokenKey(ids));
  } catch {
    return null;
  }
}

function writeToken(ids: EngineIds, token: string | null) {
  try {
    if (token) window.localStorage.setItem(tokenKey(ids), token);
    else window.localStorage.removeItem(tokenKey(ids));
  } catch {
    /* private mode: this visit only */
  }
}

/** What the guest sees when a message fails: in their language, never the server's wording. */
function failureText(t: Translate, code: string | null): string {
  switch (code) {
    case "AGENT_BUSY":
      return t("Still working on your last message. Please wait a moment.");
    case "AGENT_DAILY_LIMIT":
      return t("The booking assistant is very busy today. Please book on the page or contact the hotel.");
    case "AGENT_OFF":
    case "AGENT_UNAVAILABLE":
    case "ROUTE_NOT_FOUND":
      return t("The booking assistant isn't available right now. You can still book using the search above.");
    default:
      return t("The assistant couldn't answer just now. Please try again.");
  }
}

export interface PendingNote {
  kind: "error" | "info";
  text: string;
}

export function useBookingAssistant(ids: EngineIds, open: boolean) {
  const t = useT();
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [state, setState] = useState<AgentState | null>(null);
  const [note, setNote] = useState<PendingNote | null>(null);
  const [paying, setPaying] = useState(false);
  const tokenRef = useRef<string | null>(null);
  const restored = useRef(false);
  const [chat, { isLoading: sending }] = useAgentChatMutation();
  const [loadHistory, { isFetching: restoring }] = useLazyAgentHistoryQuery();

  // a chat already started in this browser comes back when the window first opens
  useEffect(() => {
    if (!open || restored.current) return;
    restored.current = true;
    const token = readToken(ids);
    tokenRef.current = token;
    if (!token) return;
    loadHistory({ sessionToken: token })
      .unwrap()
      .then((h) => {
        if (!h.messages.length) {
          writeToken(ids, null);
          tokenRef.current = null;
          return;
        }
        setMessages(h.messages);
        setState(h.state);
      })
      .catch(() => undefined);
  }, [open, ids, loadHistory]);

  const send = useCallback(
    async (input: { message?: string; action?: AgentAction; label?: string }) => {
      if (sending) return;
      const text = input.message?.trim();
      if (!text && !input.action) return;
      setNote(null);
      // a label shows instead of what is sent (a button's name, or picked dates in the guest's language)
      setMessages((m) => [...m, { role: "guest", text: input.label || text || "", at: new Date().toISOString() }]);
      try {
        const res = await chat({
          ...(tokenRef.current ? { sessionToken: tokenRef.current } : {}),
          ...(text ? { message: text } : {}),
          ...(input.action ? { action: input.action } : {}),
        }).unwrap();
        tokenRef.current = res.sessionToken;
        writeToken(ids, res.sessionToken);
        setMessages((m) => [...m, res.reply]);
        setState(res.state);
      } catch (error) {
        // take the guest's message back so they can send it again
        setMessages((m) => m.slice(0, -1));
        const err = error as AnyApiError;
        const code = apiErrorCode(err);
        setNote({ kind: code === "AGENT_BUSY" ? "info" : "error", text: failureText(t, code) });
      }
    },
    [chat, ids, sending, t],
  );

  /** Opens Razorpay for the order the server made; the server then checks with Razorpay itself. */
  const pay = useCallback(
    async (card: Extract<AgentCard, { type: "payment" }>) => {
      if (paying || sending) return;
      setPaying(true);
      try {
        const outcome = await paymentGateway().open(card.order, { bookingRef: card.bookingRef, propertyName: card.hotelName, guest: card.guest });
        if (outcome === "unavailable") {
          setNote({ kind: "error", text: t("The payment window couldn't open. Check your connection and try again.") });
          return;
        }
        await send(
          outcome === "submitted"
            ? { action: { type: "payment_submitted" }, label: t("I've paid") }
            : { action: { type: "payment_dismissed" }, label: t("I closed the payment window") },
        );
      } finally {
        setPaying(false);
      }
    },
    [paying, sending, send, t],
  );

  /**
   * Downloads the invoice of the booking made in this chat. The server finds the booking from
   * the chat's session token (the booking's own access token never comes to the browser).
   */
  const invoice = useCallback(
    async (bookingRef: string): Promise<boolean> => {
      if (IS_DEMO) {
        window.print();
        return true;
      }
      const token = tokenRef.current;
      if (!token) return false;
      try {
        const res = await fetch(`${API_URL}/api/v1/public/booking-agent/invoice?${new URLSearchParams({ ndid: ids.ndid, hid: ids.hid })}`, {
          headers: { "x-agent-session": token },
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) return false;
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement("a");
        a.href = url;
        a.download = `invoice-${bookingRef}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
      } catch {
        return false;
      }
    },
    [ids],
  );

  /** Forgets this chat in this browser (a fresh start). The booking itself is untouched. */
  const reset = useCallback(() => {
    writeToken(ids, null);
    tokenRef.current = null;
    setMessages([]);
    setState(null);
    setNote(null);
  }, [ids]);

  return { messages, state, note, sending, restoring, paying, send, pay, invoice, reset, dismissNote: () => setNote(null) };
}

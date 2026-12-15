/**
 * A scripted stand-in for gian-new's AI booking agent, for demo mode and the e2e test. No AI:
 * a few fixed rules walk a guest through the same cards the real agent sends (rooms from the
 * demo hotel's own availability, a summary, a confirmed booking), so the chat window can be
 * seen and tested without a backend. Nothing is booked.
 */
import type { AgentAction, AgentCard, AgentHistory, AgentMessage, AgentProfile, AgentState } from "../../types/agent.ts";
import type { AvailabilityResponse, ISODate, Paise } from "../../types/engine.ts";
import { addDays, weekday } from "../../lib/dates.ts";

const MEALS: Record<string, string> = { EP: "Room only", CP: "Breakfast included", MAP: "Breakfast & dinner", AP: "All meals" };

/** demo-haveli: the hotel's own chatbot look. demo-minimal: no chatbot set up (engine colours). */
const PROFILES: Record<string, AgentProfile> = {
  "demo-haveli": {
    available: true,
    botName: "Haveli Concierge",
    description: "Usually replies in a few seconds",
    avatarUrl: null,
    welcomeMessage: "Namaste! I'm the Haveli's booking assistant. Tell me your dates and I'll show you our rooms and best prices.",
    theme: { primary: "#7a1f2b", onPrimary: "#ffffff", accent: "#7a1f2b", onAccent: "#ffffff" },
    contact: { phone: "+911412345678", email: "stay@demohaveli.test" },
    showBranding: true,
  },
  "demo-minimal": {
    available: true,
    botName: null,
    description: null,
    avatarUrl: null,
    welcomeMessage: null,
    theme: null,
    contact: { phone: null, email: null },
    showBranding: false,
  },
};

const OFF: AgentProfile = { ...PROFILES["demo-minimal"]!, available: false };

interface Selection {
  roomTypeId: string;
  ratePlanId: string;
  name: string;
  plan: string;
  nightly: number;
  stayPrice: number;
  refundable: boolean;
  cancellationText: string;
}

interface Session {
  hid: string;
  state: AgentState;
  messages: AgentMessage[];
  selection: Selection | null;
  confirmationId: string | null;
}

export interface DemoAgentDeps {
  today: () => ISODate;
  availability: (hid: string, checkIn: ISODate, checkOut: ISODate) => AvailabilityResponse;
  hotelName: (hid: string) => string;
}

export class DemoBookingAgent {
  private readonly sessions = new Map<string, Session>();
  private seq = 0;

  private readonly deps: DemoAgentDeps;

  constructor(deps: DemoAgentDeps) {
    this.deps = deps;
  }

  profile(hid: string): AgentProfile {
    return PROFILES[hid] ?? OFF;
  }

  history(token: string | undefined): AgentHistory {
    const s = token ? this.sessions.get(token) : undefined;
    return s ? structuredClone({ messages: s.messages, state: s.state }) : { messages: [], state: DemoBookingAgent.initial() };
  }

  chat(hid: string, body: { sessionToken?: string; message?: string; action?: AgentAction }): { sessionToken: string; reply: AgentMessage; state: AgentState } {
    let token = body.sessionToken;
    let s = token ? this.sessions.get(token) : undefined;
    if (!s || s.hid !== hid) {
      token = `demo${String(++this.seq).padStart(4, "0")}${"x".repeat(32)}`;
      s = { hid, state: DemoBookingAgent.initial(), messages: [], selection: null, confirmationId: null };
      this.sessions.set(token, s);
    }
    const text = (body.message ?? "").trim();
    s.messages.push({ role: "guest", text: text || body.action?.type || "", at: new Date().toISOString() });
    const reply = this.answer(s, text, body.action);
    s.messages.push(reply);
    // copies: the app freezes what it receives, and the session keeps changing
    return { sessionToken: token!, reply: structuredClone(reply), state: { ...s.state } };
  }

  private answer(s: Session, text: string, action?: AgentAction): AgentMessage {
    const say = (t: string, cards?: AgentCard[]): AgentMessage => ({ role: "agent", text: t, ...(cards ? { cards } : {}), at: new Date().toISOString() });

    if (action?.type === "select_room") return this.choose(s, action.roomTypeId, action.ratePlanId, say);
    if (action?.type === "confirm_booking" && s.selection && action.confirmationId === s.confirmationId) return this.book(s, say);
    if (action?.type === "reject_booking") {
      s.state = { ...s.state, step: "choosing_room" };
      return say("No problem. What would you like to change?", [{ type: "quick_replies", options: ["Other dates", "Another room"] }]);
    }

    const email = /[^\s@,]+@[^\s@,]+\.[^\s@,]+/.exec(text)?.[0];
    if (s.state.step === "collecting_guest" && email) return this.summary(s, text, email, say);

    const dates = [...text.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]);
    if (dates.length >= 2) return this.rooms(s, dates[0]!, dates[1]!, say);
    if (/weekend|rooms|availab|another room/i.test(text)) {
      const ci = this.nextFriday();
      return this.rooms(s, ci, addDays(ci, 2), say);
    }
    if (/breakfast/i.test(text)) return say("Breakfast is included on our Bed & breakfast rates, served 7:30 to 10:30 am in the courtyard.");
    if (/check-?in|check-?out|time/i.test(text)) return say("Check-in is from 2:00 pm and check-out is until 11:00 am. Early check-in depends on availability.");
    if (/other dates/i.test(text)) return say("Sure, which dates would you like? You can pick them with the calendar button.");
    return say("I can check rooms and prices for you. Which dates would you like to stay?", [{ type: "quick_replies", options: ["Rooms for this weekend"] }]);
  }

  private rooms(s: Session, checkIn: ISODate, checkOut: ISODate, say: (t: string, c?: AgentCard[]) => AgentMessage): AgentMessage {
    let res: AvailabilityResponse;
    try {
      res = this.deps.availability(s.hid, checkIn, checkOut);
    } catch (err) {
      // the hotel's own rule (past date, minimum stay, bookings paused), said plainly like the real agent
      return say(`${err instanceof Error ? err.message : "Those dates can't be booked."} Which other dates would suit you?`);
    }
    s.state = { ...s.state, step: "choosing_room", checkIn, checkOut, adults: 2 };
    const rooms = res.rooms
      .filter((r) => r.unitsLeft > 0)
      .map((r) => ({
        roomTypeId: r.room.id,
        name: r.room.name,
        beds: r.room.beds,
        maxOccupancy: r.room.maxOccupancy,
        ...(r.room.photos[0] ? { photo: r.room.photos[0].url } : {}),
        highlights: r.room.highlights,
        unitsLeft: r.unitsLeft,
        fits: r.room.maxOccupancy >= 2,
        ratePlans: r.ratePlans.map((p) => ({
          ratePlanId: p.id,
          name: p.name,
          mealLabel: MEALS[p.mealPlan] ?? p.mealPlan,
          stayPrice: p.nightly.reduce((a, b) => a + b, 0) as Paise,
          refundable: p.cancellation.refundable,
          cancellationText: p.cancellation.text,
        })),
      }));
    if (!rooms.length) {
      return say("We're full on those dates. These nearby dates have rooms:", [{ type: "alternatives", dates: res.alternatives }]);
    }
    return say(`Here are our rooms for ${res.nights === 1 ? "1 night" : `${res.nights} nights`}, for 2 adults. Prices are for the whole stay, before tax.`, [
      { type: "rooms", checkIn, checkOut, nights: res.nights, roomsNeeded: 1, rooms },
    ]);
  }

  private choose(s: Session, roomTypeId: string, ratePlanId: string, say: (t: string, c?: AgentCard[]) => AgentMessage): AgentMessage {
    if (!s.state.checkIn || !s.state.checkOut) return say("Which dates would you like to stay?");
    const res = this.deps.availability(s.hid, s.state.checkIn, s.state.checkOut);
    const room = res.rooms.find((r) => r.room.id === roomTypeId);
    const plan = room?.ratePlans.find((p) => p.id === ratePlanId);
    if (!room || !plan) return say("That room isn't available any more. Please choose another one.");
    const stayPrice = plan.nightly.reduce((a, b) => a + b, 0);
    s.selection = {
      roomTypeId,
      ratePlanId,
      name: room.room.name,
      plan: plan.name,
      nightly: plan.nightly[0] ?? 0,
      stayPrice,
      refundable: plan.cancellation.refundable,
      cancellationText: plan.cancellation.text,
    };
    s.state = { ...s.state, step: "collecting_guest" };
    return say(`Great choice: ${room.room.name}, ${plan.name}. Please send the guest's full name, mobile number and email.`);
  }

  private summary(s: Session, text: string, email: string, say: (t: string, c?: AgentCard[]) => AgentMessage): AgentMessage {
    const sel = s.selection!;
    const phone = /\+?\d[\d\s-]{8,}\d/.exec(text)?.[0]?.replace(/[\s-]/g, "") ?? "";
    const fullName = text.replace(email, "").replace(/\+?\d[\d\s-]{8,}\d/, "").replace(/[,;]/g, " ").replace(/\s+/g, " ").trim() || "Guest";
    const nights = Math.max(1, Math.round((Date.parse(s.state.checkOut!) - Date.parse(s.state.checkIn!)) / 86_400_000));
    const tax = Math.round(sel.stayPrice * 0.12);
    const total = sel.stayPrice + tax;
    s.confirmationId = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, "0")}`;
    s.state = { ...s.state, step: "awaiting_confirmation" };
    return say("Here is your booking. Please check it and confirm.", [
      {
        type: "summary",
        confirmationId: s.confirmationId,
        hotelName: this.deps.hotelName(s.hid),
        checkIn: s.state.checkIn!,
        checkOut: s.state.checkOut!,
        nights,
        guestsLabel: "2 adults",
        roomName: sel.name,
        ratePlanName: sel.plan,
        roomsCount: 1,
        lines: [{ label: `${sel.name} · ${nights === 1 ? "1 night" : `${nights} nights`}`, amount: sel.stayPrice as Paise }],
        subtotal: sel.stayPrice as Paise,
        discount: 0 as Paise,
        tax: tax as Paise,
        taxLabel: "GST 12%",
        total: total as Paise,
        // demo-haveli pays online (so its booking has an invoice); the others pay at the hotel
        paymentOption: DemoBookingAgent.paysOnline(s.hid) ? "full" : "hotel",
        payNow: (DemoBookingAgent.paysOnline(s.hid) ? total : 0) as Paise,
        dueAtHotel: (DemoBookingAgent.paysOnline(s.hid) ? 0 : total) as Paise,
        cancellationText: sel.cancellationText,
        guest: { fullName, phone, email },
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      },
    ]);
  }

  private book(s: Session, say: (t: string, c?: AgentCard[]) => AgentMessage): AgentMessage {
    const sel = s.selection!;
    const total = sel.stayPrice + Math.round(sel.stayPrice * 0.12);
    const bookingRef = `DEMO-AI-${String(++this.seq).padStart(4, "0")}`;
    const online = DemoBookingAgent.paysOnline(s.hid);
    s.state = { ...s.state, step: "confirmed", bookingRef, bookingStatus: "confirmed", paymentStatus: online ? "paid" : "pay_at_hotel" };
    s.confirmationId = null;
    const how = online ? "Paid online: your invoice is below and in your email." : "Pay at the hotel when you arrive.";
    return say(`You're booked! Your reference is ${bookingRef}. ${how} (Demo: nothing was booked or charged.)`, [
      {
        type: "booking",
        bookingRef,
        status: "confirmed",
        checkIn: s.state.checkIn!,
        checkOut: s.state.checkOut!,
        total: total as Paise,
        paid: (online ? total : 0) as Paise,
        due: (online ? 0 : total) as Paise,
        ...(online ? { invoice: true } : {}),
      },
    ]);
  }

  private static paysOnline(hid: string): boolean {
    return hid === "demo-haveli";
  }

  private nextFriday(): ISODate {
    let d = addDays(this.deps.today(), 1);
    while (weekday(d) !== "Fri") d = addDays(d, 1);
    return d;
  }

  private static initial(): AgentState {
    return { step: "collecting_stay", checkIn: null, checkOut: null, adults: null, children: 0, bookingRef: null, bookingStatus: null, paymentStatus: null };
  }
}

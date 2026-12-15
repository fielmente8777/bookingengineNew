/**
 * DemoEngineServer: an in-browser stand-in for gian-new's public booking API.
 *
 * It answers the same paths with the same shapes and error codes as the live API
 * (src/types/engine.ts), so every screen and state can be built and tested before
 * gian-new ships the booking module. It is only loaded when NEXT_PUBLIC_ENGINE_DATA=demo.
 *
 * It applies the same rules the live server must: prices are recomputed on booking,
 * quotes expire, a booking ref alone never reveals a booking, cancelling needs an OTP.
 */
import type {
  ApiErrorBody,
  AvailabilityResponse,
  BookingSummary,
  CalendarDay,
  CancellationPreview,
  CancellationTerms,
  CreateBookingRequest,
  CreateBookingResponse,
  EnquiryRequest,
  Extra,
  GuestSession,
  ISODate,
  Paise,
  PaymentOption,
  Property,
  Quote,
  QuoteRequest,
  RatePlan,
  RazorpayOrder,
  RoomAvailability,
  RoomGuests,
} from "../../types/engine.ts";
import { addDays, formatDeadline, isISODate, nightsBetween, stayNights, todayIn, weekday } from "../../lib/dates.ts";
import { PricingCalculator, strictestTerms } from "../../lib/pricing.ts";
import { assignGroups, decodeRooms, emptyRoom, encodeRooms, guestSummary, totals } from "../../lib/occupancy.ts";
import { DemoBookingAgent } from "./agent.ts";
import { rupees } from "../../lib/money.ts";
import {
  DEMO_EXTRAS,
  DEMO_FREE_CANCEL_DAYS,
  DEMO_FULL_DAYS,
  DEMO_LOCATIONS,
  DEMO_NDID,
  DEMO_OTP,
  DEMO_PROMOS,
  DEMO_PROPERTIES,
  DEMO_ROOMS,
  DEMO_TZ,
  type DemoRoom,
} from "./data.ts";

export interface DemoRequest {
  url: string;
  method?: string;
  params?: Record<string, unknown>;
  body?: unknown;
  headers?: Record<string, string>;
}

export type DemoResponse = { data: unknown } | { error: { status: number; data: ApiErrorBody } };

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

class MemoryStore implements KeyValueStore {
  private readonly map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface StoredBooking {
  ref: string;
  accessToken: string;
  hid: string;
  status: BookingSummary["status"];
  phoneKey: string;
  request: QuoteRequest;
  quote: Omit<Quote, "quoteToken" | "expiresAt">;
  paymentOption: PaymentOption;
  payNow: Paise;
  paid: Paise;
  guest: CreateBookingRequest["guest"];
  createdAt: string;
  cancelOtpSent?: boolean;
}

interface QuoteTokenBody {
  req: QuoteRequest;
  total: Paise;
  exp: number;
}

const STORE_KEY = "ez-demo-server";
const QUOTE_MINUTES = 15;
const IST_OFFSET = "+05:30";

function phoneKey(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `+${digits.slice(0, digits.length - 10) || "91"} ••••• ••${digits.slice(-3)}`;
}

function encodeToken(body: QuoteTokenBody): string {
  return btoa(encodeURIComponent(JSON.stringify(body)));
}

function decodeToken(token: string): QuoteTokenBody | null {
  try {
    return JSON.parse(decodeURIComponent(atob(token))) as QuoteTokenBody;
  } catch {
    return null;
  }
}

function randomId(length = 24): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export class DemoEngineServer {
  private readonly store: KeyValueStore;
  private readonly now: () => Date;
  private readonly latencyMs: number;
  private bookings: StoredBooking[];
  private seq: number;
  private readonly idempotency = new Map<string, CreateBookingResponse>();
  private readonly registered = new Map<string, { name: string; email: string }>();
  /** the scripted booking chat (no AI): same cards as gian-new's agent, from this hotel's rooms */
  private readonly agent = new DemoBookingAgent({
    today: () => this.today(),
    availability: (hid, checkIn, checkOut) => this.availability(hid, checkIn, checkOut, encodeRooms([emptyRoom()])),
    hotelName: (hid) => this.propertyByHid(hid).name,
  });

  constructor(options: { store?: KeyValueStore; now?: () => Date; latencyMs?: number } = {}) {
    this.store = options.store ?? new MemoryStore();
    this.now = options.now ?? (() => new Date());
    this.latencyMs = options.latencyMs ?? 350;
    const saved = this.store.getItem(STORE_KEY);
    const parsed = saved ? (JSON.parse(saved) as { bookings: StoredBooking[]; seq: number }) : null;
    this.bookings = parsed?.bookings ?? [];
    this.seq = parsed?.seq ?? 41;
  }

  async handle(req: DemoRequest): Promise<DemoResponse> {
    if (this.latencyMs > 0) await new Promise((r) => setTimeout(r, this.latencyMs));
    try {
      return { data: this.route(req) };
    } catch (err) {
      if (err instanceof HttpError) {
        return { error: { status: err.status, data: { error: { code: err.code, message: err.message } } } };
      }
      throw err;
    }
  }

  // ---------------------------------------------------------------- routing

  private route(req: DemoRequest): unknown {
    const method = (req.method ?? "GET").toUpperCase();
    const [path, query] = req.url.split("?");
    const params = { ...Object.fromEntries(new URLSearchParams(query ?? "")), ...(req.params ?? {}) } as Record<string, string>;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const parts = path.replace(/^\/+|\/+$/g, "").split("/");
    const auth = req.headers?.authorization ?? req.headers?.Authorization;

    const is = (m: string, ...segments: string[]) =>
      method === m && parts.length === segments.length && segments.every((s, i) => s === "*" || s === parts[i]);

    if (is("GET", "booking", "property")) return this.property(params.ndid, params.hid);
    if (is("GET", "booking-agent", "profile")) return this.agent.profile(params.hid);
    if (is("GET", "booking-agent", "session")) return this.agent.history(req.headers?.["x-agent-session"] ?? req.headers?.["X-Agent-Session"]);
    if (is("POST", "booking-agent", "chat")) return this.agent.chat(params.hid, body);
    if (is("GET", "booking", "locations")) return this.locations(params.ndid);
    if (is("GET", "booking", "hotels")) return this.hotels(params.q ?? "");
    if (is("GET", "booking", "calendar")) return this.calendar(params.hid, params.from, params.to);
    if (is("GET", "booking", "availability")) return this.availability(params.hid, params.checkIn, params.checkOut, params.rooms);
    if (is("GET", "booking", "extras")) return this.extras(params.hid);
    if (is("POST", "booking", "quote")) return this.quote(body as unknown as QuoteRequest);
    if (is("POST", "booking", "enquiries")) return this.enquiry(body as unknown as EnquiryRequest);
    if (is("POST", "bookings")) return this.createBooking(body as unknown as CreateBookingRequest, req.headers?.["Idempotency-Key"]);
    if (is("GET", "bookings", "*")) return this.bookingByToken(parts[1], params.token);
    if (is("POST", "bookings", "*", "payment-order")) return this.retryPayment(parts[1], params.token);
    if (is("POST", "guest", "otp")) return this.sendOtp(String(body.phone ?? ""));
    if (is("POST", "guest", "verify")) return this.verifyOtp(String(body.phone ?? ""), String(body.code ?? ""));
    if (is("POST", "guest", "register")) return this.register(body);
    if (is("GET", "guest", "bookings")) return this.myBookings(auth);
    if (is("GET", "guest", "bookings", "*")) return this.summary(this.ownBooking(auth, parts[2]));
    if (is("GET", "guest", "bookings", "*", "cancellation")) return this.cancellationPreview(this.ownBooking(auth, parts[2]));
    if (is("POST", "guest", "bookings", "*", "cancel-otp")) return this.cancelOtp(this.ownBooking(auth, parts[2]));
    if (is("POST", "guest", "bookings", "*", "cancel")) return this.cancel(this.ownBooking(auth, parts[2]), String(body.code ?? ""));
    throw new HttpError(404, "NOT_FOUND", `No demo route for ${method} ${path}`);
  }

  // ---------------------------------------------------------------- property

  private property(ndid: string, hid: string): Property {
    const p = DEMO_PROPERTIES[hid];
    if (!p || ndid !== DEMO_NDID) throw new HttpError(404, "PROPERTY_NOT_FOUND", "This property couldn't be found.");
    return p;
  }

  private locations(ndid: string) {
    if (ndid !== DEMO_NDID) throw new HttpError(404, "PROPERTY_NOT_FOUND", "This property couldn't be found.");
    return { locations: DEMO_LOCATIONS };
  }

  private hotels(q: string) {
    const query = q.trim().toLowerCase();
    return {
      hotels: DEMO_LOCATIONS.filter((l) => !query || `${l.name} ${l.city} ${l.region}`.toLowerCase().includes(query)).map((l) => ({ ...l, ndid: DEMO_NDID })),
    };
  }

  private extras(hid: string): { extras: Extra[] } {
    this.propertyByHid(hid);
    // demo-minimal has no add-ons, so its flow has 3 steps
    return { extras: hid === "demo-minimal" ? [] : DEMO_EXTRAS };
  }

  private propertyByHid(hid: string): Property {
    const p = DEMO_PROPERTIES[hid];
    if (!p) throw new HttpError(404, "PROPERTY_NOT_FOUND", "This property couldn't be found.");
    return p;
  }

  // ---------------------------------------------------------------- inventory

  private today(): ISODate {
    return todayIn(DEMO_TZ, this.now());
  }

  private dayIndex(date: ISODate): number {
    return nightsBetween(this.today(), date);
  }

  private unitsOn(room: DemoRoom, night: ISODate): number {
    const i = this.dayIndex(night);
    if (DEMO_FULL_DAYS.includes(i) || room.soldOutDays?.includes(i)) return 0;
    return room.units;
  }

  private unitsFor(room: DemoRoom, checkIn: ISODate, checkOut: ISODate): number {
    return Math.min(...stayNights(checkIn, checkOut).map((n) => this.unitsOn(room, n)));
  }

  private minNightsOn(date: ISODate): number {
    const day = weekday(date);
    return day === "Fri" || day === "Sat" ? 2 : 1;
  }

  private calendar(hid: string, from: string, to: string): { days: CalendarDay[] } {
    this.propertyByHid(hid);
    if (!isISODate(from) || !isISODate(to) || nightsBetween(from, to) > 120) {
      throw new HttpError(422, "INVALID_DATES", "Choose a valid date range.");
    }
    const days: CalendarDay[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const open = d >= this.today() && DEMO_ROOMS.some((r) => this.unitsOn(r, d) > 0);
      days.push({ date: d, available: open, minNights: this.minNightsOn(d) });
    }
    return { days };
  }

  private validateStay(property: Property, checkIn: string, checkOut: string) {
    if (!isISODate(checkIn) || !isISODate(checkOut) || checkOut <= checkIn) {
      throw new HttpError(422, "INVALID_DATES", "Choose a check-out date after your check-in date.");
    }
    if (checkIn < this.today()) throw new HttpError(422, "INVALID_DATES", "Check-in can't be in the past.");
    if (nightsBetween(checkIn, checkOut) > property.limits.maxNights) {
      throw new HttpError(422, "INVALID_DATES", `Stays can be up to ${property.limits.maxNights} nights.`);
    }
    const min = this.minNightsOn(checkIn);
    if (nightsBetween(checkIn, checkOut) < min) {
      throw new HttpError(422, "MIN_STAY", `A minimum stay of ${min} nights applies to these dates.`);
    }
  }

  private cancellationFor(refundable: boolean, checkIn: ISODate): CancellationTerms {
    if (!refundable) return { refundable: false, text: "Non-refundable · Pay now. No refund after booking." };
    const freeUntil = `${addDays(checkIn, -DEMO_FREE_CANCEL_DAYS)}T14:00:00${IST_OFFSET}`;
    if (new Date(freeUntil).getTime() <= this.now().getTime()) {
      return { refundable: true, text: "Cancel any time. One night is charged." };
    }
    const when = formatDeadline(freeUntil, DEMO_TZ).replace(/ \d{4},/, ",");
    return { refundable: true, freeUntil, text: `Free cancellation until ${when} IST. Then one night is charged.` };
  }

  private ratePlans(room: DemoRoom, checkIn: ISODate, checkOut: ISODate): RatePlan[] {
    const nights = stayNights(checkIn, checkOut);
    // Suites cost a little more on Friday and Saturday nights.
    const uplift = (night: ISODate) => (room.room.id === "suite" && ["Fri", "Sat"].includes(weekday(night)) ? 500 : 0);
    return room.rates.map(({ price, strike, refundable, ...rate }) => ({
      ...rate,
      cancellation: this.cancellationFor(refundable, checkIn),
      nightly: nights.map((n) => rupees(price + uplift(n))),
      strikeNightly: strike ? nights.map((n) => rupees(strike + uplift(n))) : undefined,
    }));
  }

  private availability(hid: string, checkIn: string, checkOut: string, roomsParam: string): AvailabilityResponse {
    const property = this.propertyByHid(hid);
    if (hid === "demo-error") throw new HttpError(503, "UNAVAILABLE", "Availability is temporarily unavailable.");
    if (!property.bookingsEnabled) throw new HttpError(403, "BOOKINGS_OFF", "Direct bookings are paused for this property.");
    this.validateStay(property, checkIn, checkOut);
    if (!decodeRooms(roomsParam ?? "")) throw new HttpError(422, "INVALID_GUESTS", "Check the guests in each room.");

    const nights = nightsBetween(checkIn, checkOut);
    const rooms: RoomAvailability[] = DEMO_ROOMS.map((r) => {
      const unitsLeft = this.unitsFor(r, checkIn, checkOut);
      let nextAvailable: ISODate | undefined;
      if (unitsLeft === 0) {
        for (let k = 1; k <= 60 && !nextAvailable; k++) {
          const ci = addDays(checkIn, k);
          if (this.unitsFor(r, ci, addDays(ci, nights)) > 0) nextAvailable = ci;
        }
      }
      return { room: r.room, unitsLeft, nextAvailable, ratePlans: this.ratePlans(r, checkIn, checkOut) };
    });

    const alternatives: AvailabilityResponse["alternatives"] = [];
    if (rooms.every((r) => r.unitsLeft === 0)) {
      for (let k = 1; k <= 30 && alternatives.length < 2; k++) {
        const ci = addDays(checkIn, k * nights);
        const co = addDays(ci, nights);
        if (DEMO_ROOMS.some((r) => this.unitsFor(r, ci, co) > 0)) alternatives.push({ checkIn: ci, checkOut: co });
      }
    }
    return { checkIn, checkOut, nights, rooms, alternatives, minNights: this.minNightsOn(checkIn) };
  }

  // ---------------------------------------------------------------- quote

  private calculator(property: Property): PricingCalculator {
    return new PricingCalculator(property.taxSlabs, property.extrasTaxRate);
  }

  private buildQuote(req: QuoteRequest): Omit<Quote, "quoteToken" | "expiresAt"> {
    const property = this.propertyByHid(req.hid);
    if (!property.bookingsEnabled) throw new HttpError(403, "BOOKINGS_OFF", "Direct bookings are paused for this property.");
    this.validateStay(property, req.checkIn, req.checkOut);
    const groups: RoomGuests[] = req.rooms;

    const units: { room: DemoRoom; rate: RatePlan; maxOccupancy: number; maxAdults: number }[] = [];
    for (const sel of req.selections) {
      const room = DEMO_ROOMS.find((r) => r.room.id === sel.roomTypeId);
      const rate = room && this.ratePlans(room, req.checkIn, req.checkOut).find((p) => p.id === sel.ratePlanId);
      if (!room || !rate) throw new HttpError(422, "UNKNOWN_RATE", "One of the chosen rooms is no longer offered.");
      for (let i = 0; i < sel.qty; i++) units.push({ room, rate, maxOccupancy: room.room.maxOccupancy, maxAdults: room.room.maxAdults });
    }
    for (const room of DEMO_ROOMS) {
      const wanted = units.filter((u) => u.room === room).length;
      if (wanted > this.unitsFor(room, req.checkIn, req.checkOut)) {
        throw new HttpError(409, "ROOMS_UNAVAILABLE", `${room.room.name} has no rooms left for these dates.`);
      }
    }
    if (units.length !== groups.length) {
      throw new HttpError(422, "ROOM_COUNT", `Choose ${groups.length} ${groups.length === 1 ? "room" : "rooms"} for your guests.`);
    }
    const pairs = assignGroups(groups, units);
    if (!pairs) throw new HttpError(422, "GUESTS_DONT_FIT", "The chosen rooms can't hold your guests. Choose a larger room.");

    let promoPercent = 0;
    let promo: Quote["promo"];
    if (req.promoCode) {
      const code = req.promoCode.trim().toUpperCase();
      promoPercent = DEMO_PROMOS[code] ?? 0;
      promo = promoPercent
        ? { code, applied: true, message: `${promoPercent}% off room prices applied.` }
        : { code, applied: false, message: "This code isn't valid for these dates." };
    }

    const calc = this.calculator(property);
    const extras = DEMO_EXTRAS.filter((e) => req.extras.includes(e.id));
    const t = totals(groups);
    const nights = nightsBetween(req.checkIn, req.checkOut);
    const breakdown = calc.breakdown(
      pairs.map((p) => ({ label: `${p.unit.room.room.name} · ${p.unit.rate.name}`, rate: p.unit.rate, group: p.group })),
      extras,
      { adults: t.adults, nights, rooms: t.rooms },
      promoPercent,
    );

    const terms = strictestTerms(pairs.map((p) => p.unit.rate.cancellation));
    const chargeAfterDeadline = terms.refundable ? Math.max(...pairs.map((p) => calc.firstNightCharge(p.unit.rate, p.group))) : undefined;
    const settings = terms.refundable ? property.payment : { ...property.payment, options: ["full" as const] };

    return {
      ...breakdown,
      promo,
      paymentPlans: calc.paymentPlans(breakdown.total, settings),
      cancellation: { ...terms, chargeAfterDeadline },
    };
  }

  private quote(req: QuoteRequest): Quote {
    const quote = this.buildQuote(req);
    const exp = this.now().getTime() + QUOTE_MINUTES * 60_000;
    return { ...quote, quoteToken: encodeToken({ req, total: quote.total, exp }), expiresAt: new Date(exp).toISOString() };
  }

  // ---------------------------------------------------------------- bookings

  private save() {
    this.store.setItem(STORE_KEY, JSON.stringify({ bookings: this.bookings, seq: this.seq }));
  }

  private order(booking: StoredBooking): RazorpayOrder {
    return { provider: "razorpay", keyId: "rzp_demo", orderId: `order_${randomId(14)}`, amount: booking.payNow, currency: "INR" };
  }

  private createBooking(body: CreateBookingRequest, idempotencyKey?: string): CreateBookingResponse {
    if (idempotencyKey && this.idempotency.has(idempotencyKey)) return this.idempotency.get(idempotencyKey)!;
    const token = decodeToken(body.quoteToken ?? "");
    if (!token || token.req.hid !== body.hid) throw new HttpError(422, "INVALID_QUOTE", "Please review your booking again.");
    if (token.exp < this.now().getTime()) throw new HttpError(409, "QUOTE_EXPIRED", "Your booking session has expired.");

    const quote = this.buildQuote(token.req);
    if (quote.total !== token.total) throw new HttpError(409, "PRICE_CHANGED", "The price for these dates has changed. Please review it.");

    const g = body.guest;
    if (!g?.fullName?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email ?? "") || phoneKey(g.phone ?? "").length < 10) {
      throw new HttpError(422, "INVALID_GUEST", "Check the guest's name, email and phone number.");
    }
    const plan = quote.paymentPlans.find((p) => p.option === body.paymentOption);
    if (!plan) throw new HttpError(422, "PAYMENT_OPTION", "This way of paying isn't available for this booking.");

    this.seq += 1;
    const ref = `EZ-${token.req.checkIn.slice(2).replace(/-/g, "")}-${String(this.seq).padStart(4, "0")}`;
    const booking: StoredBooking = {
      ref,
      accessToken: randomId(),
      hid: body.hid,
      status: plan.payNow > 0 ? "pending_payment" : "confirmed",
      phoneKey: phoneKey(g.phone),
      request: token.req,
      quote,
      paymentOption: plan.option,
      payNow: plan.payNow,
      paid: 0,
      guest: g,
      createdAt: this.now().toISOString(),
    };
    this.bookings.push(booking);
    this.save();
    const response: CreateBookingResponse = {
      bookingRef: ref,
      accessToken: booking.accessToken,
      status: booking.status,
      payment: plan.payNow > 0 ? this.order(booking) : undefined,
    };
    if (idempotencyKey) this.idempotency.set(idempotencyKey, response);
    return response;
  }

  /** Demo stand-in for the payment provider's webhook. */
  completePayment(ref: string, success: boolean) {
    const b = this.bookings.find((x) => x.ref === ref);
    if (!b || b.status !== "pending_payment") return;
    b.status = success ? "confirmed" : "payment_failed";
    b.paid = success ? b.payNow : 0;
    this.save();
  }

  private byToken(ref: string, token: string): StoredBooking {
    const b = this.bookings.find((x) => x.ref === ref);
    if (!b || !token || b.accessToken !== token) throw new HttpError(404, "BOOKING_NOT_FOUND", "This booking couldn't be found.");
    return b;
  }

  private bookingByToken(ref: string, token: string): BookingSummary {
    return this.summary(this.byToken(ref, token));
  }

  private retryPayment(ref: string, token: string): RazorpayOrder {
    const b = this.byToken(ref, token);
    if (b.status === "confirmed") throw new HttpError(409, "ALREADY_PAID", "This booking is already paid.");
    if (b.status === "cancelled") throw new HttpError(409, "CANCELLED", "This booking was cancelled.");
    b.status = "pending_payment";
    this.save();
    return this.order(b);
  }

  private summary(b: StoredBooking): BookingSummary {
    const p = this.propertyByHid(b.hid);
    const roomLines = b.quote.lines.filter((l) => l.kind === "room");
    const units = b.request.selections.reduce((n, s) => n + s.qty, 0);
    const firstRoom = DEMO_ROOMS.find((r) => r.room.id === b.request.selections[0]?.roomTypeId);
    const roomName = firstRoom?.room.name ?? "Room";
    const extras = DEMO_EXTRAS.filter((e) => b.request.extras.includes(e.id)).map((e) =>
      e.needs === "flight_number" && b.guest.extraDetails?.[e.id] ? `${e.name} · flight ${b.guest.extraDetails[e.id]}` : e.name,
    );
    return {
      bookingRef: b.ref,
      ndid: DEMO_NDID,
      status: b.status,
      hid: b.hid,
      propertyName: p.name,
      city: p.city,
      photo: p.photos[0],
      checkIn: b.request.checkIn,
      checkOut: b.request.checkOut,
      nights: nightsBetween(b.request.checkIn, b.request.checkOut),
      checkInTime: p.policies.checkInTime,
      checkOutTime: p.policies.checkOutTime,
      roomsLabel: units > 1 || roomLines.length > 1 ? `${units} rooms` : `1 ${roomName}`,
      guestsLabel: guestSummary(b.request.rooms, { withRooms: false }),
      guestName: b.guest.fullName,
      guestEmail: b.guest.email,
      extrasLabel: extras,
      lines: b.quote.lines,
      tax: b.quote.tax,
      taxLabel: b.quote.taxLabel,
      total: b.quote.total,
      paid: b.paid,
      due: b.status === "cancelled" ? 0 : b.quote.total - b.paid,
      cancellation: b.quote.cancellation,
      contact: { phone: p.contact.phone, whatsapp: p.contact.whatsapp, mapsUrl: p.location?.mapsUrl },
      createdAt: b.createdAt,
    };
  }

  // ---------------------------------------------------------------- guest login

  private sendOtp(phone: string) {
    if (phoneKey(phone).length < 10) throw new HttpError(422, "INVALID_PHONE", "Enter a valid mobile number.");
    return { sentTo: maskPhone(phone), resendAfterSeconds: 30 };
  }

  private verifyOtp(phone: string, code: string): GuestSession {
    if (phoneKey(phone).length < 10) throw new HttpError(422, "INVALID_PHONE", "Enter a valid mobile number.");
    if (code !== DEMO_OTP) throw new HttpError(401, "INVALID_CODE", "That code isn't right. Check it and try again.");
    const key = phoneKey(phone);
    const known = this.registered.get(key) ?? (() => {
      const last = [...this.bookings].reverse().find((b) => b.phoneKey === key);
      return last ? { name: last.guest.fullName, email: last.guest.email } : undefined;
    })();
    const expiresAt = new Date(this.now().getTime() + 7 * 86_400_000).toISOString();
    return { token: `demo.${key}`, phone, name: known?.name, email: known?.email, expiresAt };
  }

  private register(body: Record<string, unknown>) {
    const name = String(body.fullName ?? "").trim();
    const email = String(body.email ?? "").trim();
    const phone = String(body.phone ?? "");
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, "INVALID_DETAILS", "Check your name and email.");
    this.registered.set(phoneKey(phone), { name, email });
    return this.sendOtp(phone);
  }

  private sessionPhone(auth?: string): string {
    const token = auth?.replace(/^Bearer\s+/i, "") ?? "";
    if (!token.startsWith("demo.")) throw new HttpError(401, "SIGNED_OUT", "Please log in again.");
    return token.slice(5);
  }

  private myBookings(auth?: string): { bookings: BookingSummary[] } {
    const key = this.sessionPhone(auth);
    return { bookings: this.bookings.filter((b) => b.phoneKey === key).map((b) => this.summary(b)).reverse() };
  }

  private ownBooking(auth: string | undefined, ref: string): StoredBooking {
    const key = this.sessionPhone(auth);
    const b = this.bookings.find((x) => x.ref === ref && x.phoneKey === key);
    if (!b) throw new HttpError(404, "BOOKING_NOT_FOUND", "This booking couldn't be found.");
    return b;
  }

  // ---------------------------------------------------------------- cancellation

  private cancellationPreview(b: StoredBooking): CancellationPreview {
    if (b.status === "cancelled") throw new HttpError(409, "CANCELLED", "This booking is already cancelled.");
    const terms = b.quote.cancellation;
    const within = terms.refundable && !!terms.freeUntil && new Date(terms.freeUntil).getTime() > this.now().getTime();
    // The hotel keeps at most what was paid; any balance still due is waived.
    const fee = !terms.refundable ? b.paid : within ? 0 : Math.min(b.paid, terms.chargeAfterDeadline ?? 0);
    const refund = b.paid - fee;
    return {
      bookingRef: b.ref,
      withinFreeWindow: within,
      freeUntil: terms.freeUntil,
      amountPaid: b.paid,
      fee,
      refund,
      balanceWaived: b.quote.total - b.paid,
      note: within
        ? "You're within the free-cancellation window."
        : terms.refundable
          ? "The free-cancellation window has ended. One night is charged."
          : "This rate is non-refundable.",
    };
  }

  private cancelOtp(b: StoredBooking) {
    if (b.status === "cancelled") throw new HttpError(409, "CANCELLED", "This booking is already cancelled.");
    b.cancelOtpSent = true;
    this.save();
    return { sentTo: maskPhone(b.guest.phone), resendAfterSeconds: 30 };
  }

  private cancel(b: StoredBooking, code: string): CancellationPreview {
    if (!b.cancelOtpSent) throw new HttpError(409, "OTP_REQUIRED", "Request a code first.");
    if (code !== DEMO_OTP) throw new HttpError(401, "INVALID_CODE", "That code isn't right. Check it and try again.");
    const preview = this.cancellationPreview(b);
    b.status = "cancelled";
    this.save();
    return preview;
  }

  // ---------------------------------------------------------------- enquiries

  private enquiry(body: EnquiryRequest) {
    this.propertyByHid(body.hid);
    if (!body.fullName?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email ?? "") || phoneKey(body.phone ?? "").length < 10) {
      throw new HttpError(422, "INVALID_DETAILS", "Check your name, email and phone number.");
    }
    return { enquiryId: `ENQ-${randomId(6).toUpperCase()}` };
  }
}

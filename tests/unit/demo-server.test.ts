import { test } from "node:test";
import assert from "node:assert/strict";
import { DemoEngineServer, type DemoResponse } from "../../src/services/demo/server.ts";
import { encodeRooms, emptyRoom, decodeRooms } from "../../src/lib/occupancy.ts";
import type { AvailabilityResponse, BookingSummary, CancellationPreview, CreateBookingResponse, GuestSession, Quote, QuoteRequest } from "../../src/types/engine.ts";

// 1 Dec 2026, 11:30 in India. "Today" for the property is 2026-12-01.
const NOW = new Date("2026-12-01T06:00:00Z");
const server = () => new DemoEngineServer({ now: () => NOW, latencyMs: 0 });

function ok<T>(res: DemoResponse): T {
  if ("error" in res) assert.fail(`expected data, got ${res.error.status} ${res.error.data.error.code}`);
  return res.data as T;
}
function err(res: DemoResponse): { status: number; code: string } {
  if (!("error" in res)) assert.fail("expected an error");
  return { status: res.error.status, code: res.error.data.error.code };
}

const guest = { fullName: "Aditi Sharma", email: "aditi@example.com", phone: "+91 98765 43210", otherGuests: [] };
const stay: QuoteRequest = {
  hid: "demo-haveli",
  checkIn: "2026-12-03",
  checkOut: "2026-12-05",
  rooms: [emptyRoom()],
  selections: [{ roomTypeId: "deluxe", ratePlanId: "deluxe-ro", qty: 1 }],
  extras: ["pickup"],
};

test("rooms encoding round-trips", () => {
  const rooms = [{ adults: 2, children: 1, childAges: [8], infants: 0 }, { adults: 2, children: 0, childAges: [], infants: 1 }];
  assert.equal(encodeRooms(rooms), "2-8-0_2--1");
  assert.deepEqual(decodeRooms("2-8-0_2--1"), rooms);
  assert.equal(decodeRooms("x"), null);
});

test("property: unknown hid is 404, paused property says so", async () => {
  const s = server();
  assert.deepEqual(err(await s.handle({ url: "booking/property", params: { ndid: "demo", hid: "nope" } })), { status: 404, code: "PROPERTY_NOT_FOUND" });
  const paused = ok<{ bookingsEnabled: boolean }>(await s.handle({ url: "booking/property", params: { ndid: "demo", hid: "demo-paused" } }));
  assert.equal(paused.bookingsEnabled, false);
});

test("availability: units, sold-out room with next date, design prices", async () => {
  const a = ok<AvailabilityResponse>(
    await server().handle({ url: "booking/availability", params: { hid: "demo-haveli", checkIn: "2026-12-03", checkOut: "2026-12-05", rooms: "2--0" } }),
  );
  assert.equal(a.nights, 2);
  const deluxe = a.rooms.find((r) => r.room.id === "deluxe")!;
  assert.equal(deluxe.unitsLeft, 2);
  assert.deepEqual(deluxe.ratePlans[0].nightly, [675000, 675000]);
  assert.match(deluxe.ratePlans[0].cancellation.text, /Free cancellation until 1 Dec, 2:00 PM IST/);
  const courtyard = a.rooms.find((r) => r.room.id === "courtyard")!;
  assert.equal(courtyard.unitsLeft, 0);
  assert.equal(courtyard.nextAvailable, "2026-12-07");
});

test("availability: fully booked dates offer alternatives; past dates and min stay refused", async () => {
  const s = server();
  const full = ok<AvailabilityResponse>(await s.handle({ url: "booking/availability", params: { hid: "demo-haveli", checkIn: "2026-12-10", checkOut: "2026-12-12", rooms: "2--0" } }));
  assert.ok(full.rooms.every((r) => r.unitsLeft === 0));
  assert.deepEqual(full.alternatives[0], { checkIn: "2026-12-12", checkOut: "2026-12-14" });
  assert.equal(err(await s.handle({ url: "booking/availability", params: { hid: "demo-haveli", checkIn: "2026-11-30", checkOut: "2026-12-02", rooms: "2--0" } })).code, "INVALID_DATES");
  // 4 Dec 2026 is a Friday: two nights minimum.
  assert.equal(err(await s.handle({ url: "booking/availability", params: { hid: "demo-haveli", checkIn: "2026-12-04", checkOut: "2026-12-05", rooms: "2--0" } })).code, "MIN_STAY");
  assert.equal(err(await s.handle({ url: "booking/availability", params: { hid: "demo-error", checkIn: "2026-12-03", checkOut: "2026-12-05", rooms: "2--0" } })).status, 503);
});

test("calendar marks past and fully booked days", async () => {
  const c = ok<{ days: { date: string; available: boolean }[] }>(await server().handle({ url: "booking/calendar", params: { hid: "demo-haveli", from: "2026-11-30", to: "2026-12-12" } }));
  const closed = c.days.filter((d) => !d.available).map((d) => d.date);
  assert.deepEqual(closed, ["2026-11-30", "2026-12-10", "2026-12-11"]);
});

test("quote: design totals, promo, wrong room count, guests that don't fit", async () => {
  const s = server();
  const q = ok<Quote>(await s.handle({ url: "booking/quote", method: "POST", body: stay }));
  assert.equal(q.total, 1543500);
  assert.equal(q.tax, 73500);
  assert.deepEqual(q.paymentPlans.map((p) => [p.option, p.payNow]), [["full", 1543500], ["part", 500000], ["hotel", 0]]);
  assert.equal(q.cancellation.chargeAfterDeadline, 708750);

  const promo = ok<Quote>(await s.handle({ url: "booking/quote", method: "POST", body: { ...stay, promoCode: "welcome10" } }));
  assert.equal(promo.promo?.applied, true);
  assert.equal(promo.discount, 135000);
  const bad = ok<Quote>(await s.handle({ url: "booking/quote", method: "POST", body: { ...stay, promoCode: "NOPE" } }));
  assert.equal(bad.promo?.applied, false);
  assert.equal(bad.discount, 0);

  assert.equal(err(await s.handle({ url: "booking/quote", method: "POST", body: { ...stay, rooms: [emptyRoom(), emptyRoom()] } })).code, "ROOM_COUNT");
  assert.equal(err(await s.handle({ url: "booking/quote", method: "POST", body: { ...stay, rooms: [emptyRoom(3)] } })).code, "GUESTS_DONT_FIT");
  assert.equal(err(await s.handle({ url: "booking/quote", method: "POST", body: { ...stay, selections: [{ roomTypeId: "deluxe", ratePlanId: "deluxe-ro", qty: 3 }], rooms: [emptyRoom(), emptyRoom(), emptyRoom()] } })).code, "ROOMS_UNAVAILABLE");
});

test("non-refundable rate allows paying in full only", async () => {
  const q = ok<Quote>(await server().handle({ url: "booking/quote", method: "POST", body: { ...stay, selections: [{ roomTypeId: "deluxe", ratePlanId: "deluxe-bb", qty: 1 }] } }));
  assert.deepEqual(q.paymentPlans.map((p) => p.option), ["full"]);
  assert.equal(q.cancellation.refundable, false);
});

test("booking: idempotent, payment confirms it, ref alone reveals nothing", async () => {
  const s = server();
  const q = ok<Quote>(await s.handle({ url: "booking/quote", method: "POST", body: stay }));
  const body = { hid: "demo-haveli", quoteToken: q.quoteToken, paymentOption: "part", guest };
  const a = ok<CreateBookingResponse>(await s.handle({ url: "bookings", method: "POST", body, headers: { "Idempotency-Key": "k1" } }));
  const again = ok<CreateBookingResponse>(await s.handle({ url: "bookings", method: "POST", body, headers: { "Idempotency-Key": "k1" } }));
  assert.equal(again.bookingRef, a.bookingRef);
  assert.equal(a.status, "pending_payment");
  assert.equal(a.payment?.amount, 500000);
  assert.match(a.bookingRef, /^EZ-261203-\d{4}$/);

  assert.equal(err(await s.handle({ url: `bookings/${a.bookingRef}` })).status, 404);
  assert.equal(err(await s.handle({ url: `bookings/${a.bookingRef}`, params: { token: "guess" } })).status, 404);

  s.completePayment(a.bookingRef, true);
  const b = ok<BookingSummary>(await s.handle({ url: `bookings/${a.bookingRef}`, params: { token: a.accessToken } }));
  assert.equal(b.status, "confirmed");
  assert.equal(b.paid, 500000);
  assert.equal(b.due, 1043500);
  assert.deepEqual(b.extrasLabel, ["Airport pickup"]);
});

test("booking: pay at hotel is confirmed at once; bad guest and expired quote refused", async () => {
  let now = NOW;
  const s = new DemoEngineServer({ now: () => now, latencyMs: 0 });
  const q = ok<Quote>(await s.handle({ url: "booking/quote", method: "POST", body: stay }));
  const hotel = ok<CreateBookingResponse>(await s.handle({ url: "bookings", method: "POST", body: { hid: "demo-haveli", quoteToken: q.quoteToken, paymentOption: "hotel", guest } }));
  assert.equal(hotel.status, "confirmed");
  assert.equal(hotel.payment, undefined);
  assert.equal(err(await s.handle({ url: "bookings", method: "POST", body: { hid: "demo-haveli", quoteToken: q.quoteToken, paymentOption: "hotel", guest: { ...guest, email: "x" } } })).code, "INVALID_GUEST");
  now = new Date(NOW.getTime() + 16 * 60_000);
  assert.equal(err(await s.handle({ url: "bookings", method: "POST", body: { hid: "demo-haveli", quoteToken: q.quoteToken, paymentOption: "hotel", guest } })).code, "QUOTE_EXPIRED");
});

test("guest login, my bookings, cancel with OTP inside the free window", async () => {
  const s = server();
  const q = ok<Quote>(await s.handle({ url: "booking/quote", method: "POST", body: { ...stay, checkIn: "2026-12-14", checkOut: "2026-12-16" } }));
  const made = ok<CreateBookingResponse>(await s.handle({ url: "bookings", method: "POST", body: { hid: "demo-haveli", quoteToken: q.quoteToken, paymentOption: "part", guest } }));
  s.completePayment(made.bookingRef, true);

  assert.equal(err(await s.handle({ url: "guest/verify", method: "POST", body: { phone: guest.phone, code: "000000" } })).code, "INVALID_CODE");
  const session = ok<GuestSession>(await s.handle({ url: "guest/verify", method: "POST", body: { phone: "9876543210", code: "123456" } }));
  assert.equal(session.name, "Aditi Sharma");
  const auth = { authorization: `Bearer ${session.token}` };

  const mine = ok<{ bookings: BookingSummary[] }>(await s.handle({ url: "guest/bookings", headers: auth }));
  assert.equal(mine.bookings.length, 1);
  assert.equal(err(await s.handle({ url: "guest/bookings" })).status, 401);
  assert.equal(err(await s.handle({ url: `guest/bookings/${made.bookingRef}`, headers: { authorization: "Bearer demo.1111111111" } })).status, 404);

  const preview = ok<CancellationPreview>(await s.handle({ url: `guest/bookings/${made.bookingRef}/cancellation`, headers: auth }));
  assert.equal(preview.withinFreeWindow, true);
  assert.deepEqual([preview.amountPaid, preview.fee, preview.refund, preview.balanceWaived], [500000, 0, 500000, 1043500]);

  assert.equal(err(await s.handle({ url: `guest/bookings/${made.bookingRef}/cancel`, method: "POST", body: { code: "123456" }, headers: auth })).code, "OTP_REQUIRED");
  ok(await s.handle({ url: `guest/bookings/${made.bookingRef}/cancel-otp`, method: "POST", headers: auth }));
  ok(await s.handle({ url: `guest/bookings/${made.bookingRef}/cancel`, method: "POST", body: { code: "123456" }, headers: auth }));
  const after = ok<BookingSummary>(await s.handle({ url: `guest/bookings/${made.bookingRef}`, headers: auth }));
  assert.equal(after.status, "cancelled");
  assert.equal(after.due, 0);
});

test("cancelling after the free window keeps one night, capped at what was paid", async () => {
  let now = NOW;
  const s = new DemoEngineServer({ now: () => now, latencyMs: 0 });
  const q = ok<Quote>(await s.handle({ url: "booking/quote", method: "POST", body: stay }));
  const made = ok<CreateBookingResponse>(await s.handle({ url: "bookings", method: "POST", body: { hid: "demo-haveli", quoteToken: q.quoteToken, paymentOption: "full", guest } }));
  s.completePayment(made.bookingRef, true);
  now = new Date("2026-12-02T06:00:00Z"); // after 1 Dec 2:00 PM
  const session = ok<GuestSession>(await s.handle({ url: "guest/verify", method: "POST", body: { phone: guest.phone, code: "123456" } }));
  const preview = ok<CancellationPreview>(await s.handle({ url: `guest/bookings/${made.bookingRef}/cancellation`, headers: { authorization: `Bearer ${session.token}` } }));
  assert.equal(preview.withinFreeWindow, false);
  assert.equal(preview.fee, 708750);
  assert.equal(preview.refund, 1543500 - 708750);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidFlight, isValidGstin, isValidPhone, validateGuest } from "../../src/lib/validation.ts";
import { cartSlice, initialCart, isHoldExpired, quantitySet, bookingCreated, bookingConfirmed, guestUpdated, roomsSelected } from "../../src/store/slices/cart.ts";
import { datesChosen, guestsChosen, initialSearch, searchSlice, stayFromLink, searchReset } from "../../src/store/slices/search.ts";
import { isOtherProperty } from "../../src/store/slices/engine.ts";
import { isSessionValid } from "../../src/store/slices/auth.ts";

test("phone numbers: Indian forms and international with +", () => {
  for (const ok of ["9876543210", "+91 98765 43210", "098765 43210", "+44 20 7946 0958"]) assert.equal(isValidPhone(ok), true, ok);
  for (const bad of ["12345", "1234567890", "+91 12345 67890", "abc"]) assert.equal(isValidPhone(bad), false, bad);
});

test("GSTIN and flight numbers", () => {
  assert.equal(isValidGstin("08abcde1234f1z5"), true);
  assert.equal(isValidGstin("08ABCDE1234F1Y5"), false);
  assert.equal(isValidFlight("6E 2205"), true);
  assert.equal(isValidFlight("ai101"), true);
  assert.equal(isValidFlight("flight"), false);
});

test("guest form: every problem is reported at once", () => {
  const errors = validateGuest({ fullName: "A", email: "x@", phone: "123", otherGuests: [], gstNumber: "nope" });
  assert.deepEqual(Object.keys(errors).sort(), ["email", "fullName", "gstNumber", "phone"]);
  assert.deepEqual(validateGuest({ fullName: "Aditi Sharma", email: "aditi@example.com", phone: "+91 98765 43210", otherGuests: [] }), {});
});

test("cart: changing dates or guests drops chosen rooms but keeps guest details", () => {
  let cart = cartSlice.reducer(initialCart, quantitySet({ roomTypeId: "deluxe", ratePlanId: "ro", qty: 1 }));
  cart = cartSlice.reducer(cart, guestUpdated({ fullName: "Aditi" }));
  assert.equal(roomsSelected(cart.selections), 1);
  const afterDates = cartSlice.reducer(cart, datesChosen({ checkIn: "2026-12-10", checkOut: "2026-12-12" }));
  assert.equal(afterDates.selections.length, 0);
  assert.equal(afterDates.guest.fullName, "Aditi");
  const afterGuests = cartSlice.reducer(cart, guestsChosen([{ adults: 1, children: 0, childAges: [], infants: 0 }]));
  assert.equal(afterGuests.selections.length, 0);
  assert.deepEqual(cartSlice.reducer(cart, searchReset()), initialCart);
});

test("cart: quantity 0 removes; a failed payment keeps the cart; confirmation empties it", () => {
  let cart = cartSlice.reducer(initialCart, quantitySet({ roomTypeId: "a", ratePlanId: "x", qty: 2 }));
  cart = cartSlice.reducer(cart, quantitySet({ roomTypeId: "a", ratePlanId: "x", qty: 0 }));
  assert.equal(cart.selections.length, 0);
  cart = cartSlice.reducer(cart, quantitySet({ roomTypeId: "a", ratePlanId: "x", qty: 1 }));
  cart = cartSlice.reducer(cart, bookingCreated({ ref: "EZ-1", token: "t" }));
  assert.equal(cart.selections.length, 1);
  cart = cartSlice.reducer(cart, bookingConfirmed());
  assert.equal(cart.selections.length, 0);
  assert.deepEqual(cart.lastBooking, { ref: "EZ-1", token: "t" });
});

test("search: a stay from the link spreads guests over rooms", () => {
  const s = searchSlice.reducer(initialSearch, stayFromLink({ checkIn: "2026-12-10", checkOut: "2026-12-12", adults: 5, rooms: 2, children: 1 }));
  assert.equal(s.checkIn, "2026-12-10");
  assert.deepEqual(s.rooms.map((r) => [r.adults, r.children]), [[3, 1], [2, 0]]);
  assert.deepEqual(s.rooms[0].childAges, [null]);
});

test("hold expiry, other property, guest session validity", () => {
  assert.equal(isHoldExpired(null), false);
  assert.equal(isHoldExpired("2026-12-01T10:00:00Z", Date.parse("2026-12-01T10:00:01Z")), true);
  assert.equal(isOtherProperty(null, { ndid: "a", hid: "1" }), false);
  assert.equal(isOtherProperty({ ndid: "a", hid: "1" }, { ndid: "a", hid: "2" }), true);
  assert.equal(isSessionValid({ token: "t", phone: "1", expiresAt: "2999-01-01T00:00:00Z" }), true);
  assert.equal(isSessionValid({ token: "t", phone: "1", expiresAt: "2000-01-01T00:00:00Z" }), false);
});

test("spreadGuests: the same guests over a new number of rooms, an adult in each", async () => {
  const { spreadGuests } = await import("../../src/lib/occupancy.ts");
  const one = [{ adults: 3, children: 1, childAges: [8], infants: 1 }];
  assert.deepEqual(spreadGuests(one, 2), [
    { adults: 2, children: 1, childAges: [8], infants: 1 },
    { adults: 1, children: 0, childAges: [], infants: 0 },
  ]);
  // back to one room: everyone together again
  assert.deepEqual(spreadGuests(spreadGuests(one, 2), 1), one);
  // more rooms than adults: each room still gets an adult
  assert.deepEqual(spreadGuests([{ adults: 1, children: 0, childAges: [], infants: 0 }], 2).map((r) => r.adults), [1, 1]);
});

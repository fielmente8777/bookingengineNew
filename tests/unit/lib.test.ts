import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  formatDate,
  formatDayShort,
  formatDeadline,
  formatRange,
  formatTime,
  isISODate,
  monthGrid,
  nightsBetween,
  shiftMonth,
  stayNights,
  todayIn,
} from "../../src/lib/dates.ts";
import { formatINR } from "../../src/lib/money.ts";
import { assignGroups, emptyRoom, guestProblems, guestSummary, withChildren } from "../../src/lib/occupancy.ts";
import { engineHref, parseEngineParams } from "../../src/lib/engine-link.ts";

test("dates: validation rejects impossible days", () => {
  assert.equal(isISODate("2026-12-10"), true);
  assert.equal(isISODate("2026-02-30"), false);
  assert.equal(isISODate("10-12-2026"), false);
  assert.equal(isISODate(undefined), false);
});

test("dates: nights never include the check-out day", () => {
  assert.equal(nightsBetween("2026-12-10", "2026-12-12"), 2);
  assert.deepEqual(stayNights("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01"]);
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("dates: today follows the property's zone, not the browser's", () => {
  // 20:00 UTC on 9 Dec is already 10 Dec in India.
  assert.equal(todayIn("Asia/Kolkata", new Date("2026-12-09T20:00:00Z")), "2026-12-10");
  assert.equal(todayIn("UTC", new Date("2026-12-09T20:00:00Z")), "2026-12-09");
});

test("dates: formats match the design", () => {
  assert.equal(formatDate("2026-12-10"), "10 Dec 2026");
  assert.equal(formatDayShort("2026-12-10"), "Thu, 10 Dec");
  assert.equal(formatRange("2026-12-10", "2026-12-12"), "10–12 Dec 2026");
  assert.equal(formatRange("2026-11-30", "2026-12-02"), "30 Nov – 2 Dec 2026");
  assert.equal(formatRange("2026-12-30", "2027-01-02"), "30 Dec 2026 – 2 Jan 2027");
  assert.equal(formatTime("14:00"), "2:00 PM");
  assert.equal(formatTime("00:30"), "12:30 AM");
  assert.equal(formatDeadline("2026-12-08T14:00:00+05:30", "Asia/Kolkata"), "8 Dec 2026, 2:00 PM");
});

test("dates: December 2026 grid starts on Tuesday (Monday-first)", () => {
  const grid = monthGrid(2026, 11);
  assert.deepEqual(grid[0], [null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.equal(grid.length, 5);
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month0: 0 });
  assert.deepEqual(shiftMonth(2027, 0, -1), { year: 2026, month0: 11 });
});

test("money: Indian grouping, paise only when present", () => {
  assert.equal(formatINR(1417500), "₹14,175");
  assert.equal(formatINR(708750), "₹7,087.50");
  assert.equal(formatINR(15000000), "₹1,50,000");
  assert.equal(formatINR(0), "₹0");
});

test("occupancy: summaries read like the design", () => {
  assert.equal(guestSummary([emptyRoom()]), "1 room · 2 adults");
  const rooms = [
    { adults: 2, children: 1, childAges: [8], infants: 0 },
    { adults: 2, children: 0, childAges: [], infants: 1 },
  ];
  assert.equal(guestSummary(rooms), "2 rooms · 4 adults · 1 child · 1 infant");
});

test("occupancy: child ages are kept when the count changes, and required", () => {
  const r = withChildren({ adults: 2, children: 1, childAges: [8], infants: 0 }, 2);
  assert.deepEqual(r.childAges, [8, null]);
  assert.equal(guestProblems([r]).length, 1);
  assert.deepEqual(withChildren(r, 0).childAges, []);
});

test("occupancy: biggest party gets the biggest room", () => {
  const groups = [emptyRoom(1), { adults: 3, children: 0, childAges: [], infants: 0 }];
  const deluxe = { name: "deluxe", maxOccupancy: 2, maxAdults: 2 };
  const suite = { name: "suite", maxOccupancy: 3, maxAdults: 3 };
  const pairs = assignGroups(groups, [deluxe, suite]);
  assert.ok(pairs);
  assert.equal(pairs[1].unit.name, "suite");
  assert.equal(assignGroups(groups, [deluxe, deluxe]), null);
  assert.equal(assignGroups(groups, [suite]), null);
});

test("engine link: same format as the old engine", () => {
  const q = new URLSearchParams("id=abc&hid=123&checkin=2026-12-10&checkout=2026-12-12&adults=3");
  assert.deepEqual(parseEngineParams(q), {
    ndid: "abc",
    hid: "123",
    checkIn: "2026-12-10",
    checkOut: "2026-12-12",
    adults: 3,
    children: undefined,
    rooms: undefined,
  });
  assert.equal(parseEngineParams(new URLSearchParams("id=abc")), null);
  const bad = parseEngineParams(new URLSearchParams("id=a&hid=b&checkin=2026-12-12&checkout=2026-12-10&adults=99"));
  assert.equal(bad?.checkIn, undefined);
  assert.equal(bad?.adults, undefined);
  assert.equal(engineHref("/book/payment", { ndid: "a b", hid: "1" }, { ref: "EZ-1" }), "/book/payment/?id=a+b&hid=1&ref=EZ-1");
});

import { buildIcs } from "../../src/lib/ics.ts";

test("calendar file: all-day stay, escaped text, CRLF lines", () => {
  const ics = buildIcs(
    { bookingRef: "EZ-261210-0042", propertyName: "Demo Haveli, Jaipur", address: "Old City Road; Jaipur", checkIn: "2026-12-10", checkOut: "2026-12-12", checkInTime: "2:00 PM", checkOutTime: "11:00 AM" },
    new Date("2026-12-01T06:00:00Z"),
  );
  assert.match(ics, /DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261212\r\n/);
  assert.ok(ics.includes("SUMMARY:Stay at Demo Haveli\\, Jaipur\r\n"));
  assert.ok(ics.includes("LOCATION:Old City Road\\; Jaipur\r\n"));
  assert.match(ics, /DTSTAMP:20261201T060000Z/);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
});

test("countries: the visitor's country from the time zone, then the browser language", async () => {
  const { detectCountry, splitPhone, countryByIso } = await import("../../src/lib/countries.ts");
  assert.equal(detectCountry("Asia/Kolkata", ["en-US"]).iso, "in");
  assert.equal(detectCountry("Asia/Dubai", ["en"]).iso, "ae");
  assert.equal(detectCountry("America/Chicago", []).iso, "us");
  assert.equal(detectCountry("Etc/UTC", ["en-GB"]).iso, "gb");
  assert.equal(detectCountry(undefined, ["fr"]).iso, "in");
  const ca = countryByIso("ca")!;
  // +1 stays Canada when Canada was chosen; the longest code wins
  assert.deepEqual(splitPhone("+1 416 555 0100", ca), { country: ca, number: "416 555 0100" });
  assert.equal(splitPhone("+971 50 123 4567", ca).country.iso, "ae");
  assert.deepEqual(splitPhone("98765 43210", ca), { country: ca, number: "98765 43210" });
});

// ---- currency: shown in the guest's currency, charged in INR ----
import { currencyFor, formatCharged, formatMoney, formatRupees } from "../../src/i18n/currency.ts";

test("currency follows the language", async (t) => {
  await t.test("picks the language currency, English by where the guest is", () => {
    assert.equal(currencyFor("hi", "America/New_York"), "INR");
    assert.equal(currencyFor("en", "Asia/Kolkata"), "INR");
    assert.equal(currencyFor("en", "Europe/London"), "GBP");
    assert.equal(currencyFor("en", "America/New_York"), "USD");
    assert.equal(currencyFor("en", "Asia/Dubai"), "AED");
    assert.equal(currencyFor("en", undefined), "INR");
    assert.equal(currencyFor("es", "Europe/Madrid"), "EUR");
    assert.equal(currencyFor("es", "America/Mexico_City"), "USD");
    assert.equal(currencyFor("fr", "Europe/Paris"), "EUR");
    assert.equal(currencyFor("fr", "America/Toronto"), "CAD");
    assert.equal(currencyFor("de", "Europe/Zurich"), "CHF");
    assert.equal(currencyFor("de", "Asia/Kolkata"), "EUR");
  });

  await t.test("shows converted prices, and keeps rupees for what is charged", () => {
    const rates = { USD: 0.012, EUR: 0.011 };
    assert.equal(formatRupees(1417500), "₹14,175");
    assert.equal(formatMoney(1417500, "INR", rates), "₹14,175");
    assert.equal(formatMoney(1417500, "USD", rates), "$170");
    assert.match(formatMoney(1417500, "EUR", rates), /^156\s?€$/);
    // no rate for a currency: rupees, never a wrong number
    assert.equal(formatMoney(1417500, "GBP", rates), "₹14,175");
    assert.equal(formatCharged(1417500, "USD", rates), "₹14,175 (≈ $170)");
    assert.equal(formatCharged(1417500, "INR", rates), "₹14,175");
    assert.equal(formatMoney(-50000, "USD", rates), "−$6");
  });
});

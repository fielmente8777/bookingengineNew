import { test } from "node:test";
import assert from "node:assert/strict";
import { PricingCalculator, strictestTerms } from "../../src/lib/pricing.ts";
import { rupees } from "../../src/lib/money.ts";
import type { Extra, RatePlan, TaxSlab } from "../../src/types/engine.ts";

const GST: TaxSlab[] = [
  { upTo: rupees(7500), rate: 5 },
  { upTo: null, rate: 18 },
];

function rate(over: Partial<RatePlan> = {}): RatePlan {
  return {
    id: "ro",
    name: "Room only",
    mealPlan: "EP",
    cancellation: { refundable: true, freeUntil: "2026-12-08T14:00:00+05:30", text: "" },
    nightly: [rupees(6750), rupees(6750)],
    strikeNightly: [rupees(7500), rupees(7500)],
    baseOccupancy: 2,
    extraAdultPerNight: rupees(1000),
    childPerNight: rupees(500),
    ...over,
  };
}

const twoAdults = { adults: 2, children: 0, childAges: [], infants: 0 };
const calc = new PricingCalculator(GST, 5);

test("design numbers: Deluxe room only, 2 nights, 2 adults", () => {
  const stay = calc.roomStay(rate(), twoAdults);
  assert.equal(stay.subtotal, rupees(13500));
  assert.equal(stay.strikeSubtotal, rupees(15000));
  assert.equal(stay.tax, rupees(675));
  assert.equal(stay.total, rupees(14175));
});

test("design numbers: Bed & breakfast ₹7,200/night stays in the 5% slab", () => {
  const stay = calc.roomStay(rate({ nightly: [rupees(7200), rupees(7200)] }), twoAdults);
  assert.equal(stay.tax, rupees(720));
  assert.equal(stay.total, rupees(15120));
});

test("design numbers: booking with airport pickup totals ₹15,435", () => {
  const pickup: Extra = { id: "pickup", name: "Airport pickup", description: "", pricing: "per_stay", price: rupees(1200) };
  const b = calc.breakdown([{ label: "Deluxe room · Room only", rate: rate(), group: twoAdults }], [pickup], { adults: 2, nights: 2, rooms: 1 });
  assert.equal(b.subtotal, rupees(14700));
  assert.equal(b.tax, rupees(735));
  assert.equal(b.total, rupees(15435));
  assert.equal(b.taxLabel, "5%");
  assert.deepEqual(b.lines[0], { kind: "room", label: "Deluxe room · Room only", unitPrice: rupees(6750), quantity: 2, amount: rupees(13500) });
});

test("worked example from BOOKING-ENGINE.md: two slabs, extra adult, 10% promo", () => {
  const r = rate({ nightly: [rupees(5000), rupees(6500), rupees(8000)], strikeNightly: undefined });
  const stay = calc.roomStay(r, { adults: 3, children: 0, childAges: [], infants: 0 }, 10);
  assert.equal(stay.subtotal - stay.discount, rupees(20250));
  assert.equal(stay.tax, 206550);
  assert.equal(stay.total, 2231550);
  assert.deepEqual(stay.nights.map((n) => n.taxRate), [5, 5, 18]);
});

test("children fill free base places before they are charged", () => {
  const oneAdultOneChild = { adults: 1, children: 1, childAges: [8], infants: 0 };
  assert.equal(calc.nightCharge(rate(), 0, oneAdultOneChild), rupees(6750));
  const twoAdultsTwoChildren = { adults: 2, children: 2, childAges: [5, 9], infants: 0 };
  assert.equal(calc.nightCharge(rate(), 0, twoAdultsTwoChildren), rupees(6750 + 1000));
});

test("identical rooms are shown as one line", () => {
  const line = { label: "Deluxe room · Room only", rate: rate(), group: twoAdults };
  const b = calc.breakdown([line, line], [], { adults: 4, nights: 2, rooms: 2 });
  assert.equal(b.lines.length, 1);
  assert.equal(b.lines[0].label, "2 × Deluxe room · Room only");
  assert.equal(b.total, rupees(28350));
});

test("extras price per adult per night", () => {
  const breakfast: Extra = { id: "bf", name: "Breakfast", description: "", pricing: "per_adult_per_night", price: rupees(450) };
  assert.equal(calc.extraAmount(breakfast, { adults: 2, nights: 2, rooms: 1 }), rupees(1800));
});

test("payment plans: fixed deposit never exceeds the total", () => {
  const plans = calc.paymentPlans(rupees(15435), { options: ["full", "part", "hotel"], partAmount: rupees(5000), methods: [] });
  assert.deepEqual(plans, [
    { option: "full", payNow: rupees(15435), dueAtHotel: 0 },
    { option: "part", payNow: rupees(5000), dueAtHotel: rupees(10435) },
    { option: "hotel", payNow: 0, dueAtHotel: rupees(15435) },
  ]);
  const small = calc.paymentPlans(rupees(3000), { options: ["part"], partAmount: rupees(5000), methods: [] });
  assert.deepEqual(small[0], { option: "part", payNow: rupees(3000), dueAtHotel: 0 });
});

test("first-night cancellation charge includes its tax (₹7,087.50)", () => {
  assert.equal(calc.firstNightCharge(rate(), twoAdults), 708750);
});

test("strictest terms: non-refundable wins, else earliest deadline", () => {
  const a = { refundable: true, freeUntil: "2026-12-08T14:00:00+05:30", text: "a" };
  const b = { refundable: true, freeUntil: "2026-12-05T14:00:00+05:30", text: "b" };
  const n = { refundable: false, text: "n" };
  assert.equal(strictestTerms([a, b]).text, "b");
  assert.equal(strictestTerms([a, n, b]).text, "n");
});

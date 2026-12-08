/**
 * Demo catalogue for local development and tests (NEXT_PUBLIC_ENGINE_DATA=demo).
 *
 * Fictional properties only. The photos are the designer's illustrative sample shots
 * from the design file. Sold-out and minimum-stay dates are relative to "today", so the
 * demo never goes stale.
 *
 * Demo links (all with id=demo):
 *   hid=demo-haveli   full property page, two locations
 *   hid=demo-mahal    the second location
 *   hid=demo-minimal  optional sections hidden (design screen 02)
 *   hid=demo-paused   bookings switched off (screen 33)
 *   hid=demo-error    availability fails (screen 27)
 *   any other hid     property not found (screen 32)
 */
import type { Extra, Property, PropertyLocation, RatePlan, RoomType } from "../../types/engine.ts";
import { rupees } from "../../lib/money.ts";

export const DEMO_NDID = "demo";
export const DEMO_TZ = "Asia/Kolkata";
export const DEMO_OTP = "123456";

const photo = (name: string, caption: string) => ({ url: `/demo/${name}.jpg`, caption });
const COURTYARD = photo("courtyard", "Courtyard");
const ROOM = photo("room", "Room");
const TERRACE = photo("terrace", "Terrace");

const base: Omit<Property, "hid" | "name"> = {
  ndid: DEMO_NDID,
  tagline: "Your Jaipur story starts here.",
  category: "Heritage hotel",
  city: "Jaipur",
  region: "Rajasthan",
  address: "Old City Road, Jaipur, Rajasthan 302001",
  breadcrumb: "Jaipur / Heritage stays",
  photos: [COURTYARD, ROOM, TERRACE],
  overview: {
    title: "A heritage escape in the Pink City",
    body: "Stay in the heart of Jaipur, with courtyards, characterful rooms and time to explore the old city. Choose your dates to find your next stay.",
  },
  highlights: ["Direct booking · 10% sample offer", "Flexible room-only rates"],
  location: { area: "Jaipur / Old City Road", mapsUrl: "https://maps.google.com/?q=Jaipur" },
  policies: {
    checkInTime: "14:00",
    checkOutTime: "11:00",
    lines: [
      "Valid government photo ID required at check-in.",
      "Children are welcome. Room occupancy includes children.",
      "Cancellation terms vary by the selected rate.",
    ],
  },
  contact: { phone: "+910000000000", whatsapp: "+910000000000", email: "stay@example.com" },
  bookingsEnabled: true,
  enquiriesEnabled: true,
  hasOtherLocations: true,
  currency: "INR",
  timezone: DEMO_TZ,
  payment: { options: ["full", "part", "hotel"], partAmount: rupees(5000), methods: ["Visa", "Mastercard", "UPI"] },
  taxSlabs: [
    { upTo: rupees(7500), rate: 5 },
    { upTo: null, rate: 18 },
  ],
  extrasTaxRate: 5,
  limits: { maxRooms: 5, maxAdultsPerRoom: 3, maxChildrenPerRoom: 2, maxInfantsPerRoom: 1, childAgeMin: 2, childAgeMax: 12, maxNights: 30 },
  legal: {},
  policyTexts: {
    privacy: [
      "Demo Haveli uses your name, mobile number and email to confirm and manage your booking, and to send you updates about your stay.",
      "Payments are handled by Razorpay; card and UPI details are never seen or stored by the hotel.",
      "You can ask to see, correct or delete your data at any time by writing to stay@example.com.",
    ].join("\n\n"),
    terms: [
      "Bookings are confirmed once payment (or the chosen deposit) is received. The primary guest must be at least 18 years old.",
      "Rates include the taxes shown at checkout. Extra services ordered at the hotel are paid at the hotel.",
    ].join("\n\n"),
    cancellation: [
      "Room-only rates: free cancellation until 2 days before check-in, 2:00 PM IST. After that, one night is charged.",
      "Bed & breakfast rates are non-refundable.",
    ].join("\n\n"),
  },
  social: [
    { kind: "instagram", url: "https://instagram.com/" },
    { kind: "facebook", url: "https://facebook.com/" },
    { kind: "whatsapp", url: "https://wa.me/910000000000" },
  ],
  nearby: [
    { name: "City Palace", time: "8 min" },
    { name: "Hawa Mahal", time: "12 min" },
    { name: "Jaipur airport (JAI)", time: "35 min" },
  ],
  promoEnabled: true,
  offers: [{ code: "WELCOME10", text: "10% off room prices" }],
};

export const DEMO_PROPERTIES: Record<string, Property> = {
  "demo-haveli": { ...base, hid: "demo-haveli", name: "Demo Haveli" },
  "demo-mahal": {
    ...base,
    hid: "demo-mahal",
    name: "Demo Mahal",
    tagline: "Slow days in Shekhawati.",
    category: "Heritage palace",
    city: "Shekhawati",
    address: "Fort Road, Shekhawati, Rajasthan 331001",
    breadcrumb: "Shekhawati / Heritage stays",
    photos: [TERRACE, COURTYARD, ROOM],
  },
  "demo-minimal": {
    ...base,
    hid: "demo-minimal",
    name: "Demo Lodge",
    overview: undefined,
    highlights: undefined,
    location: undefined,
    reviews: undefined,
    hasOtherLocations: false,
    policies: { ...base.policies, lines: [] },
    // a hotel that filled in almost nothing: every optional block must disappear cleanly
    photos: [],
    category: undefined,
    policyTexts: undefined,
    social: undefined,
    nearby: undefined,
    promoEnabled: false,
    offers: undefined,
    contact: { phone: "+910000000000" },
  },
  "demo-paused": { ...base, hid: "demo-paused", name: "Demo Retreat", bookingsEnabled: false, hasOtherLocations: false },
  "demo-error": { ...base, hid: "demo-error", name: "Demo Inn", hasOtherLocations: false },
};

export const DEMO_LOCATIONS: PropertyLocation[] = [
  { hid: "demo-haveli", name: "Demo Haveli", city: "Jaipur", region: "Rajasthan", category: "Heritage hotel · City stay", photo: COURTYARD },
  { hid: "demo-mahal", name: "Demo Mahal", city: "Shekhawati", region: "Rajasthan", category: "Heritage palace · Shekhawati", photo: TERRACE },
];

export interface DemoRoom {
  room: RoomType;
  units: number;
  /** Rate templates: nightly price for base occupancy. */
  rates: (Omit<RatePlan, "nightly" | "strikeNightly" | "cancellation"> & {
    price: number;
    strike?: number;
    refundable: boolean;
  })[];
  /** Days from today (check-in nights) on which this room alone is sold out. */
  soldOutDays?: number[];
}

const AMENITIES = [
  ["Wi-Fi", "Air conditioning", "Television"],
  ["Ensuite bathroom", "Shower", "Toiletries"],
  ["Wardrobe", "Desk", "Tea and coffee facilities"],
];

export const DEMO_ROOMS: DemoRoom[] = [
  {
    units: 2,
    room: {
      id: "deluxe",
      name: "Deluxe room",
      sizeSqm: 28,
      beds: "King or twin beds",
      maxOccupancy: 2,
      maxAdults: 2,
      highlights: ["Wi-Fi", "Air conditioning", "Ensuite bathroom"],
      amenities: AMENITIES,
      description:
        "Check-in from 2:00 PM and check-out by 11:00 AM. Smoking is not allowed in the room. Bed preference is subject to availability. Cancellation rules are attached to each rate, not the room.",
      photos: [ROOM, COURTYARD, TERRACE, ROOM],
    },
    rates: [
      { id: "deluxe-ro", name: "Room only", badge: "Save 10%", mealPlan: "EP", price: 6750, strike: 7500, refundable: true, baseOccupancy: 2, extraAdultPerNight: rupees(1000), childPerNight: rupees(500) },
      { id: "deluxe-bb", name: "Bed & breakfast", badge: "Breakfast for 2", mealPlan: "CP", price: 7200, strike: 8000, refundable: false, baseOccupancy: 2, extraAdultPerNight: rupees(1200), childPerNight: rupees(600) },
    ],
  },
  {
    units: 4,
    room: {
      id: "suite",
      name: "Heritage suite",
      sizeSqm: 42,
      beds: "King bed",
      maxOccupancy: 3,
      maxAdults: 3,
      tag: "Spacious heritage stay",
      highlights: ["Wi-Fi", "Air conditioning", "Ensuite bathroom"],
      amenities: [...AMENITIES, ["Sitting area", "Bathtub", "Courtyard view"]],
      description:
        "A larger suite with a sitting area and courtyard view. Check-in from 2:00 PM and check-out by 11:00 AM. A third guest sleeps on an extra bed.",
      photos: [ROOM, TERRACE, COURTYARD, ROOM],
    },
    rates: [
      { id: "suite-ro", name: "Room only", badge: "Save 10%", mealPlan: "EP", price: 9450, strike: 10500, refundable: true, baseOccupancy: 2, extraAdultPerNight: rupees(1500), childPerNight: rupees(750) },
    ],
  },
  {
    units: 3,
    soldOutDays: [0, 1, 2, 3, 4, 5],
    room: {
      id: "courtyard",
      name: "Courtyard room",
      sizeSqm: 24,
      beds: "Queen bed",
      maxOccupancy: 2,
      maxAdults: 2,
      highlights: ["Wi-Fi", "Air conditioning", "Courtyard view"],
      amenities: AMENITIES,
      description: "A cosy room opening onto the courtyard.",
      photos: [COURTYARD, ROOM, TERRACE, COURTYARD],
    },
    rates: [
      { id: "courtyard-ro", name: "Room only", mealPlan: "EP", price: 5200, refundable: true, baseOccupancy: 2, extraAdultPerNight: rupees(900), childPerNight: rupees(400) },
    ],
  },
];

/** Days from today on which the whole property is sold out (struck through on the calendar). */
export const DEMO_FULL_DAYS = [9, 10];

export const DEMO_EXTRAS: Extra[] = [
  { id: "breakfast", name: "Breakfast for two", description: "₹450 per adult, per day", pricing: "per_adult_per_night", price: rupees(450) },
  { id: "pickup", name: "Airport pickup", description: "One-way transfer · up to 3 guests · flight details required", pricing: "per_stay", price: rupees(1200), needs: "flight_number" },
  { id: "early", name: "Early check-in", description: "From 10:00 AM · subject to hotel confirmation", pricing: "per_stay", price: rupees(1000) },
];

/** Promo codes the demo accepts, with their percent off room prices. */
export const DEMO_PROMOS: Record<string, number> = { WELCOME10: 10 };

/** Free cancellation ends this many days before check-in, at check-in time. */
export const DEMO_FREE_CANCEL_DAYS = 2;

/**
 * The currency prices are SHOWN in. The engine always charges in Indian rupees (Razorpay, INR):
 * another currency is a conversion for the guest's eyes only, at the day's rate from gian-new.
 *
 * It follows the language: picking a language also picks that language's currency (Hindi → ₹,
 * Español / Français / Deutsch → € or the local one), and English follows where the guest is
 * (India → ₹, UK → £, US → $ …). The guest can still pick another one in the currency menu.
 */
import type { Lang } from "./languages.ts";

export const CURRENCIES = [
  { code: "INR", symbol: "₹", label: "Indian rupee", locale: "en-IN" },
  { code: "USD", symbol: "$", label: "US dollar", locale: "en-US" },
  { code: "EUR", symbol: "€", label: "Euro", locale: "de-DE" },
  { code: "GBP", symbol: "£", label: "British pound", locale: "en-GB" },
  { code: "AED", symbol: "AED", label: "UAE dirham", locale: "en-AE" },
  { code: "AUD", symbol: "A$", label: "Australian dollar", locale: "en-AU" },
  { code: "CAD", symbol: "C$", label: "Canadian dollar", locale: "en-CA" },
  { code: "SGD", symbol: "S$", label: "Singapore dollar", locale: "en-SG" },
  { code: "JPY", symbol: "¥", label: "Japanese yen", locale: "ja-JP" },
  { code: "CHF", symbol: "CHF", label: "Swiss franc", locale: "de-CH" },
] as const;

export type Currency = (typeof CURRENCIES)[number]["code"];
/** rates from 1 INR: { USD: 0.012, … } */
export type Rates = Partial<Record<Currency, number>>;

export function isCurrency(value: unknown): value is Currency {
  return CURRENCIES.some((c) => c.code === value);
}

/** Used until the day's rates arrive, or if they can't be fetched (approximate, Dec 2026). */
export const FALLBACK_RATES: Rates = { INR: 1, USD: 0.0118, EUR: 0.0101, GBP: 0.0088, AED: 0.0433, AUD: 0.0181, CAD: 0.0163, SGD: 0.0153, JPY: 1.78, CHF: 0.0094 };

/** Where the device is, from its time zone. */
const ZONE_CURRENCY: [RegExp, Currency][] = [
  [/^Asia\/(Kolkata|Calcutta)$/, "INR"],
  [/^Europe\/(London|Belfast|Guernsey|Jersey|Isle_of_Man)$/, "GBP"],
  [/^Europe\/(Zurich|Busingen)$/, "CHF"],
  [/^Europe\//, "EUR"],
  [/^Asia\/(Dubai|Muscat)$/, "AED"],
  [/^Asia\/Singapore$/, "SGD"],
  [/^Asia\/Tokyo$/, "JPY"],
  [/^Australia\//, "AUD"],
  [/^America\/(Toronto|Vancouver|Montreal|Edmonton|Winnipeg|Halifax|Regina|St_Johns)$/, "CAD"],
  [/^(America|Pacific\/Honolulu)/, "USD"],
];

const byZone = (timeZone: string | undefined): Currency | null => {
  for (const [zone, currency] of ZONE_CURRENCY) if (timeZone && zone.test(timeZone)) return currency;
  return null;
};

/** The currency that goes with a language, for a guest in this time zone. */
export function currencyFor(lang: Lang, timeZone: string | undefined): Currency {
  const local = byZone(timeZone);
  switch (lang) {
    case "hi":
      return "INR";
    case "en":
      return local ?? "INR";
    case "de":
      return local === "CHF" ? "CHF" : "EUR";
    case "fr":
      return local === "CAD" || local === "CHF" ? local : "EUR";
    case "es":
      // Spain → €, Latin America → $ (the currency travellers there book in)
      return local === "USD" ? "USD" : "EUR";
    default:
      return "INR";
  }
}

/** paise → "₹14,175" / "$170" / "€158". Another currency without a rate falls back to ₹. */
export function formatMoney(paise: number, currency: Currency, rates: Rates): string {
  const rate = currency === "INR" ? 1 : rates[currency];
  const info = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];
  if (!rate || currency === "INR") return formatRupees(paise);
  const amount = (paise / 100) * rate;
  const sign = amount < 0 ? "−" : "";
  const text = new Intl.NumberFormat(info.locale, {
    style: "currency",
    currency,
    // whole units read best for converted prices (they are approximate anyway)
    maximumFractionDigits: Math.abs(amount) < 10 ? 2 : 0,
    minimumFractionDigits: 0,
  }).format(Math.abs(amount));
  return `${sign}${text}`;
}

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const fractional = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1417500 → "₹14,175"; 708750 → "₹7,087.50" (same as lib/money formatINR). */
export function formatRupees(paise: number): string {
  const sign = paise < 0 ? "−" : "";
  const abs = Math.abs(paise);
  const text = abs % 100 === 0 ? whole.format(abs / 100) : fractional.format(abs / 100);
  return `${sign}₹${text}`;
}

/**
 * An amount that is really charged in rupees: "₹14,175" in INR, "₹14,175 (≈ $170)" otherwise,
 * so the guest sees both what their bank takes and what it means to them.
 */
export function formatCharged(paise: number, currency: Currency, rates: Rates): string {
  const inr = formatRupees(paise);
  if (currency === "INR" || !rates[currency]) return inr;
  return `${inr} (≈ ${formatMoney(paise, currency, rates)})`;
}

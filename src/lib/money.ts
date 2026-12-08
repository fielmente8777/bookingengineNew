/**
 * Money is integer paise everywhere. These helpers only format it for people.
 */
import type { Paise } from "../types/engine.ts";

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const fractional = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1417500 → "₹14,175"; 708750 → "₹7,087.50". Paise are shown only when there are some. */
export function formatINR(paise: Paise): string {
  const sign = paise < 0 ? "−" : "";
  const abs = Math.abs(paise);
  const text = abs % 100 === 0 ? whole.format(abs / 100) : fractional.format(abs / 100);
  return `${sign}₹${text}`;
}

export function rupees(amount: number): Paise {
  return Math.round(amount * 100);
}

/** Percent of an amount in paise, rounded half-up once. */
export function percentOf(amount: Paise, percent: number): Paise {
  return Math.round((amount * percent) / 100);
}

export function sum(values: Paise[]): Paise {
  return values.reduce((total, v) => total + v, 0);
}

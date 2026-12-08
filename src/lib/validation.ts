/**
 * Checks for what guests type. Messages say what to fix, not what went wrong.
 * The server checks again; these only save the guest a round trip.
 */
import type { GuestDetails } from "../types/engine.ts";

export type Errors<K extends string = string> = Partial<Record<K, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const FLIGHT = /^[A-Z0-9]{2}\s?\d{1,4}[A-Z]?$/;

/** Digits only; an Indian number may be typed with +91, 91 or 0 in front. */
export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function isValidPhone(phone: string): boolean {
  const d = phoneDigits(phone);
  if (/^(?:91|0)?[6-9]\d{9}$/.test(d)) return true;
  // International numbers: 8 to 15 digits typed with a leading +.
  return phone.trim().startsWith("+") && d.length >= 8 && d.length <= 15 && !d.startsWith("91");
}

export function isValidEmail(email: string): boolean {
  return EMAIL.test(email.trim());
}

export function isValidGstin(gst: string): boolean {
  return GSTIN.test(gst.trim().toUpperCase());
}

export function isValidFlight(flight: string): boolean {
  return FLIGHT.test(flight.trim().toUpperCase());
}

export type GuestField = "fullName" | "email" | "phone" | "gstNumber";

export function validateGuest(guest: GuestDetails): Errors<GuestField> {
  const errors: Errors<GuestField> = {};
  if (guest.fullName.trim().length < 2) errors.fullName = "Enter the name of the guest checking in.";
  if (!isValidEmail(guest.email)) errors.email = "Enter an email address like name@example.com.";
  if (!isValidPhone(guest.phone)) errors.phone = "Enter a 10-digit mobile number, or a number starting with + and the country code.";
  if (guest.gstNumber?.trim() && !isValidGstin(guest.gstNumber)) errors.gstNumber = "A GSTIN has 15 characters, like 08ABCDE1234F1Z5.";
  return errors;
}

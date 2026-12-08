/**
 * Every setting and outside address of the engine, in one place, from the environment.
 * Change a backend or a link in .env.local (or the Vercel project's Environment Variables),
 * never in the code. NEXT_PUBLIC_* values are built into the pages: rebuild after a change.
 * The full list with defaults is in .env.example.
 */
const env = (value: string | undefined, fallback: string) => (value && value.trim() ? value.trim() : fallback);
const url = (value: string | undefined, fallback: string) => env(value, fallback).replace(/\/+$/, "");

/** "live" (default): gian-new's public booking API. "demo": the in-browser demo server, for local testing only. */
export const ENGINE_DATA: "live" | "demo" = process.env.NEXT_PUBLIC_ENGINE_DATA === "demo" ? "demo" : "live";
export const IS_DEMO = ENGINE_DATA === "demo";

/** gian-new, the backend. */
export const API_URL = url(process.env.NEXT_PUBLIC_API_URL, "https://gn.eazotel.com");

/** Razorpay's checkout script. */
export const RAZORPAY_CHECKOUT_URL = env(process.env.NEXT_PUBLIC_RAZORPAY_CHECKOUT_URL, "https://checkout.razorpay.com/v1/checkout.js");

/** "Powered by Eazotel" in the footer. */
export const BRAND_URL = url(process.env.NEXT_PUBLIC_BRAND_URL, "https://eazotel.com");

/** "List your property": where a hotel signs up for Eazotel. */
export const ONBOARDING_URL = url(process.env.NEXT_PUBLIC_ONBOARDING_URL, "https://onboarding.eazotel.com");

/** WhatsApp chat links (…/<number>?text=…). */
export const WHATSAPP_URL = url(process.env.NEXT_PUBLIC_WHATSAPP_URL, "https://wa.me");

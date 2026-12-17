"use client";

/**
 * The guest's language. English is written in the code (`t("Choose your stay")`); the other
 * languages are dictionaries keyed by that English text, so a missing translation simply shows
 * English. The choice is kept in this browser; a first visit follows the browser's language.
 * Hotel content (names, descriptions, policies) stays as the hotel wrote it.
 *
 * The currency prices are shown in lives here too, because it follows the language (see
 * currency.ts): changing the language changes the currency; the currency menu can override it
 * until the language changes again. Charges stay in INR.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { DICTIONARIES } from "./dictionaries";
import { detectLanguage } from "./detect";
import { LANGUAGES, isLang, type Lang } from "./languages";
import { FALLBACK_RATES, currencyFor, isCurrency, type Currency, type Rates } from "./currency";
import { API_URL, IS_DEMO } from "@/config";

const KEY = "ez-lang";
const EVENT = "ez-lang-change";
const CURRENCY_KEY = "ez-currency";
const RATES_KEY = "ez-rates";
const RATES_MAX_AGE_MS = 6 * 60 * 60_000;

const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

function readCurrency(): Currency {
  try {
    const saved = localStorage.getItem(CURRENCY_KEY);
    if (isCurrency(saved)) return saved;
    return currencyFor(read(), timeZone());
  } catch {
    return "INR";
  }
}

function read(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
    return detectLanguage(navigator, Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return "en";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export type Translate = (text: string, vars?: Record<string, string | number>) => string;

interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Translate;
  /** the currency prices are shown in (charges stay INR) */
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  /** from 1 INR */
  rates: Rates;
}

const I18nContext = createContext<I18n | null>(null);

export function fill(text: string, vars?: Record<string, string | number>): string {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);
  const currency = useSyncExternalStore(subscribe, readCurrency, () => "INR" as Currency);
  const [rates, setRates] = useState<Rates>(FALLBACK_RATES);
  const setLang = useCallback((next: Lang) => {
    try {
      localStorage.setItem(KEY, next);
      // a new language brings its own currency (the menu can still change it)
      localStorage.removeItem(CURRENCY_KEY);
    } catch {
      /* private mode: this visit only */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  const setCurrency = useCallback((next: Currency) => {
    try {
      localStorage.setItem(CURRENCY_KEY, next);
    } catch {
      /* private mode: this visit only */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  // the day's rates from gian-new, kept 6 hours in this tab; the fallback table until then
  useEffect(() => {
    if (IS_DEMO) return;
    let cancelled = false;
    const load = async () => {
      try {
        const cached = JSON.parse(sessionStorage.getItem(RATES_KEY) || "null") as { at: number; rates: Rates } | null;
        if (cached && Date.now() - cached.at < RATES_MAX_AGE_MS) {
          if (!cancelled) setRates({ ...FALLBACK_RATES, ...cached.rates });
          return;
        }
      } catch {
        /* no cache */
      }
      try {
        const r = await fetch(`${API_URL}/api/v1/public/booking/currency-rates`);
        const body = (r.ok ? await r.json() : null) as { data?: { rates?: Rates } } | null;
        const fresh = body?.data?.rates;
        if (cancelled || !fresh) return;
        setRates({ ...FALLBACK_RATES, ...fresh });
        sessionStorage.setItem(RATES_KEY, JSON.stringify({ at: Date.now(), rates: fresh }));
      } catch {
        /* keep the fallback rates: prices still show */
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = LANGUAGES.find((l) => l.code === lang)?.html ?? "en";
  }, [lang]);
  const value = useMemo<I18n>(() => {
    const dict = lang === "en" ? null : DICTIONARIES[lang];
    return { lang, setLang, t: (text, vars) => fill(dict?.[text] ?? text, vars), currency, setCurrency, rates };
  }, [lang, setLang, currency, setCurrency, rates]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be inside <I18nProvider>");
  return ctx;
}

export function useT(): Translate {
  return useI18n().t;
}

"use client";

/**
 * The guest's language. English is written in the code (`t("Choose your stay")`); the other
 * languages are dictionaries keyed by that English text, so a missing translation simply shows
 * English. The choice is kept in this browser; a first visit follows the browser's language.
 * Hotel content (names, descriptions, policies) stays as the hotel wrote it.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { DICTIONARIES } from "./dictionaries";
import { detectLanguage } from "./detect";
import { LANGUAGES, isLang, type Lang } from "./languages";

const KEY = "ez-lang";
const EVENT = "ez-lang-change";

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
}

const I18nContext = createContext<I18n | null>(null);

export function fill(text: string, vars?: Record<string, string | number>): string {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);
  const setLang = useCallback((next: Lang) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: this visit only */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  useEffect(() => {
    document.documentElement.lang = LANGUAGES.find((l) => l.code === lang)?.html ?? "en";
  }, [lang]);
  const value = useMemo<I18n>(() => {
    const dict = lang === "en" ? null : DICTIONARIES[lang];
    return { lang, setLang, t: (text, vars) => fill(dict?.[text] ?? text, vars) };
  }, [lang, setLang]);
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

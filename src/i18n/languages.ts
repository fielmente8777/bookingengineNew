/** Languages a guest can switch to. Add one: a row here + its dictionary in dictionaries/. */
export const LANGUAGES = [
  { code: "en", label: "English", short: "EN", html: "en-IN" },
  { code: "hi", label: "हिन्दी", short: "हिं", html: "hi-IN" },
  { code: "es", label: "Español", short: "ES", html: "es" },
  { code: "fr", label: "Français", short: "FR", html: "fr" },
  { code: "de", label: "Deutsch", short: "DE", html: "de" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

export function isLang(value: unknown): value is Lang {
  return LANGUAGES.some((l) => l.code === value);
}

/**
 * The first language a visitor sees, decided in the browser with no outside service:
 *   1. a language they picked before (kept in this browser)
 *   2. their browser's preferred languages, in order ("es-MX", "fr", …)
 *   3. where they are, from the device's time zone (Europe/Madrid → Spanish)
 *   4. English
 * India stays English: Hindi is one tap away, and most Indian travellers book in English.
 */
import { isLang, type Lang } from "./languages.ts";

/** Time-zone prefixes whose main language we offer. */
const ZONE_LANG: [RegExp, Lang][] = [
  [/^Europe\/(Madrid)$|^Atlantic\/Canary$|^America\/(Mexico_City|Bogota|Lima|Santiago|Argentina\/.+|Caracas|Montevideo|Asuncion|La_Paz|Guayaquil|Panama|Costa_Rica|Guatemala|El_Salvador|Tegucigalpa|Managua|Havana|Santo_Domingo)$/, "es"],
  [/^Europe\/(Paris|Brussels|Luxembourg|Monaco)$|^Africa\/(Abidjan|Dakar|Casablanca|Tunis|Algiers|Douala|Kinshasa)$|^America\/Montreal$/, "fr"],
  [/^Europe\/(Berlin|Vienna|Zurich|Busingen)$/, "de"],
];

export function detectLanguage(nav: Pick<Navigator, "language" | "languages"> | undefined, timeZone: string | undefined): Lang {
  const prefs = [...(nav?.languages ?? []), nav?.language].filter((l): l is string => typeof l === "string");
  for (const pref of prefs) {
    const code = pref.slice(0, 2).toLowerCase();
    // an English browser in a Spanish-speaking place still gets English: they chose it
    if (code === "en") return "en";
    if (isLang(code)) return code;
  }
  for (const [zone, lang] of ZONE_LANG) if (timeZone && zone.test(timeZone)) return lang;
  return "en";
}

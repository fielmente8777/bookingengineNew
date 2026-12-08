import type { Lang } from "./languages";
import { de } from "./dictionaries/de";
import { es } from "./dictionaries/es";
import { fr } from "./dictionaries/fr";
import { hi } from "./dictionaries/hi";

/** English text → translation. A key missing in a language shows the English text. */
export const DICTIONARIES: Record<Exclude<Lang, "en">, Record<string, string>> = { hi, es, fr, de };

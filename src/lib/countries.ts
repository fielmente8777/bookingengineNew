/**
 * Countries for the phone code and "Country of residence": ISO code (for the flag), name and
 * dialling code, and a guess of the visitor's country with no outside service:
 *   1. the device's time zone (Asia/Kolkata → India): the best clue, it follows where the phone is
 *   2. the region in the browser language ("en-GB" → United Kingdom)
 *   3. India
 */

export interface Country {
  /** ISO 3166 alpha-2, lower case: the flag file name */
  iso: string;
  name: string;
  dial: string;
}

// India first, then the places Indian hotels' guests come from most, then the rest A–Z.
export const COUNTRIES: Country[] = [
  { iso: "in", name: "India", dial: "+91" },
  { iso: "us", name: "United States", dial: "+1" },
  { iso: "gb", name: "United Kingdom", dial: "+44" },
  { iso: "ae", name: "United Arab Emirates", dial: "+971" },
  { iso: "sa", name: "Saudi Arabia", dial: "+966" },
  { iso: "qa", name: "Qatar", dial: "+974" },
  { iso: "sg", name: "Singapore", dial: "+65" },
  { iso: "au", name: "Australia", dial: "+61" },
  { iso: "ca", name: "Canada", dial: "+1" },
  { iso: "af", name: "Afghanistan", dial: "+93" },
  { iso: "ar", name: "Argentina", dial: "+54" },
  { iso: "at", name: "Austria", dial: "+43" },
  { iso: "bh", name: "Bahrain", dial: "+973" },
  { iso: "bd", name: "Bangladesh", dial: "+880" },
  { iso: "be", name: "Belgium", dial: "+32" },
  { iso: "bt", name: "Bhutan", dial: "+975" },
  { iso: "br", name: "Brazil", dial: "+55" },
  { iso: "bg", name: "Bulgaria", dial: "+359" },
  { iso: "kh", name: "Cambodia", dial: "+855" },
  { iso: "cl", name: "Chile", dial: "+56" },
  { iso: "cn", name: "China", dial: "+86" },
  { iso: "co", name: "Colombia", dial: "+57" },
  { iso: "hr", name: "Croatia", dial: "+385" },
  { iso: "cy", name: "Cyprus", dial: "+357" },
  { iso: "cz", name: "Czechia", dial: "+420" },
  { iso: "dk", name: "Denmark", dial: "+45" },
  { iso: "eg", name: "Egypt", dial: "+20" },
  { iso: "ee", name: "Estonia", dial: "+372" },
  { iso: "fj", name: "Fiji", dial: "+679" },
  { iso: "fi", name: "Finland", dial: "+358" },
  { iso: "fr", name: "France", dial: "+33" },
  { iso: "de", name: "Germany", dial: "+49" },
  { iso: "gh", name: "Ghana", dial: "+233" },
  { iso: "gr", name: "Greece", dial: "+30" },
  { iso: "hk", name: "Hong Kong", dial: "+852" },
  { iso: "hu", name: "Hungary", dial: "+36" },
  { iso: "is", name: "Iceland", dial: "+354" },
  { iso: "id", name: "Indonesia", dial: "+62" },
  { iso: "ir", name: "Iran", dial: "+98" },
  { iso: "iq", name: "Iraq", dial: "+964" },
  { iso: "ie", name: "Ireland", dial: "+353" },
  { iso: "il", name: "Israel", dial: "+972" },
  { iso: "it", name: "Italy", dial: "+39" },
  { iso: "jp", name: "Japan", dial: "+81" },
  { iso: "jo", name: "Jordan", dial: "+962" },
  { iso: "kz", name: "Kazakhstan", dial: "+7" },
  { iso: "ke", name: "Kenya", dial: "+254" },
  { iso: "kw", name: "Kuwait", dial: "+965" },
  { iso: "lv", name: "Latvia", dial: "+371" },
  { iso: "lb", name: "Lebanon", dial: "+961" },
  { iso: "lt", name: "Lithuania", dial: "+370" },
  { iso: "lu", name: "Luxembourg", dial: "+352" },
  { iso: "mo", name: "Macau", dial: "+853" },
  { iso: "my", name: "Malaysia", dial: "+60" },
  { iso: "mv", name: "Maldives", dial: "+960" },
  { iso: "mt", name: "Malta", dial: "+356" },
  { iso: "mu", name: "Mauritius", dial: "+230" },
  { iso: "mx", name: "Mexico", dial: "+52" },
  { iso: "ma", name: "Morocco", dial: "+212" },
  { iso: "mm", name: "Myanmar", dial: "+95" },
  { iso: "np", name: "Nepal", dial: "+977" },
  { iso: "nl", name: "Netherlands", dial: "+31" },
  { iso: "nz", name: "New Zealand", dial: "+64" },
  { iso: "ng", name: "Nigeria", dial: "+234" },
  { iso: "no", name: "Norway", dial: "+47" },
  { iso: "om", name: "Oman", dial: "+968" },
  { iso: "pk", name: "Pakistan", dial: "+92" },
  { iso: "pe", name: "Peru", dial: "+51" },
  { iso: "ph", name: "Philippines", dial: "+63" },
  { iso: "pl", name: "Poland", dial: "+48" },
  { iso: "pt", name: "Portugal", dial: "+351" },
  { iso: "ro", name: "Romania", dial: "+40" },
  { iso: "ru", name: "Russia", dial: "+7" },
  { iso: "rs", name: "Serbia", dial: "+381" },
  { iso: "sc", name: "Seychelles", dial: "+248" },
  { iso: "sk", name: "Slovakia", dial: "+421" },
  { iso: "si", name: "Slovenia", dial: "+386" },
  { iso: "za", name: "South Africa", dial: "+27" },
  { iso: "kr", name: "South Korea", dial: "+82" },
  { iso: "es", name: "Spain", dial: "+34" },
  { iso: "lk", name: "Sri Lanka", dial: "+94" },
  { iso: "se", name: "Sweden", dial: "+46" },
  { iso: "ch", name: "Switzerland", dial: "+41" },
  { iso: "tw", name: "Taiwan", dial: "+886" },
  { iso: "tz", name: "Tanzania", dial: "+255" },
  { iso: "th", name: "Thailand", dial: "+66" },
  { iso: "tr", name: "Turkey", dial: "+90" },
  { iso: "ug", name: "Uganda", dial: "+256" },
  { iso: "ua", name: "Ukraine", dial: "+380" },
  { iso: "uy", name: "Uruguay", dial: "+598" },
  { iso: "uz", name: "Uzbekistan", dial: "+998" },
  { iso: "vn", name: "Vietnam", dial: "+84" },
];

const BY_ISO = new Map(COUNTRIES.map((c) => [c.iso, c]));

export function countryByIso(iso: string | null | undefined): Country | undefined {
  return iso ? BY_ISO.get(iso.toLowerCase()) : undefined;
}

export function countryByName(name: string | null | undefined): Country | undefined {
  const n = name?.trim().toLowerCase();
  return n ? COUNTRIES.find((c) => c.name.toLowerCase() === n) : undefined;
}

/** A small flag picture (the same on every device: Windows has no flag emoji). */
export function flagUrl(iso: string): string {
  return `https://flagcdn.com/${iso.toLowerCase()}.svg`;
}

/** Time zone → country, for the zones whose country isn't obvious from the browser language. */
const ZONE_ISO: Record<string, string> = {
  "Asia/Kolkata": "in", "Asia/Calcutta": "in",
  "Asia/Dubai": "ae", "Asia/Riyadh": "sa", "Asia/Qatar": "qa", "Asia/Bahrain": "bh", "Asia/Kuwait": "kw", "Asia/Muscat": "om",
  "Asia/Singapore": "sg", "Asia/Kuala_Lumpur": "my", "Asia/Bangkok": "th", "Asia/Jakarta": "id", "Asia/Manila": "ph",
  "Asia/Ho_Chi_Minh": "vn", "Asia/Saigon": "vn", "Asia/Hong_Kong": "hk", "Asia/Macau": "mo", "Asia/Taipei": "tw",
  "Asia/Shanghai": "cn", "Asia/Tokyo": "jp", "Asia/Seoul": "kr", "Asia/Colombo": "lk", "Asia/Kathmandu": "np",
  "Asia/Katmandu": "np", "Asia/Dhaka": "bd", "Asia/Thimphu": "bt", "Asia/Karachi": "pk", "Asia/Kabul": "af",
  "Asia/Tehran": "ir", "Asia/Baghdad": "iq", "Asia/Jerusalem": "il", "Asia/Amman": "jo", "Asia/Beirut": "lb",
  "Asia/Yangon": "mm", "Asia/Phnom_Penh": "kh", "Asia/Almaty": "kz", "Asia/Tashkent": "uz", "Indian/Maldives": "mv",
  "Indian/Mauritius": "mu", "Indian/Mahe": "sc",
  "Europe/London": "gb", "Europe/Dublin": "ie", "Europe/Paris": "fr", "Europe/Berlin": "de", "Europe/Madrid": "es",
  "Europe/Rome": "it", "Europe/Amsterdam": "nl", "Europe/Brussels": "be", "Europe/Zurich": "ch", "Europe/Vienna": "at",
  "Europe/Stockholm": "se", "Europe/Oslo": "no", "Europe/Copenhagen": "dk", "Europe/Helsinki": "fi", "Europe/Lisbon": "pt",
  "Europe/Warsaw": "pl", "Europe/Prague": "cz", "Europe/Budapest": "hu", "Europe/Athens": "gr", "Europe/Istanbul": "tr",
  "Europe/Moscow": "ru", "Europe/Kiev": "ua", "Europe/Kyiv": "ua", "Europe/Bucharest": "ro", "Europe/Sofia": "bg",
  "Europe/Luxembourg": "lu", "Europe/Malta": "mt", "Asia/Nicosia": "cy",
  "Africa/Cairo": "eg", "Africa/Johannesburg": "za", "Africa/Nairobi": "ke", "Africa/Lagos": "ng", "Africa/Casablanca": "ma",
  "Australia/Sydney": "au", "Australia/Melbourne": "au", "Australia/Brisbane": "au", "Australia/Perth": "au",
  "Australia/Adelaide": "au", "Pacific/Auckland": "nz", "Pacific/Fiji": "fj",
  "America/Toronto": "ca", "America/Vancouver": "ca", "America/Montreal": "ca", "America/Edmonton": "ca",
  "America/Sao_Paulo": "br", "America/Mexico_City": "mx", "America/Bogota": "co", "America/Lima": "pe",
  "America/Santiago": "cl", "America/Argentina/Buenos_Aires": "ar", "America/Montevideo": "uy",
};

export function detectCountry(timeZone: string | undefined, languages: readonly string[] | undefined): Country {
  if (timeZone) {
    const iso = ZONE_ISO[timeZone] ?? (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Indiana\/.+)$|^Pacific\/Honolulu$/.test(timeZone) ? "us" : undefined);
    const hit = countryByIso(iso);
    if (hit) return hit;
  }
  for (const lang of languages ?? []) {
    const region = lang.split("-")[1];
    const hit = region && /^[A-Za-z]{2}$/.test(region) ? countryByIso(region) : undefined;
    if (hit) return hit;
  }
  return COUNTRIES[0];
}

/** In the browser: the visitor's country (India on the server). */
export function visitorCountry(): Country {
  if (typeof window === "undefined") return COUNTRIES[0];
  let zone: string | undefined;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    zone = undefined;
  }
  return detectCountry(zone, navigator.languages?.length ? navigator.languages : [navigator.language]);
}

/** "+44 7700 900123" → United Kingdom and "7700 900123". The longest code wins (+971 before +9…). */
export function splitPhone(phone: string, fallback: Country): { country: Country; number: string } {
  const p = phone.trim();
  if (p.startsWith("+")) {
    const hit = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => p.startsWith(c.dial));
    // +1 is shared by the US and Canada (+7 by Russia and Kazakhstan): keep the one already chosen
    const country = hit && hit.dial === fallback.dial ? fallback : hit;
    if (country) return { country, number: p.slice(country.dial.length).trim() };
  }
  return { country: fallback, number: p };
}

/**
 * Every text the engine shows through t("...") has a translation in every language, and each
 * translation keeps the same {placeholders}. Run after adding any text to a screen.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { de } from "../../src/i18n/dictionaries/de.ts";
import { es } from "../../src/i18n/dictionaries/es.ts";
import { fr } from "../../src/i18n/dictionaries/fr.ts";
import { hi } from "../../src/i18n/dictionaries/hi.ts";
import { detectLanguage } from "../../src/i18n/detect.ts";

const DICTS: Record<string, Record<string, string>> = { hi, es, fr, de };

/** Texts passed to t() through a variable (labels, units, statuses, plurals). */
const INDIRECT = [
  "Select stay", "Add-ons", "Details & payment", "Confirmed", "per stay", "per night", "per guest / night",
  "UPI", "Cards", "Netbanking", "Wallets", "Change of plans", "Found another stay", "Booked by mistake",
  "Travel restrictions", "Other", "Payment pending", "Payment failed · not booked", "Cancelled", "Not completed",
  "1 night", "{n} nights", "1 room", "{n} rooms", "1 adult", "{n} adults", "1 child", "{n} children", "1 infant",
  "{n} infants", "Corporate travel", "Group stay", "Wedding or event", "Something else",
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "dictionaries" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

function keysInCode(): string[] {
  const keys = new Set(INDIRECT);
  for (const file of sourceFiles("src")) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(m[1]!.replace(/\\"/g, '"'));
    for (const m of text.matchAll(/\bt\(\s*[\w.]+ === 1 \? "([^"]+)" : "([^"]+)"/g)) {
      keys.add(m[1]!);
      keys.add(m[2]!);
    }
  }
  return [...keys];
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const keys = keysInCode();

  it("finds the texts in the code", () => {
    assert.ok(keys.length > 300, `only ${keys.length} texts found`);
  });

  for (const [lang, dict] of Object.entries(DICTS)) {
    it(`${lang}: every text is translated`, () => {
      const missing = keys.filter((k) => !(k in dict));
      assert.deepEqual(missing, [], `${lang} is missing ${missing.length}:\n${JSON.stringify(missing, null, 1)}`);
    });
    it(`${lang}: translations keep their {placeholders}`, () => {
      const broken = Object.entries(dict).filter(([k, v]) => placeholders(k).join() !== placeholders(v).join());
      assert.deepEqual(broken, []);
    });
  }
});

describe("first language from where the visitor is", () => {
  it("follows the browser's own language first", () => {
    assert.equal(detectLanguage({ language: "es-MX", languages: ["es-MX", "en"] }, "America/New_York"), "es");
    assert.equal(detectLanguage({ language: "hi-IN", languages: ["hi-IN"] }, "Asia/Kolkata"), "hi");
  });
  it("an English browser stays English wherever it is", () => {
    assert.equal(detectLanguage({ language: "en-GB", languages: ["en-GB"] }, "Europe/Paris"), "en");
  });
  it("a browser in a language we don't have falls back to the place's language", () => {
    assert.equal(detectLanguage({ language: "ca-ES", languages: ["ca-ES"] }, "Europe/Madrid"), "es");
    assert.equal(detectLanguage({ language: "nl-BE", languages: ["nl-BE"] }, "Europe/Brussels"), "fr");
    assert.equal(detectLanguage({ language: "pl", languages: ["pl"] }, "Europe/Berlin"), "de");
  });
  it("otherwise English", () => {
    assert.equal(detectLanguage({ language: "ja", languages: ["ja"] }, "Asia/Tokyo"), "en");
    assert.equal(detectLanguage(undefined, undefined), "en");
  });
});

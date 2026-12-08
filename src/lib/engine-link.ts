/**
 * The engine is opened the same way as the old one:
 *
 *   https://engine.eazotel.com/?id=<ndid>&hid=<hid>
 *
 * Hotel websites and Google Hotel Ads may also pass a stay, all optional:
 *   &checkin=2026-12-10&checkout=2026-12-12&adults=2&children=1&rooms=1
 *
 * Every link inside the engine keeps id and hid, so a refreshed or shared page still
 * knows which hotel it belongs to.
 */
import { isISODate } from "./dates.ts";

export interface EngineIds {
  ndid: string;
  hid: string;
}

export interface EngineParams extends EngineIds {
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  rooms?: number;
}

interface ParamReader {
  get(name: string): string | null;
}

function smallInt(value: string | null, min: number, max: number): number | undefined {
  if (value === null || !/^\d{1,2}$/.test(value)) return undefined;
  const n = Number(value);
  return n >= min && n <= max ? n : undefined;
}

/** Reads the engine's URL. Returns null when id or hid is missing. */
export function parseEngineParams(params: ParamReader): EngineParams | null {
  const ndid = params.get("id")?.trim();
  const hid = params.get("hid")?.trim();
  if (!ndid || !hid) return null;
  const checkIn = params.get("checkin") ?? undefined;
  const checkOut = params.get("checkout") ?? undefined;
  const validStay = isISODate(checkIn) && isISODate(checkOut) && checkIn < checkOut;
  return {
    ndid,
    hid,
    checkIn: validStay ? checkIn : undefined,
    checkOut: validStay ? checkOut : undefined,
    adults: smallInt(params.get("adults"), 1, 30),
    children: smallInt(params.get("children"), 0, 20),
    rooms: smallInt(params.get("rooms"), 1, 10),
  };
}

/** "/book/payment/?id=…&hid=…" plus any extra query values. */
export function engineHref(path: string, ids: EngineIds, extra: Record<string, string | undefined> = {}): string {
  const clean = path.endsWith("/") ? path : `${path}/`;
  const query = new URLSearchParams({ id: ids.ndid, hid: ids.hid });
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined && value !== "") query.set(key, value);
  }
  return `${clean}?${query.toString()}`;
}

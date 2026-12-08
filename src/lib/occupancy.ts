/**
 * Guests per room: summaries, checks, and fitting guest groups into chosen rooms.
 *
 * Occupancy counts adults and children. Infants (under 2) don't take a bed and don't count,
 * which is the usual hotel rule.
 */
import type { RoomGuests } from "../types/engine.ts";

export function emptyRoom(adults = 2): RoomGuests {
  return { adults, children: 0, childAges: [], infants: 0 };
}

export function occupants(room: RoomGuests): number {
  return room.adults + room.children;
}

export interface GuestTotals {
  rooms: number;
  adults: number;
  children: number;
  infants: number;
}

export function totals(rooms: RoomGuests[]): GuestTotals {
  return rooms.reduce<GuestTotals>(
    (t, r) => ({ rooms: t.rooms + 1, adults: t.adults + r.adults, children: t.children + r.children, infants: t.infants + r.infants }),
    { rooms: 0, adults: 0, children: 0, infants: 0 },
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "1 room · 2 adults", "2 rooms · 4 adults · 1 child · 1 infant" */
export function guestSummary(rooms: RoomGuests[], { withRooms = true } = {}): string {
  const t = totals(rooms);
  const parts = [plural(t.adults, "adult", "adults")];
  if (t.children) parts.push(plural(t.children, "child", "children"));
  if (t.infants) parts.push(plural(t.infants, "infant", "infants"));
  if (withRooms) parts.unshift(plural(t.rooms, "room", "rooms"));
  return parts.join(" · ");
}

/** Resize childAges when the number of children changes, keeping ages already chosen. */
export function withChildren(room: RoomGuests, children: number): RoomGuests {
  const ages = room.childAges.slice(0, children);
  while (ages.length < children) ages.push(null);
  return { ...room, children, childAges: ages };
}

export interface GuestProblem {
  roomIndex: number;
  message: string;
}

/** Problems that stop a search: no adult in a room, or a child's age not chosen. */
export function guestProblems(rooms: RoomGuests[]): GuestProblem[] {
  const problems: GuestProblem[] = [];
  rooms.forEach((room, roomIndex) => {
    if (room.adults < 1) problems.push({ roomIndex, message: "Each room needs at least one adult." });
    room.childAges.forEach((age, i) => {
      if (age === null) problems.push({ roomIndex, message: `Choose the age of child ${i + 1}.` });
    });
  });
  return problems;
}

/**
 * Guests per room in a short, URL-safe form for GET requests:
 * adults-childAges(dot separated)-infants, rooms joined by "_".
 * [{2 adults, child of 8}, {2 adults, 1 infant}] → "2-8-0_2--1"
 */
export function encodeRooms(rooms: RoomGuests[]): string {
  return rooms.map((r) => `${r.adults}-${r.childAges.map((a) => a ?? 0).join(".")}-${r.infants}`).join("_");
}

export function decodeRooms(value: string): RoomGuests[] | null {
  const parts = value.split("_");
  const rooms: RoomGuests[] = [];
  for (const part of parts) {
    const m = /^(\d{1,2})-((?:\d{1,2}(?:\.\d{1,2})*)?)-(\d{1,2})$/.exec(part);
    if (!m) return null;
    const ages = m[2] ? m[2].split(".").map(Number) : [];
    rooms.push({ adults: Number(m[1]), children: ages.length, childAges: ages, infants: Number(m[3]) });
  }
  return rooms.length ? rooms : null;
}

export interface RoomCapacity {
  maxOccupancy: number;
  maxAdults: number;
}

export function fits(capacity: RoomCapacity, group: RoomGuests): boolean {
  return occupants(group) <= capacity.maxOccupancy && group.adults <= capacity.maxAdults;
}

/**
 * The same guests spread over `count` rooms (the guest picked a different number of rooms on a
 * room card): adults one by one round the rooms, then children with their ages, then infants.
 * Every room needs an adult, so there are never fewer adults than rooms.
 */
export function spreadGuests(rooms: RoomGuests[], count: number): RoomGuests[] {
  const n = Math.max(1, count);
  const adults = Math.max(n, rooms.reduce((s, r) => s + r.adults, 0));
  const ages = rooms.flatMap((r) => r.childAges);
  const infants = rooms.reduce((s, r) => s + r.infants, 0);
  const out: RoomGuests[] = Array.from({ length: n }, () => ({ adults: 0, children: 0, childAges: [], infants: 0 }));
  for (let i = 0; i < adults; i++) out[i % n].adults += 1;
  ages.forEach((age, i) => {
    const room = out[i % n];
    room.children += 1;
    room.childAges.push(age);
  });
  for (let i = 0; i < infants; i++) out[i % n].infants += 1;
  return out;
}

/**
 * Pairs guest groups with chosen room units, biggest group with the biggest room.
 * Returns the pairing, or null when some group doesn't fit (or counts differ).
 */
export function assignGroups<T extends RoomCapacity>(groups: RoomGuests[], units: T[]): { group: RoomGuests; unit: T }[] | null {
  if (groups.length !== units.length) return null;
  const g = groups.map((group, i) => ({ group, i })).sort((a, b) => occupants(b.group) - occupants(a.group));
  const u = [...units].sort((a, b) => b.maxOccupancy - a.maxOccupancy);
  const pairs = g.map((entry, k) => ({ group: entry.group, unit: u[k], order: entry.i }));
  if (pairs.some((p) => !fits(p.unit, p.group))) return null;
  return pairs.sort((a, b) => a.order - b.order).map(({ group, unit }) => ({ group, unit }));
}

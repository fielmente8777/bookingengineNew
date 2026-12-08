/**
 * "Add to calendar": an .ics file (RFC 5545) for the stay, as an all-day event from
 * check-in to check-out with the times in the description.
 */
export interface StayEvent {
  bookingRef: string;
  propertyName: string;
  address?: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string;
  checkInTime: string; // "2:00 PM"
  checkOutTime: string;
}

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export function buildIcs(stay: StayEvent, now: Date = new Date()): string {
  const day = (iso: string) => iso.replace(/-/g, "");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Eazotel//Booking engine//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${stay.bookingRef}@engine.eazotel.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(stay.checkIn)}`,
    `DTEND;VALUE=DATE:${day(stay.checkOut)}`,
    `SUMMARY:${escapeText(`Stay at ${stay.propertyName}`)}`,
    `DESCRIPTION:${escapeText(`Booking ${stay.bookingRef}. Check-in from ${stay.checkInTime}, check-out by ${stay.checkOutTime}.`)}`,
    ...(stay.address ? [`LOCATION:${escapeText(stay.address)}`] : []),
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

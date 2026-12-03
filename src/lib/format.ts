/** Display helpers. All dates and times show in Cincinnati time, wherever the server runs. */

export const OHI_TIME_ZONE = "America/New_York";

const dateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: OHI_TIME_ZONE,
  month: "numeric",
  day: "numeric",
  year: "2-digit",
});

const dateLongFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: OHI_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
});

const timeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: OHI_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
});

/** "12/3/26" */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  // Plain dates ("2026-12-03") are calendar days, not instants: don't shift them.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-");
    return `${Number(m)}/${Number(d)}/${y.slice(2)}`;
  }
  return dateFmt.format(new Date(value));
}

/** "Thu, Dec 3" */
export function formatDayLong(value: string | Date): string {
  return dateLongFmt.format(new Date(value));
}

/** "10:00 AM" */
export function formatTime(value: string | Date): string {
  return timeFmt.format(new Date(value));
}

/** "Thu, Dec 3 · 10:00 AM – 12:00 PM" */
export function formatVisitWindow(startsAt: string, endsAt: string): string {
  return `${formatDayLong(startsAt)} · ${formatTime(startsAt)} – ${formatTime(endsAt)}`;
}

/** Today's date in Cincinnati as "YYYY-MM-DD". */
export function ohiToday(now: Date = new Date()): string {
  return toOhiDateString(now);
}

/** An instant's calendar date in Cincinnati, "YYYY-MM-DD". */
export function toOhiDateString(value: string | Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: OHI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
  return parts; // en-CA formats as YYYY-MM-DD
}

/**
 * Turns a Cincinnati wall-clock date and time ("2026-12-03", "10:00") into a UTC
 * ISO string, handling daylight saving time.
 */
export function ohiLocalToIso(date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  // Start from the same wall-clock time in UTC, then correct by Cincinnati's offset at that moment.
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = tzOffsetMinutes(new Date(guess));
  let result = guess - offset * 60_000;
  // Re-check once in case the guess and the result fall on opposite sides of a DST change.
  const offset2 = tzOffsetMinutes(new Date(result));
  if (offset2 !== offset) result = guess - offset2 * 60_000;
  return new Date(result).toISOString();
}

/** Cincinnati's offset from UTC in minutes at a given instant (e.g. -300 in winter). */
function tzOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: OHI_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** Splits an ISO instant into Cincinnati wall-clock date and time for form inputs. */
export function isoToOhiLocal(iso: string): { date: string; time: string } {
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: OHI_TIME_ZONE,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
  return { date: toOhiDateString(at), time };
}

/** A site's one-line address. */
export function formatAddress(site: {
  address_line1: string;
  address_line2?: string | null;
  city: string;
  state: string;
  zip?: string | null;
}): string {
  const street = [site.address_line1, site.address_line2].filter(Boolean).join(", ");
  return `${street}, ${site.city}, ${site.state}${site.zip ? ` ${site.zip}` : ""}`;
}

/** Digits-only phone for tel: links. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

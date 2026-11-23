/**
 * A person's calendar and clock.
 *
 * Every day a person reads is THEIR day, in their location's zone, on the
 * server's clock: never the device's zone or time (P1a-F15). Days are
 * `YYYY-MM-DD`, an instant epoch ms or an ISO string. The dates themselves are
 * Adminium's; this only says where today stands against them, and counts
 * nothing of its own.
 */

export type Day = string;

const parts = (instant: number, zone: string) => {
  const found = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => found.find((part) => part.type === type)?.value ?? "";
  return { y: Number(get("year")), m: Number(get("month")), d: Number(get("day")), h: Number(get("hour")) % 24, min: Number(get("minute")), s: Number(get("second")) };
};

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** How far `zone` is ahead of UTC at `instant`, in ms. */
export function zoneOffsetMs(zone: string, instant: number): number {
  const p = parts(instant, zone);
  const local = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
  return Math.round((local - instant) / 60_000) * 60_000;
}

/** A person's date of an instant. */
export function dayIn(instant: number | string, zone: string): Day {
  const p = parts(typeof instant === "number" ? instant : Date.parse(instant), zone);
  return `${pad(p.y, 4)}-${pad(p.m)}-${pad(p.d)}`;
}

/**
 * The instant a day begins in a zone: the midnight it starts at, or, where the clocks jump
 * forward at midnight (Santiago, the first Sunday of September), the first moment the day has (01:00).
 */
export function dayStartIn(day: Day, zone: string): number {
  const wall = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  const first = wall - zoneOffsetMs(zone, wall);
  let at = wall - zoneOffsetMs(zone, first);
  // A midnight the clocks skip reads as the day before: on to the first quarter hour that is the day (no zone jumps
  // by more than a few hours, nor off the quarter hour).
  for (let guard = 0; dayIn(at, zone) < day && guard < 24; guard += 1) at += 15 * 60_000;
  return at;
}

/** A day so many calendar days on (or back). */
export function addDays(day: Day, n: number): Day {
  const at = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) + n * 86_400_000;
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * A moment as SQLite hands it back (the server's wall time, `2026-07-28
 * 18:40:00[.123]`, no zone), as the instant it is, in ISO; any other spelling
 * as it came.
 */
export function momentOf(value: unknown, serverZone: string): unknown {
  if (typeof value !== "string") return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/.exec(value);
  if (m === null) return value;
  const [y, mo, d, h, mi, s = "0", frac = "0"] = m.slice(1).map((part) => part ?? "0") as string[];
  const wall = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s), Number(frac.padEnd(3, "0").slice(0, 3)));
  const first = wall - zoneOffsetMs(serverZone, wall);
  const instant = wall - zoneOffsetMs(serverZone, first);
  return new Date(instant).toISOString();
}

/** The instant of a wall-clock time on one of a person's days (`HH:MM`), across a clock change. */
export function instantOf(day: Day, clock: string, zone: string): number {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  const wall = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), h, m);
  const first = wall - zoneOffsetMs(zone, wall);
  return wall - zoneOffsetMs(zone, first);
}

/** The hour on a person's clock, for the greeting. */
export function hourIn(instant: number | string, zone: string): number {
  return parts(typeof instant === "number" ? instant : Date.parse(instant), zone).h;
}

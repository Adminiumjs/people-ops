/**
 * Places and days (comp D44, D45; P2b-F12, F13), as pure answers: each place's
 * calendar for a year, the public holidays Holiday Calendars holds for its
 * country and region, which of them the calendar lacks, and a day HR types.
 *
 * Every count reads the app's own `days` rows. Holiday Calendars only offers
 * what to fill: a day filled from it names its holiday (`days.holiday_id`), and
 * a day HR typed names none (lane D's T10 wiring). Nothing here counts leave.
 */
import { dayOf, num, same, text, type Id, type Row } from "../../../wire.ts";

/** One public holiday as the add-on holds it. */
export interface Holiday {
  id: string;
  country: string;
  region: string | null;
  day: string;
  name: string;
}

export const holidayOf = (row: Row): Holiday | null => {
  const day = dayOf(row["day"]);
  const country = text(row["country"]);
  if (day === null || country === null) return null;
  return { id: String(row.id), country: country.toUpperCase(), region: text(row["region"]), day, name: text(row["name"]) ?? "" };
};

/**
 * One of Holiday Calendars' day sets: a country, and the set's own key for an
 * area within it (`england-and-wales`, `alsace-moselle`), or null for the
 * national set. A place stores exactly this pair (`locations.country`,
 * `locations.region`), never a code of the app's own (S43 d). The pair is the
 * set's identity: a regional set is whole on its own, so a place reads its own
 * set's days only, never the national ones beside them.
 */
export interface CalendarSet {
  country: string;
  region: string | null;
}

/**
 * The sets the add-on ships (`packages/holiday-calendars/src/daysets.ts`,
 * `DAY_SETS`), for the forms that make a place. A unit test holds this list to
 * the add-on's own seeds when the add-ons checkout is there; attached, Places
 * and days reads the sets from the add-on's rows (`setsOf`).
 */
export const KNOWN_SETS: readonly CalendarSet[] = [
  { country: "US", region: null },
  { country: "DE", region: null },
  { country: "FR", region: null },
  { country: "FR", region: "alsace-moselle" },
  { country: "CZ", region: null },
  { country: "DK", region: null },
  { country: "GB", region: "england-and-wales" },
];

export const sameSet = (a: CalendarSet, b: CalendarSet): boolean => a.country === b.country && (a.region ?? "") === (b.region ?? "");

/** The sets the add-on's rows hold, by country, the national one first. */
export function setsOf(holidays: readonly CalendarSet[]): CalendarSet[] {
  const out: CalendarSet[] = [];
  for (const h of holidays) if (!out.some((s) => sameSet(s, h))) out.push({ country: h.country, region: h.region });
  return out.sort((a, b) => a.country.localeCompare(b.country) || (a.region ?? "").localeCompare(b.region ?? ""));
}

/** A place's own set: its country and region exactly. */
export const setOfPlace = (place: Row): CalendarSet => ({ country: (text(place["country"]) ?? "").toUpperCase(), region: text(place["region"]) });

/** Whether a place names one of the sets: it reads no official days otherwise. */
export const namesASet = (place: Row, sets: readonly CalendarSet[]): boolean => sets.some((s) => sameSet(s, setOfPlace(place)));

/** The sets of a place's country it could name instead. */
export const setsForCountry = (country: string, sets: readonly CalendarSet[]): CalendarSet[] => sets.filter((s) => s.country === country.toUpperCase());

/** A place's public holidays for a year: its own set's days, exactly. */
export function holidaysFor(place: Row, holidays: readonly Holiday[], year: number): Holiday[] {
  const own = setOfPlace(place);
  return holidays.filter((h) => sameSet(h, own) && h.day.startsWith(`${String(year)}-`)).sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
}

/** The place's calendar rows for a year, in date order. */
export function daysOf(days: readonly Row[], placeId: Id, year: number): Row[] {
  return days.filter((d) => same(d["location_id"], placeId) && (dayOf(d["day"]) ?? "").startsWith(`${String(year)}-`)).sort((a, b) => (dayOf(a["day"]) ?? "").localeCompare(dayOf(b["day"]) ?? ""));
}

/** The add-on's holidays the place's calendar does not hold yet: by the holiday it names, or by a day already on it. */
export function missingHolidays(place: Row, holidays: readonly Holiday[], days: readonly Row[], year: number): Holiday[] {
  const held = daysOf(days, place.id, year);
  const named = new Set(held.map((d) => text(d["holiday_id"])).filter((v): v is string => v !== null));
  const on = new Set(held.map((d) => dayOf(d["day"])));
  return holidaysFor(place, holidays, year).filter((h) => !named.has(h.id) && !on.has(h.day));
}

/** The `days` row a public holiday fills, naming the holiday it came from. */
export const filledRow = (placeId: Id, h: Holiday): Record<string, unknown> => ({ location_id: placeId, day: h.day, name: h.name, kind: "holiday", source: "holiday-calendars", holiday_id: h.id });

export type DayKind = "holiday" | "company";

export interface DayForm {
  name: string;
  day: string;
  kind: DayKind;
}

export const EMPTY_DAY: DayForm = { name: "", day: "", kind: "company" };

export type DayProblem = "name" | "day" | "taken" | "year";

/** A day HR types: named, a real date in the year shown, and not a day the calendar already holds. */
export function dayProblems(form: DayForm, held: readonly Row[], year: number): DayProblem[] {
  const out: DayProblem[] = [];
  if (form.name.trim() === "") out.push("name");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.day)) out.push("day");
  else if (!form.day.startsWith(`${String(year)}-`)) out.push("year");
  else if (held.some((d) => dayOf(d["day"]) === form.day)) out.push("taken");
  return out;
}

/** The `days` row HR types: no holiday named, its source said. */
export const typedRow = (placeId: Id, form: DayForm): Record<string, unknown> => ({ location_id: placeId, day: form.day, name: form.name.trim(), kind: form.kind, source: "typed by HR" });

/** Where a day came from, for its line: the add-on, HR, or an older word kept as it is. */
export type DaySource = "calendar" | "typed" | "other";
export function sourceOf(day: Row): DaySource {
  if (text(day["holiday_id"]) !== null || text(day["source"]) === "holiday-calendars") return "calendar";
  const source = (text(day["source"]) ?? "").toLowerCase();
  return source === "" || source === "typed by hr" ? "typed" : "other";
}

/** A place's years: those it confirmed, with who and when. */
export interface YearState {
  year: number;
  confirmed: boolean;
  by: string | null;
  at: string | null;
}

export function yearOf(years: readonly Row[], placeId: Id, year: number): YearState {
  const row = years.find((y) => same(y["location_id"], placeId) && num(y["year"]) === year);
  const by = text(row?.["confirmed_by"]);
  return { year, confirmed: by !== null, by, at: text(row?.["confirmed_at"]) };
}

export const confirmedYears = (years: readonly Row[], placeId: Id): number[] =>
  years
    .filter((y) => same(y["location_id"], placeId) && text(y["confirmed_by"]) !== null)
    .map((y) => num(y["year"]) ?? 0)
    .filter((y) => y > 0)
    .sort((a, b) => a - b);

/** The years Places and days offers: this one, the next, and the one after (D44's segments). */
export const yearsShown = (today: string): number[] => {
  const year = Number(today.slice(0, 4));
  return [year, year + 1, year + 2];
};

/** Blocked periods and limits that touch a year, the soonest first. */
export function touching(rows: readonly Row[], year: number): Row[] {
  const from = `${String(year)}-01-01`;
  const to = `${String(year)}-12-31`;
  return rows.filter((r) => (dayOf(r["first_day"]) ?? "") <= to && (dayOf(r["last_day"]) ?? "") >= from).sort((a, b) => (dayOf(a["first_day"]) ?? "").localeCompare(dayOf(b["first_day"]) ?? ""));
}

/** A company day HR typed the year before, offered for the year being confirmed on the same date (D45's "Regional days"). */
export interface Carried {
  name: string;
  /** Its day in the year being confirmed. */
  day: string;
  /** Its day the year before. */
  was: string;
}

/**
 * The company days HR typed in the year before that the year being confirmed
 * lacks (by name), each on the same date. A day that does not exist in the new
 * year (29 February) is left out: HR types it.
 */
export function carriedDays(days: readonly Row[], placeId: Id, year: number): Carried[] {
  const now = daysOf(days, placeId, year);
  const names = new Set(now.map((d) => (text(d["name"]) ?? "").trim().toLowerCase()));
  const dates = new Set(now.map((d) => dayOf(d["day"])));
  const out: Carried[] = [];
  for (const d of daysOf(days, placeId, year - 1)) {
    if (d["kind"] !== "company" || sourceOf(d) !== "typed") continue;
    const name = text(d["name"]) ?? "";
    const was = dayOf(d["day"]) ?? "";
    const day = `${String(year)}${was.slice(4)}`;
    const real = new Date(`${day}T12:00:00Z`);
    if (Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== day) continue;
    if (names.has(name.trim().toLowerCase()) || dates.has(day) || out.some((c) => c.day === day)) continue;
    out.push({ name, day, was });
  }
  return out;
}

/**
 * A company closure (comp D46; leave.md B12; R4), as pure answers. The days
 * are the location's calendar: a company day (`days.kind` `company`) is a day
 * the company closes. The engine's `closure` run books each person's half days
 * on them from annual leave, and says who would go short; a person short of
 * days either takes the rest from next year (lent, and told) or is left out of
 * the closure by not applying their line. Never recorded as unpaid (R4).
 */
import type { RunLine } from "../../../hr/door.ts";
import { addDays } from "../../../time.ts";
import { dayOf, num, same, text, type Id, type Row } from "../../../wire.ts";

/** Every day from the first to the last, both included. Nothing when the last is before the first. */
export function datesBetween(first: string, last: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first) || !/^\d{4}-\d{2}-\d{2}$/.test(last) || last < first) return [];
  const out: string[] = [];
  for (let day = first; day <= last && out.length < 366; day = addDays(day, 1)) out.push(day);
  return out;
}

export type FormProblem = "place" | "first" | "last" | "order" | "name" | "year" | "taken";

export interface ClosureForm {
  locationId: string;
  first: string;
  last: string;
  name: string;
}

/** What the form still needs. A closure stays in one year, and on days the place's calendar has nothing on. */
export function formProblems(form: ClosureForm, days: readonly Row[]): FormProblem[] {
  const out: FormProblem[] = [];
  if (form.locationId === "") out.push("place");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.first)) out.push("first");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.last)) out.push("last");
  if (out.length === 0 && form.last < form.first) out.push("order");
  if (out.length === 0 && form.first.slice(0, 4) !== form.last.slice(0, 4)) out.push("year");
  if (form.name.trim() === "") out.push("name");
  if (out.length === 0 && newDays(days, form).length === 0) out.push("taken");
  return out;
}

/** The days the closure adds: each date with no row of the place's calendar yet (a public holiday on one stays as it is). */
export function newDays(days: readonly Row[], form: ClosureForm): string[] {
  const held = new Set(days.filter((d) => same(d["location_id"], form.locationId)).map((d) => dayOf(d["day"])));
  return datesBetween(form.first, form.last).filter((day) => !held.has(day));
}

export interface Closure {
  locationId: Id;
  name: string;
  first: string;
  last: string;
  ids: Id[];
}

/**
 * The place's company days as closures: days with one name are one closure
 * when nothing but the place's other calendar days (a public holiday the
 * closure was laid around) lies between them.
 */
export function closuresOf(days: readonly Row[]): Closure[] {
  const held = new Set(days.map((d) => `${String(d["location_id"])}:${dayOf(d["day"]) ?? ""}`));
  const bridged = (location: Id, from: string, to: string): boolean => {
    for (let day = addDays(from, 1); day < to; day = addDays(day, 1)) if (!held.has(`${String(location)}:${day}`)) return false;
    return true;
  };
  const company = days
    .filter((d) => d["kind"] === "company")
    .map((d) => ({ id: d.id, locationId: d["location_id"] as Id, day: dayOf(d["day"]) ?? "", name: text(d["name"]) ?? "" }))
    .sort((a, b) => (String(a.locationId) === String(b.locationId) ? a.day.localeCompare(b.day) : String(a.locationId).localeCompare(String(b.locationId), undefined, { numeric: true })));
  const out: Closure[] = [];
  for (const one of company) {
    const last = out.at(-1);
    if (last !== undefined && same(last.locationId, one.locationId) && last.name === one.name && bridged(one.locationId, last.last, one.day)) {
      last.last = one.day;
      last.ids.push(one.id);
    } else out.push({ locationId: one.locationId, name: one.name, first: one.day, last: one.day, ids: [one.id] });
  }
  return out;
}

export interface ClosureLine {
  id: string;
  person: string;
  name: string;
  /** `previewed`, `done`, `undone`, `changed`, `error`, `nothing`: the server's word. */
  outcome: string;
  error: string | null;
  year: number;
  days: { day: string; part: "am" | "pm"; units: number; name: string }[];
  /** What the closure takes, in thousandths of a day. */
  units: number;
  /** What they are short of, lent from next year when the line is applied. */
  shortBy: number;
  nextYear: number | null;
}

const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);

export function viewOf(line: RunLine): ClosureLine {
  const f = line.figures;
  return {
    id: line.id,
    person: line.employee_id,
    name: line.name,
    outcome: line.outcome,
    error: line.error,
    year: num(f["year"]) ?? 0,
    days: list(f["days"]).map((d) => ({ day: String(d["day"] ?? ""), part: d["part"] === "pm" ? ("pm" as const) : ("am" as const), units: num(d["units"]) ?? 0, name: String(d["name"] ?? "") })),
    units: num(f["units"]) ?? 0,
    shortBy: num(f["shortBy"]) ?? 0,
    nextYear: num(f["nextYear"]),
  };
}

/** Lines that take days and can still be applied. */
export const open = (lines: readonly ClosureLine[]): ClosureLine[] => lines.filter((l) => l.outcome === "previewed" && l.units > 0);
export const short = (lines: readonly ClosureLine[]): ClosureLine[] => open(lines).filter((l) => l.shortBy > 0);
export const posted = (lines: readonly ClosureLine[]): ClosureLine[] => lines.filter((l) => l.outcome === "done");
export const failed = (lines: readonly ClosureLine[]): ClosureLine[] => lines.filter((l) => l.outcome === "error");

/** For each person short of days, HR's choice (R4). */
export type ShortChoice = "lend" | "out";

/** Whether every person short of days has HR's choice. */
export const chosen = (lines: readonly ClosureLine[], choices: Readonly<Record<string, ShortChoice>>): boolean => short(lines).every((l) => choices[l.id] !== undefined);

/** The lines to apply: everyone with enough days, and each short person HR lends to. Whoever is left out is never posted. */
export const toApply = (lines: readonly ClosureLine[], choices: Readonly<Record<string, ShortChoice>>): ClosureLine[] => open(lines).filter((l) => l.shortBy === 0 || choices[l.id] === "lend");

/** The newest closure run of a year, from `period_runs`. */
export function latestRun(runs: readonly Row[], year: number): Row | null {
  return [...runs].filter((r) => r["kind"] === "closure" && num(r["year"]) === year).sort((a, b) => (num(b.id) ?? 0) - (num(a.id) ?? 0))[0] ?? null;
}

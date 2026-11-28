/**
 * Work patterns (comp D43), as pure answers: each pattern's working days by
 * week, its hours a day, and how many people work it today. A pattern's days
 * are `pattern_days` rows (`week`, `weekday`, `hours`); saving sends only what
 * changed.
 */
import { num, same, text, type Id, type Row } from "../../../wire.ts";

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export const HOURS: readonly number[] = [4, 6, 7, 7.5, 8, 9, 10];

const isWeekday = (value: unknown): value is Weekday => typeof value === "string" && (WEEKDAYS as readonly string[]).includes(value);
const inOrder = (days: readonly Weekday[]): Weekday[] => WEEKDAYS.filter((d) => days.includes(d));

export interface Pattern {
  /** The row's own key, as the server gave it (a number on every engine here). */
  id: Id;
  name: string;
  /** One list of working days for each week before it repeats (one, or two for alternating weeks). */
  weeks: Weekday[][];
  hours: number;
  /** Share of a full week, in thousandths, as stored. */
  share: number;
  /** People whose terms use it today. */
  used: number;
  days: Row[];
}

/** The hours most of its days have: a pattern is drawn with one figure (comp D43). */
function hoursOf(days: readonly Row[]): number {
  const counts = new Map<number, number>();
  for (const d of days) {
    const h = num(d["hours"]) ?? 8;
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 8;
}

export function patternsFrom(patterns: readonly Row[], days: readonly Row[], terms: readonly Row[], today: string): Pattern[] {
  return patterns
    .map((p) => {
      const own = days.filter((d) => same(d["pattern_id"], p.id));
      const count = Math.max(1, Math.min(2, num(p["weeks"]) ?? 1));
      const weeks = Array.from({ length: count }, (_, i) => inOrder(own.filter((d) => (num(d["week"]) ?? 1) === i + 1).map((d) => d["weekday"]).filter(isWeekday)));
      const people = new Set(
        terms
          .filter((term) => same(term["pattern_id"], p.id) && String(term["valid_from"] ?? "") <= today && (text(term["valid_to"]) === null || String(term["valid_to"]) >= today))
          .map((term) => String(term["employee_id"])),
      );
      return { id: p.id, name: text(p["name"]) ?? "", weeks, hours: hoursOf(own), share: num(p["share"]) ?? 1000, used: people.size, days: own };
    })
    .sort((a, b) => b.used - a.used || a.name.localeCompare(b.name));
}

export interface PatternForm {
  id: Id | null;
  name: string;
  weeks: Weekday[][];
  hours: number;
}

export const newForm = (): PatternForm => ({ id: null, name: "", weeks: [["mon", "tue", "wed", "thu", "fri"]], hours: 8 });
export const formOf = (p: Pattern): PatternForm => ({ id: p.id, name: p.name, weeks: p.weeks.map((w) => [...w]), hours: p.hours });

export type PatternProblem = "name" | "days";
export function formProblems(form: PatternForm): PatternProblem[] {
  const out: PatternProblem[] = [];
  if (form.name.trim() === "") out.push("name");
  if (form.weeks.some((w) => w.length === 0)) out.push("days");
  return out;
}

/** Turns a day on or off in one week, keeping the week's days in order. */
export const toggleDay = (form: PatternForm, week: number, day: Weekday): PatternForm => ({
  ...form,
  weeks: form.weeks.map((w, i) => (i !== week ? w : w.includes(day) ? w.filter((d) => d !== day) : inOrder([...w, day]))),
});

/** One week, or two: the second starts as a copy of the first. */
export const setWeeks = (form: PatternForm, count: 1 | 2): PatternForm => ({ ...form, weeks: count === 1 ? [form.weeks[0] ?? []] : [form.weeks[0] ?? [], form.weeks[1] ?? [...(form.weeks[0] ?? [])]] });

/** Its share of a five-day week, in thousandths: three days of five is 600 (the leave core's unit). At most a full week. */
export function shareOf(weeks: readonly (readonly Weekday[])[]): number {
  const avg = weeks.reduce((sum, w) => sum + w.length, 0) / Math.max(1, weeks.length);
  return Math.min(1000, Math.round((1000 * avg) / 5));
}

export interface PatternPlan {
  /** The pattern row's changed columns (all of them for a new one). */
  values: Record<string, unknown>;
  add: { week: number; weekday: Weekday; hours: number }[];
  remove: Id[];
  hours: { id: Id; hours: number }[];
}

/** What a save writes: nothing that has not changed. */
export function planSave(before: Pattern | null, form: PatternForm): PatternPlan {
  const name = form.name.trim();
  const share = shareOf(form.weeks);
  const wanted = form.weeks.flatMap((days, i) => days.map((weekday) => ({ week: i + 1, weekday })));
  if (before === null) return { values: { name, weeks: form.weeks.length, share }, add: wanted.map((d) => ({ ...d, hours: form.hours })), remove: [], hours: [] };
  const values: Record<string, unknown> = {};
  if (name !== before.name) values["name"] = name;
  if (form.weeks.length !== before.weeks.length) values["weeks"] = form.weeks.length;
  if (share !== before.share) values["share"] = share;
  const key = (week: number, weekday: unknown) => `${String(week)}:${String(weekday)}`;
  const held = new Map(before.days.map((d) => [key(num(d["week"]) ?? 1, d["weekday"]), d]));
  const want = new Set(wanted.map((d) => key(d.week, d.weekday)));
  return {
    values,
    add: wanted.filter((d) => !held.has(key(d.week, d.weekday))).map((d) => ({ ...d, hours: form.hours })),
    remove: before.days.filter((d) => !want.has(key(num(d["week"]) ?? 1, d["weekday"]))).map((d) => d.id),
    hours: before.days.filter((d) => want.has(key(num(d["week"]) ?? 1, d["weekday"])) && (num(d["hours"]) ?? 8) !== form.hours).map((d) => ({ id: d.id, hours: form.hours })),
  };
}

export const planIsEmpty = (plan: PatternPlan): boolean => Object.keys(plan.values).length + plan.add.length + plan.remove.length + plan.hours.length === 0;
/** Whether a save changes which days count: the people on it then need a recount. */
export const changesDays = (plan: PatternPlan): boolean => plan.add.length + plan.remove.length > 0 || "weeks" in plan.values;

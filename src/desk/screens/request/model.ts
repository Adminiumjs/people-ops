/**
 * What the request form draws, as plain functions over what Adminium answered.
 *
 * THE CLIENT DECIDES NOTHING (D6). The count, the balance either side, who
 * decides and every refusal are the dry-run's. Nothing here adds up a day: the
 * calendar's marks are a hint, and only the quote says what a range takes.
 */
import { weekdayOf } from "../../../leave-core/civil.ts";
import type { LeaveAsk, LeaveDecider, LeavePart, LeaveQuote, LeaveStanding } from "../../leave.ts";
import { addDays, type Day } from "../../time.ts";
import { dayOf, num, same, text, type Row } from "../../wire.ts";

// ── the days picked ─────────────────────────────────────────────────────────

export interface DayPick {
  from: Day | null;
  to: Day | null;
  /** The first tap is in, and the next one on or after it ends the range. */
  picking: boolean;
}

export const NO_PICK: DayPick = { from: null, to: null, picking: false };

/** A tap on the calendar (comp 1459): one tap is one day, a later tap ends the range, an earlier one starts again. */
export function tapDay(pick: DayPick, day: Day, mode: "range" | "day" = "range"): DayPick {
  if (mode === "day") return { from: day, to: day, picking: false };
  if (!pick.picking || pick.from === null || day < pick.from) return { from: day, to: day, picking: true };
  return { from: pick.from, to: day, picking: false };
}

export const monthOf = (day: Day): string => day.slice(0, 7);

export function shiftMonth(month: string, by: number): string {
  const at = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1));
  return at.toISOString().slice(0, 7);
}

/** A month's cells, Monday first: blanks before the 1st, then every day. */
export function monthCells(month: string): (Day | null)[] {
  const first = `${month}-01`;
  const lead = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].indexOf(weekdayOf(first));
  const cells: (Day | null)[] = Array.from({ length: lead }, () => null);
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) cells.push(day);
  return cells;
}

// ── half days ───────────────────────────────────────────────────────────────

export interface DayParts {
  first: LeavePart;
  last: LeavePart;
}

export const WHOLE_DAYS: DayParts = { first: "full", last: "full" };

/** Which parts a day offers (P1a-D1): a longer request can start in the afternoon and end in the morning. */
export function partOff(which: "one" | "first" | "last", part: LeavePart): boolean {
  if (which === "first") return part === "am";
  if (which === "last") return part === "pm";
  return false;
}

/** The parts still possible once the range changes. */
export function settleParts(parts: DayParts, from: Day, to: Day): DayParts {
  if (from === to) return { first: parts.first, last: "full" };
  return { first: parts.first === "am" ? "full" : parts.first, last: parts.last === "pm" ? "full" : parts.last };
}

// ── the calendar's marks ────────────────────────────────────────────────────

export interface DayMark {
  /** The name of a public or company day at the person's location. */
  holiday: string | null;
  /** Not a day of their pattern. */
  off: boolean;
}

export type DayMarks = (day: Day) => DayMark;

export const NO_MARKS: DayMarks = () => ({ holiday: null, off: false });

/**
 * A hint for the eye only: the count is the quote's. A pattern that alternates
 * weeks is not marked, because which week a date falls in is the server's to work
 * out, so a day is never struck that might be worked.
 */
export function marksFrom(holidays: readonly Row[], terms: readonly Row[], patterns: readonly Row[], patternDays: readonly Row[]): DayMarks {
  const named = new Map(holidays.flatMap((row) => {
    const day = dayOf(row["day"]);
    return day === null ? [] : [[day, text(row["name"]) ?? ""] as const];
  }));
  const worked = (patternId: unknown): ReadonlySet<string> | null => {
    const pattern = patterns.find((p) => same(p.id, patternId));
    if (pattern === undefined || (num(pattern["weeks"]) ?? 1) > 1) return null;
    return new Set(patternDays.filter((d) => same(d["pattern_id"], patternId)).map((d) => String(d["weekday"])));
  };
  const byPattern = new Map<string, ReadonlySet<string> | null>();
  return (day) => {
    const holiday = named.get(day) ?? null;
    let found: Row | undefined;
    for (const term of terms) {
      const from = dayOf(term["valid_from"]);
      const to = dayOf(term["valid_to"]);
      if (from !== null && from <= day && (to === null || day <= to)) found = term;
    }
    if (found === undefined) return { holiday, off: false };
    const key = String(found["pattern_id"]);
    if (!byPattern.has(key)) byPattern.set(key, worked(found["pattern_id"]));
    const days = byPattern.get(key) ?? null;
    return { holiday, off: holiday === null && days !== null && !days.has(weekdayOf(day)) };
  };
}

// ── the type picker ─────────────────────────────────────────────────────────

export type TypeCode = "annual" | "parental" | "unpaid" | "toil";

const TYPE_ORDER: readonly TypeCode[] = ["annual", "parental", "unpaid", "toil"];

export interface TypeOption {
  id: Row["id"];
  code: TypeCode;
  /** What the server holds for this type, by year, from this year on. Empty for a type with no balance. */
  years: { year: number; left: number }[];
  hasBalance: boolean;
  discreet: boolean;
  /** Whether the type carries a note field (P1a-D3). */
  note: boolean;
  /** False: nobody decides this type, whoever asks. */
  needsApproval: boolean;
}

/**
 * The types this form offers. Sickness is reported from Home and never asked for
 * (P1a-D4), time in lieu shows only for someone who holds some (comp 1440), and
 * a type switched off in Settings is offered to nobody (S47: `offTypes`).
 */
export function typeOptions(rows: readonly Row[], standing: LeaveStanding | null, offTypes: readonly string[] = []): TypeOption[] {
  const thisYear = standing === null ? null : Number(standing.asOf.slice(0, 4));
  return TYPE_ORDER.flatMap((code) => {
    const row = rows.find((r) => r["code"] === code);
    if (row === undefined || offTypes.includes(code)) return [];
    const held = standing?.types.find((one) => String(one.typeId) === String(row.id) || one.code === code);
    if (code === "toil" && (held === undefined || held.lots.length === 0)) return [];
    const hasBalance = row["kind"] === "balance";
    const years = !hasBalance || held === undefined || thisYear === null ? [] : held.years.filter((y) => y.year >= thisYear && y.opened).sort((a, b) => a.year - b.year).map((y) => ({ year: y.year, left: y.left }));
    return [{ id: row.id, code, years, hasBalance, discreet: row["visibility"] === "discreet", note: row["asks_reason"] === true || num(row["asks_reason"]) === 1, needsApproval: !(row["needs_approval"] === false || num(row["needs_approval"]) === 0) }];
  });
}

/** Where an arrow key lands in the type picker: it wraps, and Home and End go to the ends. */
export function radioStep(at: number, key: string, count: number, rtl: boolean): number | null {
  if (count === 0) return null;
  const forward = rtl ? "ArrowLeft" : "ArrowRight";
  const back = rtl ? "ArrowRight" : "ArrowLeft";
  if (key === forward || key === "ArrowDown") return (at + 1) % count;
  if (key === back || key === "ArrowUp") return (at - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

// ── the quote, read for the screen ──────────────────────────────────────────

export type Refused =
  /** A year of the range nobody has confirmed for the location (F7's other half). */
  | { kind: "calendar"; year: string }
  | { kind: "blocked"; first: Day; last: Day; reason: string | null }
  | { kind: "overlap"; day: Day | null }
  | { kind: "limit"; day: Day | null }
  | { kind: "sample" }
  /** Anything this build doesn't name: the server's own sentence is shown. */
  | { kind: "other"; message: string };

export interface Summary {
  refused: Refused | null;
  /** The figures are drawn: a refusal box stands alone instead. */
  counted: boolean;
  days: string;
  nothing: boolean;
  skipped: LeaveQuote["skipped"];
  /** "Leaves 21 days of 2027". Absent for a year that is short (F11). */
  leaves: { year: number; after: string } | null;
  short: { by: string; left: string | null; year: number | null } | null;
  canSend: boolean;
}

const dayIn = (details: Record<string, unknown> | undefined, key: string): Day | null => dayOf(details?.[key]);

function refusedOf(quote: LeaveQuote): Refused | null {
  const r = quote.refusal;
  if (r === null || r.code === "LEAVE_NOTHING_TO_BOOK" || r.code === "LEAVE_SHORT") return null;
  switch (r.code) {
    case "LEAVE_CALENDAR_UNCONFIRMED":
      return { kind: "calendar", year: text(r.details?.["year"]) ?? String(quote.year ?? "") };
    case "LEAVE_BLOCKED": {
      const first = dayIn(r.details, "first");
      const last = dayIn(r.details, "last");
      if (first === null || last === null) return { kind: "other", message: r.message };
      return { kind: "blocked", first, last, reason: text(r.details?.["reason"]) };
    }
    case "LEAVE_OVERLAP":
      return { kind: "overlap", day: dayIn(r.details, "day") };
    case "LEAVE_LIMIT":
      return { kind: "limit", day: dayIn(r.details, "day") };
    case "LEAVE_SAMPLE_PERSON":
      return { kind: "sample" };
    default:
      return { kind: "other", message: r.message };
  }
}

export function summaryOf(quote: LeaveQuote): Summary {
  const refused = refusedOf(quote);
  const nothing = quote.refusal?.code === "LEAVE_NOTHING_TO_BOOK" || (quote.refusal === null && Number(quote.days) === 0);
  const isShort = quote.refusal?.code === "LEAVE_SHORT";
  const short = isShort ? { by: quote.shortBy ?? "0", left: quote.balanceBefore, year: quote.year } : null;
  const leaves = quote.refusal === null && quote.balanceAfter !== null && quote.year !== null ? { year: quote.year, after: quote.balanceAfter } : null;
  return { refused, counted: refused === null, days: quote.days, nothing, skipped: quote.skipped, leaves, short, canSend: quote.refusal === null && !nothing };
}

/** The days a range takes: all of them but the ones the server said it does not count. */
export function countedDays(from: Day, to: Day, skipped: LeaveQuote["skipped"]): Day[] {
  const out = new Set(skipped.map((one) => one.day));
  const days: Day[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) if (!out.has(day)) days.push(day);
  return days;
}

/** Which part a counted day's chip names, if it is only half of one. */
export function chipPart(day: Day, from: Day, to: Day, parts: DayParts): "am" | "pm" | null {
  if (day === from && parts.first !== "full") return parts.first;
  if (day === to && parts.last !== "full") return parts.last;
  return null;
}

// ── across two years ────────────────────────────────────────────────────────

export interface YearSplit {
  a: { year: string; days: string };
  b: { year: string; days: string };
}

/** The two halves of a range across one new year, each to be counted by the server. Null for a range in one year, or longer than two. */
export function yearHalves(ask: LeaveAsk): [LeaveAsk, LeaveAsk] | null {
  const a = ask.first_day.slice(0, 4);
  const b = ask.last_day.slice(0, 4);
  if (a === b || Number(b) !== Number(a) + 1) return null;
  return [
    { ...ask, last_day: `${a}-12-31`, last_part: "full" },
    { ...ask, first_day: `${b}-01-01`, first_part: "full" },
  ];
}

const thousandths = (days: string): number => Math.round(Number(days) * 1000);

/** The split, only when both halves were counted and add up to the whole: otherwise the line stays general. */
export function splitOf(ask: LeaveAsk, whole: LeaveQuote, a: LeaveQuote, b: LeaveQuote): YearSplit | null {
  if (thousandths(a.days) === 0 || thousandths(b.days) === 0) return null;
  if (thousandths(a.days) + thousandths(b.days) !== thousandths(whole.days)) return null;
  return { a: { year: ask.first_day.slice(0, 4), days: a.days }, b: { year: ask.last_day.slice(0, 4), days: b.days } };
}

// ── who decides ─────────────────────────────────────────────────────────────

export interface DeciderStep {
  step: number;
  userIds: string[];
  /** HR decides this step, whoever in HR picks it up. */
  hr: boolean;
}

/** The quote's deciders by step, in order. */
export function stepsOf(deciders: readonly LeaveDecider[]): DeciderStep[] {
  const steps = new Map<number, DeciderStep>();
  for (const one of deciders) {
    const held = steps.get(one.step) ?? { step: one.step, userIds: [], hr: false };
    if ("role" in one) held.hr = true;
    else held.userIds.push(one.userId);
    steps.set(one.step, held);
  }
  return [...steps.values()].sort((a, b) => a.step - b.step);
}

export interface DeciderName {
  name: string;
  isManager: boolean;
  tint: string | null;
}

export type DeciderNames = ReadonlyMap<string, DeciderName>;

/** A step's names: it can name more than one person ("Jonas or Arthur"). A name we can't read is never guessed at. */
export function stepName(step: DeciderStep, names: DeciderNames, words: { hr: string; someone: string }, locale: string): string {
  if (step.hr && step.userIds.length === 0) return words.hr;
  const known = step.userIds.flatMap((id) => names.get(id)?.name ?? []);
  if (known.length === 0 || known.length < step.userIds.length) return words.someone;
  return new Intl.ListFormat(locale, { type: "disjunction" }).format(known);
}

// ── sending ─────────────────────────────────────────────────────────────────

const KEY_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

/** One retry key per form: 32 random characters after a prefix, inside the engine's 22 to 64 letters, digits, `-` or `_`. */
export function mintKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `rq-${Array.from(bytes, (b) => KEY_ALPHABET[b % KEY_ALPHABET.length]).join("")}`;
}

// ── the sent screen ─────────────────────────────────────────────────────────

/** What the sent screen draws: the server's reply, and who the dry-run named. */
export interface SentRecord {
  row: Row;
  code: TypeCode | null;
  discreet: boolean;
  steps: DeciderStep[];
  names: DeciderNames;
  /** Null: no note was written. */
  noteSaved: boolean | null;
  note: string;
}

export type SentState = "waiting" | "booked" | "recorded" | "moved";

export function sentState(status: unknown): SentState {
  if (status === "pending") return "waiting";
  if (status === "approved") return "booked";
  if (status === "recorded") return "recorded";
  return "moved";
}

export type TimelineEntry =
  | { kind: "done"; what: "sent" | "booked" | "recorded" }
  | { kind: "done"; what: "stepDone"; step: DeciderStep }
  | { kind: "now"; what: "waiting"; step: DeciderStep }
  | { kind: "now"; what: "waitingAny" }
  | { kind: "future"; what: "next"; step: DeciderStep }
  | { kind: "future"; what: "booked" };

/**
 * The reply's own state, read as the engine stores it (S15q): a first approval
 * of two stays `pending` at `step: 2`. One waiting entry per step that is still
 * to decide, and `approved` or `recorded` are finished from the start.
 */
export function timelineOf(row: Row, steps: readonly DeciderStep[]): TimelineEntry[] {
  const state = sentState(row["status"]);
  const out: TimelineEntry[] = [{ kind: "done", what: "sent" }];
  if (state === "booked") return [...out, { kind: "done", what: "booked" }];
  if (state === "recorded") return [...out, { kind: "done", what: "recorded" }];
  if (state === "moved") return out;
  const at = num(row["step"]) ?? 1;
  let waiting = false;
  for (const step of steps) {
    if (step.step < at) out.push({ kind: "done", what: "stepDone", step });
    else if (step.step === at) {
      out.push({ kind: "now", what: "waiting", step });
      waiting = true;
    } else out.push({ kind: "future", what: "next", step });
  }
  if (!waiting) out.splice(steps.filter((s) => s.step < at).length + 1, 0, { kind: "now", what: "waitingAny" });
  out.push({ kind: "future", what: "booked" });
  return out;
}

/** The step the person is waiting on: the sentence names it. */
export function waitingStep(row: Row, steps: readonly DeciderStep[]): DeciderStep | null {
  const at = num(row["step"]) ?? 1;
  return steps.find((step) => step.step === at) ?? null;
}

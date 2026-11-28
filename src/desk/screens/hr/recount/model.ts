/**
 * Recount and change of terms (comp D52; leave.md B9, B10), as pure answers.
 * Every figure is the run line's, as the engine worked it out: a recount's
 * days counted before and after, a change of terms' allowance before and after
 * by tier. Here they are only read out and added up.
 */
import type { RunLine } from "../../../hr/door.ts";
import type { DeskKey } from "../../../i18n/index.ts";
import { num, text, type Row } from "../../../wire.ts";

export type RecountKind = "recount" | "terms";
export const KINDS: readonly RecountKind[] = ["recount", "terms"];
export const KIND_KEY: Record<RecountKind, DeskKey> = { recount: "recount.kind.recount", terms: "recount.kind.terms" };

export interface DayChange {
  day: string;
  part: "am" | "pm";
  from: number;
  to: number;
}

export interface TierChange {
  tier: string | null;
  was: number;
  now: number;
  delta: number;
}

export interface RecountView {
  id: string;
  person: string;
  name: string;
  /** `previewed`, `nothing`, `done`, `changed`, `undone`, `error`: the server's word. */
  outcome: string;
  error: string | null;
  /** A recount: the request days as counted before and as they count now. A change of terms: the year's allowance. */
  before: number;
  after: number;
  changes: DayChange[];
  /** Days now worked inside booked leave: HR's to look at; a recount never books them. */
  unbooked: string[];
  holidays: number;
  tiers: TierChange[];
  /** A change of terms in a closed year lands in this year instead. */
  into: number | null;
  closed: boolean;
  /** What the person would be short by with what they have booked. */
  shortBy: number;
}

const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);

export function viewOf(kind: RecountKind, line: RunLine): RecountView {
  const f = line.figures;
  const tiers = list(f["tiers"]).map((t) => ({ tier: text(t["tier"]), was: num(t["was"]) ?? 0, now: num(t["now"]) ?? 0, delta: num(t["delta"]) ?? 0 }));
  const holidays = (f["holidays"] ?? {}) as Record<string, unknown>;
  const base = { id: line.id, person: line.employee_id, name: line.name, outcome: line.outcome, error: line.error };
  if (kind === "terms") {
    const was = tiers.reduce((s, t) => s + t.was, 0);
    const now = tiers.reduce((s, t) => s + t.now, 0);
    return { ...base, before: was, after: now, changes: [], unbooked: [], holidays: 0, tiers, into: num(f["into"]), closed: f["closed"] === true, shortBy: num(f["shortBy"]) ?? 0 };
  }
  return {
    ...base,
    before: num(f["before"]) ?? 0,
    after: num(f["after"]) ?? 0,
    changes: list(f["changes"]).map((c) => ({ day: String(c["day"] ?? ""), part: c["part"] === "pm" ? ("pm" as const) : ("am" as const), from: num(c["from"]) ?? 0, to: num(c["to"]) ?? 0 })),
    unbooked: Array.isArray(f["unbooked"]) ? (f["unbooked"] as unknown[]).map(String) : [],
    holidays: list(holidays["add"]).length + (Array.isArray(holidays["remove"]) ? (holidays["remove"] as unknown[]).length : 0) + list(holidays["units"]).length,
    tiers: [],
    into: null,
    closed: false,
    shortBy: 0,
  };
}

/** The lines that change somebody's days: the rest are listed only for their unbooked days, or not at all. */
export const moving = (lines: readonly RecountView[]): RecountView[] => lines.filter((l) => l.outcome !== "nothing" && (l.before !== l.after || l.changes.length > 0 || l.holidays > 0 || l.tiers.some((t) => t.delta !== 0)));
export const toApply = (lines: readonly RecountView[]): RecountView[] => moving(lines).filter((l) => l.outcome === "previewed");
export const toUndo = (lines: readonly RecountView[]): RecountView[] => lines.filter((l) => l.outcome === "done");
/** Days a recount found worked inside booked leave, by person: HR's to look at. */
export const unbookedOf = (lines: readonly RecountView[]): { name: string; days: string[] }[] => lines.filter((l) => l.unbooked.length > 0).map((l) => ({ name: l.name, days: l.unbooked }));

export type ReasonProblem = "reason" | "long";
/** The comp's rule: each person sees the reason, so there must be one (the engine takes at most 200 characters). */
export function reasonProblem(reason: string): ReasonProblem | null {
  const r = reason.trim();
  if (r === "") return "reason";
  return r.length > 200 ? "long" : null;
}

/** The newest run of a kind for a year, from `period_runs`. */
export function latestOf(runs: readonly Row[], kind: RecountKind, year: number): Row | null {
  return [...runs].filter((r) => r["kind"] === kind && num(r["year"]) === year).sort((a, b) => (num(b.id) ?? 0) - (num(a.id) ?? 0))[0] ?? null;
}

/**
 * Someone is leaving (comp D29-D32; leave.md B11), as pure answers. Every
 * figure is the leaver run's line, as the engine worked it out: which of their
 * requests the leaving closes or ends, what is cut from the years after the
 * last day, and the days owed when they leave. Here they are only read out.
 *
 * A leaving is HR's alone until a one-way Announce (D33): before it the run can
 * be previewed, never applied, unless the leaving is quiet (a death in service).
 */
import type { RunLine } from "../../../hr/door.ts";
import type { DeskKey } from "../../../i18n/index.ts";
import { dayOf, num, same, text, type Id, type Row } from "../../../wire.ts";

/** The comp's reasons (1340). Stored as the key; only HR reads the case. */
export const REASONS = ["resigned", "contract", "retired", "redundancy", "dismissed", "died"] as const;
export type Reason = (typeof REASONS)[number];
export const REASON_KEY: Record<Reason, DeskKey> = {
  resigned: "leaving.reason.resigned",
  contract: "leaving.reason.contract",
  retired: "leaving.reason.retired",
  redundancy: "leaving.reason.redundancy",
  dismissed: "leaving.reason.dismissed",
  died: "leaving.reason.died",
};
export const isReason = (value: unknown): value is Reason => typeof value === "string" && (REASONS as readonly string[]).includes(value);
/** A death in service: nobody is told anything, and access ends at once (P2b-F4). */
export const isQuiet = (reason: string | null): boolean => reason === "died";

export type CaseState = "draft" | "announced" | "closed";

export interface LeavingCase {
  id: Id;
  employeeId: Id;
  lastDay: string | null;
  reason: string | null;
  state: CaseState;
}

export function caseOf(rows: readonly Row[], employeeId: Id): LeavingCase | null {
  const row = rows.find((one) => same(one["employee_id"], employeeId));
  if (row === undefined) return null;
  const state = row["state"] === "announced" || row["state"] === "closed" ? row["state"] : "draft";
  return { id: row.id, employeeId, lastDay: dayOf(row["last_day"]), reason: text(row["reason"]), state };
}

export interface CaseForm {
  lastDay: string;
  reason: string;
}

export type CaseProblem = "lastDay" | "reason" | "beforeStart";

/** What the case form still needs: a last day on or after their first, and a reason. */
export function caseProblems(form: CaseForm, started: string | null): CaseProblem[] {
  const out: CaseProblem[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.lastDay)) out.push("lastDay");
  else if (started !== null && form.lastDay < started) out.push("beforeStart");
  if (!isReason(form.reason)) out.push("reason");
  return out;
}

/** Only what changed is sent; nothing at all when nothing did. */
export function caseValues(current: LeavingCase | null, form: CaseForm): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  if (current?.lastDay !== form.lastDay) values["last_day"] = form.lastDay;
  if ((current?.reason ?? "") !== form.reason) values["reason"] = form.reason;
  return values;
}

// ── the leaver run's line ───────────────────────────────────────────────────

export type RequestTo = "closed" | "ends" | "ask-closed";
export const REQUEST_TO_KEY: Record<RequestTo, DeskKey> = { closed: "leaving.req.closed", ends: "leaving.req.ends", "ask-closed": "leaving.req.askClosed" };

export interface RequestChange {
  id: string;
  status: string;
  first: string;
  last: string;
  to: RequestTo;
}

/** One leave type's days owed when they leave, in the last day's year. Figures in thousandths of a day. */
export interface StatementLine {
  typeId: string;
  code: string;
  year: number;
  earned: number;
  carried: number;
  taken: number;
  /** Asked for and not decided, on or before the last day: not in the difference. */
  pending: number;
  difference: number;
}

export interface LeaverView {
  id: string;
  person: string;
  name: string;
  /** `previewed`, `done`, `undone`, `changed`, `error`: the server's word. */
  outcome: string;
  error: string | null;
  lastDay: string;
  announced: boolean;
  quiet: boolean;
  requests: RequestChange[];
  /** Day rows after the last day that give up their slot. */
  releases: number;
  /** Years after the last day that were cut back to it. */
  cutYears: number[];
  statement: StatementLine[];
  appliedAt: string | null;
}

const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
const toOf = (value: unknown): RequestTo => (value === "ends" || value === "ask-closed" ? value : "closed");

export function viewOf(line: RunLine): LeaverView {
  const f = line.figures;
  return {
    id: line.id,
    person: line.employee_id,
    name: line.name,
    outcome: line.outcome,
    error: line.error,
    lastDay: String(f["lastDay"] ?? ""),
    announced: f["announced"] === true,
    quiet: f["quiet"] === true,
    requests: list(f["requests"]).map((r) => ({ id: String(r["id"] ?? ""), status: String(r["status"] ?? ""), first: String(r["first_day"] ?? ""), last: String(r["last_day"] ?? ""), to: toOf(r["to"]) })),
    releases: Array.isArray(f["releases"]) ? f["releases"].length : 0,
    cutYears: [...new Set(list(f["cuts"]).map((c) => num(c["year"])).filter((y): y is number => y !== null))].sort(),
    statement: list(f["statement"]).map((s) => ({
      typeId: String(s["typeId"] ?? ""),
      code: String(s["code"] ?? ""),
      year: num(s["year"]) ?? 0,
      earned: num(s["earned"]) ?? 0,
      carried: num(s["carried"]) ?? 0,
      taken: num(s["taken"]) ?? 0,
      pending: num(s["pending"]) ?? 0,
      difference: num(s["difference"]) ?? 0,
    })),
    appliedAt: line.applied_at,
  };
}

/** The annual leave line first (the comp's statement is annual leave's), then the rest by code. */
export const statementOrder = (lines: readonly StatementLine[]): StatementLine[] => [...lines].sort((a, b) => (a.code === "annual" ? -1 : b.code === "annual" ? 1 : a.code.localeCompare(b.code)));

/** Where a leaving stands, as the screen walks it. */
export type Stage = "none" | "draft" | "announced" | "applied" | "over" | "closed";

/**
 * `draft`: only HR knows. `announced`: told, the run not applied. `applied`:
 * the run is posted and the last day is still to come. `over`: the last day
 * has passed, the case still open. `closed`: HR marked them as left.
 */
export function stageOf(current: LeavingCase | null, applied: LeaverView | null, today: string): Stage {
  if (current === null) return "none";
  if (current.state === "closed") return "closed";
  if (applied !== null && applied.outcome === "done") return current.lastDay !== null && today > current.lastDay ? "over" : "applied";
  if (current.state === "announced") return "announced";
  return "draft";
}

/** The newest leaver run line for a person that is posted (or, failing that, the newest at all). */
export function latestFor(lines: readonly LeaverView[], employeeId: Id): LeaverView | null {
  const mine = lines.filter((l) => same(l.person, employeeId));
  return mine.find((l) => l.outcome === "done") ?? mine[0] ?? null;
}

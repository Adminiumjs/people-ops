/**
 * Close the year (comp D48-D50), as pure answers. Every figure is a run
 * line's, as the engine worked it out (`closeLine` in the leave core): here
 * they are only grouped and added up for the tiles.
 */
import type { RunLine } from "../../../hr/door.ts";
import type { DeskKey } from "../../../i18n/index.ts";
import { num, same, text, type Row } from "../../../wire.ts";

export type CloseGroup = "noNotice" | "away" | "wouldLapse" | "carries";
/** The comp's card order: the people HR must act on first (P2b-D1). */
export const GROUP_ORDER: readonly CloseGroup[] = ["noNotice", "away", "wouldLapse", "carries"];
/** The tiles' order, as the prompt gives it. */
export const TILE_ORDER: readonly CloseGroup[] = ["carries", "wouldLapse", "noNotice", "away"];
export const GROUP_KEY: Record<CloseGroup, DeskKey> = { carries: "close.group.carries", wouldLapse: "close.group.wouldLapse", noNotice: "close.group.noNotice", away: "close.group.away" };
export const GROUP_TONE: Record<CloseGroup, "pos" | "warn" | "info" | "neutral"> = { carries: "pos", wouldLapse: "warn", noNotice: "info", away: "neutral" };

export interface CloseView {
  id: string;
  person: string;
  name: string;
  group: CloseGroup | null;
  left: number;
  carry: number;
  until: string | null;
  lapse: number;
  held: number;
  noticeDueBy: string | null;
  atHoldLimit: boolean;
  /** `previewed`, `done`, `changed`, `undone`, `error`: the server's word. */
  outcome: string;
  error: string | null;
  /** The lots this line closes, with what each keeps held: a held lot is the one a fresh notice is for. */
  sources: { id: string; held: number }[];
  /** Why the notice that went does not count yet (`no-provider`, `not-accepted`, `grace`, `stopped`): the server's word. */
  noticeMissing: string | null;
}

/** Why a notice is not proved, as the gate says it (`email/mail-proof.ts`). */
export type NoticeMissing = "no-provider" | "not-accepted" | "grace" | "stopped";
export const MISSING_KEY: Record<NoticeMissing, DeskKey> = { "no-provider": "close.missing.noProvider", "not-accepted": "close.missing.notAccepted", grace: "close.missing.grace", stopped: "close.missing.stopped" };
export const isMissing = (value: string | null): value is NoticeMissing => value !== null && value in MISSING_KEY;

const isGroup = (value: unknown): value is CloseGroup => typeof value === "string" && (GROUP_ORDER as readonly string[]).includes(value);

export function viewOf(line: RunLine): CloseView {
  const f = line.figures;
  return {
    id: line.id,
    person: line.employee_id,
    name: line.name,
    group: isGroup(f["group"]) ? f["group"] : null,
    left: num(f["left"]) ?? 0,
    carry: num(f["carry"]) ?? 0,
    until: text(f["until"]),
    lapse: num(f["lapse"]) ?? 0,
    held: num(f["held"]) ?? 0,
    noticeDueBy: text(f["noticeDueBy"]),
    atHoldLimit: f["atHoldLimit"] === true,
    outcome: line.outcome,
    error: line.error,
    sources: (Array.isArray(f["sources"]) ? (f["sources"] as Record<string, unknown>[]) : []).map((one) => ({ id: String(one["id"]), held: num(one["held"]) ?? 0 })),
    noticeMissing: text(f["noticeMissing"]),
  };
}

/** The lines HR can take back: posted, and not taken back already. */
export const toUndo = (lines: readonly CloseView[]): CloseView[] => lines.filter((l) => l.outcome === "done");

/** A posted line whose days the close held: each held lot can get a fresh notice. */
export const heldLots = (line: CloseView): string[] => (line.outcome === "done" ? line.sources.filter((s) => s.held > 0).map((s) => s.id) : []);

/** Why an undo was refused, in HR's words. The server's own sentence for anything else. */
export const UNDO_KEY: Readonly<Record<string, DeskKey>> = {
  LEAVE_RUN_SPENT: "close.undo.spent",
  LEAVE_RUN_MOVED_SINCE: "close.undo.moved",
  LEAVE_RUN_NOT_NEWEST: "close.undo.newer",
  LEAVE_RUN_NOT_APPLIED: "close.undo.notApplied",
  LEAVE_SAMPLE_PERSON: "close.notice.sample",
};

/** What a group's tile adds up: the days that carry, would lapse, or stay usable. */
export const unitsOf = (line: CloseView): number => (line.group === "carries" ? line.carry : line.group === "wouldLapse" ? line.lapse : line.held);

export function groupsOf(lines: readonly CloseView[]): Record<CloseGroup, { lines: CloseView[]; units: number }> {
  const out = Object.fromEntries(GROUP_ORDER.map((g) => [g, { lines: [] as CloseView[], units: 0 }])) as Record<CloseGroup, { lines: CloseView[]; units: number }>;
  for (const line of lines) {
    if (line.group === null) continue;
    out[line.group].lines.push(line);
    out[line.group].units += unitsOf(line);
  }
  return out;
}

/** The lines still to apply: previewed, or moved since and previewed again by the server. */
export const toApply = (lines: readonly CloseView[]): CloseView[] => lines.filter((l) => l.outcome === "previewed");

/** Lines in batches, so the run goes a few people at a time and can stop between them. */
export function batches<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += size) out.push(items.slice(at, at + size));
  return out;
}

/** The newest close run for a year, from `period_runs`. */
export function latestRun(runs: readonly Row[], year: number): Row | null {
  return [...runs].filter((r) => r["kind"] === "close" && num(r["year"]) === year).sort((a, b) => (num(b.id) ?? 0) - (num(a.id) ?? 0))[0] ?? null;
}

// ── the notices log (D50) ───────────────────────────────────────────────────

export type NoticeState = "seen" | "sent" | "failed" | "due";
export const NOTICE_ORDER: Record<NoticeState, number> = { failed: 0, due: 1, sent: 2, seen: 3 };
export const NOTICE_KEY: Record<NoticeState, DeskKey> = { seen: "close.notice.seen", sent: "close.notice.sent", failed: "close.notice.failed", due: "close.notice.due" };
export const NOTICE_TONE: Record<NoticeState, "pos" | "info" | "danger" | "warn"> = { seen: "pos", sent: "info", failed: "danger", due: "warn" };

export interface NoticeView {
  id: string;
  person: string;
  name: string;
  atRisk: number;
  carry: number;
  carryUntil: string | null;
  sentAt: string | null;
  seenAt: string | null;
  text: string | null;
  state: NoticeState;
  /** `yearly`, or `fresh`: one HR sent for days a close held. */
  kind: "yearly" | "fresh";
}

/** A notice's state from its own stamps and its mail row's: seen, sent, failed (its mail failed), or due (not sent). */
export function noticesFrom(notices: readonly Row[], people: readonly Row[], outbox: readonly Row[], year: number): NoticeView[] {
  return notices
    .filter((n) => num(n["source_year"]) === year && (n["kind"] === "yearly" || n["kind"] === "fresh"))
    .map((n) => {
      const mail = outbox.find((o) => same(o.id, n["outbox_id"]));
      const sent = n["sent_at"] !== null && n["sent_at"] !== undefined;
      // The relay's stamp is the mail row's (S29). Failed is what the mail row says: it failed, and no relay took it.
      // A notice with no mail row to read says nothing either way, so it reads as sent: the gate still does not count it (D10).
      const accepted = mail?.["relay_accepted_at"] !== null && mail?.["relay_accepted_at"] !== undefined;
      const failed = sent && mail !== undefined && !accepted && String(mail["status"] ?? "") === "failed";
      const state: NoticeState = n["seen_at"] !== null && n["seen_at"] !== undefined ? "seen" : failed ? "failed" : sent ? "sent" : "due";
      return {
        id: String(n.id),
        person: String(n["employee_id"]),
        name: text(people.find((p) => same(p.id, n["employee_id"]))?.["name"]) ?? "",
        atRisk: num(n["at_risk"]) ?? 0,
        carry: num(n["carry_units"]) ?? 0,
        carryUntil: text(n["carry_until"]),
        sentAt: text(n["sent_at"]),
        seenAt: text(n["seen_at"]),
        text: text(n["text"]),
        state,
        kind: n["kind"] === "fresh" ? ("fresh" as const) : ("yearly" as const),
      };
    })
    .sort((a, b) => NOTICE_ORDER[a.state] - NOTICE_ORDER[b.state] || a.name.localeCompare(b.name));
}

// ── D51: last year still open, on HR's Home ─────────────────────────────────

/** Line outcomes that leave a close still to apply: never posted, moved since the preview, or failed. */
const STILL_TO_APPLY = new Set(["previewed", "changed", "error"]);

/**
 * The year HR has not closed yet, once it has ended (comp D51), or null. The
 * year before today's is open while anyone holds days of it (`hasLots`: a
 * company that started here after it ends has nothing to close) and until its
 * newest close run has every line posted (a line undone counts as not
 * posted). A run with no lines closes nothing, so it leaves nothing open.
 */
export function yearLeftOpen(today: string, hasLots: boolean, runs: readonly Row[], lines: readonly Row[]): number | null {
  const year = Number(today.slice(0, 4)) - 1;
  if (!Number.isFinite(year) || !hasLots) return null;
  const run = latestRun(runs, year);
  if (run === null) return year;
  const mine = lines.filter((l) => same(l["run_id"], run.id));
  if (mine.length === 0) return null;
  const posted = mine.filter((l) => l["outcome"] === "done").length;
  return posted === 0 || mine.some((l) => STILL_TO_APPLY.has(String(l["outcome"]))) ? year : null;
}

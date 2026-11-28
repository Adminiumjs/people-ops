/**
 * My time off, as plain functions over the person's own rows: which group a
 * request sits in, the word on its pill, and its story from the events the
 * server wrote. Nothing here decides what a move may do: the card's `may` and
 * the verbs say that.
 */
import type { DeskKey } from "../../i18n/index.ts";
import type { LeaveLotFigures, LeaveStanding, LeaveYearFigures } from "../../leave.ts";
import type { Day } from "../../time.ts";
import { dayOf, num, same, text, type Row } from "../../wire.ts";

export type Pill = "pending" | "approved" | "taken" | "cancelled" | "declined" | "withdrawn" | "change" | "giveUp" | "reported" | "recorded";

/** The pill, from the stored state alone (CONTRACT S8). A sick report ended is still "Reported". */
export function pillOf(row: Row, today: Day): Pill {
  const status = String(row["status"]);
  const last = dayOf(row["last_day"]) ?? "";
  switch (status) {
    case "pending":
      return "pending";
    case "approved":
      if (text(row["proposal_first_day"]) !== null) return text(row["proposal_last_day"]) === null ? "giveUp" : "change";
      return last < today ? "taken" : "approved";
    case "reported":
    case "closed":
      return "reported";
    case "recorded":
      return "recorded";
    case "declined":
    case "cancelled":
    case "withdrawn":
      return status;
    default:
      return "recorded";
  }
}

/** Still running or ahead: waiting, booked or an open report that hasn't ended. Everything else is past or closed (P1b-F21). */
export const isUpcoming = (row: Row, today: Day): boolean => ["pending", "approved", "reported"].includes(String(row["status"])) && (dayOf(row["last_day"]) ?? "") >= today;

export function groupsOf(rows: readonly Row[], today: Day): { upcoming: Row[]; past: Row[] } {
  const first = (r: Row) => dayOf(r["first_day"]) ?? "";
  const upcoming = rows.filter((r) => isUpcoming(r, today)).sort((a, b) => first(a).localeCompare(first(b)));
  const past = rows.filter((r) => !isUpcoming(r, today)).sort((a, b) => first(b).localeCompare(first(a)));
  return { upcoming, past };
}

/** The colour a type is drawn in (comp `tcol`). */
export function tintOf(code: string | null): string {
  switch (code) {
    case "annual":
      return "var(--lt-annual)";
    case "sick":
      return "var(--lt-sick)";
    case "parental":
      return "var(--lt-personal)";
    case "toil":
      return "var(--lt-volunteer)";
    default:
      return "var(--fg-subtle)";
  }
}

// ── the story ───────────────────────────────────────────────────────────────

/** Who did it, by their part in it: the server stores the role, never a name a person may read. */
export type Who = "manager" | "hr" | "cover" | "next" | "decider";

export function whoOf(asRole: unknown): Who {
  switch (asRole) {
    case "manager":
      return "manager";
    case "hr":
      return "hr";
    case "cover":
      return "cover";
    case "next-up":
      return "next";
    default:
      return "decider";
  }
}

export interface StoryItem {
  kind: "done" | "now" | "future";
  key: DeskKey;
  who?: Who;
  step?: number;
  /** A day or a moment the server stored. */
  at?: string | null;
}

const dataOf = (event: Row): Record<string, unknown> | null => {
  let raw: unknown = event["data"];
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
};

const EVENT: Readonly<Record<string, DeskKey>> = {
  asked: "timeoff.ev.asked",
  "sick-reported": "timeoff.ev.reported",
  approved: "timeoff.ev.approved",
  "step-approved": "timeoff.ev.step",
  declined: "timeoff.ev.declined",
  cancelled: "timeoff.ev.cancelled",
  withdrawn: "timeoff.ev.withdrawn",
  "change-asked": "timeoff.ev.change",
  "change-approved": "timeoff.ev.changeApproved",
  "change-declined": "timeoff.ev.changeDeclined",
  "back-early-asked": "timeoff.ev.backAsked",
  "cancel-asked": "timeoff.ev.cancelAsked",
  "cancel-approved": "timeoff.ev.cancelApproved",
  "cancel-declined": "timeoff.ev.cancelDeclined",
  "back-early-confirmed": "timeoff.ev.backConfirmed",
  "sick-extended": "timeoff.ev.extended",
  "sick-ended": "timeoff.ev.ended",
  recorded: "timeoff.ev.recorded",
  "return-confirmed": "timeoff.ev.returned",
};
/** Events that name who did them. */
const BY_SOMEONE = new Set(["approved", "step-approved", "declined", "withdrawn", "change-approved", "change-declined", "cancel-approved", "cancel-declined", "back-early-confirmed", "recorded"]);

/** The request's story: each stored event, then what is still to come (comp 1549-1557). */
export function storyOf(row: Row, events: readonly Row[], today: Day): StoryItem[] {
  const mine = events.filter((e) => same(e["request_id"], row.id)).sort((a, b) => (text(a["at"]) ?? "").localeCompare(text(b["at"]) ?? "") || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
  const items: StoryItem[] = mine.map((e) => {
    const kind = String(e["kind"]);
    const item: StoryItem = { kind: "done", key: EVENT[kind] ?? "timeoff.ev.other", at: text(e["at"]) };
    if (BY_SOMEONE.has(kind)) item.who = kind === "recorded" && e["as_role"] === "person" ? "decider" : whoOf(e["as_role"]);
    if (kind === "step-approved") item.step = 1;
    return item;
  });
  const status = String(row["status"]);
  const first = dayOf(row["first_day"]) ?? "";
  const last = dayOf(row["last_day"]) ?? "";
  if (status === "pending") {
    items.push({ kind: "now", key: num(row["step"]) === 2 ? "timeoff.ev.waitingHr" : "timeoff.ev.waiting" });
    items.push({ kind: "future", key: "timeoff.ev.booked" });
  } else if (status === "approved" && text(row["proposal_first_day"]) !== null) {
    items.push({ kind: "now", key: "timeoff.ev.waiting" });
  } else if (status === "approved" && first > today) {
    items.push({ kind: "future", key: "timeoff.ev.off", at: first });
  } else if (status === "approved" && last < today) {
    items.push({ kind: "done", key: "timeoff.ev.taken", at: last });
  }
  return items;
}

/** What the decider wrote when they declined or withdrew: the event's own words, if any. */
export function wroteOf(row: Row, events: readonly Row[]): { who: Who; words: string } | null {
  const event = [...events].reverse().find((e) => same(e["request_id"], row.id) && ["declined", "withdrawn", "change-declined", "cancel-declined"].includes(String(e["kind"])));
  if (event === undefined) return null;
  const data = dataOf(event);
  const words = text(data?.["note"]) ?? text(data?.["reason"]);
  return words === null ? null : { who: whoOf(event["as_role"]), words };
}

// ── what the person may do ──────────────────────────────────────────────────

export type Move = "cancel" | "change" | "back" | "giveUp";

/** What waits on an approved request: a change of days, back early, or giving it up (S23: a first day and no last). */
export function waitingOf(row: Row): "change" | "back" | "giveUp" | null {
  const from = text(row["proposal_first_day"]);
  if (row["status"] !== "approved" || from === null) return null;
  if (text(row["proposal_last_day"]) === null) return "giveUp";
  return from === dayOf(row["first_day"]) ? "back" : "change";
}

/**
 * The moves on offer, from the stored state as the verbs judge it: `cancel`
 * while nobody has decided, at either step (P1b-F10); a change of the days on
 * approved leave that hasn't started (P1b-F11); back early on leave that has
 * begun and runs past today (P1b-F14). Neither while a change is waiting.
 */
export function movesOf(row: Row, today: Day, typeCode: string | null): Move[] {
  const status = String(row["status"]);
  if (typeCode === "sick") return [];
  if (status === "pending") return ["cancel"];
  if (status !== "approved" || text(row["proposal_first_day"]) !== null) return [];
  const first = dayOf(row["first_day"]) ?? "";
  const last = dayOf(row["last_day"]) ?? "";
  // Not started: change the days, or ask to give it up (S23); the person never withdraws it.
  if (first > today) return ["change", "giveUp"];
  if (first <= today && last > today) return ["back"];
  return [];
}

// ── the balance panel ───────────────────────────────────────────────────────

export interface LotLine {
  key: string;
  label: DeskKey;
  year: number;
  /** Today or before: "Added"; later: "From" (P1b-F17). */
  from: string;
  ahead: boolean;
  /** The server's own date; null is a lot with no end (BN-08). */
  until: string | null;
  amount: number;
  used: number;
  left: number;
}

export interface YearPanel {
  typeId: string;
  code: string;
  year: number;
  lots: LotLine[];
  figures: LeaveYearFigures;
}

const lotLabel = (lot: LeaveLotFigures): DeskKey => {
  if (lot.tier === "statutory") return "timeoff.bp.statutory";
  if (lot.tier === "extra") return "timeoff.bp.extra";
  if (lot.tier === "carry" || lot.tier === "carried") return "timeoff.bp.carry";
  return "timeoff.bp.grant";
};

/** One section per balance type and year from this year on, each with its dated lots, oldest first, as the server sent them. */
export function panelOf(standing: LeaveStanding): YearPanel[] {
  const thisYear = Number(standing.asOf.slice(0, 4));
  const ordered = [...standing.types].sort((a, b) => Number(b.code === "annual") - Number(a.code === "annual"));
  return ordered.flatMap((type) =>
    type.years
      .filter((y) => y.year >= thisYear && (y.granted + y.carried + y.restored > 0 || y.left !== 0))
      .sort((a, b) => a.year - b.year)
      .map((y) => ({
        typeId: type.typeId,
        code: type.code,
        year: y.year,
        figures: y,
        lots: type.lots
          .filter((lot) => Number(lot.from.slice(0, 4)) === y.year)
          .sort((a, b) => a.from.localeCompare(b.from))
          .map((lot, index) => ({ key: `${type.typeId}:${String(y.year)}:${String(index)}`, label: lotLabel(lot), year: y.year, from: lot.from, ahead: lot.from > standing.asOf, until: lot.until, amount: lot.amount, used: lot.used, left: lot.left })),
      })),
  );
}

/**
 * The manager's side (T06), worked out from the door's answers alone.
 *
 * THE CLIENT DECIDES NOTHING. Who decides, what a card offers (`may`), the
 * state after a decision, the places left on a day and who fits are all the
 * server's. This file only sorts, groups and reads them back: which part of
 * the queue a line belongs in, which verb a move on the card is, and which
 * choices on Contested days would put more people on a day than it has places.
 */
import type { CardMove, ContestedPreview, LeaveCard, LeaveDoorCard, LeaveProposal, LeaveQueueLine, LeaveSeen, LeaveTeamLine } from "../../leave.ts";
import type { DeskKey } from "../../i18n/index.ts";
import { addDays, type Day } from "../../time.ts";
import { dayOf, text, type Id, type Row } from "../../wire.ts";

// ── the queue ───────────────────────────────────────────────────────────────

export type QueueGroup = "next-up" | "cover" | "manager" | "hr";

/** The order the Approvals screen draws its parts in: what moved up to you first (comp D05), then covering (D06). */
export const GROUP_ORDER: readonly QueueGroup[] = ["next-up", "cover", "manager", "hr"];

export function queueGroups(lines: readonly LeaveQueueLine[]): { group: QueueGroup; lines: LeaveQueueLine[] }[] {
  return GROUP_ORDER.map((group) => ({ group, lines: lines.filter((line) => line.as === group) })).filter((one) => one.lines.length > 0);
}

/** What kind of change waits on an approved request. */
export type ProposalKind = "change" | "back" | "cancel";

/**
 * A proposal to give it up (S23): the server's `kind` once S31 b is there,
 * else lane A's stored shape, a first day and no last day. Back early keeps
 * the first day and ends sooner on leave that has begun; it is confirmed
 * through its own verb. Anything else is a change of dates.
 */
export function proposalKind(proposal: LeaveProposal, request: { first_day: string | null; last_day: string | null }, today: Day): ProposalKind {
  if (proposal.kind === "cancel" || proposal.cancel === true) return "cancel";
  if (proposal.kind === undefined && (proposal.last_day === undefined || proposal.last_day === null)) return "cancel";
  const { first_day: first, last_day: last } = request;
  const started = first !== null && first <= today;
  const to = proposal.last_day ?? null;
  return started && last !== null && to !== null && proposal.first_day === first && to < last ? "back" : "change";
}

/** The chip a queue line carries besides its dates. */
export type LineChip = "change" | "back" | "cancel" | "step2";

export function chipOf(line: Pick<LeaveQueueLine, "proposal" | "step" | "first_day" | "last_day">, today: Day): LineChip | null {
  if (line.proposal !== undefined) return proposalKind(line.proposal, line, today);
  return line.step === 2 ? "step2" : null;
}

/** The badge the menu shows: the server's count, or nothing at none. */
export const badgeOf = (badge: string | undefined | null): string | null => (badge === undefined || badge === null || badge === "0" ? null : badge);

// ── the card ────────────────────────────────────────────────────────────────

/** What a card's moves are, for the screen: the decision, a change's, or withdrawing. */
export interface CardMoves {
  decide: boolean;
  change: boolean;
  withdraw: boolean;
}

/**
 * What a sick report's card has to give back (HR only): the booked days it fell
 * on that nobody gave back yet, the ones given back already, and whether the
 * person's rules ask for a certificate that isn't on file.
 */
export interface GiveBack {
  ids: Id[];
  open: Day[];
  given: Day[];
  certificate: boolean;
}

export function giveBackOf(report: Pick<LeaveDoorCard, "first_day" | "last_day">, days: readonly Row[], certificate: boolean): GiveBack | null {
  const { first_day: first, last_day: last } = report;
  const hit = days.filter((d) => d["state"] === "displaced" && first !== null && last !== null && (dayOf(d["day"]) ?? "") >= first && (dayOf(d["day"]) ?? "") <= last);
  if (hit.length === 0) return null;
  const open = hit.filter((d) => text(d["returned_at"]) === null);
  const named = (rows: readonly Row[]): Day[] => [...new Set(rows.map((d) => dayOf(d["day"]) ?? ""))].sort();
  return { ids: open.map((d) => d.id), open: named(open), given: named(hit.filter((d) => !open.includes(d))), certificate };
}

export const movesOf = (card: Pick<LeaveDoorCard, "may">): CardMoves => {
  const may = card.may as readonly string[];
  const has = (move: CardMove) => may.includes(move);
  return { decide: has("approve") || has("decline"), change: has("approve-change") || has("decline-change"), withdraw: has("withdraw") };
};

/** Which screen state the card is in, for this person. */
export type CardView = "own" | "decide" | "change" | "withdraw" | "decided";

export function cardView(card: LeaveDoorCard): CardView {
  if (card.as === "person") return "own";
  const moves = movesOf(card);
  if (moves.decide) return "decide";
  if (moves.change) return "change";
  if (moves.withdraw) return "withdraw";
  return "decided";
}

/** Each state's word on a card. `away` (S51 M1) is a hidden type's: it says nothing of which. */
export const STATE_KEY: Readonly<Record<string, DeskKey>> = {
  pending: "timeoff.s.pending",
  approved: "timeoff.s.approved",
  declined: "timeoff.s.declined",
  cancelled: "timeoff.s.cancelled",
  withdrawn: "timeoff.s.withdrawn",
  reported: "timeoff.s.reported",
  recorded: "timeoff.s.recorded",
  closed: "timeoff.s.taken",
  away: "mgr.d.awayRow",
};

export const stateKeyOf = (status: string): DeskKey => STATE_KEY[status] ?? "timeoff.s.pending";

/** What a move must be held to: the state the card was read in, `away` included (S51 M1). */
export const seenOfCard = (card: Pick<LeaveDoorCard, "status" | "updated_at">): LeaveSeen => ({ status: card.status, updated_at: card.updated_at });

/** What a decision came to, read from the state the server set. A first step of two stays `pending` at step 2. */
export type Outcome = "approved" | "step" | "declined" | "changeApproved" | "changeDeclined" | "back" | "cancelApproved" | "kept" | "withdrawn" | "givenBack";

export function outcomeOf(move: "decide" | "change" | "back" | "cancel" | "withdraw", to: "approved" | "declined", after: LeaveCard): Outcome {
  if (move === "withdraw") return "withdrawn";
  if (move === "back") return "back";
  if (move === "cancel") return to === "approved" && after.status === "cancelled" ? "cancelApproved" : "kept";
  if (move === "change") return to === "approved" ? "changeApproved" : "changeDeclined";
  if (to === "declined") return "declined";
  return after.status === "pending" ? "step" : "approved";
}

/** Whole calendar days from today to a day, on the reader's clock. */
export function daysUntil(day: Day, today: Day): number {
  return Math.round((Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))) / 86_400_000);
}

/** A first name, for the sentences that address a person by it. */
export const firstOf = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

// ── the team ────────────────────────────────────────────────────────────────

/** Two weeks from the Monday of the week a day is in, as the Gantt draws them (comp 1106-1125). */
export function teamWindow(day: Day, weeks = 2): { from: Day; to: Day; days: Day[] } {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const from = addDays(day, -((weekday + 6) % 7));
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i));
  return { from, to: days[days.length - 1]!, days };
}

export type TeamCell = { kind: "off" } | { kind: "type"; id: string; code: string; waiting: boolean; half: boolean } | { kind: "away"; half: boolean };

/** One person's day, as the server answered it: a type and its state, or "Away" for a day the viewer may not read the type of. */
export function cellOf(line: LeaveTeamLine, day: Day): TeamCell {
  const held = line.days.filter((one) => one.day === day);
  if (held.length === 0) return { kind: "off" };
  const typed = held.find((one) => one.type !== undefined);
  const half = held.every((one) => one.parts.length === 1 && one.parts[0] !== "full");
  if (typed?.type !== undefined) return { kind: "type", id: typed.type.id, code: typed.type.code, waiting: typed.state === "pending", half };
  return { kind: "away", half };
}

/** Each change of month across the window, for the band above the grid (P2a-F19). */
export function monthBand(days: readonly Day[]): { start: number; span: number; month: string }[] {
  const out: { start: number; span: number; month: string }[] = [];
  days.forEach((day, index) => {
    const month = day.slice(0, 7);
    const last = out[out.length - 1];
    if (last !== undefined && last.month === month) last.span += 1;
    else out.push({ start: index, span: 1, month });
  });
  return out;
}

/** Runs of days, for a person's line on a phone: "Mon 14 Dec – Fri 18 Dec, Mon 21 Dec". */
export function runsOf(days: readonly Day[]): { from: Day; to: Day }[] {
  const sorted = [...new Set(days)].sort();
  const out: { from: Day; to: Day }[] = [];
  for (const day of sorted) {
    const last = out[out.length - 1];
    if (last !== undefined && addDays(last.to, 1) === day) last.to = day;
    else out.push({ from: day, to: day });
  }
  return out;
}

// ── contested days ──────────────────────────────────────────────────────────

type ContestedRow = ContestedPreview["rows"][number];

/** Whether this person may take the row's place: their card offers the approval. */
export const choosable = (row: ContestedRow): boolean => row.may.includes("approve");

/**
 * Choosing this row would put more people on one of its days than the day has
 * places left (the server's `left`). A limit is per day (P2a-F9), so a row is
 * refused only for the day it would overfill. Null: it fits beside the others.
 */
export function overfills(preview: ContestedPreview, chosen: readonly string[], row: ContestedRow): Day | null {
  const others = preview.rows.filter((one) => one.id !== row.id && chosen.includes(one.id));
  for (const day of row.days) {
    const left = preview.days.find((one) => one.day === day)?.left;
    if (left === undefined) continue;
    const taking = others.filter((one) => one.days.includes(day)).length;
    if (taking + 1 > left) return day;
  }
  return null;
}

/** Places still free on each day once these are chosen. */
export function placesLeft(preview: ContestedPreview, chosen: readonly string[]): { day: Day; places: number; left: number }[] {
  return preview.days.map((one) => ({ day: one.day, places: one.places, left: one.left - preview.rows.filter((row) => chosen.includes(row.id) && row.days.includes(one.day)).length }));
}

/**
 * What Apply sends: the chosen, approved; everyone else this person may
 * decline, declined. Each held to the state it was read in. Nobody is chosen
 * by default (P2a-F10).
 */
export function contestedPlan(preview: ContestedPreview, chosen: readonly string[]): { approve: string[]; decline: string[]; seen: Record<string, { status: string; updated_at: string }> } {
  const approve = preview.rows.filter((row) => chosen.includes(row.id) && choosable(row)).map((row) => row.id);
  const decline = preview.rows.filter((row) => !chosen.includes(row.id) && row.may.includes("decline")).map((row) => row.id);
  const seen = Object.fromEntries(preview.rows.filter((row) => approve.includes(row.id) || decline.includes(row.id)).map((row) => [row.id, { status: row.status, updated_at: row.updated_at ?? "" }]));
  return { approve, decline, seen };
}

/** The days of a limit, one by one: what the preview is asked about (at most 62). */
export function limitDays(first: Day, last: Day): Day[] {
  const out: Day[] = [];
  for (let day = first; day <= last && out.length < 62; day = addDays(day, 1)) out.push(day);
  return out;
}

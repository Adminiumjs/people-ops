/**
 * The manager's side's reads and moves (T06): the queue, a card and its
 * decision, the team, Contested days and a cover. Every one goes through the
 * leave door's fixed answers; the only `/data` reads are company facts (the
 * types' names, the limits) and the directory a colleague may already read.
 *
 * A manager holds no row of anybody's leave. What they decide is read from the
 * card the server fixed for them, and nothing here reads around it.
 */
import type { DeskDoor } from "../../door.ts";
import type { ContestedApplied, ContestedPreview, Decision, LeaveCard, LeaveDoorCard, LeaveQueueLine, LeaveRefusal, LeaveResult, LeaveTeamLine } from "../../leave.ts";
import type { Day } from "../../time.ts";
import { same, text, type Id, type Row } from "../../wire.ts";
import { isGermanPolicy } from "../sick/model.ts";
import { contestedPlan, giveBackOf, limitDays, proposalKind, seenOfCard, type GiveBack } from "./model.ts";
import { typeWord } from "../../typeWord.ts";
import type { DeskT } from "../../i18n/index.ts";

/** How many pages of the queue the Approvals screen reads before it offers "Show more". */
const FIRST_PAGES = 2;

export interface QueueRead {
  lines: LeaveQueueLine[];
  nextCursor: string | null;
  badge: string | null;
}

/** The first pages of what waits, and the badge the first page counted. */
export async function readQueue(door: DeskDoor, pages = FIRST_PAGES): Promise<QueueRead> {
  const first = await door.leave.queue();
  const lines = [...first.data];
  let cursor = first.nextCursor;
  for (let page = 1; page < pages && cursor !== null; page += 1) {
    const next = await door.leave.queue(cursor);
    lines.push(...next.data);
    cursor = next.nextCursor;
  }
  return { lines, nextCursor: cursor, badge: first.badge ?? null };
}

export async function readMore(door: DeskDoor, cursor: string): Promise<{ lines: LeaveQueueLine[]; nextCursor: string | null }> {
  const page = await door.leave.queue(cursor);
  return { lines: page.data, nextCursor: page.nextCursor };
}

/** The company's leave types by id, for a type's name and colour. Unread, a type reads as its code. */
export async function readTypes(door: DeskDoor): Promise<Row[]> {
  return door.rows("leave_types").catch(() => [] as Row[]);
}

export const typeName = (types: readonly Row[], type: { id: string; code: string } | undefined, t: DeskT): string | null => {
  if (type === undefined) return null;
  const row = types.find((one) => same(one.id, type.id));
  return typeWord(t, row?.["code"] ?? type.code, row?.["name"]);
};

/** A card, with the limits and blocked days its person's dates touch, where this person's role reads them. */
export interface CardRead {
  card: LeaveDoorCard | null;
  limits: Row[];
  blocked: Row[];
  types: Row[];
  /** What HR can give back on a sick report; null on any other card, and where the report fell on nothing booked. */
  back: GiveBack | null;
}

const touches = (row: Row, first: string | null, last: string | null) => first !== null && last !== null && (text(row["first_day"]) ?? "") <= last && (text(row["last_day"]) ?? "") >= first;

/** The booked days a sick report fell on, as HR reads them. Only a card that offers the move has any. */
async function readGiveBack(door: DeskDoor, card: LeaveDoorCard): Promise<GiveBack | null> {
  if (!card.may.includes("confirm-return")) return null;
  const report = await door.row("leave_requests", card.id);
  const person = report?.["employee_id"];
  if (person === null || person === undefined) return null;
  const days = await door.rows("leave_days", { where: { and: [{ column: "employee_id", op: "eq", value: person as Id }, { column: "state", op: "eq", value: "displaced" }] } });
  if (giveBackOf(card, days, false) === null) return null;
  const [employee, records] = await Promise.all([door.row("employees", person as Id), door.rows("sick_records", { where: { column: "request_id", op: "eq", value: report!.id } })]);
  const place = employee?.["location_id"];
  const location = place === null || place === undefined ? null : await door.row("locations", place as Id);
  const group = location?.["policy_group_id"];
  const policy = group === null || group === undefined ? null : await door.row("policy_groups", group as Id);
  return giveBackOf(card, days, isGermanPolicy(policy) && !records.some((one) => text(one["certificate_on"]) !== null));
}

export const giveBack = (door: DeskDoor, card: LeaveDoorCard, ids: readonly Id[], certificate: boolean): Promise<Answer> => door.leave.confirmReturn(card.id, ids, certificate);

export async function readCard(door: DeskDoor, id: Id): Promise<CardRead> {
  const [card, limits, blocked, types] = await Promise.all([door.leave.card(id), door.rows("absence_limits").catch(() => [] as Row[]), door.rows("blocked_days").catch(() => [] as Row[]), readTypes(door)]);
  const first = card?.proposal?.first_day ?? card?.first_day ?? null;
  const last = card?.proposal?.last_day ?? card?.last_day ?? null;
  return { card, limits: limits.filter((row) => touches(row, first, last)), blocked: blocked.filter((row) => touches(row, first, last)), types, back: card === null ? null : await readGiveBack(door, card) };
}

export type MoveKind = "decide" | "change" | "back" | "cancel";

/** Which verb a decision on this card is. */
export function moveKindOf(card: LeaveDoorCard, today: Day): MoveKind {
  if (card.proposal === undefined) return "decide";
  const kind = proposalKind(card.proposal, card, today);
  return kind === "back" ? "back" : kind === "cancel" ? "cancel" : "change";
}

type Answer = LeaveResult<LeaveCard, string>;

/**
 * A decision on the card as it was read. Back early is approved through its
 * own verb, which hands the days after it back; declining it, or a change, or
 * a proposal to give the leave up (S23), goes through `change/decide`.
 */
export function decideCard(door: DeskDoor, card: LeaveDoorCard, to: Decision, note: string | null, today: Day): Promise<Answer> {
  const seen = seenOfCard(card);
  const kind = moveKindOf(card, today);
  if (kind === "decide") return door.leave.decide(card.id, to, note, seen);
  if (kind === "back" && to === "approved") return door.leave.backEarlyConfirm(card.id, card.proposal!.last_day ?? card.last_day ?? "", note, seen);
  return door.leave.changeDecide(card.id, to, note, seen);
}

export const withdrawCard = (door: DeskDoor, card: LeaveDoorCard, reason: string): Promise<Answer> => door.leave.withdraw(card.id, reason.trim(), seenOfCard(card));

/** The next line of the queue after this one, to go on to. */
export async function nextInQueue(door: DeskDoor, after: string): Promise<string | null> {
  const page = await door.leave.queue();
  return page.data.find((line) => line.id !== after)?.id ?? null;
}

// ── the team ────────────────────────────────────────────────────────────────

export async function readTeam(door: DeskDoor, from: Day, to: Day): Promise<{ lines: LeaveTeamLine[]; types: Row[]; reports: Row[] }> {
  const [lines, types, people] = await Promise.all([door.leave.team(from, to), readTypes(door), door.rows("employees").catch(() => [] as Row[])]);
  return { lines, types, reports: people };
}

// ── contested days ──────────────────────────────────────────────────────────

/** The limits this person's role reads, the ones not over yet, soonest first. */
export async function readLimits(door: DeskDoor, today: Day): Promise<{ limits: Row[]; departments: Row[] }> {
  const [limits, departments] = await Promise.all([door.rows("absence_limits").catch(() => [] as Row[]), door.rows("departments").catch(() => [] as Row[])]);
  return { limits: limits.filter((row) => (text(row["last_day"]) ?? "") >= today).sort((a, b) => ((text(a["first_day"]) ?? "") < (text(b["first_day"]) ?? "") ? -1 : 1)), departments };
}

export interface ContestedRead {
  limit: Row | null;
  team: string | null;
  preview: LeaveResult<ContestedPreview, string>;
}

export async function readContested(door: DeskDoor, limitId: Id): Promise<ContestedRead> {
  // The same read Approvals listed the limit from: a company fact, a handful of rows.
  const [limits, departments] = await Promise.all([door.rows("absence_limits").catch(() => [] as Row[]), door.rows("departments").catch(() => [] as Row[])]);
  const limit = limits.find((row) => same(row.id, limitId)) ?? null;
  if (limit === null) return { limit: null, team: null, preview: { ok: false, refusal: { code: "NOT_FOUND", wireCode: "NOT_FOUND", status: 404, message: "", details: {} } } };
  const first = text(limit["first_day"]) ?? "";
  const last = text(limit["last_day"]) ?? first;
  const team = text(departments.find((d) => same(d.id, limit["department_id"]))?.["name"]);
  return { limit, team, preview: await door.leave.contested(limitId, limitDays(first, last)) };
}

export type ContestedOutcome = { ok: true; approved: ContestedApplied; declined: ContestedApplied | null; heldDeclines: boolean } | { ok: false; refusal: LeaveRefusal<string> };

/**
 * Apply, in two calls: approvals first with no note, then the declines with the
 * one reason, so the reason reaches only the people it explains. Nobody is
 * declined while an approval still waits on its second step, or when one stopped:
 * the places aren't settled (the route's own rule, kept across the two calls).
 */
export async function applyContested(door: DeskDoor, preview: ContestedPreview, chosen: readonly string[], reason: string): Promise<ContestedOutcome> {
  const plan = contestedPlan(preview, chosen);
  const pick = (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, plan.seen[id]!]));
  const none: ContestedApplied = { approved: [], advanced: [], declined: [], skipped: [], notDone: [] };
  let approved = none;
  if (plan.approve.length > 0) {
    const first = await door.leave.contestedApply({ approve: plan.approve, decline: [], seen: pick(plan.approve) });
    if (!first.ok) return first;
    approved = first.value;
    if (approved.stopped !== undefined || approved.advanced.length > 0) return { ok: true, approved: { ...approved, notDone: [...approved.notDone, ...plan.decline] }, declined: null, heldDeclines: plan.decline.length > 0 };
  }
  if (plan.decline.length === 0) return { ok: true, approved, declined: null, heldDeclines: false };
  const second = await door.leave.contestedApply({ approve: [], decline: plan.decline, note: reason, seen: pick(plan.decline) });
  if (!second.ok) return second;
  return { ok: true, approved, declined: second.value, heldDeclines: false };
}

// ── covers ──────────────────────────────────────────────────────────────────

export interface CoverFacts {
  /** The covers for this person, not over yet. */
  mine: Row[];
  /** Who may be picked: listed colleagues, not themselves and not their own reports (Q5, P2a-F4). */
  people: Row[];
  /** Everyone the directory reads, to put a name to a cover the server names by row (S19, S24 c). */
  everyone: Row[];
}

export async function readCovers(door: DeskDoor, meId: Id, today: Day): Promise<CoverFacts> {
  // The door's list names each cover (S24 c); the stored rows are the fallback on an engine before it.
  const [listed, people] = await Promise.all([door.leave.covers().catch(() => null), door.rows("employees")]);
  const userId = door.who().id;
  const covers: Row[] = listed !== null ? listed.filter((c) => same(c.for_employee_id, meId)).map((c) => ({ ...c })) : (await door.rows("covers").catch(() => [] as Row[])).filter((c) => userId !== null && c["for_user_id"] === userId);
  const mine = covers.filter((c) => (text(c["to_day"]) ?? "") >= today).sort((a, b) => ((text(a["from_day"]) ?? "") < (text(b["from_day"]) ?? "") ? -1 : 1));
  const pickable = people.filter((p) => !same(p.id, meId) && !same(p["manager_id"], meId)).sort((a, b) => ((text(a["name"]) ?? "") < (text(b["name"]) ?? "") ? -1 : 1));
  return { mine, people: pickable, everyone: people };
}

/** A cover's name: the server's (S24 c), or the directory's for the row it names (S19). Null when neither says. */
export function coverName(cover: Row, everyone: readonly Row[]): string | null {
  const said = text(cover["name"]) ?? text(cover["cover_name"]);
  if (said !== null) return said;
  const row = cover["cover_employee_id"];
  return row === undefined || row === null ? null : text(everyone.find((p) => same(p.id, row))?.["name"]);
}

export const setCover = (door: DeskDoor, employee: Id, from: Day, to: Day) => door.leave.coverSet({ for_user_id: door.who().id ?? "", cover: { employee }, from_day: from, to_day: to });

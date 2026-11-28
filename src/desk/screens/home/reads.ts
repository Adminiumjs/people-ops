/**
 * Home's reads through the door. Each section has its own, so one that fails
 * says so in its own card and the person keeps the rest of the page.
 */
import type { DeskDoor } from "../../door.ts";
import { dismissReminder } from "../../store.ts";
import type { Day } from "../../time.ts";
import { same, text, type Id, type Row } from "../../wire.ts";
import { joinerCount, openSickToday, partTimeTermOn, patternLine, policiesToRead, toldOf, weeklyAway, weeklyNotes, type NoticeView, type PatternView, type PolicyToRead, type ToldWho, type WeeklyAwayLine, type WeeklyNote } from "./model.ts";

const mine = (id: Id) => ({ column: "employee_id", op: "eq" as const, value: id });

export interface HomeMine {
  requests: Row[];
  sick: Row | null;
  told: ToldWho;
}

/** The person's live requests, and who was told of a sick report running today. */
export async function readMine(door: DeskDoor, employeeId: Id, today: Day): Promise<HomeMine> {
  const requests = await door.rows("leave_requests", { where: { and: [mine(employeeId), { column: "status", op: "in", value: ["pending", "approved", "reported"] }] }, order: "first_day.asc" });
  const sick = openSickToday(requests, today);
  if (sick === null) return { requests, sick, told: null };
  // Not knowing who was told only means no claim is made about it.
  const events = await door.rows("request_events", { where: { column: "request_id", op: "eq", value: sick.id } }).catch(() => [] as Row[]);
  return { requests, sick, told: toldOf(events) };
}

export interface HomeNeeds {
  notices: Row[];
  policies: PolicyToRead[];
}

export async function readNeeds(door: DeskDoor, employeeId: Id): Promise<HomeNeeds> {
  const [notices, receipts] = await Promise.all([door.rows("expiry_notices", { where: mine(employeeId) }), door.rows("read_receipts", { where: mine(employeeId) })]);
  if (!receipts.some((r) => r["state"] === "unread")) return { notices, policies: [] };
  const ids = [...new Set(receipts.map((r) => r["version_id"]))];
  const [versions, books] = await Promise.all([door.rows("handbook_versions", { where: { column: "id", op: "in", value: ids } }), door.rows("handbook")]);
  return { notices, policies: policiesToRead(receipts, versions, books) };
}

export async function readPattern(door: DeskDoor, employeeId: Id, today: Day): Promise<PatternView | null> {
  const terms = await door.rows("employment_terms", { where: mine(employeeId) });
  const term = partTimeTermOn(terms, today);
  if (term === null) return null;
  const pattern = { column: "id", op: "eq" as const, value: term["pattern_id"] };
  const [patterns, days] = await Promise.all([door.rows("work_patterns", { where: pattern }), door.rows("pattern_days", { where: { ...pattern, column: "pattern_id" } })]);
  return patternLine(term, patterns, days);
}

export interface AwayTile {
  id: string;
  name: string;
  tint: string | null;
}

export type HomeAway = { refused: boolean; tiles: AwayTile[] };

/**
 * Who is away today, as this viewer may be told: a name and "Away". The answer's
 * days are left behind here, so no screen can print one (BN-01, D5, R1). A tile's
 * tint is the person's colour and says nothing of why they are away.
 */
export async function readAway(door: DeskDoor, today: Day): Promise<HomeAway> {
  const answer = await door.leave.away(today, today);
  if (answer.refused === true) return { refused: true, tiles: [] };
  const ids = answer.rows.map((row) => row.person);
  const people = ids.length === 0 ? [] : await door.rows("employees", { where: { column: "id", op: "in", value: ids } }).catch(() => [] as Row[]);
  return { refused: false, tiles: answer.rows.map((row) => ({ id: row.person, name: row.name, tint: text(people.find((p) => String(p.id) === row.person)?.["tint"]) })) };
}

export interface JoinerFacts {
  done: number;
  total: number;
  buddy: string | null;
}

/** A joiner's checklist: the tasks the server has shown them so far, and their buddy's name. */
export async function readJoiner(door: DeskDoor, employeeId: Id): Promise<JoinerFacts> {
  const lists = await door.rows("checklists", { where: { and: [mine(employeeId), { column: "kind", op: "eq", value: "joining" }] } });
  const list = lists[0];
  if (list === undefined) return { done: 0, total: 0, buddy: null };
  const tasks = await door.rows("checklist_tasks", { where: { column: "checklist_id", op: "eq", value: list.id } });
  const buddyId = list["buddy_id"];
  const buddy = buddyId === null || buddyId === undefined ? null : await door.row("employees", buddyId as Id).catch(() => null);
  return { ...joinerCount(tasks), buddy: text(buddy?.["preferred_name"]) ?? text(buddy?.["name"]) };
}

/**
 * "I've seen this". On a sent notice it records that the person saw it. On a
 * due one nothing was sent, so nothing is recorded and the reminder only goes
 * away on this device (BN-07, P1a-F3).
 */
export async function pressSeen(door: Pick<DeskDoor, "leave">, notice: NoticeView): Promise<{ outcome: "seen"; at: number } | { outcome: "dismissed" } | { outcome: "refused" }> {
  if (!notice.sent) {
    dismissReminder(String(notice.id));
    return { outcome: "dismissed" };
  }
  const result = await door.leave.expirySeen(notice.id);
  // The server's moment: pressed twice, it is still the first time.
  return result.ok ? { outcome: "seen", at: Date.parse(result.value.seen_at) } : { outcome: "refused" };
}

// ── the weekly team note (S54) ──────────────────────────────────────────────

/**
 * This person's unread weekly team notes: the rows the engine keeps whether or
 * not a mail went, so a manager with no mailbox still gets the note here.
 */
export async function readWeekly(door: DeskDoor, employeeId: Id, zone: string): Promise<WeeklyNote[]> {
  const rows = await door.rows("notices", { where: { and: [mine(employeeId), { column: "kind", op: "eq", value: "weekly" }, { column: "read_at", op: "is_null" }] } });
  return weeklyNotes(rows, zone);
}

/** Who of this manager's direct reports is away in the note's week: My team's own answer for that week. */
export async function readWeeklyAway(door: DeskDoor, note: WeeklyNote, managerId: Id): Promise<WeeklyAwayLine[]> {
  const [lines, people] = await Promise.all([door.leave.team(note.from, note.to), door.rows("employees")]);
  const reports = new Set(people.filter((one) => same(one["manager_id"], managerId) && !same(one.id, managerId)).map((one) => String(one.id)));
  return weeklyAway(lines, reports);
}

/** "Mark as read": the notices route the engine already has. The server's moment, the first time. */
export async function markWeeklyRead(door: Pick<DeskDoor, "leave">, note: WeeklyNote): Promise<{ at: number } | null> {
  const result = await door.leave.noticeRead(note.id);
  return result.ok ? { at: Date.parse(result.value.read_at) } : null;
}

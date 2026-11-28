/**
 * The request form's reads and its one write, through the door. Each is a plain
 * function over the door, so it runs the same on the typed fake and on a real
 * engine (`contract/desk-verbs.contract.test.ts`).
 */
import type { DeskDoor, Me } from "../../door.ts";
import type { LeaveAsk, LeaveQuote, LeaveRefusal, LeaveStanding, RequestRefusalCode } from "../../leave.ts";
import type { Day } from "../../time.ts";
import { same, text, type Row } from "../../wire.ts";
import { countedDays, marksFrom, NO_MARKS, splitOf, stepsOf, typeOptions, yearHalves, type DayMarks, type DeciderName, type DeciderNames, type TypeOption, type YearSplit } from "./model.ts";

export interface FormFacts {
  types: TypeOption[];
  /** The team a blocked period is told in the name of. Null: the words say "your team". */
  team: string | null;
}

export async function readFormFacts(door: DeskDoor, me: Me): Promise<FormFacts> {
  const departmentId = me.position?.["department_id"];
  const [rows, standing, department] = await Promise.all([
    door.rows("leave_types"),
    door.leave.state().catch((): LeaveStanding | null => null),
    departmentId === null || departmentId === undefined ? Promise.resolve(null) : door.row("departments", departmentId as Row["id"]).catch(() => null),
  ]);
  return { types: typeOptions(rows, standing, me.offTypes), team: text(department?.["name"]) };
}

/** The calendar's marks. A failed read only leaves the calendar unmarked: the count is the quote's either way. */
export async function readDayMarks(door: DeskDoor, me: Me): Promise<DayMarks> {
  const locationId = me.location?.id;
  try {
    const [holidays, terms, patterns, patternDays] = await Promise.all([
      locationId === undefined ? Promise.resolve([] as Row[]) : door.rows("days", { where: { column: "location_id", op: "eq", value: locationId } }),
      door.rows("employment_terms", { where: { column: "employee_id", op: "eq", value: me.employee.id } }),
      door.rows("work_patterns"),
      door.rows("pattern_days"),
    ]);
    return marksFrom(holidays, terms, patterns, patternDays);
  } catch {
    return NO_MARKS;
  }
}

/**
 * Names for the user ids the dry-run named, for display only. A role whose grants
 * don't reach them gets no names: the screen then says "someone who can decide"
 * and never guesses at the person's manager.
 */
export async function readDeciderNames(door: Pick<DeskDoor, "rows">, me: Me, userIds: readonly string[]): Promise<DeciderNames> {
  if (userIds.length === 0) return new Map();
  const rows = await door.rows("employees", { where: { column: "user_id", op: "in", value: [...userIds] } }).catch(() => [] as Row[]);
  const names = new Map<string, DeciderName>();
  for (const row of rows) {
    const userId = text(row["user_id"]);
    const name = text(row["name"]);
    if (userId === null || name === null) continue;
    names.set(userId, { name, isManager: same(row.id, me.employee["manager_id"]), tint: text(row["tint"]) });
  }
  return names;
}

/**
 * "Book from …": the first later day from which the same request would fit, on
 * the server's word. Dropping `shortBy` days is the fewest that could work, so
 * it starts there and asks a few times at most.
 */
export async function findBookFrom(door: Pick<DeskDoor, "leave">, ask: LeaveAsk, quote: LeaveQuote): Promise<Day | null> {
  const later = countedDays(ask.first_day, ask.last_day, quote.skipped).slice(1);
  const need = Math.max(1, Math.ceil(Number(quote.shortBy ?? 1)));
  for (let index = need - 1; index < later.length && index < need + 2; index += 1) {
    const day = later[index]!;
    const again = await door.leave.quote({ ...ask, first_day: day, first_part: "full" });
    if (again.refusal === null) return day;
  }
  return null;
}

export interface FormQuote {
  quote: LeaveQuote;
  split: YearSplit | null;
  /** The range crosses a new year. */
  twoYears: boolean;
  bookFrom: Day | null;
  names: DeciderNames;
}

/** Everything the summary draws for one ask, from the dry-run. */
export async function readFormQuote(door: Pick<DeskDoor, "leave" | "rows">, me: Me, ask: LeaveAsk): Promise<FormQuote> {
  const quote = await door.leave.quote(ask);
  const halves = yearHalves(ask);
  const counted = quote.refusal === null || quote.refusal.code === "LEAVE_SHORT";
  let split: YearSplit | null = null;
  if (halves !== null && counted) {
    const [a, b] = await Promise.all(halves.map((half) => door.leave.quote(half)));
    split = splitOf(ask, quote, a!, b!);
  }
  const bookFrom = quote.refusal?.code === "LEAVE_SHORT" ? await findBookFrom(door, ask, quote) : null;
  const userIds = stepsOf(quote.deciders).flatMap((step) => step.userIds);
  const names = await readDeciderNames(door, me, userIds);
  return { quote, split, twoYears: ask.first_day.slice(0, 4) !== ask.last_day.slice(0, 4), bookFrom, names };
}

export type SendResult =
  /** `noteSaved` is null when no note was written. */
  | { outcome: "sent"; row: Row; noteSaved: boolean | null }
  | { outcome: "refused"; refusal: LeaveRefusal<RequestRefusalCode> };

/**
 * Sends the request, then its note as a separate write (the engine takes no rows
 * below a leave request). THE NOTE NEVER RESENDS THE REQUEST: if it fails, the
 * request stands and the person can add the note. A request that didn't answer
 * throws, and pressing Send again with the same key answers the first row.
 */
export async function sendRequest(door: Pick<DeskDoor, "leave">, ask: LeaveAsk, clientKey: string, note: string): Promise<SendResult> {
  const made = await door.leave.request(ask, clientKey);
  if (!made.ok) return { outcome: "refused", refusal: made.refusal };
  if (note.trim() === "") return { outcome: "sent", row: made.value, noteSaved: null };
  try {
    const saved = await door.leave.addNote(made.value.id, note);
    return { outcome: "sent", row: made.value, noteSaved: saved.ok };
  } catch {
    return { outcome: "sent", row: made.value, noteSaved: false };
  }
}

/** The note again, on its own, from the sent screen. Never the request. */
export async function addNoteAgain(door: Pick<DeskDoor, "leave">, id: Row["id"], note: string): Promise<boolean> {
  try {
    return (await door.leave.addNote(id, note)).ok;
  } catch {
    return false;
  }
}

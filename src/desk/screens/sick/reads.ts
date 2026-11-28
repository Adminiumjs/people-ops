/**
 * The sick sheet's reads and moves through the door. Each answers what the
 * server said: a refusal is a value, and a read that only adds words (who was
 * told, a displaced day) failing means only that those words are left out.
 */
import type { DeskDoor, Me } from "../../door.ts";
import type { LeaveCard, LeaveRefusal, SickEndRefusalCode, SickExtendRefusalCode, SickRefusalCode } from "../../leave.ts";
import type { Day } from "../../time.ts";
import { dayOf, text, type Id, type Row } from "../../wire.ts";
import { seenOf } from "../home/model.ts";
import { displacedOn, isGermanPolicy, openReport, toldBy, type Told } from "./model.ts";

/** What the sheet knows when it opens: the open report, who its report told, and the policy's preset. */
export interface SickOpening {
  report: Row | null;
  told: Told;
  german: boolean;
  place: string | null;
}

export const readEvents = (door: Pick<DeskDoor, "rows">, id: Id): Promise<Row[]> => door.rows("request_events", { where: { column: "request_id", op: "eq", value: id } }).catch(() => [] as Row[]);

export async function readSickOpening(door: DeskDoor, me: Me, today: Day): Promise<SickOpening> {
  const groupId = me.location?.["policy_group_id"];
  const [requests, group] = await Promise.all([
    door.rows("leave_requests", { where: { and: [{ column: "employee_id", op: "eq", value: me.employee.id }, { column: "status", op: "eq", value: "reported" }] } }),
    groupId === null || groupId === undefined ? Promise.resolve(null) : door.row("policy_groups", groupId as Id).catch(() => null),
  ]);
  const report = openReport(requests, today);
  const told = report === null ? null : toldBy(await readEvents(door, report.id), "sick-reported");
  return { report, told, german: isGermanPolicy(group), place: text(me.location?.["name"]) };
}

/** After a report: what the server wrote about it. */
export interface SickSent {
  card: LeaveCard;
  told: Told;
  /** The booked day it landed on, if any (E29). */
  displaced: Day | null;
}

export type SickOutcome<T, C extends string> = { ok: true; value: T } | { ok: false; refusal: LeaveRefusal<C> };

/** Reports today, then reads who was told and whether it landed on booked time off. */
export async function sendReport(door: DeskDoor, me: Me, today: Day, clientKey: string): Promise<SickOutcome<SickSent, SickRefusalCode>> {
  const result = await door.leave.sick({ first_day: today, first_part: "full", client_key: clientKey });
  if (!result.ok) return result;
  const card = result.value;
  const [events, days] = await Promise.all([
    readEvents(door, card.id),
    door.rows("leave_days", { where: { and: [{ column: "employee_id", op: "eq", value: me.employee.id }, { column: "day", op: "eq", value: today }] } }).catch(() => [] as Row[]),
  ]);
  return { ok: true, value: { card, told: toldBy(events, "sick-reported"), displaced: displacedOn(days, today).length > 0 ? today : null } };
}

/** "Back today" from the sheet: the report ends on its last reported day. */
export async function endReport(door: DeskDoor, report: Row, day: Day = dayOf(report["last_day"]) ?? ""): Promise<SickOutcome<{ card: LeaveCard; told: Told }, SickEndRefusalCode>> {
  const result = await door.leave.sickEnd(report.id, day, seenOf(report));
  if (!result.ok) return result;
  return { ok: true, value: { card: result.value, told: toldBy(await readEvents(door, report.id), "sick-ended") } };
}

/** "Still off": today joins the report. */
export async function extendReport(door: DeskDoor, report: Row, today: Day): Promise<SickOutcome<{ card: LeaveCard; told: Told }, SickExtendRefusalCode>> {
  const result = await door.leave.sickExtend(report.id, today, seenOf(report));
  if (!result.ok) return result;
  return { ok: true, value: { card: result.value, told: toldBy(await readEvents(door, report.id), "sick-extended") } };
}

/**
 * My time off's reads and moves through the door. Each move sends what the row
 * showed (`seen`), so a request that moved on since is refused, not overwritten.
 */
import type { DeskDoor, Me } from "../../door.ts";
import type { AskCancelRefusalCode, BackEarlyAskRefusalCode, CancelRefusalCode, ChangeAskRefusalCode, LeaveAsk, LeaveCard, LeavePart, LeaveQuote, LeaveResult } from "../../leave.ts";
import { dayOf, text, type Row } from "../../wire.ts";
import { seenOf } from "../home/model.ts";

export interface MyTimeOff {
  requests: Row[];
  events: Row[];
  types: Row[];
}

/** Every request of the person's own, its events, and the types to name them by. */
export async function readMyTimeOff(door: DeskDoor, me: Me): Promise<MyTimeOff> {
  const [requests, types] = await Promise.all([door.rows("leave_requests", { where: { column: "employee_id", op: "eq", value: me.employee.id }, order: "first_day.desc" }), door.rows("leave_types")]);
  const ids = requests.map((r) => r.id);
  const events = ids.length === 0 ? [] : await door.rows("request_events", { where: { column: "request_id", op: "in", value: ids } });
  return { requests, events, types };
}

export const typeCodeOf = (row: Row, types: readonly Row[]): string | null => text(types.find((t) => String(t.id) === String(row["leave_type_id"]))?.["code"]);

export const cancelRequest = (door: Pick<DeskDoor, "leave">, row: Row): Promise<LeaveResult<LeaveCard, CancelRefusalCode>> => door.leave.cancel(row.id, seenOf(row));

/** Asks to give up approved leave that hasn't started (S23), with the person's reason if they gave one (S24 a). */
export const askGiveUp = (door: Pick<DeskDoor, "leave">, row: Row, reason: string): Promise<LeaveResult<LeaveCard, AskCancelRefusalCode>> => door.leave.askCancel(row.id, seenOf(row), reason);

/** The ask the dry-run judges for new days: the same type and person, the new range. */
export function changeAskOf(row: Row, from: string, to: string, parts: { first: LeavePart; last: LeavePart } = { first: "full", last: "full" }): LeaveAsk {
  return { employee_id: row["employee_id"] as LeaveAsk["employee_id"], leave_type_id: row["leave_type_id"] as LeaveAsk["leave_type_id"], first_day: from, last_day: to, first_part: parts.first, last_part: parts.last };
}

/**
 * The count for a change of the days, with the request's own days let go
 * (`changing`, S22 h). On an engine before it the key is ignored, and days that
 * overlap the request's own come back `LEAVE_OVERLAP`.
 */
export const quoteChange = (door: Pick<DeskDoor, "leave">, row: Row, from: string, to: string): Promise<LeaveQuote> => door.leave.quote(changeAskOf(row, from, to), { changing: row.id });

/** Whether a quote's overlap is only with the request being changed: the engine didn't let its own days go. */
export function overlapsItself(quote: LeaveQuote, row: Row): boolean {
  if (quote.refusal?.code !== "LEAVE_OVERLAP") return false;
  const day = dayOf(quote.refusal.details?.["day"]);
  const first = dayOf(row["first_day"]);
  const last = dayOf(row["last_day"]);
  return day !== null && first !== null && last !== null && day >= first && day <= last;
}

export const askChange = (door: Pick<DeskDoor, "leave">, row: Row, from: string, to: string): Promise<LeaveResult<LeaveCard, ChangeAskRefusalCode>> => door.leave.changeAsk(row.id, { first_day: from, last_day: to, first_part: "full", last_part: "full" }, seenOf(row));

export const askBackEarly = (door: Pick<DeskDoor, "leave">, row: Row, lastDay: string): Promise<LeaveResult<LeaveCard, BackEarlyAskRefusalCode>> => door.leave.backEarlyAsk(row.id, lastDay, seenOf(row));

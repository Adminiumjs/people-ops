/**
 * Calendar and People's reads. Colleagues come only from the `away` door and
 * the directory columns a role may read; the person's own days from their own
 * rows. A window the door refuses reads as nobody shown, never as an error.
 */
import type { AwayAnswer } from "../../../leave-core/away.ts";
import type { DeskDoor, Me } from "../../door.ts";
import type { Day } from "../../time.ts";
import type { Row } from "../../wire.ts";
import { readDayMarks } from "../request/reads.ts";
import type { DayMarks } from "../request/model.ts";
import { colleagueWindow, firstOfMonth, lastOfMonth, ownDays, type Directory, type OwnDay } from "./model.ts";

export async function readDirectory(door: DeskDoor): Promise<Directory> {
  const [people, positions, departments, locations] = await Promise.all([door.rows("employees"), door.rows("positions"), door.rows("departments"), door.rows("locations")]);
  return { people, positions, departments, locations };
}

export interface MonthFacts {
  away: AwayAnswer | null;
  own: Map<Day, OwnDay>;
  marks: DayMarks;
  dir: Directory;
}

export async function readMonth(door: DeskDoor, me: Me, month: string, today: Day): Promise<MonthFacts> {
  const window = colleagueWindow(month, today);
  const mine = { column: "employee_id", op: "eq" as const, value: me.employee.id };
  const [away, days, requests, types, marks, dir] = await Promise.all([
    window === null ? Promise.resolve(null) : door.leave.away(window.from, window.to),
    door.rows("leave_days", { where: { and: [mine, { column: "day", op: "gte", value: firstOfMonth(month) }, { column: "day", op: "lte", value: lastOfMonth(month) }] } }),
    door.rows("leave_requests", { where: mine }),
    door.rows("leave_types"),
    readDayMarks(door, me),
    readDirectory(door),
  ]);
  return { away, own: ownDays(days, requests, types), marks, dir };
}

export async function readPeople(door: DeskDoor, today: Day): Promise<{ dir: Directory; away: AwayAnswer }> {
  const [dir, away] = await Promise.all([readDirectory(door), door.leave.away(today, today)]);
  return { dir, away };
}

export type { Row };

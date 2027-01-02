/** Follow-ups' reads through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import { text, type Id, type Row } from "../../../wire.ts";
import { figuresOf } from "../start/reads.ts";
import { coveringOf, DAILY_KINDS, lineIdOf, lostLeaveOf, owedOf, peopleOf, stillOffOf, waitedOf, type FollowUps } from "./model.ts";

/** What the morning job wrote and what it is about. Nothing here writes. */
export async function readFollowUps(door: DeskDoor, today: string): Promise<FollowUps> {
  const [notices, employees, covers, types, displaced] = await Promise.all([
    door.rows("notices", { where: { column: "kind", op: "in", value: [...DAILY_KINDS] } }), door.rows("employees"),
    door.rows("covers"),
    door.rows("leave_types"),
    door.rows("leave_days", { where: { column: "state", op: "eq", value: "displaced" } }),
  ]);
  const sick = types.find((type) => type["code"] === "sick");
  const unwell = [...new Set(displaced.filter((d) => text(d["returned_at"]) === null).map((d) => d["employee_id"] as Id))];
  const requestIds = [...new Set(notices.map((n) => n["request_id"]).filter((id) => id !== null && id !== undefined))];
  const lineIds = [...new Set(notices.map((n) => lineIdOf(n["post_key"])).filter((id): id is string => id !== null))];
  const owedIds = notices.filter((n) => n["kind"] === "days-owed").map((n) => n.id);
  const [requests, lines, outbox, reports] = await Promise.all([
    requestIds.length === 0 ? Promise.resolve([] as Row[]) : door.rows("leave_requests", { where: { column: "id", op: "in", value: requestIds } }),
    lineIds.length === 0 ? Promise.resolve([] as Row[]) : door.rows("period_run_lines", { where: { column: "id", op: "in", value: lineIds } }),
    owedIds.length === 0 ? Promise.resolve([] as Row[]) : door.rows("outbox", { where: { column: "notice_id", op: "in", value: owedIds } }),
    sick === undefined || unwell.length === 0 ? Promise.resolve([] as Row[]) : door.rows("leave_requests", { where: { and: [{ column: "employee_id", op: "in", value: unwell }, { column: "leave_type_id", op: "eq", value: sick.id }] } }),
  ]);
  const p = peopleOf(employees);
  return { waited: waitedOf(notices, requests, p), stillOff: stillOffOf(notices, requests, p), lost: lostLeaveOf(displaced, reports, p, door.who().id), covering: coveringOf(covers, notices, p, today), owed: owedOf(notices, lines, outbox, p, figuresOf) };
}

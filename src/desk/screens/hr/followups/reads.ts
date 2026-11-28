/** Follow-ups' reads through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { Row } from "../../../wire.ts";
import { figuresOf } from "../start/reads.ts";
import { coveringOf, DAILY_KINDS, lineIdOf, owedOf, peopleOf, stillOffOf, waitedOf, type FollowUps } from "./model.ts";

/** What the morning job wrote and what it is about. Nothing here writes. */
export async function readFollowUps(door: DeskDoor, today: string): Promise<FollowUps> {
  const [notices, employees, covers] = await Promise.all([door.rows("notices", { where: { column: "kind", op: "in", value: [...DAILY_KINDS] } }), door.rows("employees"), door.rows("covers")]);
  const requestIds = [...new Set(notices.map((n) => n["request_id"]).filter((id) => id !== null && id !== undefined))];
  const lineIds = [...new Set(notices.map((n) => lineIdOf(n["post_key"])).filter((id): id is string => id !== null))];
  const owedIds = notices.filter((n) => n["kind"] === "days-owed").map((n) => n.id);
  const [requests, lines, outbox] = await Promise.all([
    requestIds.length === 0 ? Promise.resolve([] as Row[]) : door.rows("leave_requests", { where: { column: "id", op: "in", value: requestIds } }),
    lineIds.length === 0 ? Promise.resolve([] as Row[]) : door.rows("period_run_lines", { where: { column: "id", op: "in", value: lineIds } }),
    owedIds.length === 0 ? Promise.resolve([] as Row[]) : door.rows("outbox", { where: { column: "notice_id", op: "in", value: owedIds } }),
  ]);
  const p = peopleOf(employees);
  return { waited: waitedOf(notices, requests, p), stillOff: stillOffOf(notices, requests, p), covering: coveringOf(covers, notices, p, today), owed: owedOf(notices, lines, outbox, p, figuresOf) };
}

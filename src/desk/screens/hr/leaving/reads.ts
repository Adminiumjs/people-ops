/**
 * Someone is leaving: the reads and writes through the door, as HR makes them.
 * The contract runs these same functions over a real HR session.
 *
 * The case is the app's `leaving_cases` row (HR's alone, D33); the leaving
 * itself is the engine's `leaver` run (B11): previewed any time for the live
 * statement, applied only once announced (or quiet), one line, taken back by
 * its undo. Announcing is the app's one-way write: the leaving list's
 * `announced`, the case's state and the person's employment status, together.
 */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, PersonAccess, RunApplied, RunPage, RunUndone } from "../../../hr/door.ts";
import { same, type Id, type Row } from "../../../wire.ts";
import { listViews, templateOf, type RunningList, type Template } from "../checklists/model.ts";
import { startList } from "../checklists/reads.ts";
import { skippedOf } from "../close/reads.ts";
import { hrOf } from "../people/reads.ts";
import { caseOf, caseValues, latestFor, viewOf, type CaseForm, type LeaverView, type LeavingCase } from "./model.ts";

export interface LeavingRead {
  person: Row;
  employment: Row | null;
  started: string | null;
  current: LeavingCase | null;
  list: RunningList | null;
  template: Template;
  /** The newest leaver run line for them, posted or not. */
  applied: LeaverView | null;
  access: PersonAccess | null;
  /** Everyone, for names. */
  employees: Row[];
}

/** How many leaver runs back a person's own line is looked for. */
const RUNS_LOOKED_AT = 20;

async function leaverLines(door: DeskDoor, employeeId: Id): Promise<LeaverView[]> {
  const runs = (await door.rows("period_runs")).filter((r) => r["kind"] === "leaver").sort((a, b) => String(b.id).localeCompare(String(a.id), undefined, { numeric: true }));
  const out: LeaverView[] = [];
  // Newest first; a posted line ends the look, since only one can stand at a time.
  for (const run of runs.slice(0, RUNS_LOOKED_AT)) {
    const page = await hrOf(door).runs.read(String(run.id));
    out.push(...page.lines.filter((l) => same(l.employee_id, employeeId)).map(viewOf));
    if (out.some((l) => l.outcome === "done")) break;
  }
  return out;
}

export async function readLeaving(door: DeskDoor, employeeId: Id): Promise<LeavingRead | null> {
  const [employees, employment, cases, lists, tasks, templates, templateTasks] = await Promise.all([
    door.rows("employees"),
    door.rows("employment"),
    door.rows("leaving_cases"),
    door.rows("checklists"),
    door.rows("checklist_tasks"),
    door.rows("checklist_templates"),
    door.rows("template_tasks"),
  ]);
  const person = employees.find((e) => same(e.id, employeeId));
  if (person === undefined) return null;
  const job = employment.find((j) => same(j["employee_id"], employeeId)) ?? null;
  const leaving = lists.filter((l) => l["kind"] === "leaving" && same(l["employee_id"], employeeId));
  const [access] = await hrOf(door).access([String(employeeId)]);
  return {
    person,
    employment: job,
    started: job === null ? null : typeof job["start_date"] === "string" ? job["start_date"].slice(0, 10) : null,
    current: caseOf(cases, employeeId),
    // A finished list is still theirs, so every list is read, the newest first.
    list: listViews(leaving, tasks, employees).sort((a, b) => String(b.id).localeCompare(String(a.id), undefined, { numeric: true }))[0] ?? null,
    template: templateOf(templates, templateTasks, "leaving"),
    applied: latestFor(await leaverLines(door, employeeId), employeeId),
    access: access ?? null,
    employees,
  };
}

/** The case made, or changed by only what moved. Null when nothing did. */
export async function saveCase(door: DeskDoor, employeeId: Id, current: LeavingCase | null, form: CaseForm): Promise<HrResult<Row> | null> {
  const hr = hrOf(door);
  if (current === null) return hr.create("leaving_cases", { employee_id: employeeId, last_day: form.lastDay, reason: form.reason });
  const values = caseValues(current, form);
  if (Object.keys(values).length === 0) return null;
  return hr.save("leaving_cases", current.id, values, current.lastDay === null ? undefined : { last_day: current.lastDay });
}

export interface StatementRead {
  line: LeaverView | null;
  /** A sample person is left out of every run (D38): their figures stay as the sample wrote them. */
  sampleSkipped: number | null;
  runId: string;
}

async function previewOf(door: DeskDoor, employeeId: Id, lastDay: string, flags: { announced?: boolean; quiet?: boolean }): Promise<HrResult<{ page: RunPage; line: LeaverView | null }>> {
  // `period_runs.year` is required by the app's table, and the engine writes the asked year: the last day's (Found 21).
  const out = await hrOf(door).runs.preview({ kind: "leaver", year: Number(lastDay.slice(0, 4)), scope: { employee_id: String(employeeId) }, input: { last_day: lastDay, ...(flags.announced === true ? { announced: true } : {}), ...(flags.quiet === true ? { quiet: true } : {}) } });
  if (!out.ok) return out;
  const line = out.value.lines.find((l) => same(l.employee_id, employeeId));
  return { ok: true, value: { page: out.value, line: line === undefined ? null : viewOf(line) } };
}

/** The live statement: what leaving on this day would do, worked out now. Nothing is posted. */
export async function liveStatement(door: DeskDoor, employeeId: Id, lastDay: string): Promise<HrResult<StatementRead>> {
  const out = await previewOf(door, employeeId, lastDay, {});
  return out.ok ? { ok: true, value: { line: out.value.line, sampleSkipped: skippedOf(out.value.page), runId: out.value.page.run.id } } : out;
}

/**
 * The one-way Announce (D33). The leaving list opens to its people at once
 * (AP-8), then the case and their employment say so. Each write is refused on
 * its own; a repeat finishes what a stopped one left.
 */
export async function announce(door: DeskDoor, read: LeavingRead): Promise<HrResult<null>> {
  const hr = hrOf(door);
  if (read.list !== null && !read.list.announced) {
    const out = await hr.save("checklists", read.list.id, { announced: "yes" });
    if (!out.ok) return out;
  }
  if (read.current !== null && read.current.state === "draft") {
    const out = await hr.save("leaving_cases", read.current.id, { state: "announced" });
    if (!out.ok) return out;
  }
  if (read.employment !== null && read.employment["status"] !== "leaving" && read.employment["status"] !== "left") {
    const out = await hr.save("employment", read.employment.id, { status: "leaving" });
    if (!out.ok) return out;
  }
  return { ok: true, value: null };
}

export interface Posted {
  line: LeaverView | null;
  applied: RunApplied;
}

/**
 * The leaving posted: previewed again as announced (or quiet, for a death in
 * service), then its one line applied. The engine closes their leave after the
 * last day, cuts later years to it, sets `left_on` and ends their access at the
 * end of it where they are.
 */
export async function postLeaving(door: DeskDoor, employeeId: Id, lastDay: string, quiet: boolean): Promise<HrResult<Posted>> {
  const fresh = await previewOf(door, employeeId, lastDay, quiet ? { quiet: true } : { announced: true });
  if (!fresh.ok) return fresh;
  if (fresh.value.line === null) return { ok: false, refusal: { code: "LEAVE_SAMPLE_PERSON", reason: null, status: 409, message: "", details: {} } };
  const out = await hrOf(door).runs.apply(fresh.value.page.run.id, [fresh.value.line.id]);
  if (!out.ok) return out;
  const after = (await leaverLines(door, employeeId)).find((l) => l.id === fresh.value.line!.id) ?? fresh.value.line;
  return { ok: true, value: { line: after, applied: out.value } };
}

/** The posted leaving taken back: their leave, their dates and their access as they were. Tells nobody. */
export async function undoLeaving(door: DeskDoor, line: LeaverView): Promise<HrResult<RunUndone>> {
  const runs = (await door.rows("period_runs")).filter((r) => r["kind"] === "leaver");
  for (const run of runs) {
    const page = await hrOf(door).runs.read(String(run.id));
    if (page.lines.some((l) => l.id === line.id)) return hrOf(door).runs.undo(String(run.id), [line.id]);
  }
  return { ok: false, refusal: { code: "NOT_FOUND", reason: null, status: 404, message: "", details: {} } };
}

/** Their leaving list, copied from the leaving template, dated on the last day. */
export function startLeavingList(door: DeskDoor, read: LeavingRead, lastDay: string, hrId: Id | null): Promise<HrResult<Row>> {
  return startList(door, read.template, { kind: "leaving", employee: read.person, anchor: lastDay, buddyId: null, hrId });
}

/** Sign-in ends now, not at the end of the last day (the comp's "Switch off now"). */
export const switchOff = (door: DeskDoor, employeeId: Id) => hrOf(door).suspend(String(employeeId));

/** After the last day: they are marked as left and the case closes. Bring back finds them from then on. */
export async function closeCase(door: DeskDoor, read: LeavingRead): Promise<HrResult<null>> {
  const hr = hrOf(door);
  if (read.employment !== null && read.employment["status"] !== "left") {
    const out = await hr.save("employment", read.employment.id, { status: "left" });
    if (!out.ok) return out;
  }
  if (read.current !== null && read.current.state !== "closed") {
    const out = await hr.save("leaving_cases", read.current.id, { state: "closed" });
    if (!out.ok) return out;
  }
  return { ok: true, value: null };
}

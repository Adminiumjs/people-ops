/** A company closure's reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, Made, RunPage, RunUndone, RunView } from "../../../hr/door.ts";
import type { Id, Row } from "../../../wire.ts";
import { batches } from "../close/model.ts";
import { skippedOf } from "../close/reads.ts";
import { hrOf } from "../people/reads.ts";
import { closuresOf, latestRun, newDays, viewOf, type Closure, type ClosureForm, type ClosureLine } from "./model.ts";

export interface ClosureSetup {
  locations: Row[];
  days: Row[];
  closures: Closure[];
  /** Calendar years HR has confirmed, as `<location>:<year>`. */
  confirmed: Set<string>;
}

export async function readSetup(door: DeskDoor): Promise<ClosureSetup> {
  const [locations, days, years] = await Promise.all([door.rows("locations"), door.rows("days"), door.rows("calendar_years")]);
  const confirmed = new Set(years.filter((y) => y["confirmed_at"] !== null && y["confirmed_at"] !== undefined).map((y) => `${String(y["location_id"])}:${String(y["year"])}`));
  return { locations, days, closures: closuresOf(days), confirmed };
}

/** The closure's days put on the place's calendar, one row a day, each made on its own. */
export async function addClosure(door: DeskDoor, days: readonly Row[], form: ClosureForm): Promise<HrResult<Made[]>> {
  const rows = newDays(days, form).map((day) => ({ location_id: form.locationId, day, name: form.name.trim(), kind: "company" }));
  return hrOf(door).createMany("days", rows);
}

/** A closure taken off the calendar. Days already booked on it stay booked as leave: undo the run first. */
export async function removeClosure(door: DeskDoor, closure: Closure): Promise<HrResult<null>> {
  for (const id of closure.ids) {
    const out = await hrOf(door).remove("days", id);
    if (!out.ok) return out;
  }
  return { ok: true, value: null };
}

export interface ClosureRead {
  run: RunView;
  lines: ClosureLine[];
  sampleSkipped: number | null;
}

async function allOf(door: DeskDoor, first: RunPage): Promise<ClosureRead> {
  const lines = [...first.lines];
  let cursor = first.nextCursor;
  while (cursor !== null) {
    const page = await hrOf(door).runs.read(first.run.id, cursor);
    lines.push(...page.lines);
    cursor = page.nextCursor;
  }
  return { run: first.run, lines: lines.map(viewOf), sampleSkipped: skippedOf(first) };
}

export async function readLatestClosure(door: DeskDoor, year: number): Promise<ClosureRead | null> {
  const run = latestRun(await door.rows("period_runs"), year);
  return run === null ? null : allOf(door, await hrOf(door).runs.read(String(run.id)));
}

/** Every company day of the year not booked yet, worked out per person. Nothing is posted. */
export async function previewClosure(door: DeskDoor, year: number): Promise<HrResult<ClosureRead>> {
  const out = await hrOf(door).runs.preview({ kind: "closure", year });
  return out.ok ? { ok: true, value: await allOf(door, out.value) } : out;
}

export interface Booked {
  done: number;
  of: number;
  changed: string[];
  failed: { id: string; code: string; message: string }[];
}

/** The chosen lines booked a few at a time; each person is told of their days (and of a loan from next year). */
export async function bookClosure(door: DeskDoor, runId: string, lines: readonly ClosureLine[], onStep: (p: Booked) => void = () => {}, size = 5): Promise<HrResult<Booked>> {
  const progress: Booked = { done: 0, of: lines.length, changed: [], failed: [] };
  for (const batch of batches(lines, size)) {
    const out = await hrOf(door).runs.apply(runId, batch.map((l) => l.id));
    if (!out.ok) return out;
    progress.done += batch.length;
    progress.changed.push(...out.value.changed);
    progress.failed.push(...out.value.failed);
    onStep({ ...progress });
  }
  return { ok: true, value: progress };
}

export const undoClosure = (door: DeskDoor, runId: string, lines: readonly { id: Id }[]): Promise<HrResult<RunUndone>> => hrOf(door).runs.undo(runId, lines.map((l) => String(l.id)));

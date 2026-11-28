/** Recount and change of terms through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, RunPage, RunUndone, RunView } from "../../../hr/door.ts";
import { batches } from "../close/model.ts";
import { skippedOf } from "../close/reads.ts";
import { hrOf } from "../people/reads.ts";
import { latestOf, toApply, viewOf, type RecountKind, type RecountView } from "./model.ts";

export interface RecountRead {
  kind: RecountKind;
  run: RunView;
  lines: RecountView[];
  sampleSkipped: number | null;
  /** The reason the run was asked with, as HR wrote it. */
  reason: string | null;
}

async function allOf(door: DeskDoor, kind: RecountKind, first: RunPage, reason: string | null): Promise<RecountRead> {
  const lines = [...first.lines];
  let cursor = first.nextCursor;
  while (cursor !== null) {
    const page = await hrOf(door).runs.read(first.run.id, cursor);
    lines.push(...page.lines);
    cursor = page.nextCursor;
  }
  const asked = lines.map((l) => l.figures["reason"]).find((r) => typeof r === "string");
  return { kind, run: first.run, lines: lines.map((l) => viewOf(kind, l)), sampleSkipped: skippedOf(first), reason: reason ?? (typeof asked === "string" ? asked : null) };
}

export async function readLatest(door: DeskDoor, kind: RecountKind, year: number): Promise<RecountRead | null> {
  const run = latestOf(await door.rows("period_runs"), kind, year);
  if (run === null) return null;
  return allOf(door, kind, await hrOf(door).runs.read(String(run.id)), null);
}

/** Everyone's days as they count now against how they were counted. Nothing is posted. */
export async function preview(door: DeskDoor, kind: RecountKind, year: number, reason: string): Promise<HrResult<RecountRead>> {
  const r = reason.trim();
  const out = await hrOf(door).runs.preview({ kind, year, ...(r === "" ? {} : { input: { reason: r } }) });
  return out.ok ? { ok: true, value: await allOf(door, kind, out.value, r === "" ? null : r) } : out;
}

export interface Applied {
  done: number;
  of: number;
  changed: string[];
  failed: { id: string; code: string; message: string }[];
}

/**
 * Applies with the reason each person is told: previewed again with it (the
 * reason travels on the run), then line by line a few at a time. A line that
 * moved since is named, never posted.
 */
export async function apply(door: DeskDoor, kind: RecountKind, year: number, reason: string, onStep: (p: Applied) => void = () => {}, size = 5): Promise<HrResult<{ read: RecountRead; applied: Applied }>> {
  const fresh = await preview(door, kind, year, reason);
  if (!fresh.ok) return fresh;
  const lines = toApply(fresh.value.lines);
  const progress: Applied = { done: 0, of: lines.length, changed: [], failed: [] };
  for (const batch of batches(lines, size)) {
    const out = await hrOf(door).runs.apply(fresh.value.run.id, batch.map((l) => l.id));
    if (!out.ok) return out;
    progress.done += batch.length;
    progress.changed.push(...out.value.changed);
    progress.failed.push(...out.value.failed);
    onStep({ ...progress });
  }
  const read = (await readLatest(door, kind, year)) ?? fresh.value;
  return { ok: true, value: { read, applied: progress } };
}

export const undo = (door: DeskDoor, runId: string, lines: readonly RecountView[]): Promise<HrResult<RunUndone>> => hrOf(door).runs.undo(runId, lines.map((l) => l.id));

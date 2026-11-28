/** Close the year's reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { FreshNotice, HrResult, RunApplied, RunPage, RunUndone, RunView } from "../../../hr/door.ts";
import { hrOf } from "../people/reads.ts";
import { batches, latestRun, noticesFrom, viewOf, yearLeftOpen, type CloseView, type NoticeView } from "./model.ts";

export interface CloseRead {
  run: RunView;
  lines: CloseView[];
  /** How many sample people the preview left out; null when the engine does not say (S27 d). */
  sampleSkipped: number | null;
}

/** S27 d: on the page, or on the run, as lane A lands it. */
export const skippedOf = (page: RunPage): number | null => {
  const raw = page.sampleSkipped ?? (page.run as RunView & { sampleSkipped?: unknown }).sampleSkipped;
  return typeof raw === "number" ? raw : null;
};

async function allOf(door: DeskDoor, first: RunPage): Promise<CloseRead> {
  const lines = [...first.lines];
  let cursor = first.nextCursor;
  while (cursor !== null) {
    const page = await hrOf(door).runs.read(first.run.id, cursor);
    lines.push(...page.lines);
    cursor = page.nextCursor;
  }
  return { run: first.run, lines: lines.map(viewOf), sampleSkipped: skippedOf(first) };
}

/** The newest close run of the year, if HR has previewed one: reading it changes nothing. */
export async function readLatestClose(door: DeskDoor, year: number): Promise<CloseRead | null> {
  const run = latestRun(await door.rows("period_runs"), year);
  if (run === null) return null;
  return allOf(door, await hrOf(door).runs.read(String(run.id)));
}

/** D51: the year that has ended and is not closed yet, or null. Reads one lot of it, the close runs and the newest close's lines. */
export async function readYearLeftOpen(door: DeskDoor, today: string): Promise<number | null> {
  const year = Number(today.slice(0, 4)) - 1;
  const lots = await door.rows("leave_lots", { where: { column: "source_year", op: "eq", value: year }, limit: 1 });
  if (lots.length === 0) return null;
  const runs = await door.rows("period_runs", { where: { column: "kind", op: "eq", value: "close" } });
  const run = latestRun(runs, year);
  const lines = run === null ? [] : await door.rows("period_run_lines", { where: { column: "run_id", op: "eq", value: run.id } });
  return yearLeftOpen(today, true, runs, lines);
}

/** A fresh preview: every person's line as of now. Nothing is posted. */
export async function previewClose(door: DeskDoor, year: number): Promise<HrResult<CloseRead>> {
  const out = await hrOf(door).runs.preview({ kind: "close", year });
  return out.ok ? { ok: true, value: await allOf(door, out.value) } : out;
}

export interface ApplyProgress {
  done: number;
  of: number;
  changed: string[];
  failed: { id: string; code: string; message: string }[];
}

/**
 * Applies the lines a few at a time, so it can stop between batches with
 * nothing half done (each person is one transaction on the server). A refusal
 * of the whole run (the year not over everywhere) stops at once.
 */
export async function applyClose(door: DeskDoor, runId: string, lines: readonly CloseView[], onStep: (p: ApplyProgress) => void, stopped: () => boolean, size = 5): Promise<HrResult<ApplyProgress>> {
  const progress: ApplyProgress = { done: 0, of: lines.length, changed: [], failed: [] };
  for (const batch of batches(lines, size)) {
    if (stopped()) break;
    const out: HrResult<RunApplied> = await hrOf(door).runs.apply(runId, batch.map((l) => l.id));
    if (!out.ok) return out;
    progress.done += batch.length;
    progress.changed.push(...out.value.changed);
    progress.failed.push(...out.value.failed);
    onStep({ ...progress });
  }
  return { ok: true, value: progress };
}

export async function readNotices(door: DeskDoor, year: number): Promise<NoticeView[]> {
  const [notices, people, outbox] = await Promise.all([door.rows("expiry_notices"), door.rows("employees"), door.rows("outbox").catch(() => [])]);
  return noticesFrom(notices, people, outbox, year);
}

/** Takes posted lines back, newest first (the server's order). Each refusal says why, line by line. */
export const undoClose = (door: DeskDoor, runId: string, lines: readonly CloseView[]): Promise<HrResult<RunUndone>> => hrOf(door).runs.undo(runId, lines.map((l) => l.id));

/** A fresh notice for each lot the close held of this line's. Stops at the first refusal. */
export async function freshNotices(door: DeskDoor, lots: readonly string[]): Promise<HrResult<FreshNotice[]>> {
  const out: FreshNotice[] = [];
  for (const lot of lots) {
    const one = await hrOf(door).freshNotice(lot);
    if (!one.ok) return one;
    out.push(one.value);
  }
  return { ok: true, value: out };
}

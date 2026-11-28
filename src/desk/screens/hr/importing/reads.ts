/** Import's reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, ImportPreview, RunUndone, Uploaded } from "../../../hr/door.ts";
import { batches } from "../close/model.ts";
import { skippedOf } from "../close/reads.ts";
import { hrOf } from "../people/reads.ts";
import type { Target } from "./model.ts";
import { viewOf as openingLine, type Agreed, type Balance, type OpeningLine } from "./opening.ts";

export interface Opened {
  file: Uploaded;
  id: string;
  preview: ImportPreview;
}

/** The file up, the import kept with its mapping, and every line judged. Nothing is written to the app's tables. */
export async function openImport(door: DeskDoor, text: string, mapping: (file: Uploaded) => Readonly<Record<string, Target | null>>): Promise<HrResult<Opened>> {
  const hr = hrOf(door);
  const up = await hr.importing.upload(text);
  if (!up.ok) return up;
  const made = await hr.importing.open(up.value.fileId, mapping(up.value));
  if (!made.ok) return made;
  const preview = await hr.importing.preview(made.value.id);
  return preview.ok ? { ok: true, value: { file: up.value, id: made.value.id, preview: preview.value } } : preview;
}

/** Runs it as a job and waits for the job, up to `waitMs`. Judged again on the server first: a grant taken away since refuses it whole. */
export async function runImport(door: DeskDoor, id: string, options: { waitMs?: number; stepMs?: number } = {}): Promise<HrResult<{ status: string; lastError: string | null }>> {
  const hr = hrOf(door);
  const started = await hr.importing.run(id);
  if (!started.ok) return started;
  const until = Date.now() + (options.waitMs ?? 120_000);
  for (;;) {
    const job = await hr.importing.job(started.value.jobId);
    if (!job.ok) return job;
    if (!["queued", "running", "pending", "waiting"].includes(job.value.status) || Date.now() > until) return job;
    await new Promise<void>((done) => setTimeout(done, options.stepMs ?? 700));
  }
}

// ── steps 2 and 3: the opening run (B13) ────────────────────────────────────

export interface OpeningAsk {
  goLive: string;
  /** The files' names, kept on the run's lines so each says where it came from (U3). */
  file: string | null;
  balances: readonly Balance[];
  agreed: readonly Agreed[];
}

export interface OpeningRead {
  runId: string;
  at: string | null;
  lines: OpeningLine[];
  sampleSkipped: number | null;
}

/** What bringing these over would do, per person, as of go-live. Nothing is posted. */
export async function previewOpening(door: DeskDoor, ask: OpeningAsk): Promise<HrResult<OpeningRead>> {
  const hr = hrOf(door);
  // `period_runs.year` is required by the app's table: the go-live day's year (Found 21).
  const out = await hr.runs.preview({ kind: "opening", year: Number(ask.goLive.slice(0, 4)), input: { go_live: ask.goLive, ...(ask.file === null ? {} : { file: ask.file.slice(0, 200) }), balances: ask.balances, agreed: ask.agreed } });
  if (!out.ok) return out;
  const lines = [...out.value.lines];
  let cursor = out.value.nextCursor;
  while (cursor !== null) {
    const page = await hr.runs.read(out.value.run.id, cursor);
    lines.push(...page.lines);
    cursor = page.nextCursor;
  }
  return { ok: true, value: { runId: out.value.run.id, at: out.value.run.at, lines: lines.map(openingLine), sampleSkipped: skippedOf(out.value) } };
}

/** Brought over, a few people at a time: nobody is asked and nothing is sent. */
export async function applyOpening(door: DeskDoor, runId: string, lines: readonly OpeningLine[], onStep: (done: number, of: number) => void = () => {}, size = 5): Promise<HrResult<{ applied: number; failed: { id: string; message: string }[] }>> {
  const failed: { id: string; message: string }[] = [];
  let applied = 0;
  for (const batch of batches(lines, size)) {
    const out = await hrOf(door).runs.apply(runId, batch.map((l) => l.id));
    if (!out.ok) return out;
    applied += out.value.applied.length;
    failed.push(...out.value.failed.map((f) => ({ id: f.id, message: f.message })), ...out.value.changed.map((id) => ({ id, message: "" })));
    onStep(applied + failed.length, lines.length);
  }
  return { ok: true, value: { applied, failed } };
}

/** Brought-over leave taken back: each person back to having nothing kept here. */
export const undoOpening = (door: DeskDoor, runId: string, lines: readonly OpeningLine[]): Promise<HrResult<RunUndone>> => hrOf(door).runs.undo(runId, lines.map((l) => l.id));

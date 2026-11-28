/** Import's reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, ImportPreview, Uploaded } from "../../../hr/door.ts";
import { hrOf } from "../people/reads.ts";
import type { Target } from "./model.ts";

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

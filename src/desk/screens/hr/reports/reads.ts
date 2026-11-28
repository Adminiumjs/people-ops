/** Reports' reads and the accountant's report through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, ReportState } from "../../../hr/door.ts";
import { hrOf } from "../people/reads.ts";
import { teamRows, unreadOf, yearSoFar, type Period, type TeamAbsence, type Unread } from "./model.ts";

export async function readUnread(door: DeskDoor): Promise<Unread[]> {
  const [handbook, versions, receipts] = await Promise.all([door.rows("handbook"), door.rows("handbook_versions"), door.rows("read_receipts")]);
  return unreadOf(handbook, versions, receipts);
}

/**
 * Annual leave taken by team, the engine's own count (S53): `off` while the
 * app's switch is off (the engine refuses `LEAVE_TEAM_REPORT_OFF`), else each
 * team's line. Any other refusal is thrown, so the card says it can't read.
 */
export async function readAbsence(door: DeskDoor, today: string): Promise<{ off: true } | { off: false; rows: TeamAbsence[] }> {
  const { from, to } = yearSoFar(today);
  const out = await hrOf(door).absenceByTeam(from, to);
  if (out.ok) return { off: false, rows: teamRows(out.value) };
  if (out.refusal.code === TEAM_REPORT_OFF) return { off: true };
  throw new Error(out.refusal.message);
}

/** The engine's refusal while the switch is off. */
export const TEAM_REPORT_OFF = "LEAVE_TEAM_REPORT_OFF";

export interface ReportReady {
  id: string;
  state: ReportState;
  url: string;
}

/**
 * Asks for the report and waits for its job, up to `waitMs`: ready, with the
 * file's address; or the state it stopped in. The file opens only to whoever
 * asked, lasts 24 hours, and every download is logged before a byte leaves.
 */
export async function makeReport(door: DeskDoor, period: Period, options: { waitMs?: number; stepMs?: number; sleep?: (ms: number) => Promise<void> } = {}): Promise<HrResult<ReportReady>> {
  const hr = hrOf(door);
  const asked = await hr.report.ask(period.from, period.to);
  if (!asked.ok) return asked;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const until = Date.now() + (options.waitMs ?? 60_000);
  for (;;) {
    const state = await hr.report.state(asked.value.id);
    if (!state.ok) return state;
    if (state.value.status !== "processing") return { ok: true, value: { id: asked.value.id, state: state.value, url: await hr.report.downloadUrl(asked.value.id) } };
    if (Date.now() > until) return { ok: true, value: { id: asked.value.id, state: state.value, url: await hr.report.downloadUrl(asked.value.id) } };
    await sleep(options.stepMs ?? 800);
  }
}

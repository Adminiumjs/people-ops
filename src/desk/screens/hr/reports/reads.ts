/** Reports' reads and the accountant's report through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult, ReportState } from "../../../hr/door.ts";
import { hrOf } from "../people/reads.ts";
import { absenceByTeam, unreadOf, type Period, type TeamAbsence, type Unread } from "./model.ts";

export async function readUnread(door: DeskDoor): Promise<Unread[]> {
  const [handbook, versions, receipts] = await Promise.all([door.rows("handbook"), door.rows("handbook_versions"), door.rows("read_receipts")]);
  return unreadOf(handbook, versions, receipts);
}

export async function readAbsence(door: DeskDoor, year: number, today: string): Promise<TeamAbsence[]> {
  const [people, positions, departments, days, types] = await Promise.all([door.rows("employees"), door.rows("positions"), door.rows("departments"), door.rows("leave_days"), door.rows("leave_types")]);
  const annual = types.find((t) => t["code"] === "annual");
  return absenceByTeam({ people, positions, departments, days, annualTypeId: annual?.id, year, today });
}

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

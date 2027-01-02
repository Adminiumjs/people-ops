/** The built-in types of leave a company is missing, and adding them: one set up before they came with the install has none without the sample. */
import { LEAVE_TYPES, type LeaveType } from "../../../../leave-types.ts";
import type { DeskDoor } from "../../../door.ts";
import type { HrResult } from "../../../hr/door.ts";
import type { Row } from "../../../wire.ts";
import { hrOf } from "../people/reads.ts";

export const missingTypes = (rows: readonly Row[]): LeaveType[] => LEAVE_TYPES.filter((type) => !rows.some((row) => row["code"] === type.code));

/** Adds the ones that are missing, and nothing when all are there. Null, or the first refusal. */
export async function addMissingTypes(door: DeskDoor): Promise<HrResult<Row> | null> {
  // Asked in an order, so the desk reads them now and doesn't answer from what it kept: somebody else may have added them.
  const now = () => door.rows("leave_types", { order: "code" });
  for (const type of missingTypes(await now())) {
    const out = await hrOf(door).create("leave_types", { ...type });
    if (out.ok) continue;
    // Two people can press it at once: what the other one just added is no refusal to show.
    if (!missingTypes(await now()).some((one) => one.code === type.code)) continue;
    return out;
  }
  return null;
}

/** Settings' read and save through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult } from "../../../hr/door.ts";
import type { Row } from "../../../wire.ts";
import { hrOf } from "../people/reads.ts";
import { changesOf, type SettingsForm } from "./model.ts";

/** The one row written at install. Null only on an install that lost it. */
export async function readSettings(door: DeskDoor): Promise<Row | null> {
  return (await door.rows("settings", { limit: 1 }))[0] ?? null;
}

export async function saveSettings(door: DeskDoor, row: Row, before: SettingsForm, after: SettingsForm): Promise<HrResult<Row> | null> {
  const values = changesOf(before, after);
  if (Object.keys(values).length === 0) return null;
  return hrOf(door).save("settings", row.id, values);
}

/** What this app records (A3, D39): the engine's statement, worked out when asked, in HR's language. */
export const readStatement = async (door: DeskDoor, locale: string) => hrOf(door).recordsStatement(locale);

/**
 * WHAT'S SWITCHED ON (S45, P2b-F20). Settings holds five switches; two of them
 * hide a section of the desk while off: Checklists (First weeks) and Company
 * documents (Documents). Turning one off deletes nothing, and the section's
 * address is refused, not emptied.
 *
 * The Confidential area has no section on the desk (its documents are read in
 * the console), and Time in lieu and Absence by team are read by Settings and
 * Reports, so neither changes the desk.
 */
import type { SwitchableView } from "./door.ts";
import type { Row } from "./wire.ts";

/** Each switchable section and the `settings` column that turns it. */
export const SWITCHES: Readonly<Record<SwitchableView, string>> = {
  first: "checklists_on",
  docs: "company_documents_on",
};

const isOff = (value: unknown) => value === false || value === 0 || value === "0" || value === "false";

/** The sections switched off. A switch unread, unset or absent is on: the desk never hides a section on a guess. */
export function switchedOff(settings: Row | null | undefined): SwitchableView[] {
  if (settings === null || settings === undefined) return [];
  return (Object.keys(SWITCHES) as SwitchableView[]).filter((view) => isOff(settings[SWITCHES[view]]));
}

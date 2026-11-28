/**
 * WHAT'S SWITCHED ON (S45, P2b-F20). Settings holds five switches; three of
 * them hide sections of the desk while off, and turning one off deletes
 * nothing: the section's address is refused, not emptied.
 *
 *  - Checklists: the person's First weeks, and HR's Checklists (with the
 *    running lists under it).
 *  - Company documents: the person's Documents, and HR's Company documents.
 *  - Confidential area: HR's and the Confidential role's confidential area,
 *    which has a switch of its own though it sits under Company documents.
 *    The Overview's count and the expiry mail go on (S46): the documents are
 *    still kept and still expire, and both carry only a count and a date.
 *
 * Time in lieu hides its leave type from everything that starts something
 * new, for everyone: the request form offers it to nobody, while requests and
 * balances already held stay, and stay decidable (S47). Absence by team is
 * read by Reports, so neither changes the menu.
 */
import type { SwitchableView } from "./door.ts";
import type { Row } from "./wire.ts";

/** Each switchable section and the `settings` column that turns it. */
export const SWITCHES: Readonly<Record<SwitchableView, string>> = {
  first: "checklists_on",
  docs: "company_documents_on",
  checklists: "checklists_on",
  handbook: "company_documents_on",
  confidential: "confidential_area_on",
};

export const isOff = (value: unknown) => value === false || value === 0 || value === "0" || value === "f" || value === "false";

/** Each leave type a switch can hide, by its code, and the `settings` column that turns it (S47). */
export const TYPE_SWITCHES: Readonly<Record<string, string>> = { toil: "time_in_lieu_on" };

/** The leave types switched off, by code: offered for nothing new. Unread, unset or absent is on, as for a section. */
export function typesSwitchedOff(settings: Row | null | undefined): string[] {
  if (settings === null || settings === undefined) return [];
  return Object.keys(TYPE_SWITCHES).filter((code) => isOff(settings[TYPE_SWITCHES[code]!]));
}

/** The sections switched off. A switch unread, unset or absent is on: the desk never hides a section on a guess. */
export function switchedOff(settings: Row | null | undefined): SwitchableView[] {
  if (settings === null || settings === undefined) return [];
  return (Object.keys(SWITCHES) as SwitchableView[]).filter((view) => isOff(settings[SWITCHES[view]]));
}

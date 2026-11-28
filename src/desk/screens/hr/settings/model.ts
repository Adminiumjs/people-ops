/** Settings (comp D53) as pure answers: the one settings row, and what a save sends. */
import { isOff } from "../../../switches.ts";
import type { DeskKey } from "../../../i18n/index.ts";
import { text, type Row } from "../../../wire.ts";

export type AwayScope = "team" | "everyone";

/**
 * What's switched on (S45, comp 1620): five `settings` columns, in the comp's
 * order. Only Absence by team starts off. One Absence switch, shared with
 * Reports (D35). The confidential area's is the Confidential role's and the
 * owner's alone (a column grant): HR sees it, and the server refuses HR's turn.
 */
export const SWITCH_COLUMNS = ["time_in_lieu_on", "checklists_on", "company_documents_on", "confidential_area_on", "absence_by_team_on"] as const;
export type SwitchColumn = (typeof SWITCH_COLUMNS)[number];
export const CONFIDENTIAL_SWITCH: SwitchColumn = "confidential_area_on";
export const ABSENCE_SWITCH: SwitchColumn = "absence_by_team_on";
const STARTS_ON: Readonly<Record<SwitchColumn, boolean>> = { time_in_lieu_on: true, checklists_on: true, company_documents_on: true, confidential_area_on: true, absence_by_team_on: false };

/** A switch as stored (a boolean, or SQLite's and MySQL's 1/0); unset reads as the column's default. */
export const switchOn = (row: Row | null | undefined, column: SwitchColumn): boolean => {
  const value = row?.[column];
  return value === null || value === undefined ? STARTS_ON[column] : !isOff(value);
};

export interface SettingsForm {
  company: string;
  replyTo: string;
  help: string;
  language: string;
  away: AwayScope;
  on: Record<SwitchColumn, boolean>;
}

export const formOf = (row: Row | null): SettingsForm => ({
  company: text(row?.["company_name"]) ?? "",
  replyTo: text(row?.["reply_to"]) ?? "",
  help: text(row?.["help_line"]) ?? "",
  language: text(row?.["default_language"]) ?? "",
  away: row?.["away_scope"] === "everyone" ? "everyone" : "team",
  on: Object.fromEntries(SWITCH_COLUMNS.map((column) => [column, switchOn(row, column)])) as Record<SwitchColumn, boolean>,
});

/** Only what changed is sent, each empty text as no value: the server judges the rest (an address, a language). */
export function changesOf(before: SettingsForm, after: SettingsForm): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const put = (column: string, a: string, b: string) => {
    if (a.trim() !== b.trim()) out[column] = b.trim() === "" ? null : b.trim();
  };
  put("company_name", before.company, after.company);
  put("reply_to", before.replyTo, after.replyTo);
  put("help_line", before.help, after.help);
  put("default_language", before.language, after.language);
  if (before.away !== after.away) out["away_scope"] = after.away;
  for (const column of SWITCH_COLUMNS) if (before.on[column] !== after.on[column]) out[column] = after.on[column];
  return out;
}

/** What each switch hides while off (S47), then what the comp and S46 say of it. */
const SWITCH_HIDES: Record<SwitchColumn, DeskKey> = { time_in_lieu_on: "settings.on.toilHides", checklists_on: "settings.on.checklistsHides", company_documents_on: "settings.on.docsHides", confidential_area_on: "settings.on.confHides", absence_by_team_on: "settings.on.absenceHides" };

export function switchLine(t: (key: DeskKey) => string, column: SwitchColumn, mayHide: boolean): string {
  const more: DeskKey[] = column === CONFIDENTIAL_SWITCH ? ["settings.on.confHelp", ...(mayHide ? [] : (["settings.on.confOnly"] as const))] : column === ABSENCE_SWITCH ? ["settings.on.absenceSub"] : [];
  return [SWITCH_HIDES[column], ...more].map((key) => t(key)).join(" ");
}

/** Settings (comp D53) as pure answers: the one settings row, and what a save sends. */
import { text, type Row } from "../../../wire.ts";

export type AwayScope = "team" | "everyone";

export interface SettingsForm {
  company: string;
  replyTo: string;
  help: string;
  language: string;
  away: AwayScope;
}

export const formOf = (row: Row | null): SettingsForm => ({
  company: text(row?.["company_name"]) ?? "",
  replyTo: text(row?.["reply_to"]) ?? "",
  help: text(row?.["help_line"]) ?? "",
  language: text(row?.["default_language"]) ?? "",
  away: row?.["away_scope"] === "everyone" ? "everyone" : "team",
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
  return out;
}

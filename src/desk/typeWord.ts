/**
 * A leave type's name as the reader sees it (T09). A type is a row HR may rename; the engine's presets
 * name the built-in ones in English. While a built-in type still has that English name, the desk says it
 * in the reader's language, as the request form does; a name HR gave it is shown as written.
 */
import type { DeskKey, DeskT } from "./i18n/index.ts";

/** The English the presets (and the sample) give each built-in type. */
const PRESET_NAMES: Readonly<Record<string, readonly string[]>> = {
  annual: ["Annual leave"],
  sick: ["Sick leave", "Sickness"],
  parental: ["Parental leave"],
  unpaid: ["Unpaid leave"],
  toil: ["Time in lieu"],
};

const WORD: Readonly<Record<string, DeskKey>> = {
  annual: "request.type.annual",
  sick: "request.type.sick",
  parental: "request.type.parental",
  unpaid: "request.type.unpaid",
  toil: "request.type.toil",
};

export function typeWord(t: DeskT, code: unknown, name: unknown): string | null {
  const known = typeof code === "string" ? code : null;
  const named = typeof name === "string" && name.trim() !== "" ? name : null;
  const word = known === null ? undefined : WORD[known];
  if (word !== undefined && (named === null || PRESET_NAMES[known!]!.includes(named))) return t(word);
  return named ?? known;
}

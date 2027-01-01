/**
 * POINTS TO CHECK: what this app decided for every company that runs it, where the law or the tax office may ask
 * something else of one of them. Adminium lists them for the owner in its Admin, each until
 * somebody marks it as checked. Nothing is blocked while one is open.
 *
 * The words are in `points-to-check.json`, in the eight languages. They are product research, not legal advice.
 * When a text here changes, raise its point's `rev`: a mark is for the words somebody read. A key is never used again
 * for another matter.
 */
import type { LocaleTag } from "../i18n/locales.ts";

import FILE from "./points-to-check.json" with { type: "json" };

export type InEveryLanguage = Record<LocaleTag, string>;

export interface PointToCheck {
  key: string;
  rev: number;
  ask: "lawyer" | "tax";
  /** ISO codes, or "EU"; none: everywhere. */
  countries?: string[];
  /** What it is about, for the links beside it: an e-mail or a setting. */
  where?: string[];
  title: InEveryLanguage;
  does: InEveryLanguage;
  why: InEveryLanguage;
  choice: InEveryLanguage;
}

/** The manifest's `points` block: where a better wording is suggested, and the list. A company may have places in several countries, so each point names the countries it is for and Adminium shows them all. */
export const POINTS_TO_CHECK = FILE as { repository: string; list: PointToCheck[] };

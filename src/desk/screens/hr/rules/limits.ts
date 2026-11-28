/**
 * What a country's starting rules do not model (S50 b, D19), where HR picks a
 * country: Leave rules (each group, and a new one), the small-team setup and
 * Get started's rules step.
 *
 * A group that exists is answered by the setup read (`policyGroups[].limits`),
 * in the reader's language, as the engine states them. A country picked before
 * any group of it exists, a read from an engine before S50 b, and the demo
 * (no engine) take the engine's same sentences from the vendored catalogue
 * (`limit-words.ts`, `scripts/sync-limit-words.mjs`), in the desk's language.
 */
import type { LocaleTag } from "../../../../i18n/locales.ts";
import { LIMIT_WORDS, type LimitPreset } from "../../../hr/limit-words.ts";

const isLimitPreset = (value: unknown): value is LimitPreset => typeof value === "string" && value in LIMIT_WORDS;

/** A country's limits before any group of it exists. A preset with none stated (or no preset) has none. */
export function presetLimits(preset: string | null | undefined, locale: LocaleTag): readonly string[] {
  return isLimitPreset(preset) ? LIMIT_WORDS[preset][locale] : [];
}

/** A group's limits: the setup read's own words when it sent them, else the catalogue's for its preset. */
export function groupLimits(group: { preset: string | null; limits?: readonly string[] | undefined } | undefined, locale: LocaleTag): readonly string[] {
  if (group === undefined) return [];
  return group.limits ?? presetLimits(group.preset, locale);
}

/**
 * Leave rules, as HR reads them (comp D40-D42): the types, and each rule group
 * with its country's rules, its current policy and the places that use it.
 *
 * The allowance lines come from the leave core this app vendors, the same code
 * the engine counts with (D26's drift gate holds the two together). They
 * explain a group's rules to HR; no person's balance is worked out here.
 * S15g, S44: a group with no `days_per_year` runs on its country's default,
 * which HR has not confirmed, and the core marks `{ isDefault: true,
 * confirmBy: 'hr' }`. A figure below the law's least is refused by the engine
 * (`floors.ts`); the screen holds it to the same floor before it asks.
 */
import { englandWalesWith, ENGLAND_WALES_DEFAULT_DAYS, GERMANY_DEFAULT_DAYS, germanyWith, statutoryFloorOf, unitedStates, US_DEFAULT_DAYS, type LeavePreset, type PresetDefault } from "../../../../leave-core/index.ts";
import type { DeskKey } from "../../../i18n/index.ts";
import { num, same, text, type Row } from "../../../wire.ts";

export type PresetKey = "england-wales" | "germany" | "us";
export const PRESETS: readonly PresetKey[] = ["england-wales", "germany", "us"];
export const PRESET_KEY: Record<PresetKey, DeskKey> = { "england-wales": "rules.preset.englandWales", germany: "rules.preset.germany", us: "rules.preset.us" };

const isPreset = (value: unknown): value is PresetKey => typeof value === "string" && (PRESETS as readonly string[]).includes(value);

/** The core's preset for a group, with the group's own days a year once HR set them (S44: every country). */
export function presetOf(key: PresetKey, daysPerYear: number | null): LeavePreset {
  if (key === "germany") return germanyWith(daysPerYear);
  if (key === "us") return unitedStates(daysPerYear);
  return englandWalesWith(daysPerYear);
}

/** The days a year a group counts while it names none (England and Wales: bank holidays included). */
export const DEFAULT_DAYS: Record<PresetKey, number> = { "england-wales": ENGLAND_WALES_DEFAULT_DAYS, germany: GERMANY_DEFAULT_DAYS, us: US_DEFAULT_DAYS };

/** The law's least a year on five days a week: 28 in England and Wales, 20 in Germany; the US sets none, so 1. */
export const floorDays = (key: PresetKey): number => statutoryFloorOf(key)?.days ?? 1;

/** A group's days a year as typed: a whole number, at least the law's least; null otherwise. */
export function daysFigure(key: PresetKey, value: string): number | null {
  const n = /^\d{1,3}$/.test(value.trim()) ? Number(value.trim()) : null;
  return n !== null && n >= floorDays(key) && n <= 366 ? n : null;
}

/** A full leave year at a share of full time, as the core grants it: each tier's days, in thousandths. */
export function yearLots(preset: LeavePreset, year: number, share: number): { tier: "statutory" | "extra" | null; amount: number }[] {
  const from = `${String(year)}-01-01`;
  const lots = preset.lotsFor({ started: from, terms: [{ from, to: null, share }] }, year);
  const byTier = new Map<"statutory" | "extra" | null, number>();
  for (const lot of lots) byTier.set(lot.tier, (byTier.get(lot.tier) ?? 0) + lot.amount);
  return [...byTier].map(([tier, amount]) => ({ tier, amount }));
}

export interface RuleGroup {
  id: string;
  name: string;
  preset: PresetKey | null;
  /** The days a year HR confirmed; null while the country's default stands. */
  daysPerYear: number | null;
  /** What the core says is still at its default: a group with no figure, whose default days HR has to confirm. */
  defaults: readonly PresetDefault[];
  carryRule: string | null;
  partTimeRule: string | null;
  holidayRule: string | null;
  /** The newest version of its policy; null when it has none. */
  policy: Row | null;
  versions: number;
  places: string[];
  /** Full time, a whole year: the allowance and its tiers, in thousandths. */
  fullTime: { total: number; tiers: { tier: "statutory" | "extra" | null; amount: number }[] } | null;
  /** Each part-time pattern's whole year, in thousandths. */
  partTime: { pattern: string; share: number; total: number }[];
  holidaysWithinPartTime: boolean;
  carry: { units: number | null; until: string } | null;
}

export function groupsFrom(groups: readonly Row[], policies: readonly Row[], locations: readonly Row[], patterns: readonly Row[], year: number): RuleGroup[] {
  return groups
    .map((g) => {
      const preset = isPreset(g["preset"]) ? g["preset"] : null;
      const daysPerYear = num(g["days_per_year"]);
      const core = preset === null ? null : presetOf(preset, daysPerYear);
      const mine = policies.filter((p) => same(p["policy_group_id"], g.id)).sort((a, b) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0));
      const tiers = core === null ? null : yearLots(core, year, 1000);
      return {
        id: String(g.id),
        name: text(g["name"]) ?? "",
        preset,
        daysPerYear,
        defaults: core?.defaults ?? [],
        carryRule: text(g["carry_rule"]),
        partTimeRule: text(g["part_time_rule"]),
        holidayRule: text(g["holiday_rule"]),
        policy: mine[0] ?? null,
        versions: mine.length,
        places: locations.filter((l) => same(l["policy_group_id"], g.id)).map((l) => text(l["name"]) ?? ""),
        fullTime: tiers === null ? null : { total: tiers.reduce((sum, t) => sum + t.amount, 0), tiers },
        partTime:
          core === null
            ? []
            : patterns
                .map((p) => ({ pattern: text(p["name"]) ?? "", share: num(p["share"]) ?? 1000 }))
                .filter((p) => p.share < 1000)
                .map((p) => ({ ...p, total: yearLots(core, year, p.share).reduce((sum, t) => sum + t.amount, 0) })),
        holidaysWithinPartTime: core?.holidaysWithin(600) ?? false,
        carry: core?.carry ?? null,
      } satisfies RuleGroup;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Whether a group still runs on a figure HR hasn't confirmed (S15g). */
export const unconfirmed = (g: RuleGroup): boolean => g.defaults.some((d) => d.isDefault && d.confirmBy === "hr");


/** A policy's next version: HR's change is a new dated row, never an edit of one in use (§6, P2b-F11). */
export interface PolicyChange {
  validFrom: string;
  thresholdDays: string;
  minNoticeDays: string;
  graceDays: string;
  waitDays: string;
}

export type PolicyField = keyof PolicyChange;

export const changeFrom = (policy: Row | null, today: string): PolicyChange => ({
  validFrom: today,
  thresholdDays: text(policy?.["threshold_days"]) ?? "",
  minNoticeDays: text(policy?.["min_notice_days"]) ?? "",
  graceDays: text(policy?.["grace_days"]) ?? "",
  waitDays: text(policy?.["wait_days"]) ?? "",
});

const whole = (value: string): number | null => (/^\d{1,4}$/.test(value.trim()) ? Number(value.trim()) : null);

/** What the form still needs. "Second approval over" may be left empty: then nobody's request needs a second step. */
export function changeMissing(c: PolicyChange): PolicyField[] {
  const out: PolicyField[] = [];
  if (c.validFrom === "") out.push("validFrom");
  if (c.thresholdDays.trim() !== "" && whole(c.thresholdDays) === null) out.push("thresholdDays");
  for (const field of ["minNoticeDays", "graceDays", "waitDays"] as const) if (whole(c[field]) === null) out.push(field);
  return out;
}

export function policyRow(group: RuleGroup, c: PolicyChange): Record<string, unknown> {
  const version = (num(group.policy?.["version"]) ?? 0) + 1;
  return {
    policy_group_id: group.id,
    version,
    valid_from: c.validFrom,
    threshold_days: whole(c.thresholdDays),
    min_notice_days: whole(c.minNoticeDays),
    grace_days: whole(c.graceDays),
    wait_days: whole(c.waitDays),
  };
}

/** A new group's first policy, made under it: the core's own notice and grace for its country, and no second step. */
export function firstPolicy(preset: PresetKey, today: string): Record<string, unknown> {
  const core = presetOf(preset, null);
  return { version: 1, valid_from: today, threshold_days: null, min_notice_days: core.minNoticeDays, grace_days: core.graceDays, wait_days: 2 };
}

export const TYPE_KIND_KEY: Record<string, DeskKey> = { balance: "rules.kind.balance", tracked: "rules.kind.tracked" };
export const VISIBILITY_KEY: Record<string, DeskKey> = { "as booked": "rules.visibility.asBooked", discreet: "rules.visibility.discreet" };

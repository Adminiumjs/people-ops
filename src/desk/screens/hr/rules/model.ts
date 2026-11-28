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
import {
  CZECHIA_DEFAULT_DAYS,
  czechiaWith,
  DENMARK_DEFAULT_DAYS,
  denmarkWith,
  englandWalesWith,
  ENGLAND_WALES_DEFAULT_DAYS,
  FRANCE_DEFAULT_DAYS,
  franceWith,
  GERMANY_DEFAULT_DAYS,
  germanyWith,
  statutoryFloorOf,
  unitedStates,
  US_DEFAULT_DAYS,
  type LeavePreset,
  type PresetDefault,
} from "../../../../leave-core/index.ts";
import type { DeskKey, DeskT } from "../../../i18n/index.ts";
import { num, same, text, type Row } from "../../../wire.ts";

export type PresetKey = "england-wales" | "germany" | "us" | "france" | "denmark" | "czechia";
/** Q11's three, then release 2's three (T12). */
export const PRESETS: readonly PresetKey[] = ["england-wales", "germany", "us", "france", "denmark", "czechia"];
export const PRESET_KEY: Record<PresetKey, DeskKey> = {
  "england-wales": "rules.preset.englandWales",
  germany: "rules.preset.germany",
  us: "rules.preset.us",
  france: "rules.preset.france",
  denmark: "rules.preset.denmark",
  czechia: "rules.preset.czechia",
};

const isPreset = (value: unknown): value is PresetKey => typeof value === "string" && (PRESETS as readonly string[]).includes(value);

/** The core's preset for a group, with the group's own days a year once HR set them (S44: every country). */
export function presetOf(key: PresetKey, daysPerYear: number | null): LeavePreset {
  if (key === "germany") return germanyWith(daysPerYear);
  if (key === "us") return unitedStates(daysPerYear);
  if (key === "france") return franceWith(daysPerYear);
  if (key === "denmark") return denmarkWith(daysPerYear);
  if (key === "czechia") return czechiaWith(daysPerYear);
  return englandWalesWith(daysPerYear);
}

/**
 * The month a group's leave year starts in: France earns over 1 June to 31 May,
 * Denmark over 1 September to 31 August (S49); every other country over the
 * calendar year. The core posts both by calendar year, in two lots.
 */
export const YEAR_START: Record<PresetKey, 1 | 6 | 9> = { "england-wales": 1, germany: 1, us: 1, france: 6, denmark: 9, czechia: 1 };

/** The days a year a group counts while it names none (England and Wales: bank holidays included). */
export const DEFAULT_DAYS: Record<PresetKey, number> = {
  "england-wales": ENGLAND_WALES_DEFAULT_DAYS,
  germany: GERMANY_DEFAULT_DAYS,
  us: US_DEFAULT_DAYS,
  france: FRANCE_DEFAULT_DAYS,
  denmark: DENMARK_DEFAULT_DAYS,
  czechia: CZECHIA_DEFAULT_DAYS,
};

/** The law's least a year on five days a week: 28 in England and Wales, 25 in France and Denmark, 20 in Germany and Czechia; the US sets none, so 1. */
export const floorDays = (key: PresetKey): number => statutoryFloorOf(key)?.days ?? 1;

/** A group's days a year as typed: a whole number, at least the law's least; null otherwise. */
export function daysFigure(key: PresetKey, value: string): number | null {
  const n = /^\d{1,3}$/.test(value.trim()) ? Number(value.trim()) : null;
  return n !== null && n >= floorDays(key) && n <= 366 ? n : null;
}

/**
 * A full leave year at a share of full time, as the core grants it: each tier's days, in thousandths.
 * The person started the year before, so a leave year begun last June or September (France,
 * Denmark) is whole in this calendar year's two lots, and a waiting time is over.
 */
export function yearLots(preset: LeavePreset, year: number, share: number): { tier: "statutory" | "extra" | null; amount: number }[] {
  const from = `${String(year - 1)}-01-01`;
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
  /** The month the leave year starts in (1: the calendar year). */
  yearStart: 1 | 6 | 9;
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
        yearStart: preset === null ? 1 : YEAR_START[preset],
      } satisfies RuleGroup;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}


/**
 * The carry-over line. Everything carried to 31 December is carried again at
 * the next close, so it never lapses (the US, Czechia); everything carried to
 * another day lapses then (France: 31 May).
 */
export function carryWords(carry: RuleGroup["carry"], t: DeskT, units: (n: number) => string, day: (md: string) => string): string | null {
  if (carry === null) return null;
  if (carry.units !== null) return t("rules.carry.upTo", { days: units(carry.units), until: day(carry.until) });
  return carry.until === "12-31" ? t("rules.carry.all") : t("rules.carry.allUntil", { until: day(carry.until) });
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

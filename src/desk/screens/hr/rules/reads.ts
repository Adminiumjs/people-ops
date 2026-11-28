/** Leave rules' reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrDoor, HrResult } from "../../../hr/door.ts";
import type { Row } from "../../../wire.ts";
import { hrOf } from "../people/reads.ts";
import { firstPolicy, groupsFrom, policyRow, type PolicyChange, type PresetKey, type RuleGroup } from "./model.ts";

export interface RulesRead {
  types: Row[];
  groups: RuleGroup[];
  /** S50 b: each group's limits by its id, from the setup read; empty when it could not be read (the cards then take the catalogue's). */
  limits: Record<string, string[]>;
}

/** The setup read's limits per group. A refused or failed read adds none: the rules are still shown. */
async function limitsOf(door: DeskDoor): Promise<Record<string, string[]>> {
  let out: Awaited<ReturnType<HrDoor["setup"]>> | null;
  try {
    out = await hrOf(door).setup();
  } catch {
    out = null;
  }
  if (out === null || !out.ok) return {};
  return Object.fromEntries(out.value.policyGroups.flatMap((g) => (g.limits === undefined ? [] : [[g.id, g.limits]])));
}

export async function readRules(door: DeskDoor, year: number): Promise<RulesRead> {
  const [types, groups, policies, locations, patterns, limits] = await Promise.all([door.rows("leave_types"), door.rows("policy_groups"), door.rows("leave_policies"), door.rows("locations"), door.rows("work_patterns"), limitsOf(door)]);
  return { types: [...types].sort((a, b) => String(a["name"] ?? "").localeCompare(String(b["name"] ?? ""))), groups: groupsFrom(groups, policies, locations, patterns, year), limits };
}

/** S15g: HR confirms the US figure, or sets their own. Until then the group says it runs on a default. */
export const confirmDays = (door: DeskDoor, group: RuleGroup, days: number): Promise<HrResult<Row>> => hrOf(door).save("policy_groups", group.id, { days_per_year: days });

/** A change to a group's rules: its policy's next version, from the day it applies. */
export const changePolicy = (door: DeskDoor, group: RuleGroup, change: PolicyChange): Promise<HrResult<Row>> => hrOf(door).create("leave_policies", policyRow(group, change));

/** A new rule group for a country, with its first policy, in one write. */
export const addGroup = (door: DeskDoor, name: string, preset: PresetKey, today: string): Promise<HrResult<Row>> =>
  hrOf(door).create("policy_groups", { name: name.trim(), preset }, { leave_policies: [firstPolicy(preset, today)] });

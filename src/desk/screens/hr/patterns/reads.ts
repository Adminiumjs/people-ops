/** Work patterns' reads and writes through the door, as HR makes them. The contract runs these same functions. */
import type { DeskDoor } from "../../../door.ts";
import type { HrResult } from "../../../hr/door.ts";
import type { Row } from "../../../wire.ts";
import { hrOf } from "../people/reads.ts";
import { patternsFrom, planIsEmpty, planSave, type Pattern, type PatternForm, type PatternPlan } from "./model.ts";

export async function readPatterns(door: DeskDoor, today: string): Promise<Pattern[]> {
  const [patterns, days, terms] = await Promise.all([door.rows("work_patterns"), door.rows("pattern_days"), door.rows("employment_terms")]);
  return patternsFrom(patterns, days, terms, today);
}

/**
 * A new pattern is one tree create with its days. A change saves the pattern
 * row, then each day: added, taken away, or its hours changed. A refusal stops
 * there and says so; null when nothing changed.
 */
export async function savePattern(door: DeskDoor, before: Pattern | null, form: PatternForm): Promise<{ plan: PatternPlan; out: HrResult<Row | null> } | null> {
  const plan = planSave(before, form);
  const hr = hrOf(door);
  if (before === null) return { plan, out: await hr.create("work_patterns", plan.values, { pattern_days: plan.add }) };
  if (planIsEmpty(plan)) return null;
  if (Object.keys(plan.values).length > 0) {
    const out = await hr.save("work_patterns", before.id, plan.values);
    if (!out.ok) return { plan, out };
  }
  for (const id of plan.remove) {
    const out = await hr.remove("pattern_days", id);
    if (!out.ok) return { plan, out };
  }
  for (const day of plan.add) {
    const out = await hr.create("pattern_days", { pattern_id: before.id, ...day });
    if (!out.ok) return { plan, out };
  }
  for (const day of plan.hours) {
    const out = await hr.save("pattern_days", day.id, { hours: day.hours });
    if (!out.ok) return { plan, out };
  }
  return { plan, out: { ok: true, value: null } };
}

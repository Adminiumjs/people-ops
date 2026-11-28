/**
 * The dry-run over Foundry's sample, for the preview and tests: the same order of
 * judging as the engine's `judgeRequest` (calendar, nothing to book, overlap,
 * blocked, short, then who decides), and the same reply shape, one year's
 * balance included. Shipped code never imports anything under `testing/`.
 */
import { countDays, type CountFacts } from "../leave-core/count.ts";
import { yearOf } from "../leave-core/civil.ts";
import type { LeaveAsk, LeaveDecider, LeaveQuote } from "../desk/leave.ts";
import type { FakeWorld } from "./sampleDoor.ts";

const LIMITED = new Set(["annual", "toil", "unpaid"]);
const NO_DECISION = new Set(["parental", "sick"]);
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const inDays = (units: number): string => String(units / 1000);

export function fakeQuote(world: FakeWorld, viewer: string): (ask: LeaveAsk) => LeaveQuote {
  const person = world.people.find((p) => p.id === viewer)!;
  const location = world.locations.find((l) => l.id === person.loc)!;
  const patterns: CountFacts["patterns"] = Object.fromEntries(world.patterns.map((p) => [p.id, { weeks: [Object.fromEntries(WEEKDAYS.filter((d) => p.days.includes(d)).map((d) => [d, 480]))] }]));
  const holidays = Object.fromEntries((world.days[person.loc] ?? []).map((d) => [d.day, { kind: d.kind as "holiday" | "company", name: d.name }]));
  const facts: CountFacts = { terms: person.terms.map((term) => ({ from: term.from, to: term.to, pattern: term.pattern })), patterns, holidays, confirmedYears: new Set(location.confirmed as number[]) };
  const leftOf = (type: string, year: number): number | null => {
    const held = world.balances.find((b) => b.person === viewer && b.type === type && b.year === year);
    if (held !== undefined) return held.left;
    // A year nobody has opened answers what it would open with (P1a-F7).
    const before = world.balances.filter((b) => b.person === viewer && b.type === type).at(-1);
    return before === undefined ? null : before.granted;
  };

  return (ask) => {
    const type = String(ask.leave_type_id);
    const year = yearOf(ask.first_day);
    const blank: LeaveQuote = { days: "0", skipped: [], balanceBefore: null, balanceAfter: null, shortBy: null, year, deciders: [], refusal: null };
    const count = countDays(facts, ask.first_day, ask.last_day, ask.first_part, ask.last_part);
    if (count.unconfirmed !== undefined) return { ...blank, refusal: { code: "LEAVE_CALENDAR_UNCONFIRMED", message: "Not confirmed.", details: { year: count.unconfirmed } } };
    const shown = { days: inDays(count.units), skipped: count.skipped.map((one) => ({ day: one.day, why: one.why, ...(one.name === undefined ? {} : { name: one.name }) })) };
    if (count.days.length === 0) return { ...blank, ...shown, refusal: { code: "LEAVE_NOTHING_TO_BOOK", message: "Nothing to book.", details: { skipped: count.skipped } } };

    const asked = count.days.flatMap((one) => one.parts.map((part) => ({ day: one.day, part: part.part })));
    const clash = asked.find((one) => world.leaveDays.some((row) => row.person === viewer && row.live && row.day === one.day && row.part === one.part));
    if (clash !== undefined) return { ...blank, ...shown, refusal: { code: "LEAVE_OVERLAP", message: "Overlap.", details: { day: clash.day, part: clash.part } } };

    // Blocked days never apply to parental leave or sickness (R2).
    if (LIMITED.has(type)) {
      const hit = world.blocked.find((b) => b.team === person.dept && count.days.some((one) => b.from <= one.day && one.day <= b.to));
      if (hit !== undefined) return { ...blank, ...shown, refusal: { code: "LEAVE_BLOCKED", message: hit.why, details: { first: hit.from, last: hit.to, reason: hit.why } } };
    }

    // Who would decide is worked out before the balance: a short request still says who would have (as the engine does).
    const deciders: LeaveDecider[] = [];
    if (!NO_DECISION.has(type) && person.mgr !== null) {
      const today = world.now.iso;
      const cover = world.covers.find((c) => c.for === person.mgr && c.from <= today && today <= c.to);
      const first = cover?.by ?? person.mgr;
      deciders.push({ step: 1, userId: `user-${first}` });
      const threshold = (world.policies.find((p) => p.group === person["group"])?.thresholdDays ?? 5) * 1000;
      const firstIsHr = world.people.find((p) => p.id === first)?.roles.includes("hr") === true;
      if (count.units > threshold && !firstIsHr) deciders.push({ step: 2, role: "hr" });
    }
    const isBalance = world.types.find((t) => t.id === type)?.["kind"] === "balance";
    const before = isBalance ? leftOf(type, year) : null;
    let after: number | null = null;
    if (isBalance) {
      const byYear = new Map<number, number>();
      for (const one of count.days) byYear.set(yearOf(one.day), (byYear.get(yearOf(one.day)) ?? 0) + one.units);
      let short = 0;
      for (const [y, units] of byYear) short += Math.max(0, units - (leftOf(type, y) ?? 0));
      if (short > 0) return { ...blank, ...shown, balanceBefore: before === null ? null : inDays(before), shortBy: inDays(short), deciders, refusal: { code: "LEAVE_SHORT", message: "Short.", details: { shortBy: short } } };
      after = before === null ? null : before - (byYear.get(year) ?? 0);
    }

    return { ...blank, ...shown, balanceBefore: before === null ? null : inDays(before), balanceAfter: after === null ? null : inDays(after), deciders };
  };
}

/** Work patterns (D43) and recount (D52), as pure answers. */
import { describe, expect, it } from "vitest";

import type { RunLine } from "../../hr/door.ts";
import type { Row } from "../../wire.ts";
import { changesDays, formOf, formProblems, newForm, patternsFrom, planIsEmpty, planSave, setWeeks, shareOf, toggleDay } from "./patterns/model.ts";
import { latestOf, moving, reasonProblem, toApply, toUndo, unbookedOf, viewOf } from "./recount/model.ts";

const row = (id: number, more: Record<string, unknown>): Row => ({ id, ...more });
const day = (id: number, pattern: number, weekday: string, week = 1, hours = 8) => row(id, { pattern_id: pattern, weekday, week, hours });

describe("work patterns (D43)", () => {
  const patterns = [row(1, { name: "Full time", weeks: 1, share: 1000 }), row(2, { name: "Alternating", weeks: 2, share: 800 }), row(3, { name: "Draft", weeks: 1, share: 600 })];
  const days = [...["mon", "tue", "wed", "thu", "fri"].map((d, i) => day(10 + i, 1, d)), ...["mon", "tue", "wed", "thu", "fri"].map((d, i) => day(20 + i, 2, d, 1, 7.5)), ...["fri", "mon", "wed"].map((d, i) => day(30 + i, 2, d, 2, 7.5)), day(40, 3, "tue", 1, 6)];
  const terms = [row(1, { employee_id: 5, pattern_id: 1, valid_from: "2024-01-08", valid_to: null }), row(2, { employee_id: 6, pattern_id: 1, valid_from: "2024-01-08", valid_to: "2026-06-30" }), row(3, { employee_id: 6, pattern_id: 2, valid_from: "2026-07-01", valid_to: null }), row(4, { employee_id: 7, pattern_id: 1, valid_from: "2027-01-01", valid_to: null })];
  const read = patternsFrom(patterns, days, terms, "2026-11-17");

  it("reads each week's days in order, the hours, and who works it today", () => {
    expect(read.map((p) => [p.name, p.used])).toEqual([["Alternating", 1], ["Full time", 1], ["Draft", 0]]);
    expect(read[0]!.weeks).toEqual([["mon", "tue", "wed", "thu", "fri"], ["mon", "wed", "fri"]]);
    expect(read[0]!.hours).toBe(7.5);
  });

  it("refuses a pattern with no name or a week with no days", () => {
    expect(formProblems({ ...newForm(), name: " " })).toEqual(["name"]);
    expect(formProblems({ ...newForm(), name: "X", weeks: [["mon"], []] })).toEqual(["days"]);
  });

  it("works out its share of a five-day week, capped at a full one", () => {
    expect(shareOf([["mon", "tue", "wed"]])).toBe(600);
    expect(shareOf([["mon", "tue", "wed", "thu", "fri"], ["mon", "wed", "fri"]])).toBe(800);
    expect(shareOf([["mon", "tue", "wed", "thu", "fri", "sat"]])).toBe(1000);
  });

  it("makes a new pattern with all its days, and changes an old one by only what moved", () => {
    const fresh = planSave(null, { ...newForm(), name: " Four days ", weeks: [["mon", "tue", "wed", "thu"]], hours: 9 });
    expect(fresh.values).toEqual({ name: "Four days", weeks: 1, share: 800 });
    expect(fresh.add).toHaveLength(4);
    const full = read.find((p) => p.name === "Full time")!;
    expect(planIsEmpty(planSave(full, formOf(full)))).toBe(true);
    const noWed = planSave(full, toggleDay(formOf(full), 0, "wed"));
    expect(noWed).toMatchObject({ values: { share: 800 }, add: [], remove: [12], hours: [] });
    expect(changesDays(noWed)).toBe(true);
    const longer = planSave(full, { ...formOf(full), hours: 9 });
    expect(longer.hours).toHaveLength(5);
    expect(changesDays(longer)).toBe(false);
    const two = planSave(full, setWeeks(formOf(full), 2));
    expect(two.values).toEqual({ weeks: 2 });
    expect(two.add.map((d) => d.week)).toEqual([2, 2, 2, 2, 2]);
  });
});

describe("recount and change of terms (D52, B9, B10)", () => {
  const line = (id: string, figures: Record<string, unknown>, outcome = "previewed"): RunLine => ({ id, employee_id: id, name: `P${id}`, leave_type_id: "1", outcome, figures, applied_at: null, undone_at: null, error: null });

  it("reads a recount's days before and after, and lists days newly worked for HR only", () => {
    const lines = [
      line("1", { before: 2000, after: 1000, changes: [{ dayId: "9", day: "2026-12-02", part: "am", from: 500, to: 0 }, { dayId: "9", day: "2026-12-02", part: "pm", from: 500, to: 0 }], unbooked: [], holidays: { add: [], remove: [], units: [] } }),
      line("2", { before: 3000, after: 3000, changes: [], unbooked: ["2026-12-09"], holidays: { add: [], remove: [], units: [] } }, "nothing"),
      line("3", { before: 1000, after: 1000, changes: [], unbooked: [], holidays: { add: [], remove: [], units: [] } }, "nothing"),
    ].map((l) => viewOf("recount", l));
    expect(moving(lines).map((l) => l.id)).toEqual(["1"]);
    expect(lines[0]!.changes.map((c) => [c.day, c.part, c.to])).toEqual([["2026-12-02", "am", 0], ["2026-12-02", "pm", 0]]);
    expect(unbookedOf(lines)).toEqual([{ name: "P2", days: ["2026-12-09"] }]);
    expect(toApply(lines).map((l) => l.id)).toEqual(["1"]);
  });

  it("adds up a change of terms by tier, and says where a closed year's difference lands", () => {
    const v = viewOf("terms", line("4", { year: 2025, closed: true, into: 2026, tiers: [{ tier: "statutory", was: 20000, now: 16000, delta: -4000 }, { tier: "extra", was: 8000, now: 6400, delta: -1600 }], shortBy: 500 }, "done"));
    expect(v).toMatchObject({ before: 28000, after: 22400, closed: true, into: 2026, shortBy: 500 });
    expect(moving([v])).toHaveLength(1);
    expect(toUndo([v])).toHaveLength(1);
    expect(toApply([v])).toHaveLength(0);
  });

  it("asks for a reason each person can read, at most 200 characters", () => {
    expect(reasonProblem("  ")).toBe("reason");
    expect(reasonProblem("x".repeat(201))).toBe("long");
    expect(reasonProblem("Christmas Eve is now a company day")).toBeNull();
  });

  it("finds the newest run of a kind for a year", () => {
    const runs = [row(1, { kind: "recount", year: 2026 }), row(2, { kind: "terms", year: 2026 }), row(3, { kind: "recount", year: 2026 }), row(4, { kind: "recount", year: 2025 })];
    expect(latestOf(runs, "recount", 2026)?.id).toBe(3);
    expect(latestOf(runs, "terms", 2026)?.id).toBe(2);
    expect(latestOf(runs, "terms", 2025)).toBeNull();
  });
});

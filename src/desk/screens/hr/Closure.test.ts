import { describe, expect, it } from "vitest";

import type { RunLine } from "../../hr/door.ts";
import { chosen, closuresOf, datesBetween, formProblems, newDays, open, short, toApply, viewOf } from "./closure/model.ts";

const line = (id: string, figures: Record<string, unknown>, outcome = "previewed"): RunLine => ({ id, employee_id: id, name: `P${id}`, leave_type_id: "1", outcome, figures, applied_at: null, undone_at: null, error: null });
const days = [
  { id: 1, location_id: 5, day: "2026-12-25", name: "Christmas Day", kind: "holiday" },
  { id: 2, location_id: 5, day: "2026-12-29", name: "Closure", kind: "company" },
  { id: 3, location_id: 5, day: "2026-12-30", name: "Closure", kind: "company" },
  { id: 4, location_id: 6, day: "2026-12-30", name: "Closure", kind: "company" },
  { id: 5, location_id: 5, day: "2027-01-04", name: "Stock take", kind: "company" },
];

describe("a company closure", () => {
  it("spans every day from the first to the last", () => {
    expect(datesBetween("2026-12-30", "2027-01-01")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(datesBetween("2026-12-31", "2026-12-30")).toEqual([]);
    expect(datesBetween("", "2026-12-30")).toEqual([]);
  });

  it("adds only days the place's calendar has nothing on", () => {
    expect(newDays(days, { locationId: "5", first: "2026-12-24", last: "2026-12-31", name: "x" })).toEqual(["2026-12-24", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-31"]);
    expect(newDays(days, { locationId: "6", first: "2026-12-29", last: "2026-12-30", name: "x" })).toEqual(["2026-12-29"]);
  });

  it("says what the form still needs", () => {
    expect(formProblems({ locationId: "", first: "", last: "", name: " " }, days)).toEqual(["place", "first", "last", "name"]);
    expect(formProblems({ locationId: "5", first: "2026-12-31", last: "2026-12-30", name: "x" }, days)).toEqual(["order"]);
    expect(formProblems({ locationId: "5", first: "2026-12-31", last: "2027-01-02", name: "x" }, days)).toEqual(["year"]);
    expect(formProblems({ locationId: "5", first: "2026-12-29", last: "2026-12-30", name: "x" }, days)).toEqual(["taken"]);
    expect(formProblems({ locationId: "5", first: "2026-12-29", last: "2026-12-31", name: "x" }, days)).toEqual([]);
  });

  it("groups consecutive company days of one name and place into one closure", () => {
    expect(closuresOf(days).map((c) => [String(c.locationId), c.name, c.first, c.last, c.ids.length])).toEqual([
      ["5", "Closure", "2026-12-29", "2026-12-30", 2],
      ["5", "Stock take", "2027-01-04", "2027-01-04", 1],
      ["6", "Closure", "2026-12-30", "2026-12-30", 1],
    ]);
  });

  it("keeps a closure laid around a public holiday whole, and splits one with a free day in it", () => {
    const row = (id: number, day: string, name: string, kind: string) => ({ id, location_id: 7, day, name, kind });
    const around = [row(1, "2026-12-24", "Christmas", "company"), row(2, "2026-12-25", "Christmas Day", "holiday"), row(3, "2026-12-26", "Christmas", "company"), row(4, "2026-12-28", "Boxing Day", "holiday"), row(5, "2026-12-29", "Christmas", "company")];
    expect(closuresOf(around).map((c) => [c.first, c.last, c.ids.length])).toEqual([["2026-12-24", "2026-12-26", 2], ["2026-12-29", "2026-12-29", 1]]);
    expect(closuresOf([...around, row(6, "2026-12-27", "Christmas", "company")]).map((c) => [c.first, c.last, c.ids.length])).toEqual([["2026-12-24", "2026-12-29", 4]]);
  });

  it("books everyone with enough, and a short person only when HR lends to them (R4)", () => {
    const lines = [
      line("1", { year: 2026, units: 3000, shortBy: 0, nextYear: null, days: [{ day: "2026-12-29", part: "am", units: 500, name: "Closure" }] }),
      line("2", { year: 2026, units: 3000, shortBy: 1500, nextYear: 2027, days: [] }),
      line("3", { year: 2026, units: 3000, shortBy: 0 }, "done"),
      line("4", { year: 2026, units: 0, shortBy: 0 }),
    ].map(viewOf);
    expect(open(lines).map((l) => l.id)).toEqual(["1", "2"]);
    expect(short(lines).map((l) => [l.id, l.nextYear])).toEqual([["2", 2027]]);
    expect(chosen(lines, {})).toBe(false);
    expect(toApply(lines, { "2": "out" }).map((l) => l.id)).toEqual(["1"]);
    expect(toApply(lines, { "2": "lend" }).map((l) => l.id)).toEqual(["1", "2"]);
    expect(chosen(lines, { "2": "out" })).toBe(true);
    expect(lines[0]!.days).toEqual([{ day: "2026-12-29", part: "am", units: 500, name: "Closure" }]);
  });
});

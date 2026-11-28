/** Organisation (D47), as pure answers: each department's lead, people and positions, and what HR may change (P2b-F14). */
import { describe, expect, it } from "vitest";

import type { HrPerson } from "./people/model.ts";
import { departmentChange, departmentProblems, departmentsFrom, leadChoices, mayRemoveDepartment, mayRemovePosition, positionProblems } from "./org/model.ts";

const person = (id: string, more: Partial<HrPerson> = {}): HrPerson => ({ id, name: `Person ${id}`, first: "Person", email: null, tint: null, positionId: null, position: null, departmentId: null, department: null, locationId: null, location: null, managerId: null, manager: null, status: "active", started: null, leftOn: null, access: null, userId: null, ...more });

const departments = [
  { id: 1, name: "Workshop", lead: "u-mia" },
  { id: 2, name: "Design", lead: null },
  { id: 3, name: "Empty", lead: "u-gone" },
];
const positions = [
  { id: 10, name: "Thrower", department_id: 1 },
  { id: 11, name: "Glazer", department_id: 1 },
  { id: 20, name: "Designer", department_id: 2 },
];
const people = [person("mia", { userId: "u-mia", name: "Mia Real", positionId: "10" }), person("bob", { positionId: "10" }), person("old", { positionId: "11", status: "left" }), person("dee", { positionId: "20" })];

describe("Organisation (D47)", () => {
  it("counts each department's people and positions, and names its lead", () => {
    const out = departmentsFrom(departments, positions, people);
    expect(out.map((d) => [d.name, d.leadName, d.people, d.positions.map((p) => [p.name, p.held])])).toEqual([
      ["Design", null, 1, [["Designer", 1]]],
      ["Empty", null, 0, []],
      ["Workshop", "Mia Real", 2, [["Glazer", 0], ["Thrower", 2]]],
    ]);
    // Someone who left holds nothing: the Glazer position can go, the Thrower one cannot.
    const workshop = out.find((d) => d.name === "Workshop")!;
    expect(workshop.positions.map(mayRemovePosition)).toEqual([true, false]);
    expect(out.map(mayRemoveDepartment)).toEqual([false, true, false]);
  });

  it("offers as lead only people on the books with an account, never a sample person", () => {
    const sample = person("s", { userId: "u-s", access: { row: "s", state: "sample", signInName: null, linkLive: false, linkExpiresAt: null, mayIssue: false } as HrPerson["access"] });
    expect(leadChoices([...people, sample, person("gone", { userId: "u-gone", status: "left" })]).map((c) => c.userId)).toEqual(["u-mia"]);
  });

  it("asks a name nobody else has and a lead; sends only what changed", () => {
    const all = departmentsFrom(departments, positions, people);
    expect(departmentProblems({ id: null, name: " ", lead: "" }, all)).toEqual(["name", "lead"]);
    expect(departmentProblems({ id: null, name: "workshop", lead: "u-mia" }, all)).toEqual(["taken"]);
    expect(departmentProblems({ id: "1", name: "Workshop", lead: "u-mia" }, all)).toEqual([]);
    const workshop = all.find((d) => d.name === "Workshop")!;
    expect(departmentChange(workshop, { id: "1", name: "Workshop", lead: "u-mia" })).toEqual({});
    expect(departmentChange(workshop, { id: "1", name: " Studio ", lead: "u-mia" })).toEqual({ name: "Studio" });
    expect(departmentChange(null, { id: null, name: "Kiln", lead: "u-mia" })).toEqual({ name: "Kiln", lead: "u-mia" });
    expect(positionProblems("", workshop)).toEqual(["name"]);
    expect(positionProblems("thrower", workshop)).toEqual(["taken"]);
    expect(positionProblems("Thrower", workshop, "10")).toEqual([]);
  });
});

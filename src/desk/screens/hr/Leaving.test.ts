import { describe, expect, it } from "vitest";

import type { RunLine } from "../../hr/door.ts";
import { caseOf, caseProblems, caseValues, isQuiet, latestFor, stageOf, statementOrder, viewOf } from "./leaving/model.ts";

const line = (over: Partial<RunLine> = {}, figures: Record<string, unknown> = {}): RunLine => ({
  id: "1",
  employee_id: "7",
  name: "Bob Real",
  leave_type_id: null,
  outcome: "previewed",
  applied_at: null,
  undone_at: null,
  error: null,
  ...over,
  figures: {
    lastDay: "2026-11-19",
    announced: false,
    quiet: false,
    requests: [{ id: "4", status: "pending", first_day: "2026-11-18", last_day: "2026-11-20", to: "closed" }, { id: "5", status: "approved", first_day: "2026-11-16", last_day: "2026-11-27", to: "ends" }],
    releases: ["a", "b"],
    cuts: [{ typeId: "1", year: 2027, tiers: [] }, { typeId: "2", year: 2027, tiers: [] }],
    statement: [
      { typeId: "9", code: "toil", year: 2026, earned: 0, carried: 0, taken: 1000, pending: 0, difference: -1000 },
      { typeId: "1", code: "annual", year: 2026, earned: 22500, carried: 2000, taken: 20000, pending: 1000, difference: 4500 },
    ],
    ...figures,
  },
});

describe("someone is leaving", () => {
  it("reads the case HR keeps, by person", () => {
    expect(caseOf([{ id: 3, employee_id: 7, last_day: "2026-11-19T00:00:00.000Z", reason: "resigned", state: "announced" }], "7")).toEqual({ id: 3, employeeId: "7", lastDay: "2026-11-19", reason: "resigned", state: "announced" });
    expect(caseOf([{ id: 3, employee_id: 8, state: "draft" }], "7")).toBeNull();
    expect(caseOf([{ id: 3, employee_id: 7, state: "odd" }], "7")?.state).toBe("draft");
  });

  it("asks for a last day on or after the first day, and a reason", () => {
    expect(caseProblems({ lastDay: "", reason: "" }, null)).toEqual(["lastDay", "reason"]);
    expect(caseProblems({ lastDay: "2020-01-01", reason: "resigned" }, "2024-01-08")).toEqual(["beforeStart"]);
    expect(caseProblems({ lastDay: "2026-11-19", reason: "other" }, "2024-01-08")).toEqual(["reason"]);
    expect(caseProblems({ lastDay: "2026-11-19", reason: "died" }, "2024-01-08")).toEqual([]);
  });

  it("sends only what changed", () => {
    const current = { id: 3, employeeId: "7", lastDay: "2026-11-19", reason: "resigned", state: "draft" as const };
    expect(caseValues(current, { lastDay: "2026-11-19", reason: "resigned" })).toEqual({});
    expect(caseValues(current, { lastDay: "2026-11-20", reason: "resigned" })).toEqual({ last_day: "2026-11-20" });
    expect(caseValues(null, { lastDay: "2026-11-20", reason: "retired" })).toEqual({ last_day: "2026-11-20", reason: "retired" });
  });

  it("is quiet only for a death in service", () => {
    expect([isQuiet("died"), isQuiet("resigned"), isQuiet(null)]).toEqual([true, false, false]);
  });

  it("reads the run's line as the engine wrote it, annual leave first", () => {
    const view = viewOf(line());
    expect(view.requests.map((r) => [r.first, r.to])).toEqual([["2026-11-18", "closed"], ["2026-11-16", "ends"]]);
    expect([view.releases, view.cutYears]).toEqual([2, [2027]]);
    expect(statementOrder(view.statement).map((s) => [s.code, s.difference])).toEqual([["annual", 4500], ["toil", -1000]]);
    expect(viewOf(line({}, { requests: "nonsense", statement: null })).statement).toEqual([]);
  });

  it("walks the stages: none, draft, announced, applied, over, closed", () => {
    const draft = { id: 3, employeeId: "7", lastDay: "2026-11-19", reason: "resigned", state: "draft" as const };
    const posted = viewOf(line({ outcome: "done" }));
    expect(stageOf(null, null, "2026-11-17")).toBe("none");
    expect(stageOf(draft, null, "2026-11-17")).toBe("draft");
    expect(stageOf({ ...draft, state: "announced" }, viewOf(line({ outcome: "undone" })), "2026-11-17")).toBe("announced");
    expect(stageOf({ ...draft, state: "announced" }, posted, "2026-11-19")).toBe("applied");
    expect(stageOf({ ...draft, state: "announced" }, posted, "2026-11-20")).toBe("over");
    expect(stageOf({ ...draft, state: "closed" }, posted, "2026-11-20")).toBe("closed");
    // A quiet leaving is posted with no announcement.
    expect(stageOf(draft, posted, "2026-11-17")).toBe("applied");
  });

  it("finds a person's posted line before a newer refused preview", () => {
    const lines = [viewOf(line({ id: "9", outcome: "error" })), viewOf(line({ id: "2", outcome: "done" })), viewOf(line({ id: "3", employee_id: "8", outcome: "done" }))];
    expect(latestFor(lines, "7")?.id).toBe("2");
    expect(latestFor(lines.slice(0, 1), "7")?.id).toBe("9");
    expect(latestFor([], "7")).toBeNull();
  });
});

/** Reports (D35), as pure answers. */
import { describe, expect, it } from "vitest";

import type { Row } from "../../wire.ts";
import { periodsFor, teamRows, unreadOf, yearSoFar } from "./reports/model.ts";

const row = (id: number, more: Record<string, unknown>): Row => ({ id, ...more });

describe("reports (D35)", () => {
  it("offers last month, this month and the whole year, across a New Year too", () => {
    expect(periodsFor("2026-11-17").map((p) => [p.key, p.from, p.to])).toEqual([["2026-10", "2026-10-01", "2026-10-31"], ["2026-11", "2026-11-01", "2026-11-30"], ["2026", "2026-01-01", "2026-12-31"]]);
    expect(periodsFor("2027-01-04")[0]).toMatchObject({ key: "2026-12", to: "2026-12-31" });
    expect(periodsFor("2028-02-10")[1]).toMatchObject({ to: "2028-02-29" });
  });

  it("counts the unread of each policy's newest published version only", () => {
    const out = unreadOf(
      [row(1, { title: "Time off" }), row(2, { title: "Draft only" })],
      [row(10, { handbook_id: 1, version: 2, state: "published" }), row(11, { handbook_id: 1, version: 3, state: "published" }), row(12, { handbook_id: 1, version: 4, state: "draft" }), row(13, { handbook_id: 2, version: 1, state: "draft" })],
      [row(1, { version_id: 11, state: "read" }), row(2, { version_id: 11, state: "unread" }), row(3, { version_id: 11, state: "unread" }), row(4, { version_id: 10, state: "unread" })],
    );
    expect(out).toEqual([{ id: "1", title: "Time off", version: 3, unread: 2, audience: 3 }]);
  });

  it("shows the engine's teams in their own order, a withheld one with its people and why (S53)", () => {
    const rows = teamRows({
      asOf: "2026-11-17",
      from: "2026-01-01",
      to: "2026-11-17",
      teams: [
        { key: "1", label: "Design", people: 13, days: 253.5 },
        { key: "3", label: "Workshop", people: 17, days: 307.5 },
        { key: "", label: "No team", people: 6, days: 12 },
      ],
      withheld: [
        { key: "2", label: "Finance", people: 3 },
        { key: "10", label: "Operations", people: 6 },
      ],
    });
    expect(rows.map((r) => [r.team, r.people, r.days, r.withheld])).toEqual([
      ["Design", 13, 253.5, null],
      ["Finance", 3, null, "under5"],
      ["Workshop", 17, 307.5, null],
      ["Operations", 6, null, "another"],
      ["No team", 6, 12, null],
    ]);
  });

  it("asks for the year so far", () => {
    expect(yearSoFar("2026-11-17")).toEqual({ from: "2026-01-01", to: "2026-11-17" });
  });
});

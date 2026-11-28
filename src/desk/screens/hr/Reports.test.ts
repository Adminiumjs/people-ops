/** Reports (D35), as pure answers. */
import { describe, expect, it } from "vitest";

import type { Row } from "../../wire.ts";
import { absenceByTeam, periodsFor, unreadOf } from "./reports/model.ts";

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

  it("adds up annual leave taken by team, and shows nothing for a team under five", () => {
    const people = [1, 2, 3, 4, 5].map((i) => row(i, { position_id: 1 })).concat([row(6, { position_id: 2 })]);
    const day = (id: number, employee: number, more: Record<string, unknown> = {}) => row(id, { employee_id: employee, leave_type_id: 7, kind: "leave", live: true, state: "approved", day: "2026-03-02", units: 500, ...more });
    const out = absenceByTeam({
      people,
      positions: [row(1, { department_id: 1 }), row(2, { department_id: 2 })],
      departments: [row(1, { name: "Workshop" }), row(2, { name: "Design" }), row(3, { name: "Empty" })],
      days: [day(1, 1), day(2, 2), day(3, 3, { state: "pending" }), day(4, 4, { leave_type_id: 8 }), day(5, 5, { day: "2026-12-20" }), day(6, 1, { live: null }), day(7, 6)],
      annualTypeId: 7,
      year: 2026,
      today: "2026-11-17",
    });
    expect(out).toEqual([
      { team: "Design", people: 1, taken: null },
      { team: "Workshop", people: 5, taken: 1000 },
    ]);
  });
});

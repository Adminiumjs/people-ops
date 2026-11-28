/** Close the year (D48-D50), as pure answers: the run's lines grouped and added up, and each notice's state. */
import { describe, expect, it } from "vitest";

import type { RunLine } from "../../hr/door.ts";
import type { Row } from "../../wire.ts";
import { batches, groupsOf, heldLots, isMissing, latestRun, noticesFrom, toApply, toUndo, viewOf, yearLeftOpen } from "./close/model.ts";
import { skippedOf } from "./close/reads.ts";

const line = (id: string, figures: Record<string, unknown>, outcome = "previewed"): RunLine => ({ id, employee_id: id, name: `P${id}`, leave_type_id: "1", outcome, figures, applied_at: null, undone_at: null, error: null });
const row = (id: string | number, more: Record<string, unknown>): Row => ({ id, ...more });

describe("the close's preview (D48)", () => {
  const lines = [
    line("1", { group: "carries", left: 3000, carry: 3000, until: "2027-03-31", lapse: 0, held: 0 }),
    line("2", { group: "wouldLapse", left: 8000, carry: 5000, lapse: 3000, held: 0 }),
    line("3", { group: "noNotice", left: 23000, carry: 5000, lapse: 0, held: 18000, noticeDueBy: "2026-10-02" }, "done"),
    line("4", { group: "away", left: 4000, carry: 0, lapse: 0, held: 4000 }),
    line("5", { group: "nothing", left: 0 }),
  ].map(viewOf);

  it("groups the lines and adds up each group's own days", () => {
    const g = groupsOf(lines);
    expect([g.carries.units, g.wouldLapse.units, g.noNotice.units, g.away.units]).toEqual([3000, 3000, 18000, 4000]);
    expect(g.noNotice.lines[0]).toMatchObject({ noticeDueBy: "2026-10-02", outcome: "done" });
    expect(Object.values(g).flatMap((x) => x.lines)).toHaveLength(4);
  });

  it("applies only what is still previewed, a few at a time", () => {
    expect(toApply(lines).map((l) => l.id)).toEqual(["1", "2", "4", "5"]);
    expect(batches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("finds the year's newest close run", () => {
    expect(latestRun([row(1, { kind: "close", year: 2026 }), row(3, { kind: "close", year: 2026 }), row(4, { kind: "close", year: 2025 }), row(5, { kind: "other", year: 2026 })], 2026)?.id).toBe(3);
    expect(latestRun([], 2026)).toBeNull();
  });
});

describe("the notices log (D50)", () => {
  const people = [row(1, { name: "Ana" }), row(2, { name: "Ben" }), row(3, { name: "Cy" }), row(4, { name: "Di" })];
  const n = (id: number, more: Record<string, unknown>) => row(id, { employee_id: id, source_year: 2026, kind: "yearly", at_risk: 1000, sent_at: null, seen_at: null, outbox_id: null, ...more });
  it("reads each notice's state from its stamps and its mail row", () => {
    const out = noticesFrom(
      [n(1, { sent_at: "2026-09-01T10:00:00Z", seen_at: "2026-09-02T08:00:00Z" }), n(2, { sent_at: "2026-09-01T10:00:00Z", outbox_id: 8 }), n(3, { sent_at: "2026-09-01T10:00:00Z", outbox_id: 9 }), n(4, {}), n(5, { source_year: 2025 })],
      people,
      [row(8, { status: "sent", relay_accepted_at: "2026-09-01T10:00:01Z" }), row(9, { status: "failed", relay_accepted_at: null })],
      2026,
    );
    expect(out.map((x) => [x.name, x.state])).toEqual([
      ["Cy", "failed"],
      ["Di", "due"],
      ["Ben", "sent"],
      ["Ana", "seen"],
    ]);
  });

  it("takes the relay's stamp from the notice's mail row (S29), and reads a notice with no mail row as sent", () => {
    const out = noticesFrom([n(1, { sent_at: "2026-09-01T10:00:00Z", outbox_id: 7 }), n(2, { sent_at: "2026-09-01T10:00:00Z", outbox_id: 8 }), n(3, { sent_at: "2026-09-01T10:00:00Z" })], people, [row(7, { status: "failed", relay_accepted_at: "2026-09-01T10:00:02Z" }), row(8, { status: "failed", relay_accepted_at: null })], 2026);
    expect(out.map((x) => [x.name, x.state])).toEqual([
      ["Ben", "failed"],
      ["Ana", "sent"],
      ["Cy", "sent"],
    ]);
  });

  it("counts a notice whose mail is still queued as sent, and one whose mail failed as failed", () => {
    const out = noticesFrom([n(1, { sent_at: "2026-09-01T10:00:00Z", outbox_id: 7 }), n(2, { sent_at: "2026-09-01T10:00:00Z", outbox_id: 8 })], people, [row(7, { status: "queued" }), row(8, { status: "failed" })], 2026);
    expect(out.map((x) => [x.name, x.state])).toEqual([
      ["Ben", "failed"],
      ["Ana", "sent"],
    ]);
  });
});

describe("after the close: undo, fresh notices, and what is left out (B6-B8, S27 d)", () => {
  const lines = [
    line("1", { group: "noNotice", left: 9000, carry: 5000, held: 4000, noticeMissing: "not-accepted", sources: [{ id: "71", held: 4000 }, { id: "72", held: 0 }] }, "done"),
    line("2", { group: "carries", left: 3000, carry: 3000, held: 0, sources: [{ id: "73", held: 0 }] }, "done"),
    line("3", { group: "away", left: 4000, held: 4000, sources: [{ id: "74", held: 4000 }] }),
    line("4", { group: "carries", carry: 1000, sources: [] }, "undone"),
  ].map(viewOf);

  it("offers undo only on posted lines, and a fresh notice only for the lots a posted line held", () => {
    expect(toUndo(lines).map((l) => l.id)).toEqual(["1", "2"]);
    expect(lines.map(heldLots)).toEqual([["71"], [], [], []]);
  });

  it("names why a notice is not proved, and nothing it does not know", () => {
    expect(lines[0]!.noticeMissing).toBe("not-accepted");
    expect(isMissing("not-accepted")).toBe(true);
    expect(isMissing("something-new")).toBe(false);
    expect(isMissing(null)).toBe(false);
  });

  it("reads how many sample people were left out from the page or the run, and nothing when the engine does not say", () => {
    const run = { id: "9", kind: "close", year: 2026, state: "previewed", made_by: null, at: null, counts: {} };
    expect(skippedOf({ run, lines: [], nextCursor: null, sampleSkipped: 48 })).toBe(48);
    expect(skippedOf({ run: { ...run, sampleSkipped: 3 } as typeof run, lines: [], nextCursor: null })).toBe(3);
    expect(skippedOf({ run, lines: [], nextCursor: null })).toBeNull();
  });
});

describe("Home's banner, last year still open (D51)", () => {
  const runs = [row(1, { kind: "close", year: 2026 }), row(2, { kind: "recount", year: 2026 }), row(3, { kind: "close", year: 2025 })];
  const of = (run: number, ...outcomes: string[]) => outcomes.map((outcome, i) => row(`${String(run)}-${String(i)}`, { run_id: run, outcome }));

  it("says nothing while the year runs, and names the year once it has ended with no close", () => {
    expect(yearLeftOpen("2026-12-31", true, [], [])).toBe(2025);
    // Nobody holds days of the year: a company that started after it has nothing to close.
    expect(yearLeftOpen("2027-01-01", false, [], [])).toBeNull();
    expect(yearLeftOpen("2027-01-01", true, [], [])).toBe(2026);
    // Only a close counts: a recount of 2026 closes nothing.
    expect(yearLeftOpen("2027-01-01", true, [runs[1]!], of(2, "done"))).toBe(2026);
  });

  it("is open until the newest close has every line posted", () => {
    expect(yearLeftOpen("2027-01-04", true, runs, of(1, "previewed", "previewed"))).toBe(2026);
    expect(yearLeftOpen("2027-01-04", true, runs, of(1, "done", "previewed"))).toBe(2026);
    expect(yearLeftOpen("2027-01-04", true, runs, of(1, "done", "changed"))).toBe(2026);
    expect(yearLeftOpen("2027-01-04", true, runs, of(1, "done", "error"))).toBe(2026);
    // Everything undone is as never closed.
    expect(yearLeftOpen("2027-01-04", true, runs, of(1, "undone", "undone"))).toBe(2026);
    expect(yearLeftOpen("2027-01-04", true, runs, of(1, "done", "done", "undone"))).toBeNull();
    // A close with no lines (a company of sample people only) leaves nothing to lapse.
    expect(yearLeftOpen("2027-01-04", true, runs, [])).toBeNull();
  });
});

/**
 * HR'S WORK PATTERNS, RECOUNT AND CHANGE OF TERMS ON THE REAL ROUTES (T07 F8:
 * D43, D52; leave.md B9, B10).
 *
 * The screens' own reads and writes (`screens/hr/patterns/reads.ts`,
 * `screens/hr/recount/reads.ts`) run through `AdminiumDesk` over Hana's
 * session (the app's `hr` role alone). A pattern is `/data`; a recount and a
 * change of terms are the engine's `recount` and `terms` runs, applied with a
 * reason each person is told, and taken back.
 * SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { formOf, newForm, toggleDay } from "../desk/screens/hr/patterns/model.ts";
import { readPatterns, savePattern } from "../desk/screens/hr/patterns/reads.ts";
import { hrOf } from "../desk/screens/hr/people/reads.ts";
import { moving, toUndo } from "../desk/screens/hr/recount/model.ts";
import { apply, preview, readLatest, undo } from "../desk/screens/hr/recount/reads.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's patterns contract must run here, and cannot: ${why}`);

const DB = "lane_f_patterns";
const TODAY = "2026-11-17";

describe.skipIf(why !== null)(`HR's work patterns, recount and change of terms on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      const own = async (ref: string, person: Person) => (await stand.rows(ref)).filter((r) => String(r["employee_id"]) === person.employeeId);
      const termsOf = async (person: Person) => (await own("employment_terms", person))[0]!;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 140 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        const { desk } = await deskOf(co.alice.caller);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const out = await desk.leave.request({ employee_id: co.alice.employeeId, leave_type_id: annual["id"], first_day: "2026-12-01", last_day: "2026-12-02", first_part: "full", last_part: "full" } as never, `${co.alice.employeeId}-2026-12-01-key-of-enough-length`);
        if (!out.ok) throw new Error(`request: ${JSON.stringify(out.refusal)}`);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("lists the patterns with who works each today (D43)", async () => {
        const patterns = await readPatterns(hana, TODAY);
        expect(patterns.length).toBeGreaterThan(0);
        const alicePattern = String((await termsOf(co.alice))["pattern_id"]);
        const used = patterns.find((p) => String(p.id) === alicePattern)!;
        expect(used.used).toBeGreaterThanOrEqual(7);
        expect(used.weeks[0]).toEqual(["mon", "tue", "wed", "thu", "fri"]);
      });

      it("adds a pattern with its days in one write, and changes it by only what moved", async () => {
        const made = await savePattern(hana, null, { ...newForm(), name: "Four days", weeks: [["mon", "tue", "wed", "thu"]], hours: 8 });
        if (made === null || !made.out.ok) throw new Error(JSON.stringify(made));
        const mine = (await readPatterns(hana, TODAY)).find((p) => p.name === "Four days")!;
        expect(mine).toMatchObject({ weeks: [["mon", "tue", "wed", "thu"]], hours: 8, share: 800, used: 0 });
        // Wednesday off, Friday on, seven hours: one day taken away, one added, three re-timed.
        const next = { ...toggleDay(toggleDay(formOf(mine), 0, "wed"), 0, "fri"), hours: 7 };
        const changed = await savePattern(hana, mine, next);
        if (changed === null || !changed.out.ok) throw new Error(JSON.stringify(changed));
        expect(changed.plan).toMatchObject({ values: {}, remove: [expect.anything()], add: [{ week: 1, weekday: "fri", hours: 7 }] });
        const after = (await readPatterns(hana, TODAY)).find((p) => p.name === "Four days")!;
        expect(after).toMatchObject({ weeks: [["mon", "tue", "thu", "fri"]], hours: 7 });
        expect(await savePattern(hana, after, formOf(after))).toBeNull();
      });

      it("refuses a pattern from someone who is not HR", async () => {
        const { desk } = await deskOf(co.alice.caller);
        const out = await savePattern(desk, null, { ...newForm(), name: "Mine" });
        expect(out?.out.ok).toBe(false);
        if (out !== null && !out.out.ok) expect(out.out.refusal.status).toBe(403);
      });

      it("recounts Alice's booked Wednesday once she no longer works it, tells her, and takes it back (D52, B9)", async () => {
        const four = (await readPatterns(hana, TODAY)).find((p) => p.name === "Four days")!;
        const terms = await termsOf(co.alice);
        const saved = await hrOf(hana).save("employment_terms", terms.id as never, { pattern_id: four.id });
        if (!saved.ok) throw new Error(JSON.stringify(saved.refusal));
        const request = (await own("leave_requests", co.alice))[0]!;
        expect(Number(request["units"])).toBe(2000);

        const seen = await preview(hana, "recount", 2026, "");
        if (!seen.ok) throw new Error(JSON.stringify(seen.refusal));
        // S27 d: the sample's people are left out, and the preview says how many.
        expect(seen.value.sampleSkipped).toBe(48);
        const alice = moving(seen.value.lines).find((l) => l.name === "Alice Real")!;
        expect(alice).toMatchObject({ outcome: "previewed", before: 1000, after: 0 });
        expect(alice.changes.map((c) => [c.day, c.part, c.to])).toEqual([["2026-12-02", "am", 0], ["2026-12-02", "pm", 0]]);
        // The preview posted nothing.
        expect(Number((await own("leave_requests", co.alice))[0]!["units"])).toBe(2000);

        const noticesBefore = (await own("notices", co.alice)).length;
        const out = await apply(hana, "recount", 2026, "Alice now works Monday, Tuesday, Thursday and Friday");
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.applied).toMatchObject({ done: out.value.applied.of, failed: [] });
        expect(out.value.read.reason).toBe("Alice now works Monday, Tuesday, Thursday and Friday");
        expect(Number((await own("leave_requests", co.alice))[0]!["units"])).toBe(1000);
        const told = (await own("notices", co.alice)).slice(noticesBefore);
        expect(told.map((n) => n["kind"])).toContain("adjusted");

        const latest = (await readLatest(hana, "recount", 2026))!;
        const posted = toUndo(latest.lines).filter((l) => l.name === "Alice Real");
        expect(posted).toHaveLength(1);
        const back = await undo(hana, latest.run.id, posted);
        if (!back.ok) throw new Error(JSON.stringify(back.refusal));
        expect(back.value).toMatchObject({ undone: [posted[0]!.id], refused: [] });
        expect(Number((await own("leave_requests", co.alice))[0]!["units"])).toBe(2000);
      });

      it("works out Alice's year again after her terms change, posts the difference with the reason, and takes it back (B10)", async () => {
        const terms = await termsOf(co.alice);
        const saved = await hrOf(hana).save("employment_terms", terms.id as never, { share: 800 });
        if (!saved.ok) throw new Error(JSON.stringify(saved.refusal));
        const seen = await preview(hana, "terms", 2026, "Alice moves to four days a week");
        if (!seen.ok) throw new Error(JSON.stringify(seen.refusal));
        const bob = moving(seen.value.lines).find((l) => l.name === "Alice Real")!;
        // The engine's figure, whichever way it goes: the screen only shows it.
        expect(bob.after).not.toBe(bob.before);
        expect(bob.tiers.reduce((s, t) => s + t.delta, 0)).toBe(bob.after - bob.before);
        expect(bob.closed).toBe(false);
        // Nobody else's terms changed, so nobody else moves. (A year nobody has opened yet opens with the terms as they are.)
        expect(moving(seen.value.lines).map((l) => l.name)).toEqual(["Alice Real"]);

        const out = await apply(hana, "terms", 2026, "Alice moves to four days a week");
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.applied).toMatchObject({ done: 1, failed: [] });
        const entries = (await stand.rows("leave_entries")).filter((e) => (e["reason"] ?? "") === "Alice moves to four days a week");
        expect(entries.length).toBeGreaterThan(0);

        const latest = (await readLatest(hana, "terms", 2026))!;
        const back = await undo(hana, latest.run.id, toUndo(latest.lines));
        if (!back.ok) throw new Error(JSON.stringify(back.refusal));
        expect(back.value.refused).toEqual([]);
        expect((await stand.rows("leave_entries")).filter((e) => (e["reason"] ?? "") === "Alice moves to four days a week")).toEqual([]);
      });

      it("works out only the person a run is asked for: Carl is not moved by a run scoped to Alice (B10, Found 13)", async () => {
        // Carl opens his year with a request, then his terms change too: two people move.
        const { desk } = await deskOf(co.carl.caller);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const asked = await desk.leave.request({ employee_id: co.carl.employeeId, leave_type_id: annual["id"], first_day: "2026-12-07", last_day: "2026-12-07", first_part: "full", last_part: "full" } as never, `${co.carl.employeeId}-2026-12-07-key-of-enough-length`);
        if (!asked.ok) throw new Error(JSON.stringify(asked.refusal));
        const carl = await termsOf(co.carl);
        const saved = await hrOf(hana).save("employment_terms", carl.id as never, { share: 600 });
        if (!saved.ok) throw new Error(JSON.stringify(saved.refusal));
        const out = await hrOf(hana).runs.preview({ kind: "terms", year: 2026, scope: { employee_id: co.alice.employeeId }, input: { reason: "Only Alice" } });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const moved = out.value.lines.filter((l) => l.outcome !== "nothing").map((l) => l.employee_id);
        expect(moved).not.toContain(co.carl.employeeId);
        expect(moved).toEqual([co.alice.employeeId]);
        // Carl is not on the run at all, not even as a line that moves nothing.
        expect(out.value.lines.map((l) => l.employee_id)).not.toContain(co.carl.employeeId);
      });

      it("refuses both runs to everyone who is not HR (S15x)", async () => {
        for (const person of [co.alice, co.mia]) {
          const { desk } = await deskOf(person.caller);
          for (const kind of ["recount", "terms"] as const) {
            const out = await preview(desk, kind, 2026, "x");
            expect(out.ok).toBe(false);
            if (!out.ok) expect([403, 404]).toContain(out.refusal.status);
          }
        }
      });
    });
  });
});

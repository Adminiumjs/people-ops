/**
 * IMPORT STEPS 2 AND 3 ON THE REAL ROUTES: OPENING BALANCES AND LEAVE ALREADY
 * AGREED (T07 F2: D25, D26; leave.md B13; P2a-F32, P2a-F33).
 *
 * The screen's own reads (`screens/hr/importing/opening.ts` to read the files,
 * `importing/reads.ts` for the run) go through `AdminiumDesk` over Hana's
 * session to the engine's `opening` run: previewed with each person's year
 * before and after, applied asking nobody and telling nobody, and taken back.
 * SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { agreedFrom, balancesFrom, guessColumns, parseCsv, applied, toApply } from "../desk/screens/hr/importing/opening.ts";
import { applyOpening, previewOpening, undoOpening } from "../desk/screens/hr/importing/reads.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import type { Row } from "../desk/wire.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's opening contract must run here, and cannot: ${why}`);

const DB = "lane_f_opening";
const GO_LIVE = "2026-11-17";
const BALANCES = "Name;Days left\nCarl Real;12,5\nMia Real;20\nNobody Here;3\nAlice Real;lots\nPriya Nair;4\n";
const AGREED = "Name,Type,From,To\nCarl Real,annual,21.12.2026,2026-12-22\nMia Real,Sick leave,2026-12-01,2026-12-01\n";

describe.skipIf(why !== null)(`import steps 2 and 3, on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let employees: Row[];
      let types: Row[];
      const mine = async (ref: string, person: Person) => (await stand.rows(ref)).filter((r) => String(r["employee_id"]) === person.employeeId);
      const files = () => {
        const b = parseCsv(BALANCES);
        const a = parseCsv(AGREED);
        return {
          balances: balancesFrom(b.rows, b.headers, guessColumns(b.headers, ["person", "left"] as const), employees),
          agreed: agreedFrom(a.rows, a.headers, guessColumns(a.headers, ["person", "type", "first", "last", "firstPart", "lastPart"] as const), employees, types),
        };
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 220 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        employees = await hana.rows("employees");
        types = await hana.rows("leave_types");
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("reads each row's person and days, and names every row it can't (D25)", () => {
        const { balances, agreed } = files();
        expect(balances.balances).toEqual([
          { employee_id: co.carl.employeeId, left: 12500 },
          { employee_id: co.mia.employeeId, left: 20000 },
          { employee_id: expect.any(String), left: 4000 },
        ]);
        expect(balances.problems.map((p) => [p.row, p.key])).toEqual([[4, "opening.issue.nobody"], [5, "opening.issue.days"]]);
        expect(agreed.agreed).toEqual([{ employee_id: co.carl.employeeId, type: "annual", first_day: "2026-12-21", last_day: "2026-12-22", first_part: "full", last_part: "full" }]);
        expect(agreed.problems.map((p) => [p.row, p.key])).toEqual([[3, "opening.issue.type"]]);
      });

      it("previews each person's year before and after, leaving the sample out (D25, P2a-F32)", async () => {
        const { balances } = files();
        const out = await previewOpening(hana, { goLive: GO_LIVE, file: "balances.csv", balances: balances.balances, agreed: [] });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.sampleSkipped).toBe(1);
        const carl = out.value.lines.find((l) => l.person === co.carl.employeeId)!;
        expect(carl.outcome).toBe("previewed");
        expect(carl.balance).toMatchObject({ year: 2026, left: 12500 });
        expect(carl.balance!.taken).toBe(carl.balance!.gives - 12500);
        expect(carl.after).toBe(12500);
        expect(carl.before).toBeGreaterThan(12500);
        expect(await mine("leave_lots", co.carl)).toEqual([]);
        // The screen sends no year: the engine writes the go-live day's (S38 a).
        const run = (await stand.rows("period_runs")).find((r) => String(r["id"]) === out.value.runId)!;
        expect([run["kind"], Number(run["year"])]).toEqual(["opening", 2026]);
      });

      it("brings balances and agreed leave over in one run, asking and telling nobody (D26, P2a-F33)", async () => {
        const { balances, agreed } = files();
        const told = async () => (await stand.rows("notices")).length + (await stand.rows("outbox")).length;
        const before = await told();
        const out = await previewOpening(hana, { goLive: GO_LIVE, file: "balances.csv, agreed.csv", balances: balances.balances, agreed: agreed.agreed });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const carl = out.value.lines.find((l) => l.person === co.carl.employeeId)!;
        expect(carl.agreed).toEqual([{ code: "annual", first: "2026-12-21", last: "2026-12-22", units: 2000 }]);
        expect(carl.after).toBe(10500);
        const done = await applyOpening(hana, out.value.runId, toApply(out.value.lines), () => {}, 1);
        if (!done.ok) throw new Error(JSON.stringify(done.refusal));
        expect([done.value.applied, done.value.failed]).toEqual([2, []]);
        const requests = await mine("leave_requests", co.carl);
        expect(requests.map((r) => [String(r["first_day"]).slice(0, 10), r["status"]])).toEqual([["2026-12-21", "approved"]]);
        expect((await mine("leave_lots", co.carl)).length).toBeGreaterThan(0);
        expect(await told()).toBe(before);
        // Carl's own desk reads what was brought over.
        const { desk } = await deskOf(co.carl.caller);
        expect((await desk.rows("leave_requests")).length).toBe(1);
      });

      it("refuses to bring anything over twice, or after go-live", async () => {
        const again = await previewOpening(hana, { goLive: GO_LIVE, file: null, balances: [{ employee_id: co.carl.employeeId, left: 1000 }], agreed: [] });
        if (!again.ok) throw new Error(JSON.stringify(again.refusal));
        expect(again.value.lines.map((l) => l.outcome)).toEqual(["error"]);
        const late = await previewOpening(hana, { goLive: "2026-11-16", file: null, balances: [{ employee_id: co.alice.employeeId, left: 1000 }], agreed: [] });
        if (!late.ok) throw new Error(JSON.stringify(late.refusal));
        expect(late.value.lines.map((l) => [l.outcome, l.error?.includes("2026-11-16")])).toEqual([["error", true]]);
      });

      it("takes it back: each person back to having nothing kept here", async () => {
        const runs = (await hana.rows("period_runs")).filter((r) => r["kind"] === "opening");
        let undone = false;
        for (const run of runs) {
          const page = await hana.hr!.runs.read(String(run.id));
          const posted = applied(page.lines.map((l) => ({ id: l.id, person: l.employee_id, name: l.name, outcome: l.outcome, error: l.error, goLive: "", balance: null, agreed: [], before: null, after: null })));
          if (posted.length === 0) continue;
          const out = await undoOpening(hana, String(run.id), posted);
          if (!out.ok) throw new Error(JSON.stringify(out.refusal));
          expect(out.value.refused).toEqual([]);
          undone = true;
        }
        expect(undone).toBe(true);
        expect((await mine("leave_requests", co.carl)).filter((r) => r["status"] === "approved")).toEqual([]);
      });

      it("is HR's alone", async () => {
        const { desk } = await deskOf(co.alice.caller);
        const out = await previewOpening(desk, { goLive: GO_LIVE, file: null, balances: [{ employee_id: co.alice.employeeId, left: 1000 }], agreed: [] });
        expect(out.ok).toBe(false);
      });
    });
  });
});

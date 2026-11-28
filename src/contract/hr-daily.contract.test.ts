/**
 * THE MORNING JOB'S FOLLOW-UPS ON THE REAL ROUTES (T07; leave.md §3.5,
 * B14-B16; M03, M11, M12, M17).
 *
 * The screen's own read (`screens/hr/followups/reads.ts`) runs through
 * `AdminiumDesk` over Hana's session. The job is the engine's own
 * `leave.daily`, on its own schedule: the contract moves the server's clock to
 * a minute before six in Sheffield and lets the hourly round come, as it does
 * on an install. Before it: Bob's request waits past its two days, Alice's
 * sick report runs out, Mia hands her decisions to Carl from that morning, and
 * Cora's last day is that day. After it: HR reads each, and what moves on next.
 * SOURCE engines; the meta store (the job, its schedule) is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { seenOf } from "../desk/screens/home/model.ts";
import { readFollowUps } from "../desk/screens/hr/followups/reads.ts";
import { announce, postLeaving, readLeaving, saveCase } from "../desk/screens/hr/leaving/reads.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the follow-ups contract must run here, and cannot: ${why}`);

const DB = "lane_f_daily";
/** Friday 20 November 2026: the morning the job runs. Sheffield is on UTC in November. */
const MORNING = "2026-11-20";
const KINDS = ["waited", "still-off", "covering", "days-owed"];

describe.skipIf(why !== null)(`the morning job's follow-ups, on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      const desk = async (who: Person) => (await deskOf(who.caller)).desk;
      const daily = async () => (await stand.rows("notices")).filter((n) => KINDS.includes(String(n["kind"])));

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 240 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        // Bob asks on Tuesday: two working days later it has waited too long.
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const bob = await desk(co.bob);
        const asked = await bob.leave.request({ employee_id: co.bob.employeeId, leave_type_id: annual["id"], first_day: "2026-12-14", last_day: "2026-12-15", first_part: "full", last_part: "full" } as never, `${co.bob.employeeId}-daily-waited-key-0001`);
        if (!asked.ok) throw new Error(`request: ${JSON.stringify(asked.refusal)}`);
        // Alice is off sick from Tuesday, for the day she reported.
        const sick = await (await desk(co.alice)).leave.sick({ first_day: "2026-11-17", first_part: "full", client_key: `${co.alice.employeeId}-daily-sick-key-0001` });
        if (!sick.ok) throw new Error(`sick: ${JSON.stringify(sick.refusal)}`);
        // Mia hands her decisions to Carl from Friday, and to Hana the week after.
        const mia = await desk(co.mia);
        for (const [cover, from, to] of [[co.carl, MORNING, "2026-11-24"], [co.hana, "2026-11-25", "2026-11-26"]] as const) {
          const out = await mia.leave.coverSet({ for_user_id: co.mia.userId, cover: { employee: cover.employeeId }, from_day: from, to_day: to });
          if (!out.ok) throw new Error(`cover: ${JSON.stringify(out.refusal)}`);
        }
        // Cora leaves on Friday: announced and posted now.
        const made = await saveCase(hana, co.cora.employeeId, null, { lastDay: MORNING, reason: "resigned" });
        if (made === null || !made.ok) throw new Error(`case: ${JSON.stringify(made)}`);
        const announced = await announce(hana, (await readLeaving(hana, co.cora.employeeId))!);
        if (!announced.ok) throw new Error(`announce: ${JSON.stringify(announced.refusal)}`);
        const posted = await postLeaving(hana, co.cora.employeeId, MORNING, false);
        if (!posted.ok) throw new Error(`post: ${JSON.stringify(posted.refusal)}`);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("has nothing to follow up before the round, and a cover starting on Friday is shown untold", async () => {
        expect(await daily()).toEqual([]);
        const f = await readFollowUps(hana, "2026-11-17");
        expect([f.waited, f.stillOff, f.owed]).toEqual([[], [], []]);
        // Hana's, from the 25th, is more than a week away.
        const real = f.covering.filter((c) => c.cover.endsWith(" Real"));
        expect(real.map((c) => [c.cover, c.forName, c.from, c.when, c.toldAt])).toEqual([["Carl Real", "Mia Real", MORNING, "soon", null]]);
      });

      it("runs at six on Friday morning in Sheffield and writes each follow-up once (B14-B16)", { timeout: 300_000 }, async () => {
        await stand.server.setClock(Date.parse(`${MORNING}T05:59:20Z`));
        await until(async () => {
          const kinds = new Set((await daily()).map((n) => String(n["kind"])));
          return KINDS.every((k) => kinds.has(k)) ? true : undefined;
        }, "the morning round to write all four kinds", 240_000);
      });

      it("shows Bob's request gone up to the next person, Alice asked if she is still off, Carl told he covers, Cora told what she is owed", async () => {
        const f = await readFollowUps(hana, MORNING);
        expect(f.waited.map((w) => [w.person, w.first, w.last])).toEqual([["Bob Real", "2026-12-14", "2026-12-15"]]);
        // The next person up from Mia is Carl, who leads her (decidersOf).
        expect(f.waited[0]!.told).toContain("Carl Real");
        expect(f.waited[0]!.wentUpAt.slice(0, 10)).toBe(MORNING);
        expect(f.stillOff.map((s) => [s.person, s.first, s.askedAbout, s.state])).toEqual([["Alice Real", "2026-11-17", "2026-11-17", "unanswered"]]);
        const carl = f.covering.find((c) => c.cover === "Carl Real")!;
        expect([carl.forName, carl.when, carl.toldAt?.slice(0, 10)]).toEqual(["Mia Real", "today", MORNING]);
        expect(f.covering.find((c) => c.cover === "Hana Real")).toMatchObject({ when: "soon", toldAt: null });
        expect(f.owed.map((o) => [o.person, o.lastDay])).toEqual([["Cora Real", MORNING]]);
        expect(Number.isInteger(f.owed[0]!.difference)).toBe(true);
        expect(["sent", "going", "failed", "none"]).toContain(f.owed[0]!.mail);
      });

      it("moves Alice on once she answers that she is still off", async () => {
        const alice = await desk(co.alice);
        const report = (await alice.rows("leave_requests")).find((r) => r["status"] === "reported")!;
        // One day at a time: Wednesday, the day after the one she reported.
        const out = await alice.leave.sickExtend(report.id, "2026-11-18", seenOf(report));
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const f = await readFollowUps(hana, MORNING);
        expect(f.stillOff.map((s) => [s.person, s.state, s.lastNow])).toEqual([["Alice Real", "extended", "2026-11-18"]]);
      });

      it("shows an employee only their own: Alice sees no one else's follow-ups", async () => {
        const f = await readFollowUps(await desk(co.alice), MORNING);
        expect([f.waited, f.owed]).toEqual([[], []]);
        expect(f.stillOff.every((s) => s.person === "Alice Real")).toBe(true);
      });
    });
  });
});

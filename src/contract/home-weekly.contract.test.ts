/**
 * THE WEEKLY TEAM NOTE ON THE DESK (M18, S53, S54; release 2, T12).
 *
 * The engine keeps the weekly note as a `notices` row of kind `weekly` for the
 * manager, mail or no mail. Mia here signed in with a printed slip, so her account's
 * address is a placeholder no mail can reach: Home still lists the note, and
 * opening it reads the same two halves the mail carries (what waits for her,
 * and who of her team is away that week, booked days only, no type). "Mark as
 * read" is the notices route. SOURCE engines: the app's tables on SQLite,
 * Postgres or MySQL; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { weeklyWaiting } from "../desk/screens/home/model.ts";
import { markWeeklyRead, readWeekly, readWeeklyAway } from "../desk/screens/home/reads.ts";
import { readQueue } from "../desk/screens/manager/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { door } from "./door.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the weekly note's desk contract must run here, and cannot: ${why}`);

const DB = "r2_weekly";
const at = (day: string, time: string) => Date.parse(`${day}T${time}:00Z`);
const ZONE = "Europe/London";

describe.skipIf(why !== null)(`the weekly team note on the desk${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let mia: AdminiumDesk;
      let alice: AdminiumDesk;
      let bob: AdminiumDesk;
      let waitingId: string;
      let miaEmail: string | null;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 290 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        [mia, alice, bob] = await Promise.all([co.mia, co.alice, co.bob].map(async (one) => (await deskOf(one.caller)).desk));
        for (const desk of [mia, alice, bob]) await meOf(desk);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const account = ok(await stand.staff.get<{ user?: { email?: string | null }; email?: string | null }>(`/api/v1/users/${co.mia.userId}`));
        miaEmail = account.user?.email ?? account.email ?? null;
        // Tuesday 17 November: Alice's Monday and Tuesday next week, approved; Bob's Thursday and Friday still wait at Mia.
        const leave = door(stand);
        const booked = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-11-23", "2026-11-24");
        expect(ok(await leave.decide(co.mia.caller, booked["id"], "approved")).data.status).toBe("approved");
        waitingId = String((await leave.ask(co.bob.caller, co.bob.employeeId, annual["id"], "2026-11-26", "2026-11-27"))["id"]);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("Mia has no mailbox (a placeholder address), and no note before Friday", async () => {
        // A printed slip gives the account a placeholder no mail can reach.
        expect(miaEmail).toMatch(/@no-mailbox\.invalid$/);
        expect(await readWeekly(mia, co.mia.employeeId, ZONE)).toEqual([]);
      });

      it("lists the note on Friday morning, of next week, for Mia alone", async () => {
        // A day at a time, each person signed in on each (a session left idle for days ends).
        for (const day of ["2026-11-18", "2026-11-19"]) {
          await stand.server.setClock(at(day, "09:00"));
          for (const desk of [mia, alice, bob]) await meOf(desk);
          expect(await readWeekly(mia, co.mia.employeeId, ZONE)).toEqual([]);
        }
        // Friday 20 November, 06:10 in London (Mia's place): the weekly round keeps a note for each manager.
        await stand.server.setClock(at("2026-11-20", "06:10"));
        const notes = await until(async () => {
          const found = await readWeekly(mia, co.mia.employeeId, ZONE);
          return found.length > 0 ? found : undefined;
        }, "Mia's weekly note on the desk", 300_000);
        expect(notes.map((one) => [one.from, one.to])).toEqual([["2026-11-23", "2026-11-29"]]);
        // Alice and Bob lead nobody: nothing for them.
        expect(await readWeekly(alice, co.alice.employeeId, ZONE)).toEqual([]);
        expect(await readWeekly(bob, co.bob.employeeId, ZONE)).toEqual([]);
      }, 400_000);

      it("opens to the two halves of the mail: what waits for her, and who is away that week, with no type", async () => {
        const [note] = await readWeekly(mia, co.mia.employeeId, ZONE);
        const waiting = weeklyWaiting(await readQueue(mia, 1));
        expect(Number(waiting.count)).toBeGreaterThanOrEqual(1);
        expect(waiting.lines.find((one) => one.id === waitingId)).toMatchObject({ first: "2026-11-26", last: "2026-11-27", units: 2000 });
        const away = await readWeeklyAway(mia, note!, co.mia.employeeId);
        // Alice's two booked days, one run; Bob's waiting days are not "away" yet.
        expect(away).toEqual([{ id: co.alice.employeeId, name: "Alice Real", runs: [{ first: "2026-11-23", last: "2026-11-24", part: null }] }]);
        expect(JSON.stringify(away)).not.toMatch(/annual|Annual|Bob/);
      });

      it("marks it read on the notices route, and Home lists it no more", async () => {
        const [note] = await readWeekly(mia, co.mia.employeeId, ZONE);
        const done = await markWeeklyRead(mia, note!);
        expect(done).not.toBeNull();
        expect(await readWeekly(mia, co.mia.employeeId, ZONE)).toEqual([]);
        // Asked again, it is still the first time; nobody else may mark it.
        // (MySQL keeps whole seconds, rounded: its first answer carries the milliseconds the column then rounds away.)
        const again = await markWeeklyRead(mia, note!);
        expect(Math.abs((again?.at ?? 0) - done!.at)).toBeLessThan(1000);
        expect(await markWeeklyRead(alice, note!)).toBeNull();
      });
    });
  });
});

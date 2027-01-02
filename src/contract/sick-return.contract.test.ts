/**
 * BOOKED LEAVE THAT SICKNESS FELL ON, GIVEN BACK (LV1), ON THE REAL ROUTES.
 *
 * Bob and Alice have days off and report sick on them. HR finds both under
 * Follow-ups, opens the sick report's card and gives the days back through the
 * screen's own read and move, each person's rules holding: in Sheffield as it
 * is, in Hamburg only once a certificate is there. Nobody else is offered it.
 * SOURCE engines; the clock is the contract's.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import type { LeaveResult } from "../desk/leave.ts";
import { seenOf } from "../desk/screens/home/model.ts";
import { readFollowUps } from "../desk/screens/hr/followups/reads.ts";
import { decideCard, giveBack, readCard } from "../desk/screens/manager/reads.ts";
import { dayOf } from "../desk/wire.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { num, PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the sick return contract must run here, and cannot: ${why}`);

const DB = "sick_return";
const TUESDAY = "2026-11-17";
const WEDNESDAY = "2026-11-18";
const THURSDAY = "2026-11-19";

const value = <T, C extends string>(result: LeaveResult<T, C>): T => {
  if (!result.ok) throw new Error(`refused: ${result.refusal.wireCode} ${result.refusal.message} ${JSON.stringify(result.refusal.details)}`);
  return result.value;
};
const refusal = <T, C extends string>(result: LeaveResult<T, C>) => {
  if (result.ok) throw new Error(`expected a refusal, got ${JSON.stringify(result.value)}`);
  return result.refusal;
};

describe.skipIf(why !== null)(`booked leave that sickness fell on, on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      const reports: Record<string, string> = {};
      const desk = async (who: Person) => (await deskOf(who.caller)).desk;
      const annualOf = async (who: Person) => {
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        return (await stand.rows("leave_balances")).find((b) => String(b["employee_id"]) === who.employeeId && String(b["leave_type_id"]) === String(annual["id"]) && num(b["year"]) === 2026)!;
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 310 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const mia = await desk(co.mia);
        for (const who of [co.bob, co.alice]) {
          const theirs = await desk(who);
          const asked = value(await theirs.leave.request({ employee_id: who.employeeId, leave_type_id: annual["id"], first_day: WEDNESDAY, last_day: THURSDAY, first_part: "full", last_part: "full" } as never, `${who.employeeId}-sick-return-ask-0001`));
          value(await decideCard(mia, (await readCard(mia, asked.id)).card!, "approved", null, TUESDAY));
          reports[who.employeeId] = value(await theirs.leave.sick({ first_day: TUESDAY, first_part: "full", client_key: `${who.employeeId}-sick-return-key-0001` })).id;
        }
        // Still ill on Wednesday, which was booked: each says so themselves.
        await stand.server.setClock(Date.parse(`${WEDNESDAY}T09:40:00Z`));
        for (const who of [co.bob, co.alice]) {
          const theirs = await desk(who);
          value(await theirs.leave.sickExtend(reports[who.employeeId]!, WEDNESDAY, seenOf((await theirs.row("leave_requests", reports[who.employeeId]!))!)));
        }
        // Bob works under the German rules.
        const hamburg = (await stand.rows("locations")).find((l) => l["name"] === "Hamburg")!;
        await stand.patch("employees", co.bob.employeeId, { location_id: hamburg["id"] });
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("shows HR each report that fell on booked days, and the people themselves nothing to give", async () => {
        const lost = (await readFollowUps(hana, WEDNESDAY)).lost.filter((l) => l.person.endsWith(" Real"));
        expect(lost.map((l) => [l.person, l.requestId, l.days]).sort()).toEqual([
          ["Alice Real", reports[co.alice.employeeId], [WEDNESDAY]],
          ["Bob Real", reports[co.bob.employeeId], [WEDNESDAY]],
        ]);
        const own = await readCard(await desk(co.bob), reports[co.bob.employeeId]!);
        expect([own.card?.as, own.back]).toEqual(["person", null]);
      });

      it("offers it to HR alone: the manager's card has none, and the server refuses them", async () => {
        const mia = await desk(co.mia);
        const theirs = await readCard(mia, reports[co.alice.employeeId]!);
        expect([theirs.card?.as, theirs.back]).toEqual(["manager", null]);
        const { back } = await readCard(hana, reports[co.alice.employeeId]!);
        for (const who of [mia, await desk(co.alice)]) expect(refusal(await giveBack(who, theirs.card!, back!.ids, true)).code).toBe("LEAVE_NOT_DECIDER");
      });

      it("gives the day back in Sheffield without asking for a certificate, and the day is in the balance again", async () => {
        const before = num((await annualOf(co.alice))["left"]);
        const { card, back } = await readCard(hana, reports[co.alice.employeeId]!);
        expect([back?.open, back?.given, back?.certificate]).toEqual([[WEDNESDAY], [], false]);
        value(await giveBack(hana, card!, back!.ids, false));
        expect(num((await annualOf(co.alice))["left"]) - before).toBe(1000);
        expect((await stand.rows("sick_records")).filter((r) => String(r["request_id"]) === reports[co.alice.employeeId] && r["certificate_on"] !== null)).toEqual([]);
      });

      it("waits for the certificate under the German rules, and keeps only the day it was ticked", async () => {
        const { card, back } = await readCard(hana, reports[co.bob.employeeId]!);
        expect([back?.open, back?.certificate]).toEqual([[WEDNESDAY], true]);
        expect(refusal(await giveBack(hana, card!, back!.ids, false)).code).toBe("LEAVE_CERTIFICATE");
        value(await giveBack(hana, card!, back!.ids, true));
        const kept = (await stand.rows("sick_records")).find((r) => String(r["request_id"]) === reports[co.bob.employeeId])!;
        expect([dayOf(kept["certificate_on"]), kept["note"] ?? null, kept["follow_up_on"] ?? null]).toEqual([WEDNESDAY, null, null]);
        const told = (await stand.rows("notices")).filter((n) => n["person_user_id"] === co.bob.userId && n["kind"] === "returned");
        expect(told).toHaveLength(1);
      });

      it("says what was given back already, refuses a second press from an old screen, and leaves Follow-ups empty", async () => {
        const { card, back } = await readCard(hana, reports[co.bob.employeeId]!);
        expect([back?.ids, back?.open, back?.given, back?.certificate]).toEqual([[], [], [WEDNESDAY], false]);
        const given = (await stand.rows("leave_days")).filter((d) => String(d["employee_id"]) === co.bob.employeeId && d["state"] === "displaced").map((d) => d["id"] as number);
        const again = refusal(await giveBack(hana, card!, given, true));
        expect([again.code, (again.details["fields"] as Record<string, { code: string }>)["day_ids"]?.code]).toEqual(["VALIDATION_FAILED", "not-displaced"]);
        expect((await readFollowUps(hana, WEDNESDAY)).lost.filter((l) => l.person.endsWith(" Real"))).toEqual([]);
      });
    });
  });
});

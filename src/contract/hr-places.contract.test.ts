/**
 * PLACES AND DAYS ON THE REAL ROUTES, WITH HOLIDAY CALENDARS (T07 D44, D45,
 * D52's trigger; T10 CR-HOL-2; lane D's `addOns.suggests`, HR's `tables`
 * grant on `holidays` and `days.holiday_id`).
 *
 * Holiday Calendars is attached beside People on every stand (packed from the
 * add-ons checkout, `ADD_ONS_REPO`). Hana (HR) reads its public holidays
 * through her desk (`screens/hr/places/reads.ts`, the screen's own reads):
 * the sample's Sheffield and Hamburg lack none of theirs; a new place's year
 * is filled in one tap, each day naming its holiday, and never twice; a day
 * HR types names none and can be taken off; confirming 2028 for Hamburg
 * keeps its Reformationstag; a company day on a booked day moves what the
 * recount finds. Nobody but HR reads the holidays or writes a day.
 * Organisation (D47, P2b-F14): the sample's five departments and 46
 * positions; a department added with its lead and renamed, a position added
 * and renamed, then removed once nothing names them (Found 30, lane D's grant); nobody else changes them.
 * SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { moving } from "../desk/screens/hr/recount/model.ts";
import { preview } from "../desk/screens/hr/recount/reads.ts";
import { carriedDays, daysOf, holidaysFor, missingHolidays, namesASet, setsForCountry, setsOf } from "../desk/screens/hr/places/model.ts";
import { addDay, fillYear, readHolidays, readPlaces, removeDay, useCalendar } from "../desk/screens/hr/places/reads.ts";
import { mayRemoveDepartment, mayRemovePosition } from "../desk/screens/hr/org/model.ts";
import { addPosition, readOrganisation, removeDepartment, removePosition, renamePosition, saveDepartment } from "../desk/screens/hr/org/reads.ts";
import { placeRow } from "../desk/screens/hr/start/model.ts";
import { addPlace, confirmYear } from "../desk/screens/hr/start/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import type { Row } from "../desk/wire.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`Places and days' contract must run here, and cannot: ${why}`);

const DB = "lane_f_places";
const key = (value: unknown) => String(value);
const day = (value: unknown) => String(value).slice(0, 10);

describe.skipIf(why !== null)(`places and days, with Holiday Calendars${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let leeds: Row;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 260 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("reads the add-on's public holidays through HR's desk, and finds the sample's places lack none (D44)", async () => {
        const r = await readPlaces(hana);
        expect(r.holidays).not.toBeNull();
        const england = r.holidays!.filter((h) => h.country === "GB" && h.region === "england-and-wales");
        expect(england.filter((h) => h.day.startsWith("2026-")).map((h) => h.day)).toContain("2026-12-25");
        for (const name of ["Sheffield", "Remote (England)"]) {
          const place = r.places.find((p) => p["name"] === name)!;
          expect(namesASet(place, setsOf(r.holidays!)), name).toBe(true);
          for (const year of [2026, 2027]) {
            expect(holidaysFor(place, r.holidays!, year), `${name} ${String(year)}`).toHaveLength(8);
            expect(missingHolidays(place, r.holidays!, r.days, year).map((h) => h.name), `${name} ${String(year)}`).toEqual([]);
          }
        }
        // Hamburg keeps the day the national list doesn't have, typed by HR.
        const hamburg = r.places.find((p) => p["name"] === "Hamburg")!;
        expect(daysOf(r.days, hamburg.id, 2026).filter((d) => d["kind"] === "company").map((d) => [day(d["day"]), d["source"]])).toEqual([["2026-10-31", "typed by HR"]]);
      });

      // Found 34 (S43 d): the sample's Hamburg names Germany's one national set (`region: null`, lane D's `83142fc`).
      it("finds the sample's Hamburg naming the add-on's German calendar (S43 d)", async () => {
        const r = await readPlaces(hana);
        const hamburg = r.places.find((p) => p["name"] === "Hamburg")!;
        expect(namesASet(hamburg, setsOf(r.holidays!))).toBe(true);
      });

      it("points a place that names no calendar at one of its country's, and its days follow (S43 d)", async () => {
        const koeln = (await stand.create("locations", { name: `Köln ${engine}`, country: "DE", region: "NW", time_zone: "Europe/Berlin" })) as Row;
        let r = await readPlaces(hana);
        expect(namesASet(koeln, setsOf(r.holidays!))).toBe(false);
        expect(holidaysFor(koeln, r.holidays!, 2026)).toEqual([]);
        expect(setsForCountry("DE", setsOf(r.holidays!))).toEqual([{ country: "DE", region: null }]);
        const out = await useCalendar(hana, koeln, { country: "DE", region: null });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value["region"]).toBeNull();
        r = await readPlaces(hana);
        const now = r.places.find((p) => key(p.id) === key(koeln.id))!;
        expect(namesASet(now, setsOf(r.holidays!))).toBe(true);
        expect(holidaysFor(now, r.holidays!, 2026).map((h) => h.day)).toContain("2026-12-25");
      });

      it("fills a new place's year in one tap, each day naming its holiday, and never twice", async () => {
        const made = await addPlace(hana, { name: `Leeds ${engine}`, country: "GB", code: "", region: "", zone: "Europe/London", groupId: "" });
        if (!made.ok) throw new Error(JSON.stringify(made.refusal));
        leeds = made.value;
        expect(placeRow({ name: "x", country: "GB", code: "", region: "", zone: "Europe/London", groupId: "" })["region"]).toBe(leeds["region"]);
        const r = await readPlaces(hana);
        const want = missingHolidays(leeds, r.holidays!, r.days, 2027);
        expect(want).toHaveLength(8);
        const out = await fillYear(hana, leeds, r.holidays!, r.days, 2027);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.filter((m) => m.ok)).toHaveLength(8);
        const days = (await stand.rows("days")).filter((d) => key(d["location_id"]) === key(leeds.id));
        expect(days.map((d) => [day(d["day"]), key(d["holiday_id"]), d["kind"], d["source"]]).sort()).toEqual(want.map((h) => [h.day, h.id, "holiday", "holiday-calendars"]).sort());
        // Again: the calendar lacks nothing, so nothing is written.
        const again = await readPlaces(hana);
        const twice = await fillYear(hana, leeds, again.holidays!, again.days, 2027);
        expect(twice).toEqual({ ok: true, value: [] });
        expect((await stand.rows("days")).filter((d) => key(d["location_id"]) === key(leeds.id))).toHaveLength(8);
      });

      it("takes a day HR types, naming no holiday, and takes it off again", async () => {
        const out = await addDay(hana, leeds.id, { name: "Summer shutdown", day: "2027-07-30", kind: "company" });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect([out.value["holiday_id"], out.value["source"], out.value["kind"]]).toEqual([null, "typed by HR", "company"]);
        const gone = await removeDay(hana, out.value.id);
        expect(gone.ok).toBe(true);
        expect((await stand.rows("days")).some((d) => key(d.id) === key(out.value.id))).toBe(false);
      });

      it("confirms 2028 for Hamburg, keeping the Reformationstag HR typed in 2027 (D45)", async () => {
        const r = await readPlaces(hana);
        const hamburg = r.places.find((p) => p["name"] === "Hamburg")!;
        const carried = carriedDays(r.days, hamburg.id, 2028);
        expect(carried).toEqual([{ name: "Reformationstag", day: "2028-10-31", was: "2027-10-31" }]);
        const kept = await addDay(hana, hamburg.id, { name: carried[0]!.name, day: carried[0]!.day, kind: "company" });
        if (!kept.ok) throw new Error(JSON.stringify(kept.refusal));
        const confirmed = await confirmYear(hana, key(hamburg.id), 2028);
        if (!confirmed.ok) throw new Error(JSON.stringify(confirmed.refusal));
        const year = (await stand.rows("calendar_years")).find((y) => key(y["location_id"]) === key(hamburg.id) && Number(y["year"]) === 2028)!;
        expect(year["confirmed_by"]).toBe(co.hana.userId);
        expect(carriedDays((await readPlaces(hana)).days, hamburg.id, 2028)).toEqual([]);
      });

      it("moves what the recount finds once a company day lands on booked leave (D52's trigger)", async () => {
        const { desk } = await deskOf(co.alice.caller);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const asked = await desk.leave.request({ employee_id: co.alice.employeeId, leave_type_id: annual["id"], first_day: "2026-12-21", last_day: "2026-12-23", first_part: "full", last_part: "full" } as never, `${co.alice.employeeId}-2026-12-21-places-key-long-enough`);
        if (!asked.ok) throw new Error(JSON.stringify(asked.refusal));
        const sheffield = (await readPlaces(hana)).places.find((p) => p["name"] === "Sheffield")!;
        const before = await preview(hana, "recount", 2026, "");
        if (!before.ok) throw new Error(JSON.stringify(before.refusal));
        expect(moving(before.value.lines).some((l) => l.person === co.alice.employeeId)).toBe(false);
        const added = await addDay(hana, sheffield.id, { name: "Christmas shutdown", day: "2026-12-23", kind: "company" });
        if (!added.ok) throw new Error(JSON.stringify(added.refusal));
        const after = await preview(hana, "recount", 2026, "Christmas shutdown (Wed 23 Dec) added to Sheffield's calendar.");
        if (!after.ok) throw new Error(JSON.stringify(after.refusal));
        const alice = moving(after.value.lines).find((l) => l.person === co.alice.employeeId);
        expect(alice).toBeDefined();
        expect(alice!.after).toBeLessThan(alice!.before);
        ok(await removeDay(hana, added.value.id));
      });

      it("reads the sample's organisation as the comp's D47 counts it: 5 departments, 46 positions", async () => {
        const r = await readOrganisation(hana);
        expect(r.departments).toHaveLength(5);
        expect(r.departments.reduce((n, d) => n + d.positions.length, 0)).toBe(46);
        // Every sample department has its lead, and none can be removed while it has positions.
        expect(r.departments.every((d) => d.lead !== null && !mayRemoveDepartment(d))).toBe(true);
        expect(r.departments.flatMap((d) => d.positions).some((p) => p.held > 0 && !mayRemovePosition(p))).toBe(true);
      });

      it("adds a department with its lead and a position in it, and renames it (D47, P2b-F14)", async () => {
        const made = await saveDepartment(hana, null, { id: null, name: `Kiln ${engine}`, lead: co.hana.userId });
        if (made === null || !made.ok) throw new Error(JSON.stringify(made));
        expect([made.value["name"], made.value["lead"]]).toEqual([`Kiln ${engine}`, co.hana.userId]);
        let kiln = (await readOrganisation(hana)).departments.find((d) => d.id === key(made.value.id))!;
        expect([kiln.leadName, kiln.people, kiln.positions]).toEqual(["Hana Real", 0, []]);
        // Nothing changed: nothing sent.
        expect(await saveDepartment(hana, kiln, { id: kiln.id, name: kiln.name, lead: kiln.lead ?? "" })).toBeNull();
        const renamedDept = await saveDepartment(hana, kiln, { id: kiln.id, name: `Kiln room ${engine}`, lead: kiln.lead ?? "" });
        if (renamedDept === null || !renamedDept.ok) throw new Error(JSON.stringify(renamedDept));
        const position = await addPosition(hana, kiln, "Glazer");
        if (!position.ok) throw new Error(JSON.stringify(position.refusal));
        const renamed = await renamePosition(hana, key(position.value.id), "Glazer", "Kiln glazer");
        if (!renamed.ok) throw new Error(JSON.stringify(renamed.refusal));
        kiln = (await readOrganisation(hana)).departments.find((d) => d.id === kiln.id)!;
        expect([kiln.name, kiln.positions.map((p) => [p.name, p.held])]).toEqual([`Kiln room ${engine}`, [["Kiln glazer", 0]]]);
        expect(mayRemoveDepartment(kiln)).toBe(false);
        // HR's role holds the delete on both (Found 30), so the screen offers Remove where nothing names the row (F-D66).
        expect([hana.who().can("positions", "delete"), hana.who().can("departments", "delete")]).toEqual([true, true]);
      });

      // Found 30 (P2b-F14 "add, rename and remove"): HR deletes either once nothing names it (lane D's `2ea6b70`).
      it("removes a position nobody holds, then its empty department, and keeps one still named (P2b-F14)", async () => {
        const made = await saveDepartment(hana, null, { id: null, name: `Spare ${engine}`, lead: co.hana.userId });
        if (made === null || !made.ok) throw new Error(JSON.stringify(made));
        let spare = (await readOrganisation(hana)).departments.find((d) => d.id === key(made.value.id))!;
        const position = await addPosition(hana, spare, "Spare hand");
        if (!position.ok) throw new Error(JSON.stringify(position.refusal));
        expect((await removePosition(hana, key(position.value.id))).ok).toBe(true);
        spare = (await readOrganisation(hana)).departments.find((d) => d.id === spare.id)!;
        expect(mayRemoveDepartment(spare)).toBe(true);
        expect((await removeDepartment(hana, spare)).ok).toBe(true);
        expect((await readOrganisation(hana)).departments.some((d) => d.id === spare.id)).toBe(false);
        // A held position is refused by the engine, and stays.
        const held = (await readOrganisation(hana)).departments.flatMap((d) => d.positions).find((p) => p.held > 0)!;
        const refused = await removePosition(hana, held.id);
        expect(refused.ok).toBe(false);
        if (!refused.ok) expect(refused.refusal.status).toBe(409);
        expect((await readOrganisation(hana)).departments.flatMap((d) => d.positions).some((p) => p.id === held.id)).toBe(true);
      });

      it("lets nobody but HR change the organisation", async () => {
        for (const person of [co.alice, co.mia]) {
          const { desk } = await deskOf(person.caller);
          const out = await saveDepartment(desk, null, { id: null, name: `Not theirs ${person.employeeId}`, lead: co.hana.userId });
          expect(out === null || !out.ok, person.employeeId).toBe(true);
        }
        expect((await stand.rows("departments")).some((d) => String(d["name"]).startsWith("Not theirs"))).toBe(false);
      });

      it("lets nobody but HR read the holidays or put a day on a calendar", async () => {
        const place = (await stand.rows("locations")).find((l) => l["name"] === "Sheffield")! as Row;
        for (const person of [co.alice, co.mia, co.sue, co.cora]) {
          const { desk } = await deskOf(person.caller);
          const read = await readHolidays(desk).then(
            (rows) => (rows === null ? "none" : rows.length === 0 ? "empty" : "read"),
            () => "refused",
          );
          expect(["none", "refused", "empty"], person.employeeId).toContain(read);
          const out = await addDay(desk, place.id, { name: "Not mine", day: "2026-12-31", kind: "company" });
          expect(out.ok, person.employeeId).toBe(false);
        }
      });
    });
  });
});

function ok<T>(out: { ok: boolean; value?: T }): T | undefined {
  if (!out.ok) throw new Error("refused");
  return out.value;
}

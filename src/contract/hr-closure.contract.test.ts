/**
 * A COMPANY CLOSURE ON THE REAL ROUTES (T07: D46; leave.md B12; R4).
 *
 * The screen's own reads and writes (`screens/hr/closure/reads.ts`) run
 * through `AdminiumDesk` over Hana's session. HR puts the closure's days on
 * Sheffield's calendar (`days`, kind `company`), previews the engine's
 * `closure` run for 2026, and books it: each person's half days come out of
 * annual leave. Sue, who starts on 7 December, has too few days: HR first
 * leaves her out (her line is never posted), then takes the rest from 2027
 * (lent, and told), then takes that back. The closure runs over Christmas:
 * only days each person would have worked are charged, never a public
 * holiday nor a day off in their pattern (S38 b).
 * SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { chosen, formProblems, open, posted, short, toApply } from "../desk/screens/hr/closure/model.ts";
import { addClosure, bookClosure, previewClosure, readLatestClosure, readSetup, removeClosure, undoClosure } from "../desk/screens/hr/closure/reads.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's closure contract must run here, and cannot: ${why}`);

const DB = "lane_f_closure";
/** Thu 24 to Thu 31 Dec 2026: Christmas Day (Fri 25) and Boxing Day's substitute (Mon 28) are Sheffield's public holidays. */
const FORM = { first: "2026-12-24", last: "2026-12-31", name: "Christmas closure" };
/** What a Monday-to-Friday week works of it, and what a Monday-to-Wednesday one does. */
const FULL_TIME = ["2026-12-24", "2026-12-29", "2026-12-30", "2026-12-31"];
const MON_TO_WED = ["2026-12-29", "2026-12-30"];
const halves = (days: readonly string[]) => days.flatMap((d) => [[d, "am", "approved"], [d, "pm", "approved"]]);

describe.skipIf(why !== null)(`a company closure, on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let sheffield: string;
      let pat: Person;
      const closureDays = async (person: Person) => (await stand.rows("leave_days")).filter((d) => String(d["employee_id"]) === person.employeeId && d["kind"] === "closure");

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 210 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        sheffield = String((await stand.rows("locations")).find((l) => l["name"] === "Sheffield")!["id"]);
        // A part-timer on Monday to Wednesday, with no account: the run counts their pattern, not the calendar.
        const pattern = (await stand.rows("work_patterns")).find((p) => p["name"] === "Monday, Tuesday, Wednesday")!;
        const position = (await stand.rows("positions"))[0]!;
        const row = await stand.create("employees", { name: "Pat Real", position_id: position["id"], location_id: sheffield, manager_id: co.mia.employeeId, listed: true });
        await stand.create("employment", { employee_id: row["id"], start_date: "2024-01-08", status: "active" });
        await stand.create("employment_terms", { employee_id: row["id"], valid_from: "2024-01-08", pattern_id: pattern["id"], share: 600, location_id: sheffield });
        pat = { ...co.carl, employeeId: String(row["id"]) };
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("puts the closure's days on the place's calendar, one row a day, and refuses them twice", async () => {
        const setup = await readSetup(hana);
        expect(setup.confirmed.has(`${sheffield}:2026`)).toBe(true);
        expect(formProblems({ ...FORM, locationId: sheffield }, setup.days)).toEqual([]);
        const out = await addClosure(hana, setup.days, { ...FORM, locationId: sheffield });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        // The holidays already on the calendar stay as they are: six new days, the weekend's included.
        expect(out.value.map((m) => m.ok)).toEqual([true, true, true, true, true, true]);
        const added = (await readSetup(hana)).days.filter((d) => String(d["location_id"]) === sheffield && d["kind"] === "company" && String(d["day"]).slice(0, 10) >= FORM.first && String(d["day"]).slice(0, 10) <= FORM.last);
        expect(added.map((d) => String(d["day"]).slice(0, 10)).sort()).toEqual(["2026-12-24", "2026-12-26", "2026-12-27", "2026-12-29", "2026-12-30", "2026-12-31"]);
        const after = await readSetup(hana);
        expect(after.closures.filter((c) => String(c.locationId) === sheffield && c.first === FORM.first)).toEqual([expect.objectContaining({ name: FORM.name, last: FORM.last, ids: expect.any(Array) })]);
        expect(formProblems({ ...FORM, locationId: sheffield }, after.days)).toEqual(["taken"]);
        const { desk } = await deskOf(co.alice.caller);
        expect((await hrOfDesk(desk).create("days", { location_id: sheffield, day: "2026-12-28", name: "Mine", kind: "company" })).ok).toBe(false);
      });

      it("previews who uses days and who would go short, leaving the sample out (R4, S27 d)", async () => {
        const out = await previewClosure(hana, 2026);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const using = open(out.value.lines);
        const names = using.map((l) => l.name).sort();
        expect(names).toEqual(["Alice Real", "Bob Real", "Carl Real", "Cora Real", "Hana Real", "Hazel Real", "Mia Real", "Pat Real", "Rex Real", "Sue Real"]);
        // S38 b: the working days only. No weekend, no public holiday, and for Pat no Thursday.
        const carl = using.find((l) => l.name === "Carl Real")!;
        expect([[...new Set(carl.days.map((d) => d.day))].sort(), carl.units, carl.shortBy, carl.nextYear]).toEqual([FULL_TIME, 4000, 0, null]);
        expect(carl.days.every((d) => d.name === FORM.name)).toBe(true);
        const part = using.find((l) => l.name === "Pat Real")!;
        expect([[...new Set(part.days.map((d) => d.day))].sort(), part.units]).toEqual([MON_TO_WED, 2000]);
        // Sue starts on 7 December: her 2026 is a few days only.
        expect(short(out.value.lines).map((l) => [l.name, l.nextYear])).toEqual([["Sue Real", 2027]]);
        expect(out.value.sampleSkipped).toBeGreaterThan(0);
        expect(chosen(out.value.lines, {})).toBe(false);
      });

      it("books it for everyone with enough, and leaves Sue out by not posting her line", async () => {
        const read = (await readLatestClosure(hana, 2026))!;
        const sue = short(read.lines)[0]!;
        const lines = toApply(read.lines, { [sue.id]: "out" });
        expect(lines.length).toBe(9);
        const out = await bookClosure(hana, read.run.id, lines, () => {}, 3);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect([out.value.done, out.value.failed, out.value.changed]).toEqual([9, [], []]);
        const booked = async (person: Person) => (await closureDays(person)).map((d) => [String(d["day"]).slice(0, 10), d["part"], d["state"]]).sort();
        expect(await booked(co.carl)).toEqual(halves(FULL_TIME));
        expect(await booked(pat)).toEqual(halves(MON_TO_WED));
        expect(await closureDays(co.sue)).toEqual([]);
        const after = (await readLatestClosure(hana, 2026))!;
        expect(posted(after.lines).length).toBe(9);
        expect(after.lines.find((l) => l.id === sue.id)!.outcome).toBe("previewed");
      });

      it("then takes Sue's rest from 2027, lent and told, and takes it back", async () => {
        const read = (await readLatestClosure(hana, 2026))!;
        const sue = read.lines.find((l) => l.name === "Sue Real")!;
        const out = await bookClosure(hana, read.run.id, toApply(read.lines, { [sue.id]: "lend" }));
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.failed).toEqual([]);
        expect((await closureDays(co.sue)).length).toBe(2 * FULL_TIME.length);
        const lots = (await stand.rows("leave_lots")).filter((l) => String(l["employee_id"]) === co.sue.employeeId);
        expect(lots.some((l) => Number(l["source_year"]) === 2026 && Number(l["amount"]) === sue.shortBy)).toBe(true);
        const entries = await stand.rows("leave_entries");
        expect(entries.some((e) => e["kind"] === "advance" && Number(e["out_units"]) > 0)).toBe(true);
        const undone = await undoClosure(hana, read.run.id, [sue]);
        if (!undone.ok) throw new Error(JSON.stringify(undone.refusal));
        expect(undone.value.undone).toEqual([sue.id]);
        expect((await closureDays(co.sue)).filter((d) => d["state"] === "approved")).toEqual([]);
        expect((await stand.rows("leave_entries")).filter((e) => e["kind"] === "advance" && String(e["lot_id"]) !== "" && lots.some((l) => String(l["id"]) === String(e["lot_id"])))).toEqual([]);
      });

      it("finds nothing more to book once the days are held, and refuses an employee's run", async () => {
        const again = await previewClosure(hana, 2026);
        if (!again.ok) throw new Error(JSON.stringify(again.refusal));
        expect(open(again.value.lines).map((l) => l.name)).toEqual(["Sue Real"]);
        const { desk } = await deskOf(co.alice.caller);
        const out = await previewClosure(desk, 2026).catch((error: unknown) => ({ ok: false as const, error }));
        expect(out.ok).toBe(false);
      });

      it("takes a closure nobody is booked on off the calendar", async () => {
        const setup = await readSetup(hana);
        const out = await addClosure(hana, setup.days, { locationId: sheffield, first: "2027-01-04", last: "2027-01-04", name: "Stock take" });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const closure = (await readSetup(hana)).closures.find((c) => c.name === "Stock take")!;
        const removed = await removeClosure(hana, closure);
        if (!removed.ok) throw new Error(JSON.stringify(removed.refusal));
        expect((await readSetup(hana)).closures.some((c) => c.name === "Stock take")).toBe(false);
      });
    });
  });
});

function hrOfDesk(desk: AdminiumDesk) {
  if (desk.hr === undefined) throw new Error("no HR door");
  return desk.hr;
}

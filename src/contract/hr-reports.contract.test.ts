/**
 * HR'S REPORTS ON THE REAL ROUTES (T07 F6: D35; A3's accountant's report).
 *
 * The screen's own reads (`screens/hr/reports/reads.ts`) run through
 * `AdminiumDesk` over Hana's session. The accountant's report needs the
 * install's `leave:<app>:report` grant, which the shipped manifest gives HR
 * (lane D's S6). SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { hrOf } from "../desk/screens/hr/people/reads.ts";
import { MIN_GROUP, periodsFor } from "../desk/screens/hr/reports/model.ts";
import { makeReport, readAbsence, readUnread } from "../desk/screens/hr/reports/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { door } from "./door.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { MANIFEST_TEXT } from "./release.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's reports contract must run here, and cannot: ${why}`);

const DB = "lane_f_reports";
const REPORT = "leave:@:report";

describe.skipIf(why !== null)(`HR's reports on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  it("gives HR the accountant's report in the shipped manifest (lane D's S6)", () => {
    const doc = JSON.parse(MANIFEST_TEXT) as { roles: { key: string; permissions: string[] }[] };
    expect(doc.roles.find((r) => r.key === "hr")!.permissions).toContain(REPORT);
  });

  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 150 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const leave = door(stand);
        const booked = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-11-23", "2026-11-24");
        expect(ok(await leave.decide(co.mia.caller, booked["id"], "approved")).data.status).toBe("approved");
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("makes November's report for HR alone, real staff only, and says how many sample lines it left out (D35, S15y)", async () => {
        const november = periodsFor("2026-11-17")[1]!;
        expect(november).toMatchObject({ from: "2026-11-01", to: "2026-11-30" });
        const out = await makeReport(hana, november, { waitMs: 90_000 });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect(out.value.state.status).toBe("ready");
        expect(out.value.state.rowCount).toBeGreaterThanOrEqual(2);
        expect(out.value.url).toBe(`/api/v1/leave/${stand.connectionId}/accountant-report/${out.value.id}/download`);
        const file = await co.hana.caller.get<string>(out.value.url);
        expect(file.status).toBe(200);
        const csv = String(file.body);
        expect(csv).toContain("Alice Real");
        expect(csv).toMatch(/2026-11-23/);
        expect(csv).not.toContain("Gethin Bevan");
        expect(csv).toMatch(/sample people were left out/);
        // The file is the asker's alone: the operator who installed the app cannot open it.
        const other = await stand.staff.get(out.value.url);
        expect([403, 404]).toContain(other.status);
      });

      it("refuses the report to someone without the grant, with the reason the screen names", async () => {
        const { desk } = await deskOf(co.mia.caller);
        const out = await makeReport(desk, periodsFor("2026-11-17")[2]!);
        expect(out.ok).toBe(false);
        if (!out.ok) expect(out.refusal).toMatchObject({ status: 403, reason: "NO_LEAVE_REPORT_ACCESS" });
      });

      it("refuses a period over a year", async () => {
        const out = await hrOf(hana).report.ask("2025-01-01", "2026-06-30");
        expect(out.ok).toBe(false);
        if (!out.ok) expect(out.refusal.code).toBe("VALIDATION_FAILED");
      });

      it("counts who has not read each policy's newest version (D35)", async () => {
        const unread = await readUnread(hana);
        expect(unread.length).toBeGreaterThan(0);
        for (const u of unread) expect(u.unread).toBeLessThanOrEqual(u.audience);
      });

      it("reads annual leave taken by team from the engine, only while the switch is on, never for a group under five (S53)", async () => {
        // Off by default (D35): the engine refuses, and the card says so.
        expect(await readAbsence(hana, "2026-11-17")).toEqual({ off: true });
        const off = await hrOf(hana).absenceByTeam("2026-01-01", "2026-11-17");
        expect(off.ok === false && [off.refusal.status, off.refusal.code]).toEqual([403, "LEAVE_TEAM_REPORT_OFF"]);
        const settings = (await stand.rows("settings"))[0]!;
        await stand.patch("settings", settings.id, { absence_by_team_on: true });
        try {
          const read = await readAbsence(hana, "2026-11-17");
          if (read.off) throw new Error("still off");
          const rows = read.rows;
          expect(rows.length).toBeGreaterThan(0);
          // A withheld team has its people and no figure; every team under five is withheld, never shown.
          for (const team of rows) if (team.people < MIN_GROUP) expect([team.team, team.days, team.withheld]).toEqual([team.team, null, "under5"]);
          for (const team of rows) expect(team.withheld === null).toBe(team.days !== null);
          expect(rows.some((team) => team.days !== null && team.days > 0)).toBe(true);
          // The sample's Finance and People (3 each) are withheld (P5-F9), the order is the teams' own.
          expect(rows.filter((r) => r.withheld !== null).map((r) => r.team).sort()).toEqual(expect.arrayContaining(["Finance", "People"]));
          const keys = rows.map((r) => r.key).filter((k) => k !== "");
          expect(keys).toEqual([...keys].sort());
          // Nobody else reads it: Mia (a manager) and Alice are refused.
          for (const who of [co.mia, co.alice]) {
            const { desk } = await deskOf(who.caller);
            const theirs = await hrOf(desk).absenceByTeam("2026-01-01", "2026-11-17");
            expect(theirs.ok, who.employeeId).toBe(false);
          }
        } finally {
          await stand.patch("settings", settings.id, { absence_by_team_on: false });
        }
      });
    });
  });
});

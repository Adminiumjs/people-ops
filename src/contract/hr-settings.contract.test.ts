/**
 * HR'S SETTINGS ON THE REAL ROUTES (T07 F11: D53), through `AdminiumDesk` over
 * Hana's session. SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { hrOf } from "../desk/screens/hr/people/reads.ts";
import { ABSENCE_SWITCH, formOf, switchOn, SWITCH_COLUMNS } from "../desk/screens/hr/settings/model.ts";
import { barFor, canOpen, sidebarFor } from "../desk/nav.ts";
import { readSettings, readStatement, saveSettings } from "../desk/screens/hr/settings/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's settings contract must run here, and cannot: ${why}`);

describe.skipIf(why !== null)(`HR's settings on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 27 + index * PORTS_PER_ENGINE, "lane_f_settings");
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("saves the company's name, help line and who sees Away, and the desk's people read them", async () => {
        const row = (await readSettings(hana))!;
        expect(row["away_scope"]).toBe("team");
        const before = formOf(row);
        const out = await saveSettings(hana, row, before, { ...before, company: "Foundry", help: "0114 555 0142", away: "everyone", replyTo: "people@foundry-staff.dev" });
        expect(out?.ok).toBe(true);
        const after = (await stand.rows("settings"))[0]!;
        expect(after).toMatchObject({ company_name: "Foundry", help_line: "0114 555 0142", away_scope: "everyone", reply_to: "people@foundry-staff.dev" });
        // Nothing changed: nothing is sent.
        expect(await saveSettings(hana, after as never, formOf(after as never), formOf(after as never))).toBeNull();
        // An employee reads the company's name and help line (the brand and the sign-in page), never writes them.
        const { desk } = await deskOf(co.alice.caller);
        expect((await meOf(desk)).company).toBe("Foundry");
        expect((await readSettings(desk))?.["help_line"]).toBe("0114 555 0142");
        const refused = await saveSettings(desk, after as never, formOf(after as never), { ...formOf(after as never), help: "call me" });
        expect(refused?.ok).toBe(false);
        if (refused !== null && !refused.ok) expect(refused.refusal.status).toBe(403);
      });

      // S27(e), lane D's `5e18f5d`: every e-mail column is checked as an address, and the screen names the field.
      it("refuses a reply-to that is not an address, and keeps the one before", async () => {
        const row = (await readSettings(hana))!;
        const before = formOf(row);
        const out = await saveSettings(hana, row, before, { ...before, replyTo: "not an address" });
        expect(out?.ok).toBe(false);
        if (out !== null && !out.ok) expect(Object.keys((out.refusal.details["fields"] as object | undefined) ?? {})).toContain("reply_to");
        expect((await stand.rows("settings"))[0]!["reply_to"]).toBe("people@foundry-staff.dev");
      });

      // S45: the five switches, saved with the rest; S46: hiding the confidential area deletes nothing.
      it("turns what's switched on, refuses HR the confidential area's, and the desk hides what is off (S45)", async () => {
        const row = (await readSettings(hana))!;
        const before = formOf(row);
        expect(SWITCH_COLUMNS.map((c) => before.on[c])).toEqual([true, true, true, true, false]);
        // Hana (HR) turns Checklists and Company documents off in one save.
        const off = await saveSettings(hana, row, before, { ...before, on: { ...before.on, checklists_on: false, company_documents_on: false } });
        expect(off?.ok).toBe(true);
        const stored = (await stand.rows("settings"))[0]! as never;
        expect([switchOn(stored, "checklists_on"), switchOn(stored, "company_documents_on"), switchOn(stored, "confidential_area_on")]).toEqual([false, false, true]);
        // The desk reads it on its next sign-in: HR's Checklists and Company documents leave the menu; Settings stays.
        const again = (await deskOf(co.hana.caller)).desk;
        const me = await meOf(again);
        expect([...(me.off ?? [])].sort()).toEqual(["checklists", "docs", "first", "handbook"]);
        const roles = again.who().roles;
        expect(sidebarFor(roles, me.off).flatMap((g) => g.views)).not.toEqual(expect.arrayContaining(["checklists"]));
        expect(sidebarFor(roles, me.off).flatMap((g) => g.views)).not.toContain("handbook");
        expect([canOpen("checklists", roles, me.off), canOpen("running", roles, me.off), canOpen("settings", roles, me.off)]).toEqual([false, false, true]);
        expect(barFor(roles, me.off)).toEqual(barFor(roles));
        // Hana can't turn the confidential area: the column is the Confidential role's (and the owner's).
        const fresh = (await readSettings(hana))!;
        const conf = await saveSettings(hana, fresh, formOf(fresh), { ...formOf(fresh), on: { ...formOf(fresh).on, confidential_area_on: false } });
        expect(conf?.ok).toBe(false);
        if (conf !== null && !conf.ok) expect([conf.refusal.status, conf.refusal.code]).toEqual([403, "COLUMN_FORBIDDEN"]);
        // Hazel (HR and Confidential) turns it off with Checklists back on; nothing confidential is deleted.
        const documents = (await stand.rows("confidential_documents")).length;
        const hazel = (await deskOf(co.hazel.caller)).desk;
        await meOf(hazel);
        const seen = (await readSettings(hazel))!;
        const hid = await saveSettings(hazel, seen, formOf(seen), { ...formOf(seen), on: { ...formOf(seen).on, confidential_area_on: false, checklists_on: true } });
        expect(hid?.ok).toBe(true);
        expect((await stand.rows("confidential_documents")).length).toBe(documents);
        const hazelMe = await meOf((await deskOf(co.hazel.caller)).desk);
        expect([...(hazelMe.off ?? [])].sort()).toEqual(["confidential", "docs", "handbook"]);
        // Everything back on, by Hazel, for the cases after.
        const last = (await readSettings(hazel))!;
        expect((await saveSettings(hazel, last, formOf(last), { ...formOf(last), on: { ...formOf(last).on, confidential_area_on: true, company_documents_on: true } }))?.ok).toBe(true);
        expect(formOf((await readSettings(hana))!).on).toEqual(before.on);
      });

      it("shares one Absence by team switch between Settings and Reports (D35, S45)", async () => {
        const row = (await readSettings(hana))!;
        expect(switchOn(row, ABSENCE_SWITCH)).toBe(false);
        // Reports turns the column itself; Settings reads it back on.
        expect((await hrOf(hana).save("settings", row.id as string, { [ABSENCE_SWITCH]: true })).ok).toBe(true);
        const turned = (await readSettings(hana))!;
        expect(formOf(turned).on.absence_by_team_on).toBe(true);
        // And Settings turns it off for Reports.
        expect((await saveSettings(hana, turned, formOf(turned), { ...formOf(turned), on: { ...formOf(turned).on, absence_by_team_on: false } }))?.ok).toBe(true);
        expect(switchOn(await readSettings(hana), ABSENCE_SWITCH)).toBe(false);
        // An employee reads the switch (the desk hides on it) and can't turn it.
        const { desk } = await deskOf(co.alice.caller);
        expect(switchOn(await readSettings(desk), ABSENCE_SWITCH)).toBe(false);
        expect((await hrOf(desk).save("settings", row.id as string, { [ABSENCE_SWITCH]: true })).ok).toBe(false);
      });

      it("reads what this app records, worked out now, in HR's language (D39, S24 e)", async () => {
        const en = await readStatement(hana, "en-US");
        const de = await readStatement(hana, "de-DE");
        if (!en.ok || !de.ok) throw new Error(JSON.stringify(en.ok ? de : en));
        expect(en.value).toMatchObject({ app: "hr", locale: "en-US" });
        expect(de.value.locale).toBe("de-DE");
        expect(en.value.classes.length).toBeGreaterThan(0);
        expect(en.value.server.map((x) => x.key)).toEqual(expect.arrayContaining(["activity-log", "read-log"]));
        const requests = en.value.tables.find((x) => x.ref === "leave_requests")!;
        expect(requests.readers.map((r) => r.role)).toEqual(expect.arrayContaining(["hr-hr"]));
        expect(requests.words.readers).not.toBe("");
        // The same statement, in German words.
        expect(de.value.classes.map((c) => c.key)).toEqual(en.value.classes.map((c) => c.key));
        expect(de.value.classes[0]!.words.keep).not.toBe(en.value.classes[0]!.words.keep);
        // It is the staff's own notice: an employee reads it too.
        const { desk } = await deskOf(co.alice.caller);
        expect((await readStatement(desk, "en-US")).ok).toBe(true);
      });
    });
  });
});

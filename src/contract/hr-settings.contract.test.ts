/**
 * HR'S SETTINGS ON THE REAL ROUTES (T07 F11: D53), through `AdminiumDesk` over
 * Hana's session. SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { formOf } from "../desk/screens/hr/settings/model.ts";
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

/**
 * HR'S SETTINGS ON THE REAL ROUTES (T07 F11: D53), through `AdminiumDesk` over
 * Hana's session. SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { formOf } from "../desk/screens/hr/settings/model.ts";
import { readSettings, saveSettings } from "../desk/screens/hr/settings/reads.ts";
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

      // The engine stores any text in a `semantic: "email"` column today (progress-f, Found 4): a pin that turns red once it checks.
      it.fails("refuses a reply-to that is not an address, and keeps the one before", async () => {
        const row = (await readSettings(hana))!;
        const before = formOf(row);
        const out = await saveSettings(hana, row, before, { ...before, replyTo: "not an address" });
        expect(out?.ok).toBe(false);
        if (out !== null && !out.ok) expect(Object.keys((out.refusal.details["fields"] as object | undefined) ?? {})).toContain("reply_to");
        expect((await stand.rows("settings"))[0]!["reply_to"]).toBe("people@foundry-staff.dev");
      });
    });
  });
});

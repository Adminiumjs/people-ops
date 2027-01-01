/**
 * A NEW COMPANY, WITH NOTHING BUT THE APP.
 *
 * On each engine: installed with Holiday Calendars beside it (packed from the
 * add-ons checkout, `ADD_ONS_REPO`) and no sample, no rule skipped. Every
 * table is there under the app's prefix, empty but for one settings row; the
 * add-on is attached to People and its public holidays are seeded.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SWITCHES } from "../manifest/roles.ts";
import { TABLES } from "../manifest/tables/index.ts";
import { ENGINES, missing, ok, packedAddOnVersion, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, PREFIX, standUp, type Stand } from "./stand.ts";

/** What an install starts with: one settings row, and the types of leave. The sample leaves both alone. */
const SEEDED: Readonly<Record<string, number>> = { settings: 1, leave_types: 5 };

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the install contract must run here, and cannot: ${why}`);

/** Said in the name when the checkout is packed as the release it is about to be. Read only when the contract runs. */
const packed = why === null ? packedAddOnVersion("holiday-calendars") : null;
const REHEARSED = packed?.rehearsed === true ? `(the checkout packed as ${packed.version}, a rehearsal of its release) ` : "";

describe.skipIf(why !== null)(`a new company${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 20 + index * PORTS_PER_ENGINE, "install", { sample: false });
      }, 600_000);

      afterAll(async () => {
        await stand?.server.stop();
      });

      it("makes all 43 tables under the prefix", async () => {
        expect(TABLES).toHaveLength(43);
        const schema = ok(await stand.staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${stand.connectionId}/schema`));
        const names = new Set(schema.model.tables.map((t) => t.name));
        expect(TABLES.map((t) => `${PREFIX}${t.ref}`).filter((name) => !names.has(name))).toEqual([]);
      });

      it("holds only its one settings row, with who sees an absence starting narrow", async () => {
        for (const table of TABLES) expect((await stand.rows(table.ref)).length, table.ref).toBe(SEEDED[table.ref] ?? 0);
        expect((await stand.rows("settings"))[0]?.["away_scope"]).toBe("team");
      }, 120_000);

      it("switches every area on but the Absence by team report (S45)", async () => {
        const row = (await stand.rows("settings"))[0]!;
        expect(SWITCHES.map((ref) => [ref, [true, 1, "1", "t"].includes(row[ref] as never)])).toEqual([
          ["time_in_lieu_on", true],
          ["checklists_on", true],
          ["company_documents_on", true],
          ["confidential_area_on", true],
          ["absence_by_team_on", false],
        ]);
      }, 60_000);

      it(`installs Holiday Calendars ${REHEARSED}beside People, attached to it, its public holidays seeded`, async () => {
        const { addOns } = ok(await stand.staff.get<{ addOns: { key: string; version: string; connectionId: string | null; attachments: { attachedTo: string; enabled: boolean }[] }[] }>("/api/v1/add-ons"));
        const found = addOns.filter((a) => a.key === "holiday-calendars");
        expect(found.map((a) => [a.version, a.connectionId])).toEqual([[packed!.version, stand.connectionId]]);
        expect(found[0]!.attachments.filter((a) => a.enabled).map((a) => a.attachedTo)).toContain("hr");
        const holidays = ok(await stand.staff.get<{ data: { country: string; region: string | null; day: string; name: string }[] }>(`/api/v1/data/${stand.connectionId}/holiday_calendars_holidays?limit=200`)).data;
        expect(holidays.length).toBeGreaterThan(0);
        const england = holidays.filter((h) => h.country === "GB" && h.region === "england-and-wales" && String(h.day).startsWith("2026-12"));
        expect(england.map((h) => [String(h.day).slice(0, 10), h.name])).toEqual([["2026-12-25", "Christmas Day"], ["2026-12-28", "Boxing Day (substitute day)"]]);
      }, 120_000);
    });
  });
});

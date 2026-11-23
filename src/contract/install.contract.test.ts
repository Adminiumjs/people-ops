/**
 * A NEW COMPANY, WITH NOTHING BUT THE APP.
 *
 * On each engine: installed with no add-on and no sample, no rule skipped.
 * Every table is there under the app's prefix, empty but for one settings row.
 * The role words wait for lane B, so nothing here signs in as a role.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables/index.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, PREFIX, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the install contract must run here, and cannot: ${why}`);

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
        for (const table of TABLES) expect((await stand.rows(table.ref)).length, table.ref).toBe(table.ref === "settings" ? 1 : 0);
        expect((await stand.rows("settings"))[0]?.["away_scope"]).toBe("team");
      }, 120_000);
    });
  });
});

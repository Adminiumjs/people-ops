/**
 * HR'S LEAVE RULES ON THE REAL ROUTES (T07 F8: D40-D42, S15g).
 *
 * The screen's own reads and writes (`screens/hr/rules/reads.ts`) run through
 * `AdminiumDesk` over Hana's session (the app's `hr` role alone). SOURCE
 * engines: the app's tables on SQLite, Postgres or MySQL; the meta store is
 * the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { changeFrom, policyRow, unconfirmed } from "../desk/screens/hr/rules/model.ts";
import { hrOf } from "../desk/screens/hr/people/reads.ts";
import { addGroup, changePolicy, confirmDays, readRules } from "../desk/screens/hr/rules/reads.ts";
import { groupLimits } from "../desk/screens/hr/rules/limits.ts";
import { LIMIT_WORDS } from "../desk/hr/limit-words.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's rules contract must run here, and cannot: ${why}`);

const DB = "lane_f_rules";
const TODAY = "2026-11-17";

describe.skipIf(why !== null)(`HR's leave rules on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 9 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("reads the types and each group with its newest policy and places, as HR (D40)", async () => {
        const { types, groups } = await readRules(hana, 2026);
        expect(types.map((t) => t["code"]).sort()).toEqual(["annual", "parental", "sick", "toil", "unpaid"]);
        const england = groups.find((g) => g.name === "England")!;
        expect(england.preset).toBe("england-wales");
        expect(england.policy).toMatchObject({ version: 3, threshold_days: 5, min_notice_days: 90 });
        expect(england.places.sort()).toEqual(["Remote (England)", "Sheffield"]);
        expect(england.fullTime?.total).toBe(25_000);
        const germany = groups.find((g) => g.name === "Germany")!;
        expect(germany.fullTime?.tiers.map((t) => t.amount)).toEqual([20_000, 8_000]);
        expect(germany.places).toEqual(["Hamburg"]);
      });

      it("adds a US group with its first policy in one write, on a default HR must confirm (S15g)", async () => {
        const made = await addGroup(hana, "Austin", "us", TODAY);
        expect(made.ok).toBe(true);
        const austin = (await readRules(hana, 2026)).groups.find((g) => g.name === "Austin")!;
        expect(austin).toMatchObject({ preset: "us", daysPerYear: null, versions: 1 });
        expect(austin.policy).toMatchObject({ version: 1, min_notice_days: 0, grace_days: 0, threshold_days: null });
        expect(unconfirmed(austin)).toBe(true);
        expect(austin.fullTime?.total).toBe(15_000);

        const confirmed = await confirmDays(hana, austin, 18);
        expect(confirmed.ok).toBe(true);
        const after = (await readRules(hana, 2026)).groups.find((g) => g.name === "Austin")!;
        expect(after.daysPerYear).toBe(18);
        expect(unconfirmed(after)).toBe(false);
        expect(after.fullTime?.total).toBe(18_000);
      });

      it("refuses a second group of the same name, and writes nothing", async () => {
        const before = (await stand.rows("policy_groups")).length;
        const again = await addGroup(hana, "Austin", "us", TODAY);
        expect(again.ok).toBe(false);
        expect((await stand.rows("policy_groups")).length).toBe(before);
        expect((await stand.rows("leave_policies")).filter((p) => p["version"] === 1 || p["version"] === "1")).toHaveLength(1);
      });

      it("saves a change as the next version from its day, and keeps the one before (P2b-F11)", async () => {
        const england = (await readRules(hana, 2026)).groups.find((g) => g.name === "England")!;
        const change = { ...changeFrom(england.policy, TODAY), validFrom: "2027-01-01", minNoticeDays: "60" };
        const saved = await changePolicy(hana, england, change);
        expect(saved.ok).toBe(true);
        const now = (await readRules(hana, 2026)).groups.find((g) => g.name === "England")!;
        expect(now.policy).toMatchObject({ version: 4, min_notice_days: 60 });
        expect(String(now.policy?.["valid_from"]).slice(0, 10)).toBe("2027-01-01");
        expect(now.versions).toBe(2);
        // Two HR people changing at once: the later one, built on version 3, is refused, not written over.
        const stale = await hrOf(hana).create("leave_policies", policyRow(england, change));
        expect(stale.ok).toBe(false);
        if (!stale.ok) expect([409, 422]).toContain(stale.refusal.status);
      });

      it("says what each country's rules don't model, in the reader's language (S50 b)", async () => {
        const english = await readRules(hana, 2026);
        const byName = (name: string) => english.groups.find((g) => g.name === name)!;
        // Each group the engine answers, sentence for sentence the desk's copy of the catalogue.
        for (const [name, preset] of [["England", "england-wales"], ["Germany", "germany"], ["Austin", "us"]] as const) {
          expect(english.limits[byName(name).id], name).toEqual(LIMIT_WORDS[preset]["en-US"]);
          expect(groupLimits({ preset, limits: english.limits[byName(name).id] }, "en-US")).toEqual(LIMIT_WORDS[preset]["en-US"]);
        }
        // HR reading in German is answered in German.
        expect((await co.hana.caller.patch("/api/v1/me/prefs", { locale: "de_DE" })).status).toBe(200);
        try {
          const german = await readRules(hana, 2026);
          expect(german.limits[byName("Germany").id]).toEqual(LIMIT_WORDS.germany["de-DE"]);
          expect(german.limits[byName("England").id]).toEqual(LIMIT_WORDS["england-wales"]["de-DE"]);
        } finally {
          await co.hana.caller.patch("/api/v1/me/prefs", { locale: null });
        }
        // Nobody else reads the setup: the rules still show, with no limits of the engine's.
        const { desk } = await deskOf(co.mia.caller);
        expect((await readRules(desk, 2026)).limits).toEqual({});
      });

      it("adds a France, a Denmark and a Czechia group, each with its default, floor, leave year and limits (release 2)", async () => {
        for (const [name, preset] of [["Lyon", "france"], ["Aarhus", "denmark"], ["Brno", "czechia"]] as const) {
          const made = await addGroup(hana, name, preset, TODAY);
          expect(made.ok, name).toBe(true);
        }
        const read = await readRules(hana, 2026);
        const byName = (name: string) => read.groups.find((g) => g.name === name)!;
        expect([byName("Lyon").yearStart, byName("Aarhus").yearStart, byName("Brno").yearStart]).toEqual([6, 9, 1]);
        for (const [name, preset] of [["Lyon", "france"], ["Aarhus", "denmark"], ["Brno", "czechia"]] as const) {
          const g = byName(name);
          expect(g.preset, name).toBe(preset);
          expect(unconfirmed(g), name).toBe(true);
          expect(g.fullTime?.total, name).toBe(25_000);
          expect(g.policy, name).toMatchObject({ version: 1, min_notice_days: 90, grace_days: 14 });
          // The engine's own words for what the preset leaves out, as the desk vendors them.
          expect(read.limits[g.id], name).toEqual(LIMIT_WORDS[preset]["en-US"]);
        }
        // Below the law's least is refused with the engine's reason; the floor itself is taken.
        const low = await confirmDays(hana, byName("Lyon"), 24);
        expect(low.ok).toBe(false);
        if (!low.ok) expect(JSON.stringify(low.refusal.details)).toContain("too-small");
        expect((await confirmDays(hana, byName("Brno"), 20)).ok).toBe(true);
        const after = (await readRules(hana, 2026)).groups.find((g) => g.name === "Brno")!;
        expect([after.daysPerYear, unconfirmed(after), after.fullTime?.total]).toEqual([20, false, 20_000]);
      });

      it("refuses an employee and a manager every rules write", async () => {
        const england = (await readRules(hana, 2026)).groups.find((g) => g.name === "England")!;
        for (const person of [co.alice, co.mia]) {
          const { desk } = await deskOf(person.caller);
          const change = await changePolicy(desk, england, { ...changeFrom(england.policy, TODAY), validFrom: "2028-01-01" });
          expect(change.ok).toBe(false);
          if (!change.ok) expect(change.refusal.status).toBe(403);
          const confirm = await confirmDays(desk, england, 30);
          expect(confirm.ok).toBe(false);
          if (!confirm.ok) expect(confirm.refusal.status).toBe(403);
        }
      });
    });
  });
});

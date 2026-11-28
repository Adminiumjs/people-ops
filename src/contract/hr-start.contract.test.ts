/**
 * GET STARTED AND INVITE ON THE REAL ROUTES (T07 F7: D36, D37, D39; A10's
 * `setup` read; P2b-F7, F8, F9).
 *
 * The screen's own reads and writes (`screens/hr/start/reads.ts`) run through
 * `AdminiumDesk` over Hana's session. Every step is judged from what the
 * server answers: the setup read's gaps, places, years and rules, the settings
 * row, the people and their accounts, the opening run. HR adds a place, confirms
 * its year, names the company, finds the gaps a new person leaves, brings a
 * balance over from the go-live day Get started asked for, and invites by
 * e-mail and by slip.
 * SOURCE engines; the meta store (accounts, invitations) is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { applyOpening, previewOpening } from "../desk/screens/hr/importing/reads.ts";
import { checkPasses, doneOf, fromAllowance, statesOf, toInvite } from "../desk/screens/hr/start/model.ts";
import { addPlace, confirmYear, inviteByMail, inviteBySlip, readOpening, readSetupFacts, readGoLive, readStart, saveCompany, saveGoLive } from "../desk/screens/hr/start/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`Get started's contract must run here, and cannot: ${why}`);

const DB = "lane_f_start";
const TODAY = "2026-11-17";

describe.skipIf(why !== null)(`get started, on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let england: string;
      const read = async () => {
        const out = await readStart(hana);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        return out.value;
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 230 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        england = String((await stand.rows("policy_groups")).find((g) => g["preset"] === "england-wales")!["id"]);
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("reads HR's checks: the people, the four gaps by name, each place's years and each group of rules (A10)", async () => {
        const r = await read();
        const s = r.facts.setup;
        expect(s.asOf).toBe(TODAY);
        // The sample's people and the nine real ones.
        expect(s.people - s.sample).toBe(9);
        expect(s.sample).toBeGreaterThan(0);
        expect(r.facts.real.map((p) => p.name).sort()).toEqual(["Alice Real", "Bob Real", "Carl Real", "Cora Real", "Hana Real", "Hazel Real", "Mia Real", "Rex Real", "Sue Real"]);
        expect(s.places.map((p) => p.name).sort()).toEqual(["Hamburg", "Remote (England)", "Sheffield"]);
        const sheffield = s.places.find((p) => p.name === "Sheffield")!;
        expect([sheffield.zone, sheffield.years.map((y) => y.year)]).toEqual(["Europe/London", [2026, 2027]]);
        expect(s.policyGroups.map((g) => g.preset).sort()).toEqual(["england-wales", "germany"]);
        for (const gap of Object.values(s.gaps)) expect(gap.people.length).toBe(Math.min(gap.count, 50));
        // The real people all have a manager but Mia and the people `company.ts` puts at the top, a pattern, a place and an account.
        expect(s.gaps.noPattern.people.some((p) => p.name.endsWith(" Real"))).toBe(false);
        expect(s.gaps.noSignIn.people.some((p) => p.name.endsWith(" Real"))).toBe(false);
        expect(toInvite(r.facts.real)).toEqual([]);
        // The sample's calendar is in: its public holidays are counted per place and year.
        expect(r.facts.holidays[`${sheffield.id}:2026`]).toBeGreaterThan(0);
        const done = doneOf(r.facts);
        // The sample names no company: step 1 is open until HR does.
        expect([done.you, done.places, done.people, done.invite, done.bal]).toEqual([(r.facts.company ?? "") !== "", true, true, true, false]);
        // Balances not brought over: the check waits for them.
        expect(statesOf(done).check).toBe("waiting");
      });

      it("is HR's alone: an employee and a manager get no answer (404)", async () => {
        for (const who of [co.alice, co.mia]) {
          const { desk } = await deskOf(who.caller);
          const out = await readSetupFacts(desk).catch((error: unknown) => ({ ok: false as const, refusal: { status: (error as { status?: number }).status ?? 0 } }));
          expect(out.ok).toBe(false);
          if (!out.ok) expect([403, 404]).toContain(out.refusal.status);
        }
      });

      it("names the company on the one settings row, and sends nothing when nothing changed (step 1)", async () => {
        const r = await read();
        const out = await saveCompany(hana, r.settings!, "  Kiln & Co  ");
        if (out === null || !out.ok) throw new Error(JSON.stringify(out));
        expect(out.value["company_name"]).toBe("Kiln & Co");
        const after = await read();
        expect(after.facts.company).toBe("Kiln & Co");
        expect(doneOf(after.facts).you).toBe(true);
        expect(await saveCompany(hana, after.settings!, "Kiln & Co")).toBeNull();
      });

      it("adds a place with its country's facts, then holds the step until its year is confirmed (steps 2 and 3, P2b-F8)", async () => {
        const out = await addPlace(hana, { name: "Leeds", country: "GB", code: "", region: "", zone: "Europe/London", groupId: england });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const row = (await stand.rows("locations")).find((l) => l["name"] === "Leeds")!;
        expect([row["country"], row["region"], row["time_zone"], String(row["policy_group_id"])]).toEqual(["GB", "england-and-wales", "Europe/London", england]);
        const de = await addPlace(hana, { name: "Leipzig", country: "DE", code: "", region: "", zone: "Europe/Berlin", groupId: "" });
        if (!de.ok) throw new Error(JSON.stringify(de.refusal));
        // Germany is Holiday Calendars' national set: the place names no region of its own (S43 d).
        expect(de.value["region"]).toBeNull();
        const r = await read();
        const leeds = r.facts.setup.places.find((p) => p.name === "Leeds")!;
        expect(leeds.years).toEqual([{ year: 2026, confirmed: false }, { year: 2027, confirmed: false }]);
        expect(r.facts.holidays[`${leeds.id}:2026`] ?? 0).toBe(0);
        const done = doneOf(r.facts);
        expect(done.hol).toBe(false);
        // Leipzig has no rules chosen: the rules step waits for it.
        expect(r.facts.setup.places.find((p) => p.name === "Leipzig")!.policyGroup).toBeNull();
        expect(done.rules).toBe(false);
        // A name already taken is refused by the server too.
        expect((await addPlace(hana, { name: "Leeds", country: "GB", code: "", region: "", zone: "Europe/London", groupId: "" })).ok).toBe(false);
      });

      it("confirms a place's year, by whoever tapped it, and again on a year already on file (step 3)", async () => {
        const r = await read();
        const leeds = r.facts.setup.places.find((p) => p.name === "Leeds")!;
        const out = await confirmYear(hana, leeds.id, 2026);
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        expect([String(out.value["confirmed_by"]), out.value["confirmed_at"] !== null]).toEqual([co.hana.userId, true]);
        const after = (await read()).facts.setup.places.find((p) => p.name === "Leeds")!;
        expect(after.years).toEqual([{ year: 2026, confirmed: true }, { year: 2027, confirmed: false }]);
        const again = await confirmYear(hana, leeds.id, 2026);
        expect(again.ok).toBe(true);
        expect((await stand.rows("calendar_years")).filter((y) => String(y["location_id"]) === leeds.id && Number(y["year"]) === 2026).length).toBe(1);
        // An employee can't confirm a calendar.
        const { desk } = await deskOf(co.alice.caller);
        expect((await confirmYear(desk, leeds.id, 2027).catch(() => ({ ok: false }))).ok).toBe(false);
      });

      it("finds the gaps a person added with nothing leaves, by name, and the check holds (step 8, D37)", async () => {
        const position = (await stand.rows("positions"))[0]!;
        const made = await stand.create("employees", { name: "Gap Real", position_id: position["id"], listed: true });
        await stand.create("employment", { employee_id: made["id"], start_date: "2026-01-05", status: "active" });
        const s = (await read()).facts.setup;
        const id = String(made["id"]);
        for (const gap of [s.gaps.noManager, s.gaps.noPattern, s.gaps.noLocation, s.gaps.noSignIn]) expect(gap.people.map((p) => p.id)).toContain(id);
        expect(s.gaps.noPattern.people.find((p) => p.id === id)!.name).toBe("Gap Real");
        expect(checkPasses(s.gaps)).toBe(false);
        // Given a place, a pattern and a manager, three gaps close; with no account and no address, no sign-in stays.
        const pattern = (await stand.rows("work_patterns")).find((p) => Number(p["share"]) === 1000)!;
        const sheffield = (await stand.rows("locations")).find((l) => l["name"] === "Sheffield")!;
        await stand.patch("employees", made["id"], { location_id: sheffield["id"], manager_id: co.mia.employeeId });
        await stand.create("employment_terms", { employee_id: made["id"], valid_from: "2026-01-05", pattern_id: pattern["id"], share: 1000, location_id: sheffield["id"] });
        const after = (await read()).facts.setup;
        expect([after.gaps.noManager, after.gaps.noPattern, after.gaps.noLocation].map((g) => g.people.some((p) => p.id === id))).toEqual([false, false, false]);
        expect(after.gaps.noSignIn.people.map((p) => p.id)).toContain(id);
      });

      it("invites by e-mail in a batch and prints a slip for someone with no mailbox (D39)", async () => {
        const position = (await stand.rows("positions"))[0]!;
        const sheffield = (await stand.rows("locations")).find((l) => l["name"] === "Sheffield")!;
        const pattern = (await stand.rows("work_patterns")).find((p) => Number(p["share"]) === 1000)!;
        const add = async (name: string, email: string | null) => {
          const row = await stand.create("employees", { name, position_id: position["id"], location_id: sheffield["id"], manager_id: co.mia.employeeId, listed: true, ...(email === null ? {} : { work_email: email }) });
          await stand.create("employment", { employee_id: row["id"], start_date: "2026-01-05", status: "active" });
          await stand.create("employment_terms", { employee_id: row["id"], valid_from: "2026-01-05", pattern_id: pattern["id"], share: 1000, location_id: sheffield["id"] });
          return String(row["id"]);
        };
        const mailId = await add("Mail Real", `mail.real.${engine}@example.test`);
        const slipId = await add("Slip Real", null);
        const waiting = toInvite((await read()).facts.real);
        expect(waiting.map((p) => p.id)).toEqual(expect.arrayContaining([mailId, slipId]));
        const sent = await inviteByMail(hana, waiting.filter((p) => p.id === mailId));
        expect(sent).toEqual({ invited: 1, refused: [] });
        const slips = await inviteBySlip(hana, waiting.filter((p) => p.id === slipId));
        expect(slips.refused).toEqual([]);
        expect(slips.slips.map((s) => [s.row, s.signInName])).toEqual([[slipId, "slip.real"]]);
        expect(slips.slips[0]!.slip.token).toMatch(/\S/);
        const after = (await read()).facts.real;
        expect(toInvite(after).map((p) => p.id)).not.toEqual(expect.arrayContaining([mailId]));
        expect(after.find((p) => p.id === slipId)!.access?.state).toBe("invited");
        // A sample person is never invited from here.
        expect(after.some((p) => p.access?.state === "sample")).toBe(false);
      });

      it("keeps the go-live day on settings: Start from the allowance lasts across sessions, Import reads it (step 7, Found 27)", async () => {
        const before = await read();
        expect([before.facts.goLive, doneOf(before.facts).bal]).toEqual([null, false]);
        const saved = await saveGoLive(hana, before.settings!, "2026-12-01");
        if (saved === null || !saved.ok) throw new Error(JSON.stringify(saved));
        // The same day again sends nothing.
        expect(await saveGoLive(hana, saved.value, "2026-12-01")).toBeNull();
        // A new session reads it back from the server: the step is done from the allowance.
        const again = await read();
        expect(again.facts.goLive).toBe("2026-12-01");
        expect([doneOf(again.facts).bal, fromAllowance(again.facts)]).toEqual([true, true]);
        expect(await readGoLive(hana)).toMatchObject({ day: "2026-12-01" });
        expect((await stand.rows("settings"))[0]?.["go_live"]).toMatch(/^2026-12-01/);
        // Only HR writes it: an employee's save is refused and nothing moves.
        const alice = (await deskOf(co.alice.caller)).desk;
        const refused = await alice.hr?.save("settings", saved.value.id, { go_live: "2027-01-04" }, { go_live: saved.value["go_live"] ?? null });
        expect(refused === undefined || !refused.ok).toBe(true);
        expect(String((await stand.rows("settings"))[0]?.["go_live"])).toMatch(/^2026-12-01/);
      });

      it("brings a balance over from the go-live day it asked for, and the step reads it back from the run (step 7)", async () => {
        expect(await readOpening(hana)).toBeNull();
        const goLive = "2026-12-01";
        const out = await previewOpening(hana, { goLive, file: null, balances: [{ employee_id: co.carl.employeeId, left: 10000 }], agreed: [] });
        if (!out.ok) throw new Error(JSON.stringify(out.refusal));
        const lines = out.value.lines.filter((l) => l.outcome === "previewed");
        const applied = await applyOpening(hana, out.value.runId, lines);
        if (!applied.ok) throw new Error(JSON.stringify(applied.refusal));
        expect(await readOpening(hana)).toEqual({ goLive, applied: 1 });
        const r = await read();
        expect(doneOf(r.facts).bal).toBe(true);
        // Brought over: the step no longer reads as from the allowance.
        expect(fromAllowance(r.facts)).toBe(false);
        const run = (await stand.rows("period_runs")).find((x: Row) => String(x["id"]) === out.value.runId)!;
        expect(Number(run["year"])).toBe(2026);
      });
    });
  });
});

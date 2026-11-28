/**
 * M16: THE CONFIDENTIAL HOLDERS ARE TOLD HOW MANY DOCUMENTS RUN OUT, AND NOTHING ELSE (S39).
 *
 * The shipped manifest: `confidential_documents` carries `expiryNotice` over 90
 * days, and the outbox sends it as `records-expiring`. The engine's own hourly
 * schedule runs at six in Sheffield, 18 to 21 November. Sample rows are left
 * out of the count (the engine's rule), so the sample's DOC-059 (Fri 22 Jan
 * 2027, M16's date) is told to nobody; Hazel's own passport for Alice, on the
 * same date, is.
 * SOURCE engines; the meta store is the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { makeCompany, type Company } from "./company.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the expiry notice contract must run here, and cannot: ${why}`);

const KIND = "records-expiring";
const key = (value: unknown) => String(value);
const counted = (row: Row) => JSON.parse(String(row["was"])) as { count: number; first: string };

describe.skipIf(why !== null)(`the confidential holders' expiry notice${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;

      const mails = async () => (await stand.rows("outbox")).filter((m) => m["kind"] === KIND);
      /** Let the hourly schedule run from just before six, Sheffield, on a morning, until `more` new mails are there; the new ones. */
      const morning = async (day: string, more: number) => {
        const before = new Set((await mails()).map((m) => key(m["id"])));
        await stand.server.setClock(Date.parse(`${day}T05:59:20Z`));
        return until(async () => {
          const found = (await mails()).filter((m) => !before.has(key(m["id"])));
          return found.length >= more ? found : undefined;
        }, `the ${day} round's expiry mails`, 240_000);
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 160 + index * PORTS_PER_ENGINE, "expiring");
        co = await makeCompany(stand, engine);
      }, 1_800_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      /** A morning the schedule passes with nothing to tell: its 06:xx run has had two minutes. */
      const quietMorning = async (day: string) => {
        const before = (await mails()).length;
        await stand.server.setClock(Date.parse(`${day}T05:59:20Z`));
        await new Promise((resolve) => setTimeout(resolve, 120_000));
        return (await mails()).length - before;
      };

      it("tells nobody of the sample's documents: DOC-059 runs out on 22 Jan 2027 and is left out", { timeout: 300_000 }, async () => {
        expect(await mails()).toEqual([]);
        expect(await quietMorning("2026-11-18")).toBe(0);
      });

      it("tells each Confidential holder, and nobody else, that 1 runs out, first on 22 Jan 2027, and nothing of which", { timeout: 300_000 }, async () => {
        ok(await co.hazel.caller.post(stand.data("confidential_documents"), { values: { employee_id: co.alice.employeeId, title: "Passport", kind: "right-to-work", added_on: "2026-11-18", expires_on: "2027-01-22" } }), 201);
        const sent = await morning("2026-11-19", 2);
        expect(sent.map((m) => key(m["employee_id"])).sort()).toEqual([co.cora.employeeId, co.hazel.employeeId].sort());
        for (const mail of sent) {
          expect(counted(mail)).toEqual({ count: 1, first: "2027-01-22" });
          // The template's words, never a stored body naming the document.
          expect(mail["body_override"] ?? null).toBeNull();
          expect(mail["repeat_key"]).not.toBeNull();
        }
        // HR, a manager and an employee hold no read of the table, so hear nothing; and HR's read of the outbox leaves the count out.
        for (const who of [co.hana, co.rex, co.mia, co.alice]) expect(sent.map((m) => key(m["employee_id"])), who.employeeId).not.toContain(who.employeeId);
        const seen = ok(await co.hana.caller.get<{ data: Row[] }>(`${stand.data("outbox")}?limit=200`)).data.filter((m) => m["kind"] === KIND);
        expect(seen.length).toBe(2);
        for (const mail of seen) expect(Object.keys(mail)).not.toContain("was");
      });

      it("sends nothing again the next morning for the same count and first date", { timeout: 300_000 }, async () => {
        expect(await quietMorning("2026-11-20")).toBe(0);
      });

      it("tells them again when a document runs out sooner, with the new count and first date", { timeout: 300_000 }, async () => {
        ok(await co.hazel.caller.post(stand.data("confidential_documents"), { values: { employee_id: co.alice.employeeId, title: "Visa", kind: "right-to-work", added_on: "2026-11-20", expires_on: "2026-12-04" } }), 201);
        const sent = await morning("2026-11-21", 2);
        expect(sent.map((m) => [key(m["employee_id"]), counted(m)]).sort()).toEqual([co.cora.employeeId, co.hazel.employeeId].sort().map((id) => [id, { count: 2, first: "2026-12-04" }]));
      });
    });
  });
});

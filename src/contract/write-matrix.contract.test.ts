/**
 * WHO WRITES WHAT, AND WHAT A SAMPLE PERSON REFUSES (T04, invariants 2, 4, 5).
 *
 * Every generic way to write, with somebody else's id, then the leave verbs.
 * Source engines only: the contract's server keeps its meta store on SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { KEPT_REFS, SWITCHES } from "../manifest/roles.ts";
import { TO_STATE } from "../sample/foundry.ts";
import { makeCompany, type Company } from "./company.ts";
import { door, retryKey, seenOf, type Card } from "./door.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { CLOCK, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the write matrix must run here, and cannot: ${why}`);
const REFUSED = [400, 403, 404, 409, 422];
const FORBIDDEN = [403, 404];

describe.skipIf(why !== null)(`who writes what${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let annual: Row;
      let request: Row;
      const leave = (path: string) => `/api/v1/leave/${stand.connectionId}/${path}`;
      const table = () => encodeURIComponent("hr_leave_requests");
      const ask = (who: { caller: Company["alice"]["caller"] }, employee: string, first: string, last: string) =>
        who.caller.post<{ data: Row }>(stand.data("leave_requests"), { values: { employee_id: employee, leave_type_id: annual["id"], first_day: first, last_day: last } });

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 80 + index * PORTS_PER_ENGINE, "writem");
        co = await makeCompany(stand, engine);
        annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const made = await ask(co.alice, co.alice.employeeId, "2026-12-14", "2026-12-15");
        if (made.status !== 201) throw new Error(`Alice's request: ${String(made.status)} ${JSON.stringify(made.body).slice(0, 600)}`);
        request = made.body.data;
      }, 1_500_000);

      afterAll(async () => {
        await stand?.server.stop();
      });

      it("refuses a request made for somebody else", async () => {
        for (const who of [co.alice, co.mia, co.carl]) expect(REFUSED, "for Bob").toContain((await ask(who, co.bob.employeeId, "2026-12-21", "2026-12-22")).status);
        expect((await stand.rows("leave_requests")).filter((r) => String(r["employee_id"]) === co.bob.employeeId)).toEqual([]);
      }, 60_000);

      it("lets nobody move, change or delete a request through a generic door", async () => {
        const path = `${stand.data("leave_requests")}/${String(request["id"])}`;
        for (const who of [co.alice, co.mia, co.hana]) {
          for (const values of [{ status: "approved" }, { units: 1 }, { last_day: "2026-12-31" }, { employee_id: co.bob.employeeId }]) expect(FORBIDDEN, JSON.stringify(values)).toContain((await who.caller.patch(path, { values })).status);
          expect(FORBIDDEN).toContain((await who.caller.send("DELETE", path)).status);
          expect(FORBIDDEN).toContain((await who.caller.post(`${stand.data("leave_requests")}/bulk`, { action: "update", ids: [request["id"]], values: { status: "approved" } })).status);
          expect(FORBIDDEN).toContain((await who.caller.post(`${stand.data("leave_requests")}/bulk`, { action: "delete", ids: [request["id"]] })).status);
        }
        const after = (await stand.rows("leave_requests")).find((r) => r["id"] === request["id"])!;
        expect([after["status"], after["last_day"]].map(String)[0]).toBe("pending");
      }, 120_000);

      it("gives no undo for a request", () => {
        expect(JSON.stringify(request)).not.toMatch(/undoToken/);
      });

      it("writes no kept table for anyone, HR included", async () => {
        for (const who of [co.alice, co.mia, co.hana]) {
          for (const ref of KEPT_REFS) {
            expect(FORBIDDEN, `${ref} create`).toContain((await who.caller.post(stand.data(ref), { values: { employee_id: who.employeeId } })).status);
          }
        }
        const day = (await stand.rows("leave_days")).find((d) => String(d["employee_id"]) === co.alice.employeeId)!;
        for (const who of [co.alice, co.hana]) {
          expect(FORBIDDEN).toContain((await who.caller.patch(`${stand.data("leave_days")}/${String(day["id"])}`, { values: { units: 1 } })).status);
          expect(FORBIDDEN).toContain((await who.caller.send("DELETE", `${stand.data("leave_days")}/${String(day["id"])}`)).status);
        }
      }, 300_000);

      it("holds a person to their own private details, and to the columns that are theirs", async () => {
        const mine = `${stand.data("employee_private")}/${co.alice.privateId}`;
        expect((await co.alice.caller.patch(mine, { values: { phone: "+44 7700 900111" } })).status).toBe(200);
        expect(REFUSED).toContain((await co.alice.caller.patch(mine, { values: { birth_date: "1990-01-01" } })).status);
        expect(REFUSED).toContain((await co.alice.caller.patch(mine, { values: { employee_id: co.bob.employeeId } })).status);
        for (const who of [co.bob, co.mia, co.carl]) expect(FORBIDDEN).toContain((await who.caller.patch(mine, { values: { phone: "+44 7700 900222" } })).status);
      }, 60_000);

      it("takes only an e-mail address in an e-mail column, on every write (S27 e)", async () => {
        const settings = (await stand.rows("settings"))[0]!;
        const setting = `${stand.data("settings")}/${String(settings["id"])}`;
        const person = `${stand.data("employees")}/${co.carl.employeeId}`;
        const mine = `${stand.data("employee_private")}/${co.alice.privateId}`;
        const refused = async (reply: Promise<{ status: number }>) => expect([400, 422]).toContain((await reply).status);
        for (const bad of ["not an address", "hr@", "hr@foundry", "two words@foundry.dev"]) {
          await refused(co.hana.caller.patch(setting, { values: { reply_to: bad } }));
          await refused(co.hana.caller.patch(person, { values: { work_email: bad } }));
          await refused(co.alice.caller.patch(mine, { values: { personal_email: bad } }));
        }
        await refused(co.hana.caller.post(stand.data("employees"), { values: { name: "Nobody Real", work_email: "nobody at foundry", listed: false } }));
        expect((await stand.rows("settings"))[0]!["reply_to"] ?? null).toBe(settings["reply_to"] ?? null);
        ok(await co.hana.caller.patch(setting, { values: { reply_to: `hr.${engine}@foundry-staff.dev` } }));
        ok(await co.alice.caller.patch(mine, { values: { personal_email: `alice.${engine}@home.example` } }));
        // Empty stays allowed: a person with no mailbox signs in by name.
        ok(await co.alice.caller.patch(mine, { values: { personal_email: null } }));
        expect((await stand.rows("settings"))[0]!["reply_to"]).toBe(`hr.${engine}@foundry-staff.dev`);
      }, 60_000);

      it("keeps the go-live day HR sets in Get started, to HR alone (lane F's Found 27)", async () => {
        const settings = (await stand.rows("settings"))[0]!;
        const setting = `${stand.data("settings")}/${String(settings["id"])}`;
        expect(settings["go_live"] ?? null).toBeNull();
        expect(String(ok(await co.hana.caller.patch<{ data: Row }>(setting, { values: { go_live: "2026-12-01" } })).data["go_live"]).slice(0, 10)).toBe("2026-12-01");
        // Read back in a later session, as Get started and Import read it.
        expect(String(ok(await co.hana.caller.get<{ data: Row }>(setting)).data["go_live"]).slice(0, 10)).toBe("2026-12-01");
        for (const who of [co.mia, co.alice, co.cora]) expect(REFUSED, who.employeeId).toContain((await who.caller.patch(setting, { values: { go_live: "2027-01-04" } })).status);
        // An employee reads the company's name and help line, never the go-live day.
        const seen = await co.alice.caller.get<{ data: Row }>(setting);
        if (seen.status === 200) expect(Object.keys(seen.body.data)).not.toContain("go_live");
        expect(String((await stand.rows("settings"))[0]!["go_live"]).slice(0, 10)).toBe("2026-12-01");
        ok(await co.hana.caller.patch(setting, { values: { go_live: null } }));
        expect((await stand.rows("settings"))[0]!["go_live"] ?? null).toBeNull();
      }, 60_000);

      it("lets HR turn what's switched on, and only the Confidential role or the owner the confidential area (S45)", async () => {
        const settings = (await stand.rows("settings"))[0]!;
        const setting = `${stand.data("settings")}/${String(settings["id"])}`;
        const on = (value: unknown) => [true, 1, "1", "t"].includes(value as never);
        const stored = async () => {
          const row = (await stand.rows("settings"))[0]!;
          return Object.fromEntries(SWITCHES.map((ref) => [ref, on(row[ref])]));
        };
        const documents = (await stand.rows("confidential_documents")).length;
        // Everyone who reads the settings reads the switches: every screen hides what is off.
        for (const who of [co.alice, co.mia, co.hana, co.cora]) {
          const read = ok(await who.caller.get<{ data: Row }>(setting)).data;
          expect(SWITCHES.filter((ref) => !(ref in read)), who.employeeId).toEqual([]);
        }
        // HR turns the four, and reads the confidential area's switch without turning it.
        ok(await co.hana.caller.patch(setting, { values: { checklists_on: false, absence_by_team_on: true, time_in_lieu_on: false, company_documents_on: false } }));
        const hrTurn = await co.hana.caller.patch<{ error?: { code?: string } }>(setting, { values: { confidential_area_on: false } });
        expect(REFUSED).toContain(hrTurn.status);
        expect(JSON.stringify(hrTurn.body)).toContain("COLUMN_FORBIDDEN");
        // Settings may post the whole row back: the confidential area's switch as it is stored is no change.
        ok(await co.hana.caller.patch(setting, { values: { checklists_on: true, confidential_area_on: true } }));
        expect(await stored()).toEqual({ time_in_lieu_on: false, checklists_on: true, company_documents_on: false, confidential_area_on: true, absence_by_team_on: true });
        // The Confidential role turns its area off, and nothing else; off deletes nothing.
        ok(await co.cora.caller.patch(setting, { values: { confidential_area_on: false } }));
        expect(REFUSED).toContain((await co.cora.caller.patch(setting, { values: { checklists_on: false } })).status);
        expect(REFUSED).toContain((await co.cora.caller.patch(setting, { values: { absence_by_team_on: false } })).status);
        expect((await stand.rows("confidential_documents")).length).toBe(documents);
        // HR who also holds the Confidential role turns both in one save; the owner turns it as well.
        ok(await co.hazel.caller.patch(setting, { values: { confidential_area_on: true, time_in_lieu_on: true } }));
        ok(await stand.staff.patch(setting, { values: { confidential_area_on: false } }));
        expect((await stored())["confidential_area_on"]).toBe(false);
        // A manager and an employee turn none of them.
        for (const who of [co.mia, co.alice]) {
          for (const ref of SWITCHES) expect(REFUSED, `${who.employeeId} ${ref}`).toContain((await who.caller.patch(setting, { values: { [ref]: true } })).status);
        }
        ok(await stand.staff.patch(setting, { values: { time_in_lieu_on: true, checklists_on: true, company_documents_on: true, confidential_area_on: true, absence_by_team_on: false } }));
        expect(await stored()).toEqual({ time_in_lieu_on: true, checklists_on: true, company_documents_on: true, confidential_area_on: true, absence_by_team_on: false });
      }, 120_000);

      it("lets HR remove a team or a position nothing links to, and refuses one still linked (lane F's Found 30)", async () => {
        const remove = (who: { caller: Company["hana"]["caller"] }, ref: string, id: unknown) => who.caller.send("DELETE", `${stand.data(ref)}/${String(id)}`);
        const has = async (ref: string, id: unknown) => (await stand.rows(ref)).some((r) => String(r["id"]) === String(id));
        // Asked plainly, the engine names what links to the row; confirmed, the database refuses it (no link cascades).
        const refused = async (ref: string, id: unknown, linked: string) => {
          const asked = await remove(co.hana, ref, id);
          expect(asked.status, `${ref} ${String(id)}`).toBe(409);
          const references = (asked.body as { error?: { details?: { references?: { table: string; count: number }[] } } }).error?.details?.references ?? [];
          expect(references.filter((r) => r.count > 0).map((r) => r.table.replace(/^(.*\.)?hr_/, "")), ref).toContain(linked);
          const confirmed = await co.hana.caller.send("DELETE", `${stand.data(ref)}/${String(id)}?confirm=true`);
          expect(confirmed.status, `${ref} confirmed`).toBe(409);
          expect(JSON.stringify(confirmed.body), ref).toContain("FK_VIOLATION");
          expect(await has(ref, id), ref).toBe(true);
        };
        // A position someone holds, and the team it is in.
        const held = (await stand.rows("employees")).find((e) => e["position_id"] !== null && e["position_id"] !== undefined)!;
        const position = (await stand.rows("positions")).find((p) => String(p["id"]) === String(held["position_id"]))!;
        await refused("positions", position["id"], "employees");
        await refused("departments", position["department_id"], "positions");
        // A new team with one position, and a blocked period for it.
        const kiln = ok(await co.hana.caller.post<{ data: Row }>(stand.data("departments"), { values: { name: `Kiln ${engine}` } }), 201).data;
        const glazer = ok(await co.hana.caller.post<{ data: Row }>(stand.data("positions"), { values: { name: `Glazer ${engine}`, department_id: kiln["id"] } }), 201).data;
        const blocked = ok(await co.hana.caller.post<{ data: Row }>(stand.data("blocked_days"), { values: { department_id: kiln["id"], first_day: "2027-02-01", last_day: "2027-02-05", reason: "Kiln rebuild" } }), 201).data;
        for (const who of [co.mia, co.alice, co.cora]) {
          expect(FORBIDDEN, `${who.employeeId} position`).toContain((await remove(who, "positions", glazer["id"])).status);
          expect(FORBIDDEN, `${who.employeeId} team`).toContain((await remove(who, "departments", kiln["id"])).status);
        }
        await refused("departments", kiln["id"], "positions");
        ok(await remove(co.hana, "positions", glazer["id"]));
        expect(await has("positions", glazer["id"])).toBe(false);
        // The blocked period still names the team.
        await refused("departments", kiln["id"], "blocked_days");
        ok(await remove(co.hana, "blocked_days", blocked["id"]));
        ok(await remove(co.hana, "departments", kiln["id"]));
        expect(await has("departments", kiln["id"])).toBe(false);
        expect(await has("positions", position["id"])).toBe(true);
      }, 120_000);

      // S43 b (lane A's `33d58d627`): a date column refuses text that is no date on every engine, SQLite included.
      it("refuses a go-live day that is not a date", async () => {
        const settings = (await stand.rows("settings"))[0]!;
        const setting = `${stand.data("settings")}/${String(settings["id"])}`;
        expect([400, 422]).toContain((await co.hana.caller.patch(setting, { values: { go_live: "the first of December" } })).status);
        expect((await stand.rows("settings"))[0]!["go_live"] ?? null).toBe(settings["go_live"] ?? null);
      }, 60_000);

      it("refuses a blank name, title or note on every write (S30)", async () => {
        const refused = async (reply: Promise<{ status: number; body: unknown }>, field: string) => {
          const r = await reply;
          expect([400, 422], field).toContain(r.status);
          expect(JSON.stringify(r.body), field).toContain(field);
        };
        const person = `${stand.data("employees")}/${co.carl.employeeId}`;
        const before = (await stand.rows("employees")).find((e) => String(e["id"]) === co.carl.employeeId)!;
        const template = ok(await co.hana.caller.post<{ data: Row }>(stand.data("checklist_templates"), { values: { name: `Joining ${engine}`, kind: "joining" } }), 201).data;
        for (const blank of ["", "   "]) {
          await refused(co.hana.caller.patch(person, { values: { name: blank } }), "name");
          await refused(co.hana.caller.post(stand.data("employees"), { values: { name: blank, listed: false } }), "name");
          await refused(co.hana.caller.post(stand.data("departments"), { values: { name: blank } }), "name");
          await refused(co.hana.caller.post(stand.data("checklist_templates"), { values: { name: blank, kind: "leaving" } }), "name");
          await refused(co.hana.caller.post(stand.data("template_tasks"), { values: { template_id: template["id"], group_name: "Day 1", title: blank } }), "title");
          await refused(co.alice.caller.post(stand.data("asks"), { values: { employee_id: co.alice.employeeId, about: "Name", body: blank } }), "body");
          await refused(co.alice.caller.post(stand.data("request_notes"), { values: { request_id: request["id"], body: blank } }), "body");
        }
        expect((await stand.rows("employees")).find((e) => String(e["id"]) === co.carl.employeeId)!["name"]).toBe(before["name"]);
        expect((await stand.rows("template_tasks")).filter((t) => String(t["template_id"]) === String(template["id"]))).toEqual([]);
        expect((await stand.rows("checklist_templates")).filter((t) => t["kind"] === "leaving" && String(t["name"]).trim() === "")).toEqual([]);
        // A real word saves, spaces round it and all.
        ok(await co.hana.caller.post(stand.data("template_tasks"), { values: { template_id: template["id"], group_name: "Day 1", title: " Tour " } }), 201);
        ok(await co.hana.caller.patch(person, { values: { name: before["name"] } }));
      }, 120_000);

      it("keeps a person's own employment from them but for the welcome", async () => {
        const row = (await stand.rows("employment")).find((e) => String(e["employee_id"]) === co.alice.employeeId)!;
        const path = `${stand.data("employment")}/${String(row["id"])}`;
        expect((await co.alice.caller.patch(path, { values: { welcomed: true } })).status).toBe(200);
        for (const values of [{ status: "left" }, { start_date: "2020-01-01" }, { welcomed: false }]) expect(REFUSED, JSON.stringify(values)).toContain((await co.alice.caller.patch(path, { values })).status);
        expect(FORBIDDEN).toContain((await co.mia.caller.patch(path, { values: { status: "left" } })).status);
      }, 60_000);

      it("refuses a correction request in somebody else's name", async () => {
        const reply = await co.alice.caller.post(stand.data("asks"), { values: { employee_id: co.bob.employeeId, about: "Name", body: "Change it" } });
        expect(REFUSED).toContain(reply.status);
        expect((await co.alice.caller.post(stand.data("asks"), { values: { employee_id: co.alice.employeeId, about: "Name", body: "Change it" } })).status).toBe(201);
      }, 60_000);

      it("keeps a note sent twice under one retry key once (S22 i)", async () => {
        const key = retryKey();
        const send = () => co.alice.caller.post<{ data: Row; replayed?: true }>(stand.data("request_notes"), { values: { request_id: request["id"], body: "Back by noon" }, clientKey: key });
        const made = ok(await send(), 201).data;
        const again = await send();
        expect(again.status).toBe(200);
        expect([again.body.replayed, String(again.body.data["id"])]).toEqual([true, String(made["id"])]);
        // The key is the engine's: kept as its hash, and shown to nobody.
        expect(made).not.toHaveProperty("client_key");
        const notes = (await stand.rows("request_notes")).filter((n) => String(n["request_id"]) === String(request["id"]));
        expect(notes.map((n) => [String(n["body"]), String(n["employee_id"])])).toEqual([["Back by noon", co.alice.employeeId]]);
        expect(String(notes[0]!["client_key"])).not.toBe(key);
        // A new key is a new note, and a key can't be typed in as a value.
        expect(ok(await co.alice.caller.post(stand.data("request_notes"), { values: { request_id: request["id"], body: "Back by noon" }, clientKey: retryKey() }), 201)).toBeTruthy();
        expect(REFUSED).toContain((await co.alice.caller.post(stand.data("request_notes"), { values: { request_id: request["id"], body: "x", client_key: key } })).status);
        expect((await stand.rows("request_notes")).filter((n) => String(n["request_id"]) === String(request["id"]))).toHaveLength(2);
      }, 60_000);

      it("keeps a request's retry key per person: one key from two people is two rows, and none is typed in (S51 L3)", async () => {
        const key = retryKey();
        const asks = (who: typeof co.alice, first: string) =>
          who.caller.post<{ data: Row; replayed?: true }>(stand.data("leave_requests"), { values: { employee_id: who.employeeId, leave_type_id: annual["id"], first_day: first, last_day: first }, clientKey: key });
        const alices = ok(await asks(co.alice, "2027-06-07"), 201).data;
        // Bob sends the very same key: his own new row, never a refusal that would say Alice's key exists.
        const bobs = ok(await asks(co.bob, "2027-06-08"), 201).data;
        expect(String(bobs["id"])).not.toBe(String(alices["id"]));
        // Alice's retry finds her own row.
        const again = await asks(co.alice, "2027-06-07");
        expect([again.status, again.body.replayed, String(again.body.data["id"])]).toEqual([200, true, String(alices["id"])]);
        // The column is the engine's: a person can't write it as a value.
        const typed = await co.alice.caller.post(stand.data("leave_requests"), { values: { employee_id: co.alice.employeeId, leave_type_id: annual["id"], first_day: "2027-06-09", last_day: "2027-06-09", client_key: key } });
        expect(REFUSED).toContain(typed.status);
        const kept = (await stand.rows("leave_requests")).filter((r) => [String(alices["id"]), String(bobs["id"])].includes(String(r["id"])));
        expect(new Set(kept.map((r) => String(r["client_key"]))).size).toBe(2);
        expect(kept.map((r) => String(r["client_key"]))).not.toContain(key);
      }, 60_000);

      it("lets nobody name their own manager, type an account or make a loop", async () => {
        const path = (id: string) => `${stand.data("employees")}/${id}`;
        expect(FORBIDDEN).toContain((await co.alice.caller.patch(path(co.alice.employeeId), { values: { manager_id: co.carl.employeeId } })).status);
        expect(REFUSED).toContain((await co.hana.caller.patch(path(co.bob.employeeId), { values: { user_id: co.alice.userId } })).status);
        expect(REFUSED).toContain((await co.hana.caller.patch(path(co.bob.employeeId), { values: { left_on: "2026-11-30" } })).status);
        expect(REFUSED, "a loop").toContain((await co.hana.caller.patch(path(co.mia.employeeId), { values: { manager_id: co.alice.employeeId } })).status);
        expect(REFUSED, "their own manager, as HR").toContain((await co.hana.caller.patch(path(co.hana.employeeId), { values: { manager_id: co.carl.employeeId } })).status);
      }, 60_000);

      it("gives Viewer, Editor, Admin and a role made from it no write on any HR table", async () => {
        for (const who of Object.values(co.outsiders)) {
          for (const ref of ["employees", "employee_private", "leave_requests", "leave_days", "documents", "settings"]) expect(FORBIDDEN, ref).toContain((await who.post(stand.data(ref), { values: { name: "x" } })).status);
        }
      }, 120_000);

      it("imports into no leave table for anyone: the grant is checked before the file is read", async () => {
        const body = (ref: string) => ({ fileId: "none", connectionId: stand.connectionId, table: `hr_${ref}`, mapping: { columns: [{ from: "first_day", to: "first_day" }] }, options: { mode: "insert" } });
        // The import door has its own rate limit: each identity asks twice, a minute apart from the next.
        let clock = CLOCK + 3_600_000;
        for (const who of [co.alice.caller, co.mia.caller, co.hana.caller, ...Object.values(co.outsiders)]) {
          clock += 61_000;
          await stand.server.setClock(clock);
          for (const ref of ["leave_requests", "leave_days"]) {
            const reply = await who.post("/api/v1/imports", body(ref));
            expect(reply.status, `${ref}: ${JSON.stringify(reply.body).slice(0, 200)}`).toBe(403);
          }
        }
      }, 300_000);

      it("lets nobody replay another person's undo token, and leaves the row as it was", async () => {
        const path = `${stand.data("employee_private")}/${co.alice.privateId}`;
        const phone = async () => (await stand.rows("employee_private")).find((r) => String(r["id"]) === co.alice.privateId)!["phone"];
        const others = [co.alice.caller, co.bob.caller, co.mia.caller, co.carl.caller, ...Object.values(co.outsiders)];
        for (const [i, who] of others.entries()) {
          // A token is used up by any try, so each person is handed a fresh one of HR's.
          const value = `+44 7700 9005${String(i).padStart(2, "0")}`;
          const token = ok(await co.hana.caller.patch<{ undoToken: string | null }>(path, { values: { phone: value } })).undoToken;
          expect(typeof token, "HR's change issues a token").toBe("string");
          const reply = await who.post(`/api/v1/data/undo/${token!}`);
          expect(reply.status, `person ${String(i)}`).toBe(403);
          expect(await phone()).toBe(value);
        }
      }, 120_000);

      it("undoes a person's own change, and no longer once they have lost the grant", async () => {
        const row = (ref: string, id: string) => stand.rows(ref).then((rows) => rows.find((r) => String(r["id"]) === id)!);
        const mine = `${stand.data("employee_private")}/${co.alice.privateId}`;
        const before = (await row("employee_private", co.alice.privateId))["phone"];
        const token = ok(await co.alice.caller.patch<{ undoToken: string | null }>(mine, { values: { phone: "+44 7700 900777" } })).undoToken;
        expect((await co.alice.caller.post(`/api/v1/data/undo/${token!}`)).status).toBe(200);
        expect((await row("employee_private", co.alice.privateId))["phone"]).toBe(before);

        const bobs = `${stand.data("employee_private")}/${co.bob.privateId}`;
        const held = ok(await co.rex.caller.patch<{ undoToken: string | null }>(bobs, { values: { phone: "+44 7700 900888" } })).undoToken;
        const roles = ok(await stand.staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const hr = roles.find((r) => /^hr$/i.test(r.name))!.id;
        const current = ok(await stand.staff.get<{ roles?: { id: string }[]; user?: { roles?: { id: string }[] } }>(`/api/v1/users/${co.rex.userId}`));
        ok(await stand.staff.put(`/api/v1/users/${co.rex.userId}/roles`, { roleIds: (current.user?.roles ?? current.roles ?? []).map((r) => r.id).filter((id) => id !== hr) }));
        // Rex keeps Employee's update on their OWN row, so the grant passes and the row's reach is what refuses (409).
        expect([403, 409]).toContain((await co.rex.caller.post(`/api/v1/data/undo/${held!}`)).status);
        expect((await row("employee_private", co.bob.privateId))["phone"]).toBe("+44 7700 900888");
      }, 120_000);

      it("refuses every one of the 14 leave verbs on a sample person", async () => {
        const maya = (await stand.rows("employees")).find((p) => p["name"] === "Maya Torres")!;
        const theirs = (await stand.rows("leave_requests")).find((r) => r["employee_id"] === maya["id"])!;
        const notice = (await stand.rows("notices")).find((n) => n["employee_id"] === maya["id"])!;
        const expiry = (await stand.rows("expiry_notices")).find((n) => n["employee_id"] === maya["id"])!;
        const seen = { status: String(theirs["status"]) };
        const row = (verb: string) => leave(`${table()}/${String(theirs["id"])}/${verb}`);
        const verbs: [string, string, unknown][] = [
          ["cancel", row("cancel"), { seen }],
          ["withdraw", row("withdraw"), { reason: "A mistake", seen }],
          ["change/ask", row("change/ask"), { first_day: "2026-12-21", last_day: "2026-12-22", seen }],
          ["change/decide", row("change/decide"), { to: "approved", seen }],
          ["back-early/ask", row("back-early/ask"), { last_day: "2026-12-21", seen }],
          ["back-early/confirm", row("back-early/confirm"), { last_day: "2026-12-21", seen }],
          ["sick/extend", row("sick/extend"), { day: "2026-11-18", seen }],
          ["sick/end", row("sick/end"), { day: "2026-11-18", seen }],
          ["sick/confirm-return", row("sick/confirm-return"), { day_ids: [1] }],
          ["sick", leave(`${table()}/sick`), { employee_id: maya["id"], first_day: "2026-11-17", client_key: `sample-${engine}-sick-key-000000000000000000000000000000` }],
          ["record-past", leave(`${table()}/record-past`), { employee_id: maya["id"], type: annual["id"], first_day: "2026-11-02", last_day: "2026-11-02", reason: "Past" }],
          ["notices/read", leave(`notices/${String(notice["id"])}/read`), {}],
          ["expiry/seen", leave(`expiry/${String(expiry["id"])}/seen`), {}],
          ["expiry/send", leave(`expiry/${String(expiry["id"])}/send`), {}],
        ];
        expect(verbs).toHaveLength(14);
        const answers: Record<string, string> = {};
        for (const [name, path, body] of verbs) {
          const reply = await stand.staff.post(path, body);
          answers[name] = `${String(reply.status)} ${reply.code ?? ""}`;
        }
        expect(answers).toEqual(Object.fromEntries(verbs.map(([name]) => [name, "409 LEAVE_SAMPLE_PERSON"])));
      }, 120_000);

      it("refuses a new request for a sample person", async () => {
        const maya = (await stand.rows("employees")).find((p) => p["name"] === "Maya Torres")!;
        const reply = await stand.staff.post(stand.data("leave_requests"), { values: { employee_id: maya["id"], leave_type_id: annual["id"], first_day: "2026-12-21", last_day: "2026-12-21" } });
        expect([reply.status, reply.code]).toEqual([409, "LEAVE_SAMPLE_PERSON"]);
      }, 60_000);

      it("keeps a verb to the person it belongs to, and its answer holds no leave type", async () => {
        const path = leave(`${table()}/${String(request["id"])}/cancel`);
        for (const who of [co.bob, co.carl]) expect(FORBIDDEN, "cancel").toContain((await who.caller.post(path, { seen: { status: "pending" } })).status);
        const own = ok(await co.alice.caller.post<Record<string, unknown>>(path, { seen: { status: "pending" } }));
        expect(JSON.stringify(own)).not.toMatch(/leave_type|"type"|annual/i);
        const after = (await stand.rows("leave_requests")).find((r) => r["id"] === request["id"])!;
        expect(after["status"]).toBe("cancelled");
      }, 60_000);

      it("queues a mail for a notice, under a declared kind (S15n)", async () => {
        const rows = await until(async () => {
          const found = (await stand.rows("outbox")).filter((m) => String(m["request_id"]) === String(request["id"]) || (m["notice_id"] !== null && m["kind"] === "leave-asked"));
          return found.length > 0 ? found : undefined;
        }, "the notice's mail", 30_000);
        expect(rows.map((m) => String(m["kind"]))).toContain("leave-asked");
      }, 60_000);

      // From here the decide door (S15q) and the moves after it (A8). Each test moves the company on, so they run last.

      it("lets the manager decide, change and withdraw, and nobody else, the person included", async () => {
        const leave = door(stand);
        const first = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-12-07", "2026-12-08");
        const seen = { status: "pending", updated_at: (await leave.cardOk(co.mia.caller, first["id"])).updated_at! };
        const decide = (who: Company["alice"]) => who.caller.post(leave.row(first["id"], "decide"), { to: "approved", seen });
        expect((await decide(co.alice)).status, "the person").toBe(403);
        for (const who of [co.bob, co.carl, co.sue, co.cora]) expect(FORBIDDEN, "not theirs").toContain((await decide(who)).status);
        // A stale `seen` is a look-again, never a decision.
        expect((await co.mia.caller.post(leave.row(first["id"], "decide"), { to: "approved", seen: { status: "pending", updated_at: "2026-01-01T00:00:00.000Z" } })).code).toBe("LEAVE_MOVED");
        // The route sends no state: the verb sets it, so the reply is what says it.
        expect((ok(await decide(co.mia)) as { data: { status: string } }).data.status).toBe("approved");

        const second = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-12-17", "2026-12-18");
        expect(ok(await leave.decide(co.mia.caller, second["id"], "declined", "We are short that week")).data.status).toBe("declined");

        // A change: the person asks, the manager decides, and the days move.
        expect((await leave.move(co.mia.caller, first["id"], "change/ask", { first_day: "2026-12-09", last_day: "2026-12-10" })).status, "a manager asks no change").toBe(403);
        ok(await leave.move(co.alice.caller, first["id"], "change/ask", { first_day: "2026-12-09", last_day: "2026-12-10" }));
        // She decides the change, or takes the approval back (S20: withdraw is whoever would decide it, or HR).
        expect((await leave.cardOk(co.mia.caller, first["id"])).may).toEqual(["approve-change", "decline-change", "withdraw"]);
        expect(FORBIDDEN).toContain((await leave.move(co.bob.caller, first["id"], "change/decide", { to: "approved" }, co.alice.caller)).status);
        const moved = ok(await leave.move(co.mia.caller, first["id"], "change/decide", { to: "approved" })).data;
        expect([moved.first_day, moved.last_day, moved.status]).toEqual(["2026-12-09", "2026-12-10", "approved"]);
        const days = (await stand.rows("leave_days")).filter((d) => String(d["request_id"]) === String(first["id"]) && [1, true, "1"].includes(d["live"] as never));
        expect([...new Set(days.map((d) => String(d["day"]).slice(0, 10)))].sort()).toEqual(["2026-12-09", "2026-12-10"]);

        // Withdrawn by the manager with a reason, and never by the person.
        expect((await leave.move(co.alice.caller, first["id"], "withdraw", { reason: "Changed my mind" })).status).toBe(403);
        expect(FORBIDDEN).toContain((await leave.move(co.bob.caller, first["id"], "withdraw", { reason: "No" }, co.alice.caller)).status);
        expect(ok(await leave.move(co.mia.caller, first["id"], "withdraw", { reason: "The office is closed that week" })).data.status).toBe("withdrawn");
      }, 180_000);

      it("lets a person ask to give up approved leave, and the manager decide it: the request's events are the sample's (S23)", async () => {
        const leave = door(stand);
        const theirs = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2027-01-18", "2027-01-19");
        ok(await leave.decide(co.mia.caller, theirs["id"], "approved"));
        expect((await leave.cardOk(co.alice.caller, theirs["id"])).may).toContain("ask-cancel");
        const giveUp = () => leave.move(co.alice.caller, theirs["id"], "change/ask", { cancel: true, reason: "Plans fell through" });
        expect(FORBIDDEN, "a manager asks no give-up").toContain((await leave.move(co.mia.caller, theirs["id"], "change/ask", { cancel: true }, co.alice.caller)).status);
        // Asked, and declined: the leave stands.
        ok(await giveUp());
        expect((await leave.cardOk(co.mia.caller, theirs["id"])).may).toEqual(["approve-change", "decline-change", "withdraw"]);
        expect(ok(await leave.move(co.mia.caller, theirs["id"], "change/decide", { to: "declined", note: "We need you that week" })).data.status).toBe("approved");
        // Asked again, and approved: it is cancelled and its days go back.
        ok(await giveUp());
        expect(ok(await leave.move(co.mia.caller, theirs["id"], "change/decide", { to: "approved" })).data.status).toBe("cancelled");
        const live = (await stand.rows("leave_days")).filter((d) => String(d["request_id"]) === String(theirs["id"]) && [1, true, "1"].includes(d["live"] as never));
        expect(live).toEqual([]);
        const events = (await stand.rows("request_events")).filter((e) => String(e["request_id"]) === String(theirs["id"]));
        const kinds = events.map((e) => String(e["kind"]));
        expect(kinds.filter((k) => k.startsWith("cancel-"))).toEqual(["cancel-asked", "cancel-declined", "cancel-asked", "cancel-approved"]);
        // Each event leaves the request in the state the sample gives that kind.
        for (const e of events.filter((one) => String(one["kind"]) in TO_STATE)) expect(e["to_state"], String(e["kind"])).toBe(TO_STATE[String(e["kind"])]);
      }, 180_000);

      it("lets a cover decide, change and withdraw while the manager is away, and the next person up once the cover ends", async () => {
        const leave = door(stand);
        // Mia is off sick today and names Carl, who leads her, to cover.
        expect((await leave.sick(co.mia.caller, "2026-11-17")).status).toBe(201);
        const cover = ok(await leave.cover(co.mia.caller, co.mia.userId, co.carl.userId, "2026-11-17", "2026-11-24"), 201).data;
        const covers = await stand.rows("covers");
        expect(covers.filter((c) => String(c["id"]) === cover.id).map((c) => [String(c["for_user_id"]), String(c["cover_user_id"])])).toEqual([[co.mia.userId, co.carl.userId]]);
        // A cover is somebody who leads people, or HR: Bob leads nobody.
        expect((await leave.cover(co.mia.caller, co.mia.userId, co.bob.userId, "2026-11-25", "2026-11-26")).status).toBe(422);

        const bobs = await leave.ask(co.bob.caller, co.bob.employeeId, annual["id"], "2026-12-07", "2026-12-08");
        expect((await leave.cardOk(co.carl.caller, bobs["id"])).as).toBe("cover");
        // Mia is away today, so it is not hers to decide now: she can see it, and is told so.
        expect((await leave.decide(co.mia.caller, bobs["id"], "approved")).code).toBe("LEAVE_NOT_DECIDER");
        expect(ok(await leave.decide(co.carl.caller, bobs["id"], "approved")).data.status).toBe("approved");
        ok(await leave.move(co.bob.caller, bobs["id"], "change/ask", { first_day: "2026-12-08", last_day: "2026-12-08" }));
        expect(ok(await leave.move(co.carl.caller, bobs["id"], "change/decide", { to: "approved" })).data.first_day).toBe("2026-12-08");
        // Once approved, Carl still holds its card (he is the next person up from Mia as well as her cover), as whoever
        // would decide it were it waiting, and takes it back himself.
        const covering = await leave.cardOk(co.carl.caller, bobs["id"]);
        expect([covering.as, covering.may.includes("withdraw")]).toEqual(["next-up", true]);
        expect(ok(await leave.move(co.carl.caller, bobs["id"], "withdraw", { reason: "Cover for the audit" })).data.status).toBe("withdrawn");

        // The cover ends: Carl decides as the next person up from Mia, and as nothing once she is back.
        ok(await leave.endCover(co.mia.caller, cover.id));
        const alices = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-12-15", "2026-12-16");
        expect((await leave.cardOk(co.carl.caller, alices["id"])).as).toBe("next-up");
        expect(ok(await leave.decide(co.carl.caller, alices["id"], "declined", "Mia's team is short")).data.status).toBe("declined");
      }, 180_000);

      it("lets the manager confirm a return before the leave's last day, and the days after it come back", async () => {
        const leave = door(stand);
        const theirs = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-11-19", "2026-11-20");
        expect((await leave.move(co.alice.caller, theirs["id"], "back-early/ask", { last_day: "2026-11-19" }, co.alice.caller)).status, "not decided yet: her card offers only cancel").toBe(403);
        // Tomorrow Mia is back: she ends her sick report on the day it began, and decides.
        await stand.server.setClock(Date.parse("2026-11-18T09:40:00Z"));
        const sick = (await stand.rows("leave_requests")).find((r) => String(r["employee_id"]) === co.mia.employeeId && r["status"] === "reported")!;
        ok(await leave.move(co.mia.caller, sick["id"], "sick/end", { day: "2026-11-17" }));
        // Her report's end is mailed as the report was, under its declared kind: to Carl, never to her (S22 b).
        const mailOf = async (kind: string) => (await stand.rows("outbox")).filter((m) => String(m["request_id"]) === String(sick["id"]) && m["kind"] === kind).map((m) => String(m["employee_id"]));
        expect(await until(async () => ((await mailOf("leave-sick-ended")).length > 0 ? mailOf("leave-sick-ended") : undefined), "the end's mail", 30_000)).toEqual([co.carl.employeeId]);
        expect(await mailOf("leave-sick-reported")).toEqual([co.carl.employeeId]);
        expect((await leave.cardOk(co.mia.caller, theirs["id"])).may).toEqual(["approve", "decline"]);
        expect(ok(await leave.decide(co.mia.caller, theirs["id"], "approved")).data.status).toBe("approved");
        expect((await leave.move(co.alice.caller, theirs["id"], "back-early/ask", { last_day: "2026-11-19" })).code, "not started yet").toBe("VALIDATION_FAILED");

        await stand.server.setClock(Date.parse("2026-11-19T11:00:00Z"));
        ok(await leave.move(co.alice.caller, theirs["id"], "back-early/ask", { last_day: "2026-11-19" }));
        expect(FORBIDDEN).toContain((await leave.move(co.bob.caller, theirs["id"], "back-early/confirm", { last_day: "2026-11-19" }, co.alice.caller)).status);
        expect((await leave.move(co.alice.caller, theirs["id"], "back-early/confirm", { last_day: "2026-11-19" })).status, "the person").toBe(403);
        const back = ok(await leave.move(co.mia.caller, theirs["id"], "back-early/confirm", { last_day: "2026-11-19" })).data;
        expect([back.status, back.last_day]).toEqual(["approved", "2026-11-19"]);
        const days = (await stand.rows("leave_days")).filter((d) => String(d["request_id"]) === String(theirs["id"]));
        const live = (d: Row) => [1, true, "1"].includes(d["live"] as never);
        expect([...new Set(days.filter(live).map((d) => String(d["day"]).slice(0, 10)))]).toEqual(["2026-11-19"]);
        const friday = [...new Set(days.filter((d) => String(d["day"]).slice(0, 10) === "2026-11-20").map((d) => [String(d["state"]), d["live"] ?? null].join(" ")))];
        expect(friday).toEqual(["returned "]);
      }, 180_000);

      /** One request's events, oldest first, with their details read. */
      const eventsOf = async (id: unknown) =>
        (await stand.rows("request_events"))
          .filter((e) => String(e["request_id"]) === String(id))
          .sort((a, b) => Number(a["id"]) - Number(b["id"]))
          .map((e) => ({ kind: String(e["kind"]), as: String(e["as_role"]), data: (typeof e["data"] === "string" ? JSON.parse(e["data"]) : e["data"]) as Row | null }));

      it("takes a request of over five days in two steps: the manager's, then HR's", async () => {
        const leave = door(stand);
        // Seven working days, over the England policy's five.
        const long = await leave.ask(co.bob.caller, co.bob.employeeId, annual["id"], "2026-12-14", "2026-12-22");
        const before = await leave.cardOk(co.mia.caller, long["id"]);
        expect([before.status, before.may, before.noteNeeded]).toEqual(["pending", ["approve", "decline"], undefined]);
        const first = ok(await co.mia.caller.post<{ data: Card }>(leave.row(long["id"], "decide"), { to: "approved", seen: seenOf(before) })).data;
        expect([first.status, first.step]).toEqual(["pending", 2]);
        // Whoever signed the first step signs no second.
        expect((await leave.cardOk(co.mia.caller, long["id"])).may).toEqual([]);
        expect((await leave.decide(co.mia.caller, long["id"], "approved")).code).toBe("LEAVE_NOT_DECIDER");
        // What was seen before the first step is stale after it, though the state still reads `pending`.
        const stale = await co.hana.caller.post(leave.row(long["id"], "decide"), { to: "approved", seen: seenOf(before) });
        expect([stale.status, stale.code]).toEqual([409, "LEAVE_MOVED"]);
        expect((await leave.cardOk(co.bob.caller, long["id"])).status).toBe("pending");
        // HR is named at the second step, so needs no reason.
        const hanas = await leave.cardOk(co.hana.caller, long["id"]);
        expect([hanas.as, hanas.step, hanas.may, hanas.noteNeeded]).toEqual(["hr", 2, ["approve", "decline"], undefined]);
        const done = ok(await co.hana.caller.post<{ data: Card }>(leave.row(long["id"], "decide"), { to: "approved", seen: seenOf(hanas) })).data;
        expect([done.status, done.step]).toEqual(["approved", null]);
        expect((await eventsOf(long["id"])).filter((e) => e.kind !== "asked").map((e) => [e.kind, e.as])).toEqual([["step-approved", "manager"], ["approved", "hr"]]);
        const days = (await stand.rows("leave_days")).filter((d) => String(d["request_id"]) === String(long["id"]) && [1, true, "1"].includes(d["live"] as never));
        expect([...new Set(days.map((d) => String(d["state"])))]).toEqual(["approved"]);
        expect(new Set(days.map((d) => String(d["day"]).slice(0, 10))).size).toBe(7);
      }, 180_000);

      it("lets HR step in on a request not theirs only with a reason, and keeps it", async () => {
        const leave = door(stand);
        const short = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-12-03", "2026-12-04");
        const mias = await leave.cardOk(co.mia.caller, short["id"]);
        expect([mias.may, mias.noteNeeded]).toEqual([["approve", "decline"], undefined]);
        const hanas = await leave.cardOk(co.hana.caller, short["id"]);
        expect([hanas.as, hanas.may, hanas.noteNeeded]).toEqual(["hr", ["approve", "decline"], true]);
        for (const note of [undefined, "   "]) {
          const reply = await co.hana.caller.post(leave.row(short["id"], "decide"), { to: "approved", seen: seenOf(hanas), ...(note === undefined ? {} : { note }) });
          expect([reply.status, reply.code], JSON.stringify(note)).toEqual([422, "VALIDATION_FAILED"]);
        }
        expect((await leave.cardOk(co.alice.caller, short["id"])).status, "nothing moved").toBe("pending");
        const why = "Mia is on a course; agreed with her by phone";
        expect(ok(await leave.decide(co.hana.caller, short["id"], "approved", why)).data.status).toBe("approved");
        const decided = (await eventsOf(short["id"])).filter((e) => e.kind !== "asked");
        expect(decided.map((e) => [e.kind, e.as, e.data?.["note"]])).toEqual([["approved", "hr", why]]);
      }, 180_000);

      it("makes the accountant's report for HR, and refuses it to a manager and an employee (S6)", async () => {
        const report = leave("accountant-report");
        for (const who of [co.mia, co.alice]) {
          const refused = await who.caller.post(report, { from: "2026-11-01", to: "2026-11-30" });
          expect([refused.status, refused.code, refused.details["reason"]]).toEqual([403, "FORBIDDEN", "NO_LEAVE_REPORT_ACCESS"]);
        }
        const asked = await co.hana.caller.post<{ data: { id: string; status: string } }>(report, { from: "2026-11-01", to: "2026-11-30" });
        expect(asked.status, JSON.stringify(asked.body)).toBe(202);
        const id = asked.body.data.id;
        const done = await until(async () => {
          const state = ok(await co.hana.caller.get<{ data: { status: string } }>(`${report}/${id}`)).data;
          return ["ready", "failed", "expired"].includes(state.status) ? state : undefined;
        }, "the report", 120_000);
        expect(done.status).toBe("ready");
        const file = await co.hana.caller.get<string>(`${report}/${id}/download`);
        expect(file.status).toBe(200);
        expect(String(file.body)).toMatch(/sample people were left out/);
        for (const who of [co.mia, co.alice]) expect(FORBIDDEN).toContain((await who.caller.get(`${report}/${id}/download`)).status);
      }, 180_000);
    });
  });
});

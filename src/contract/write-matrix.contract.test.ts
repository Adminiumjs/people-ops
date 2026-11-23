/**
 * WHO WRITES WHAT, AND WHAT A SAMPLE PERSON REFUSES (T04, invariants 2, 4, 5).
 *
 * Every generic way to write, with somebody else's id, then the leave verbs.
 * Source engines only: the contract's server keeps its meta store on SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { KEPT_REFS } from "../manifest/roles.ts";
import { makeCompany, type Company } from "./company.ts";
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

      it.todo("decide, withdraw and the change and back-early moves by a manager or cover: waits for A8");
    });
  });
});

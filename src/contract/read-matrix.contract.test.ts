/**
 * WHO READS WHAT, THROUGH EVERY GENERIC DOOR (T04, invariant 3).
 *
 * Thirteen identities, signed in as themselves. Source engines only: the
 * contract's server keeps its meta store on SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables/index.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the read matrix must run here, and cannot: ${why}`);
const REFUSED = [403, 404];
/** Tables holding one person's rows, by the column that says whose. */
const OWN_TABLES: Record<string, string> = {
  employment: "employee_id", employee_private: "employee_id", employment_terms: "employee_id", leave_requests: "employee_id",
  leave_days: "employee_id", leave_balances: "employee_id", leave_lots: "employee_id", leave_entries: "employee_id",
  notices: "employee_id", expiry_notices: "employee_id", documents: "employee_id", read_receipts: "employee_id", asks: "employee_id",
};
const NEVER_A_COLLEAGUES = ["manager_since", "staff_ref", "user_id", "manager_user_id", "left_on", "language"];

describe.skipIf(why !== null)(`who reads what${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let request: Row;
      let secretDoc: Row;

      const list = async (who: Caller, ref: string) => {
        const out: Row[] = [];
        for (let offset = 0; ; offset += 200) {
          const reply = await who.get<{ data: Row[] }>(`${stand.data(ref)}?limit=200&offset=${String(offset)}`);
          if (reply.status !== 200) return { status: reply.status, rows: [] as Row[] };
          out.push(...reply.body.data);
          if (reply.body.data.length < 200) return { status: 200, rows: out };
        }
      };
      const onlyOwn = (rows: Row[], column: string, me: Person) => rows.filter((row) => String(row[column]) !== me.employeeId);

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 60 + index * PORTS_PER_ENGINE, "readm");
        co = await makeCompany(stand, engine);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const made = await co.alice.caller.post<{ data: Row }>(stand.data("leave_requests"), { values: { employee_id: co.alice.employeeId, leave_type_id: annual["id"], first_day: "2026-12-14", last_day: "2026-12-15" } });
        if (made.status !== 201) throw new Error(`Alice's request: ${String(made.status)} ${JSON.stringify(made.body).slice(0, 600)}`);
        request = made.body.data;
        secretDoc = ok(await co.hazel.caller.post<{ data: Row }>(stand.data("confidential_documents"), { values: { employee_id: co.alice.employeeId, title: "Right to work", kind: "right-to-work", added_on: "2026-11-01" } }), 201).data;
      }, 1_500_000);

      afterAll(async () => {
        await stand?.server.stop();
      });

      it("shows each person only their own rows of a personal table", async () => {
        for (const key of ["alice", "bob", "carl", "cora"]) {
          const me = co.people[key]!;
          for (const [ref, column] of Object.entries(OWN_TABLES)) {
            const { status, rows } = await list(me.caller, ref);
            expect(status, `${key} ${ref}`).toBe(200);
            expect(onlyOwn(rows, column, me), `${key} ${ref}`).toEqual([]);
          }
        }
      }, 600_000);

      it("shows Alice the rows that really are hers: the matrix above is not empty", async () => {
        for (const ref of ["employment", "employee_private", "employment_terms", "leave_requests", "leave_days", "leave_lots", "leave_balances", "leave_entries"]) {
          expect((await list(co.alice.caller, ref)).rows.length, ref).toBeGreaterThan(0);
        }
      }, 60_000);

      it("gives a manager their reports' employment and terms, and nothing else of theirs", async () => {
        const reports = [co.alice.employeeId, co.bob.employeeId, co.mia.employeeId].sort();
        for (const ref of ["employment", "employment_terms"]) {
          const { rows } = await list(co.mia.caller, ref);
          expect(rows.map((r) => String(r["employee_id"])).sort(), ref).toEqual(reports);
        }
        for (const [ref, column] of Object.entries(OWN_TABLES)) {
          if (ref === "employment" || ref === "employment_terms") continue;
          expect(onlyOwn((await list(co.mia.caller, ref)).rows, column, co.mia), ref).toEqual([]);
        }
      }, 300_000);

      it("shows a starter their own record and nothing about a colleague", async () => {
        const { rows } = await list(co.sue.caller, "employees");
        expect(rows.map((r) => String(r["id"]))).toEqual([co.sue.employeeId]);
        for (const ref of ["leave_requests", "leave_days", "leave_balances", "notices", "covers", "handbook"]) expect(REFUSED, ref).toContain((await list(co.sue.caller, ref)).status);
      }, 120_000);

      it("gives everyone the directory, and no colleague's keys", async () => {
        for (const key of ["alice", "mia", "cora"]) {
          const { rows } = await list(co.people[key]!.caller, "employees");
          expect(rows.length, key).toBeGreaterThanOrEqual(57);
          for (const row of rows) for (const name of NEVER_A_COLLEAGUES) expect(row, `${key} ${name}`).not.toHaveProperty(name);
        }
      }, 120_000);

      it("gives HR every record by name, and no confidential document", async () => {
        for (const key of ["hana", "rex"]) {
          const who = co.people[key]!.caller;
          expect((await list(who, "employee_private")).rows.length, key).toBeGreaterThanOrEqual(57);
          expect((await list(who, "leave_requests")).rows.some((r) => String(r["id"]) === String(request["id"])), key).toBe(true);
          expect(REFUSED, key).toContain((await list(who, "confidential_documents")).status);
        }
      }, 120_000);

      it("opens a confidential document to the Confidential role alone", async () => {
        for (const key of ["cora", "hazel"]) expect((await list(co.people[key]!.caller, "confidential_documents")).rows.some((d) => String(d["id"]) === String(secretDoc["id"])), key).toBe(true);
        for (const key of ["alice", "mia", "hana", "rex"]) expect(REFUSED, key).toContain((await co.people[key]!.caller.get(`${stand.data("confidential_documents")}/${String(secretDoc["id"])}`)).status);
      }, 120_000);

      it("keeps sickness records and leaving cases from everyone but HR", async () => {
        for (const ref of ["sick_records", "leaving_cases"]) {
          for (const key of ["alice", "mia", "carl", "cora", "sue"]) expect(REFUSED, `${key} ${ref}`).toContain((await list(co.people[key]!.caller, ref)).status);
          expect((await list(co.hana.caller, ref)).status, ref).toBe(200);
        }
      }, 120_000);

      it("reaches no HR table through a wildcard grant: Viewer, Editor, Admin or a role made from it", async () => {
        for (const [key, who] of Object.entries(co.outsiders)) {
          for (const table of TABLES) {
            const { status, rows } = await list(who, table.ref);
            expect(status === 200 ? rows : [], `${key} ${table.ref}`).toEqual([]);
          }
        }
      }, 600_000);

      it("refuses a colleague's row at the row, history and references doors", async () => {
        const doors = [`${stand.data("leave_requests")}/${String(request["id"])}`, `${stand.data("leave_requests")}/${String(request["id"])}/history`, `${stand.data("employee_private")}/${co.alice.privateId}`, `${stand.data("employee_private")}/${co.alice.privateId}/history`];
        for (const who of [co.bob, co.mia, co.carl, co.sue, co.cora]) for (const door of doors) expect(REFUSED, door).toContain((await who.caller.get(door)).status);
        for (const who of Object.values(co.outsiders)) for (const door of doors) expect(REFUSED, door).toContain((await who.get(door)).status);
        expect((await co.alice.caller.get(doors[0]!)).status).toBe(200);
        expect((await co.hana.caller.get(doors[2]!)).status).toBe(200);
      }, 300_000);

      it("finds a colleague's private words through no search", async () => {
        for (const who of [co.bob, co.mia, co.carl]) {
          const reply = await who.caller.get<{ data: Row[] }>(`${stand.data("employee_private")}?q=${encodeURIComponent("Private of alice")}&limit=50`);
          if (reply.status === 200) expect(reply.body.data.filter((r) => String(r["employee_id"]) === co.alice.employeeId)).toEqual([]);
          else expect(REFUSED).toContain(reply.status);
        }
      }, 120_000);

      it("exports nothing to anyone: no role holds the export grant", async () => {
        const of = (ref: string) => ({ connectionId: stand.connectionId, source: { kind: "table", table: co.tableIds[ref] }, format: "csv" });
        for (const who of [...Object.values(co.people).map((p) => p.caller), ...Object.values(co.outsiders)]) {
          for (const ref of ["leave_requests", "employee_private", "confidential_documents"]) expect(REFUSED, ref).toContain((await who.post("/api/v1/exports", of(ref))).status);
        }
      }, 300_000);

      it("tells the manager with a notice that holds no leave type", async () => {
        const notices = (await list(co.mia.caller, "notices")).rows;
        expect(notices.some((n) => String(n["request_id"]) === String(request["id"]))).toBe(true);
        for (const n of notices) for (const name of Object.keys(n)) expect(name).not.toMatch(/type/);
      }, 60_000);

      it("gives no leave type to a colleague", async () => {
        for (const who of [co.bob, co.carl]) expect((await list(who.caller, "leave_requests")).rows.filter((r) => String(r["employee_id"]) === co.alice.employeeId)).toEqual([]);
      }, 60_000);

      it.todo("a manager's team card, and a discreet type only from manager_since: waits for A8");
      it.todo("a cover's and the next person's fixed card, with no type or balance: waits for A8");
      it.todo("the away answer to a colleague: waits for A8");
      it.todo("lookups, file content, live frames and widget data for each identity: not yet written");
    });
  });
});

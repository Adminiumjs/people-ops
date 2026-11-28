/**
 * WHO READS WHAT, THROUGH EVERY GENERIC DOOR (T04, invariant 3).
 *
 * Thirteen identities, signed in as themselves, at the list, row, history,
 * search, export, lookup, file, live-frame and widget doors. Source engines
 * only: the contract's server keeps its meta store on SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables/index.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { door, NOT_FOR_A_DECIDER_ONLY, type Card } from "./door.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { MANIFEST_TEXT } from "./release.ts";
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
/** What the manager role reads of a direct report. */
const A_MANAGERS = ["employment", "employment_terms"];
/** A filter on one column's value. */
const where = (column: string, value: unknown) => `where=${encodeURIComponent(JSON.stringify({ column, op: "eq", value }))}`;

describe.skipIf(why !== null)(`who reads what${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let request: Row;
      let secretDoc: Row;
      let plainFile = "";
      let secretFile = "";

      const list = async (who: Caller, ref: string) => {
        const out: Row[] = [];
        for (let offset = 0; ; offset += 200) {
          const reply = await who.get<{ data: Row[] }>(`${stand.data(ref)}?limit=200&offset=${String(offset)}`);
          if (reply.status !== 200) return { status: reply.status, rows: [] as Row[] };
          out.push(...reply.body.data);
          if (reply.body.data.length < 200) return { status: 200, rows: out };
        }
      };
      /** A file on a row, as the desk uploads one. */
      const attach = async (who: Caller, ref: string, row: Row, name: string): Promise<string> => {
        const query = new URLSearchParams({ filename: name, connectionId: stand.connectionId, table: `hr_${ref}`, recordId: String(row["id"]), column: "file" });
        const file = ok(await who.post<{ data: { id: string }; ref: unknown }>(`/api/v1/files?${query.toString()}`, Buffer.from(`%PDF-1.4\n% ${name}\n%%EOF\n`)), 201);
        ok(await who.patch(`${stand.data(ref)}/${String(row["id"])}`, { values: { file: file.ref } }));
        return file.data.id;
      };
      /** What a person's live stream of a table carries while `act` runs. Refused at the door: `status` says so. */
      const listen = async (who: Caller, ref: string) => {
        const channel = `widget-data:${stand.connectionId}:${co.tableIds[ref]!}`;
        const stop = new AbortController();
        const reply = await who.fetchAs()(`/api/v1/events?channels=${encodeURIComponent(channel)}`, { headers: { accept: "text/event-stream" }, signal: stop.signal });
        const frames: string[] = [];
        if (reply.status === 200 && reply.body !== null) {
          const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader();
          void (async () => {
            let held = "";
            try {
              for (;;) {
                const { value, done } = await reader.read();
                if (done) return;
                held += value;
                const lines = held.split("\n");
                held = lines.pop() ?? "";
                for (const line of lines) if (line.startsWith("data: ")) frames.push(line.slice(6));
              }
            } catch {
              // stopped
            }
          })();
        }
        return { status: reply.status, frames, stop: () => stop.abort() };
      };
      const count = async (who: Caller, ref: string) => {
        const reply = await who.post<{ result: { value?: number | string | null } }>("/api/v1/widget-data/query", {
          descriptor: { kind: "table-query", connectionId: stand.connectionId, source: { name: `hr_${ref}`, type: "table" }, shape: "single-metric", aggregations: [{ fn: "count", alias: "n" }] },
        });
        return { status: reply.status, value: reply.status === 200 ? Number(reply.body.result.value ?? 0) : null, body: reply.body };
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
        secretFile = await attach(co.hazel.caller, "confidential_documents", secretDoc, "right-to-work.pdf");
        const plainDoc = ok(await co.hana.caller.post<{ data: Row }>(stand.data("documents"), { values: { employee_id: co.alice.employeeId, title: "Contract", kind: "contract", added_on: "2026-11-01" } }), 201).data;
        plainFile = await attach(co.hana.caller, "documents", plainDoc, "contract.pdf");
      }, 1_500_000);

      afterAll(async () => {
        await stand?.server.stop();
      });

      it("shows each person only their own rows of a personal table", async () => {
        for (const key of ["alice", "bob", "carl", "cora"]) {
          const me = co.people[key]!;
          // Carl leads Mia, so his manager role reaches her employment and terms, and nothing else of hers.
          const reports = key === "carl" ? [co.mia.employeeId] : [];
          for (const [ref, column] of Object.entries(OWN_TABLES)) {
            const { status, rows } = await list(me.caller, ref);
            expect(status, `${key} ${ref}`).toBe(200);
            const others = onlyOwn(rows, column, me).filter((row) => !(A_MANAGERS.includes(ref) && reports.includes(String(row[column]))));
            expect(others, `${key} ${ref}`).toEqual([]);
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
        for (const ref of A_MANAGERS) {
          const { rows } = await list(co.mia.caller, ref);
          expect(rows.map((r) => String(r["employee_id"])).sort(), ref).toEqual(reports);
          // Mia's manager reaches Mia, and not the people Mia leads.
          expect((await list(co.carl.caller, ref)).rows.map((r) => String(r["employee_id"])).sort(), `carl ${ref}`).toEqual([co.carl.employeeId, co.mia.employeeId].sort());
        }
        for (const [ref, column] of Object.entries(OWN_TABLES)) {
          if (ref === "employment" || ref === "employment_terms") continue;
          expect(onlyOwn((await list(co.mia.caller, ref)).rows, column, co.mia), ref).toEqual([]);
        }
      }, 300_000);

      it("gives a manager every team's limits and blocked periods to read, and no one else but HR (S31)", async () => {
        const team = (await stand.rows("departments"))[0]!;
        const made = {
          absence_limits: [
            ok(await co.hana.caller.post<{ data: Row }>(stand.data("absence_limits"), { values: { department_id: team["id"], first_day: "2026-12-21", last_day: "2026-12-31", places: 1 } }), 201).data,
            ok(await co.hana.caller.post<{ data: Row }>(stand.data("absence_limits"), { values: { department_id: null, first_day: "2027-03-01", last_day: "2027-03-05", places: 4, rule: "Stocktake week" } }), 201).data,
          ],
          blocked_days: [
            ok(await co.hana.caller.post<{ data: Row }>(stand.data("blocked_days"), { values: { department_id: team["id"], first_day: "2027-01-04", last_day: "2027-01-08", reason: "Year-end close" } }), 201).data,
            ok(await co.hana.caller.post<{ data: Row }>(stand.data("blocked_days"), { values: { department_id: null, first_day: "2027-02-01", last_day: "2027-02-01" } }), 201).data,
          ],
        };
        for (const [ref, rows] of Object.entries(made)) {
          const ids = rows.map((r) => String(r["id"]));
          // Mia leads Alice and Bob, Carl leads Mia: both read every row, the company-wide ones too.
          for (const key of ["mia", "carl"]) {
            const read = await list(co.people[key]!.caller, ref);
            expect(read.status, `${key} ${ref}`).toBe(200);
            expect(read.rows.map((r) => String(r["id"])), `${key} ${ref}`).toEqual(expect.arrayContaining(ids));
            expect((await co.people[key]!.caller.get(`${stand.data(ref)}/${ids[0]!}`)).status, `${key} ${ref} row`).toBe(200);
          }
          // Someone who leads nobody, and a starter, read neither table.
          for (const key of ["alice", "bob", "sue", "cora"]) expect(REFUSED, `${key} ${ref}`).toContain((await list(co.people[key]!.caller, ref)).status);
          // The manager reads; HR keeps them.
          const team2 = { department_id: team["id"], first_day: "2027-05-03", last_day: "2027-05-04" };
          expect(REFUSED.concat(400, 422), `mia ${ref} create`).toContain((await co.mia.caller.post(stand.data(ref), { values: ref === "absence_limits" ? { ...team2, places: 9 } : team2 })).status);
          expect(REFUSED.concat(400, 422), `mia ${ref} update`).toContain((await co.mia.caller.patch(`${stand.data(ref)}/${ids[0]!}`, { values: { last_day: "2027-12-31" } })).status);
          expect(REFUSED, `mia ${ref} delete`).toContain((await co.mia.caller.send("DELETE", `${stand.data(ref)}/${ids[0]!}`)).status);
          const kept = await stand.rows(ref);
          expect(kept.filter((r) => ids.includes(String(r["id"]))).map((r) => r["last_day"]), `${ref} unchanged`).toEqual(rows.map((r) => r["last_day"]));
          expect(kept.some((r) => r["first_day"] === "2027-05-03"), `${ref} nothing made`).toBe(false);
        }
      }, 180_000);

      it("gives HR alone Holiday Calendars' public holidays, to read and never to write, and fills a new place's year from them (T10)", async () => {
        const holidays = `/api/v1/data/${stand.connectionId}/holiday_calendars_holidays`;
        const read = async (who: Caller) => {
          const reply = await who.get<{ data: Row[] }>(`${holidays}?limit=200`);
          return { status: reply.status, rows: reply.status === 200 ? reply.body.data : [] };
        };
        const seeded = (await read(stand.staff)).rows;
        expect(seeded.length).toBeGreaterThan(0);
        // Everyone who holds HR: Hana, Hazel (also Confidential) and Rex (also Record keeper).
        for (const key of ["hana", "hazel", "rex"]) {
          const got = await read(co.people[key]!.caller);
          expect(got.status, key).toBe(200);
          expect(got.rows.map((h) => String(h["id"])).sort(), key).toEqual(seeded.map((h) => String(h["id"])).sort());
          const one = got.rows[0]!;
          expect((await co.people[key]!.caller.get(`${holidays}/${String(one["id"])}`)).status, `${key} row`).toBe(200);
        }
        // Nobody else: not a manager, an employee, a starter or the Confidential role alone.
        for (const key of ["alice", "bob", "mia", "carl", "sue", "cora"]) expect(REFUSED, key).toContain((await read(co.people[key]!.caller)).status);
        // HR reads them and never writes them.
        const christmas = seeded.find((h) => h["country"] === "GB" && h["region"] === "england-and-wales" && String(h["day"]).startsWith("2026-12-25"))!;
        expect(REFUSED.concat(400, 405, 422), "create").toContain((await co.hana.caller.post(holidays, { values: { country: "GB", day: "2027-12-31", name: "Hogmanay" } })).status);
        expect(REFUSED.concat(400, 405, 422), "update").toContain((await co.hana.caller.patch(`${holidays}/${String(christmas["id"])}`, { values: { name: "Xmas" } })).status);
        expect(REFUSED.concat(405), "delete").toContain((await co.hana.caller.send("DELETE", `${holidays}/${String(christmas["id"])}`)).status);
        expect((await read(stand.staff)).rows.find((h) => String(h["id"]) === String(christmas["id"]))?.["name"]).toBe("Christmas Day");
        // Places and days: a new place in England, its 2027 filled from the calendar, each day naming its holiday.
        const leeds = ok(await co.hana.caller.post<{ data: Row }>(stand.data("locations"), { values: { name: `Leeds ${engine}`, country: "GB", region: "england-and-wales", time_zone: "Europe/London" } }), 201).data;
        const year = seeded.filter((h) => h["country"] === "GB" && h["region"] === "england-and-wales" && String(h["day"]).startsWith("2027-"));
        expect(year).toHaveLength(8);
        for (const h of year) {
          const values = { location_id: leeds["id"], day: String(h["day"]).slice(0, 10), name: h["name"], kind: "holiday", source: "holiday-calendars", holiday_id: h["id"] };
          ok(await co.hana.caller.post(stand.data("days"), { values }), 201);
        }
        const filled = (await list(co.hana.caller, "days")).rows.filter((d) => String(d["location_id"]) === String(leeds["id"]));
        expect(filled.map((d) => [String(d["day"]).slice(0, 10), String(d["holiday_id"])]).sort()).toEqual(year.map((h) => [String(h["day"]).slice(0, 10), String(h["id"])]).sort());
        // A day HR types links to no holiday.
        const typed = ok(await co.hana.caller.post<{ data: Row }>(stand.data("days"), { values: { location_id: leeds["id"], day: "2027-07-30", name: "Summer shutdown", kind: "company" } }), 201).data;
        expect(typed["holiday_id"]).toBeNull();
      }, 180_000);

      it("shows a starter their own record and nothing about a colleague", async () => {
        const { rows } = await list(co.sue.caller, "employees");
        expect(rows.map((r) => String(r["id"]))).toEqual([co.sue.employeeId]);
        for (const ref of ["leave_requests", "leave_days", "leave_balances", "notices", "covers"]) expect(REFUSED, ref).toContain((await list(co.sue.caller, ref)).status);
      }, 120_000);

      it("gives a starter the company handbook as published, and no colleague's document (S25)", async () => {
        const policy = ok(await co.hana.caller.post<{ data: Row }>(stand.data("handbook"), { values: { slug: `joining-${engine}`, title: "Joining the company" } }), 201).data;
        const version = async (n: number) => ok(await co.hana.caller.post<{ data: Row }>(stand.data("handbook_versions"), { values: { handbook_id: policy["id"], version: n, summary: `Version ${String(n)}` } }), 201).data;
        const published = await version(1);
        const draft = await version(2);
        const publishedFile = await attach(co.hana.caller, "handbook_versions", published, "joining-v1.pdf");
        const draftFile = await attach(co.hana.caller, "handbook_versions", draft, "joining-v2.pdf");
        ok(await co.hana.caller.patch(`${stand.data("handbook_versions")}/${String(published["id"])}`, { values: { state: "published" } }));

        const policies = await list(co.sue.caller, "handbook");
        expect(policies.status).toBe(200);
        expect(policies.rows.map((r) => String(r["id"]))).toContain(String(policy["id"]));
        const versions = await list(co.sue.caller, "handbook_versions");
        expect(versions.status).toBe(200);
        expect(versions.rows.length).toBeGreaterThan(0);
        expect(versions.rows.every((r) => r["state"] === "published")).toBe(true);
        expect(versions.rows.filter((r) => String(r["handbook_id"]) === String(policy["id"])).map((r) => String(r["id"]))).toEqual([String(published["id"])]);
        expect(REFUSED).toContain((await co.sue.caller.get(`${stand.data("handbook_versions")}/${String(draft["id"])}`)).status);
        expect((await co.sue.caller.get(`/api/v1/files/${publishedFile}/content`)).status).toBe(200);
        expect(REFUSED).toContain((await co.sue.caller.get(`/api/v1/files/${draftFile}/content`)).status);
        // The handbook, never a person's own papers: hers only, and Alice's contract stays Alice's.
        const papers = await list(co.sue.caller, "documents");
        expect(papers.status).toBe(200);
        expect(onlyOwn(papers.rows, "employee_id", co.sue)).toEqual([]);
        expect(REFUSED).toContain((await co.sue.caller.get(`/api/v1/files/${plainFile}/content`)).status);
        // She reads; she never writes the handbook.
        expect(REFUSED.concat(400, 422)).toContain((await co.sue.caller.patch(`${stand.data("handbook_versions")}/${String(published["id"])}`, { values: { summary: "Mine" } })).status);
        expect(REFUSED.concat(400, 422)).toContain((await co.sue.caller.post(stand.data("handbook"), { values: { slug: `sue-${engine}`, title: "Sue's rules" } })).status);
      }, 180_000);

      it("gives everyone the directory, and no colleague's keys", async () => {
        for (const key of ["alice", "mia", "cora"]) {
          const { rows } = await list(co.people[key]!.caller, "employees");
          expect(rows.length, key).toBeGreaterThanOrEqual(57);
          for (const row of rows) for (const name of NEVER_A_COLLEAGUES) expect(row, `${key} ${name}`).not.toHaveProperty(name);
        }
      }, 120_000);

      /*
       * Lane E's E06: the desk must find the signed-in person's own row. `employees.user_id` can't be it: a role's
       * `readable` is one list of columns per table, whatever row it is read on (the engine's `rbac/read-limits.ts`),
       * and an employee's read of `employees` reaches every listed colleague. So the column stays HR's, and the person's
       * own row is found through their employment, whose account column no colleague of theirs reads.
       */
      it("finds each person's own row by their account, and no colleague's account anywhere", async () => {
        for (const key of ["sue", "alice", "mia", "carl", "cora"]) {
          const me = co.people[key]!;
          const mine = ok(await me.caller.get<{ data: Row[] }>(`${stand.data("employment")}?${where("person_user_id", me.userId)}&limit=5`)).data;
          expect(mine.map((r) => [String(r["employee_id"]), String(r["person_user_id"])]), key).toEqual([[me.employeeId, me.userId]]);
          const own = ok(await me.caller.get<{ data: Row }>(`${stand.data("employees")}/${me.employeeId}`)).data;
          expect(String(own["id"]), key).toBe(me.employeeId);
          expect(own, key).not.toHaveProperty("user_id");
          const byAccount = await me.caller.get(`${stand.data("employees")}?${where("user_id", me.userId)}&limit=5`);
          expect([byAccount.status, byAccount.code], key).toEqual([403, "COLUMN_FORBIDDEN"]);
        }
        // Somebody who does not lead Alice finds nothing by her account.
        for (const key of ["sue", "bob", "carl", "cora"]) {
          const found = await co.people[key]!.caller.get<{ data: Row[] }>(`${stand.data("employment")}?${where("person_user_id", co.alice.userId)}&limit=5`);
          expect(found.status === 200 ? found.body.data : [], key).toEqual([]);
        }
        for (const key of ["alice", "bob", "mia", "carl", "sue", "cora"]) {
          for (const ref of ["employees", "employee_private", "employment", "employment_terms"]) {
            const others = (await list(co.people[key]!.caller, ref)).rows.filter((r) => String(r["id"]) !== co.people[key]!.employeeId && String(r["employee_id"] ?? "") !== co.people[key]!.employeeId);
            for (const row of others) {
              // A manager reads their report's employment, account column included: that is the manager role's own reach.
              if (A_MANAGERS.includes(ref) && (key === "mia" || key === "carl")) continue;
              expect(row, `${key} ${ref}`).not.toHaveProperty("user_id");
              expect(row, `${key} ${ref}`).not.toHaveProperty("person_user_id");
            }
          }
        }
        // HR reads the column, so the refusal above is the role's and not a column that is not there.
        expect(ok(await co.hana.caller.get<{ data: Row }>(`${stand.data("employees")}/${co.alice.employeeId}`)).data["user_id"]).toBe(co.alice.userId);
      }, 300_000);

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

      it("reads a request through no notice: a lookup across the link gives a person told nothing of it", async () => {
        const query = ["type:request_id.leave_type_id", "first:request_id.first_day", "units:request_id.units", "who:request_id.person_user_id"].map((l) => `lookup=${encodeURIComponent(l)}`).join("&");
        const reply = await co.mia.caller.get<{ data: Row[] }>(`${stand.data("notices")}?limit=50&${query}`);
        if (reply.status === 200) {
          const told = reply.body.data.filter((n) => String(n["request_id"]) === String(request["id"]));
          expect(told.length).toBeGreaterThan(0);
          for (const n of told) for (const alias of ["type", "first", "units", "who"]) expect(n[alias] ?? null, alias).toBeNull();
        } else expect(REFUSED.concat(400, 422)).toContain(reply.status);
        // The same lookup does answer someone who reads requests, so the nulls above are a refusal and not a bad query.
        const hr = ok(await co.hana.caller.get<{ data: Row[] }>(`${stand.data("notices")}?limit=200&${query}`)).data.filter((n) => String(n["request_id"]) === String(request["id"]));
        expect(hr.length).toBeGreaterThan(0);
        for (const n of hr) expect(n["first"] ?? null).not.toBeNull();
      }, 60_000);

      it("reads no colleague's hidden column through a lookup, and still reads a directory one", async () => {
        const hidden = NEVER_A_COLLEAGUES.map((name) => `h_${name}:manager_id.${name}`);
        const query = [...hidden, "boss:manager_id.name"].map((l) => `lookup=${encodeURIComponent(l)}`).join("&");
        for (const key of ["alice", "bob", "mia"]) {
          const reply = await co.people[key]!.caller.get<{ data: Row[] }>(`${stand.data("employees")}?limit=200&${query}`);
          if (reply.status !== 200) {
            expect(REFUSED.concat(400, 422), key).toContain(reply.status);
            continue;
          }
          for (const row of reply.body.data) for (const name of NEVER_A_COLLEAGUES) expect(row[`h_${name}`] ?? null, `${key} ${name}`).toBeNull();
        }
        const named = ok(await co.bob.caller.get<{ data: Row[] }>(`${stand.data("employees")}?limit=200&lookup=${encodeURIComponent("boss:manager_id.name")}`)).data;
        expect(named.find((r) => String(r["id"]) === co.alice.employeeId)?.["boss"]).toBe("Mia Real");
      }, 60_000);

      it("reads nobody's private row through a lookup from their own", async () => {
        for (const who of [co.alice, co.bob]) {
          const reply = await who.caller.get<{ data: Row[] }>(`${stand.data("employment")}?limit=50&lookup=${encodeURIComponent("since:employee_id.manager_since")}&lookup=${encodeURIComponent("ref:employee_id.staff_ref")}`);
          if (reply.status === 200) for (const row of reply.body.data) expect([row["since"] ?? null, row["ref"] ?? null]).toEqual([null, null]);
          else expect(REFUSED.concat(400, 422)).toContain(reply.status);
        }
      }, 60_000);

      it("serves a person's document to them and HR, and to nobody else", async () => {
        const content = (who: Caller) => who.get(`/api/v1/files/${plainFile}/content`);
        for (const who of [co.alice, co.hana, co.rex]) expect((await content(who.caller)).status).toBe(200);
        for (const who of [co.bob, co.mia, co.carl, co.sue, co.cora]) expect(REFUSED).toContain((await content(who.caller)).status);
        for (const who of Object.values(co.outsiders)) expect(REFUSED).toContain((await content(who)).status);
      }, 120_000);

      it("serves a confidential file to the Confidential role alone, its own person included", async () => {
        const content = (who: Caller) => who.get(`/api/v1/files/${secretFile}/content`);
        for (const who of [co.cora, co.hazel]) expect((await content(who.caller)).status).toBe(200);
        for (const who of [co.alice, co.bob, co.mia, co.carl, co.sue, co.hana, co.rex]) expect(REFUSED).toContain((await content(who.caller)).status);
        for (const who of Object.values(co.outsiders)) expect(REFUSED).toContain((await content(who)).status);
      }, 120_000);

      it("sends a live frame of a row only to whoever reaches it, and never its personal columns", async () => {
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        const everyone: [string, Caller][] = [...Object.entries(co.people).map(([k, p]) => [k, p.caller] as [string, Caller]), ...Object.entries(co.outsiders)];
        for (const ref of ["employee_private", "leave_requests"]) {
          const streams = await Promise.all(everyone.map(async ([key, who]) => [key, await listen(who, ref)] as const));
          const of = (key: string) => streams.find(([k]) => k === key)![1];
          try {
            const before = Object.fromEntries(streams.map(([key, stream]) => [key, stream.frames.length]));
            if (ref === "employee_private") ok(await co.hana.caller.patch(`${stand.data(ref)}/${co.alice.privateId}`, { values: { phone: "+44 7700 900123" } }));
            else ok(await co.alice.caller.post(stand.data(ref), { values: { employee_id: co.alice.employeeId, leave_type_id: annual["id"], first_day: "2026-12-21", last_day: "2026-12-21" } }), 201);
            await until(async () => (of("alice").frames.length > before["alice"]! && of("hana").frames.length > before["hana"]! ? true : undefined), `${ref}'s frame`, 20_000);
            await new Promise((resolve) => setTimeout(resolve, 1_000));
            for (const key of ["bob", "mia", "carl", "sue", "cora"]) expect(of(key).frames.length - before[key]!, `${key} ${ref}`).toBe(0);
            for (const key of Object.keys(co.outsiders)) expect(of(key).status === 200 ? of(key).frames.length - before[key]! : 0, `${key} ${ref}`).toBe(0);
            for (const [key, stream] of streams) for (const frame of stream.frames) {
              expect(frame, `${key} ${ref}`).not.toContain("+44 7700 900123");
              // A frame nulls every personal column for everyone, the row's own person included.
              expect(frame, `${key} ${ref}`).not.toMatch(/"leave_type_id":(?!null)/);
            }
          } finally {
            for (const [, stream] of streams) stream.stop();
          }
        }
      }, 180_000);

      it("keeps the widget door from a screens-only account, and counts HR's rows for one that opens the console", async () => {
        for (const key of ["alice", "bob", "mia", "carl", "sue", "hana", "cora", "hazel"]) {
          for (const ref of ["leave_requests", "employee_private", "sick_records", "confidential_documents"]) {
            const answer = await count(co.people[key]!.caller, ref);
            expect([answer.status, (answer.body as { error?: { code?: string } }).error?.code], `${key} ${ref}`).toEqual([403, "APP_SCREENS_ONLY"]);
          }
        }
        // HR + Record keeper opens the console, so this door answers them, as HR.
        const rex = await count(co.rex.caller, "leave_requests");
        expect(rex.status, JSON.stringify(rex.body).slice(0, 300)).toBe(200);
        expect(rex.value).toBeGreaterThanOrEqual(455);
        expect(REFUSED).toContain((await count(co.rex.caller, "confidential_documents")).status);
        for (const who of Object.values(co.outsiders)) {
          for (const ref of ["leave_requests", "employee_private", "employees"]) {
            const answer = await count(who, ref);
            if (answer.status === 200) expect(answer.value, ref).toBe(0);
            else expect(REFUSED, ref).toContain(answer.status);
          }
        }
      }, 180_000);

      it("answers HR's figures, which need HR's named read of the requests, and Get started, to HR alone (A10)", async () => {
        const hr = (JSON.parse(MANIFEST_TEXT) as { roles: { key: string; permissions: string[] }[] }).roles.find((r) => r.key === "hr")!;
        expect(hr.permissions).toContain("table:@leave_requests:read_pii");
        const tiles = (who: Caller) =>
          who.post<{ result: { value?: number } }>("/api/v1/widget-data/query", {
            descriptor: { kind: "leave-figures", connectionId: stand.connectionId, source: { name: "hr_leave_requests", type: "table" }, shape: "single-metric", leave: { figure: "tiles", metric: "people" } },
          });
        // HR who opens the console (Rex) reads the figures whole; the widget door is no screens-only account's.
        const rex = await tiles(co.rex.caller);
        expect(rex.status, JSON.stringify(rex.body).slice(0, 300)).toBe(200);
        expect(rex.body.result.value).toBeGreaterThan(0);
        for (const key of ["hana", "mia", "cora"]) expect([(await tiles(co.people[key]!.caller)).status], key).toEqual([403]);
        // Get started's checks: each holder of the hr role, from the app's own screens, and nobody else.
        const setup = (who: Caller) => who.get<{ data: { people: number; gaps: Record<string, { count: number }> } }>(`/api/v1/leave/${stand.connectionId}/setup`);
        for (const key of ["hana", "hazel", "rex"]) {
          const answer = await setup(co.people[key]!.caller);
          expect(answer.status, key).toBe(200);
          expect(answer.body.data.people, key).toBeGreaterThan(0);
          expect(Object.keys(answer.body.data.gaps).sort(), key).toEqual(["noLocation", "noManager", "noPattern", "noSignIn"]);
        }
        for (const who of [co.mia.caller, co.cora.caller, co.alice.caller, ...Object.values(co.outsiders)]) expect(REFUSED).toContain((await setup(who)).status);
      }, 120_000);

      // From here the leave door's own answers (A8). Each test moves the company on, so they run last and in order.

      it("gives a manager the team card, and a discreet type only from manager_since", async () => {
        const leave = door(stand);
        const parental = (await stand.rows("leave_types")).find((t) => t["code"] === "parental")!;
        const since = (await stand.rows("employees")).find((e) => String(e["id"]) === co.alice.employeeId)!["manager_since"];
        expect(String(since).slice(0, 10)).toBe("2026-11-17");
        // HR records a discreet absence from before Mia managed Alice, and Alice books one after.
        const past = ok(await co.hana.caller.post<{ data: Card }>(leave.leave(`${encodeURIComponent("hr_leave_requests")}/record-past`), { employee_id: co.alice.employeeId, type: parental["id"], first_day: "2026-11-02", last_day: "2026-11-03", reason: "Recorded late" }), 201).data;
        const ahead = await leave.ask(co.alice.caller, co.alice.employeeId, parental["id"], "2026-12-09", "2026-12-10");

        const asked = await leave.cardOk(co.mia.caller, request["id"]);
        expect([asked.as, asked.type?.code, asked.label]).toEqual(["manager", "annual", undefined]);
        expect(asked.balance, "the manager reads the balance either side").toBeDefined();
        expect(asked.may).toEqual(["approve", "decline"]);
        const before = await leave.cardOk(co.mia.caller, past.id);
        expect([before.as, before.label]).toEqual(["manager", "Time off"]);
        for (const name of NOT_FOR_A_DECIDER_ONLY) if (name !== "events") expect(before, name).not.toHaveProperty(name);
        expect((await leave.cardOk(co.mia.caller, ahead["id"])).type?.code).toBe("parental");

        const team = ok(await co.mia.caller.get<{ data: { person: string; days: { day: string; type?: { code: string }; label?: string; state?: string }[] }[] }>(leave.leave(`${encodeURIComponent("hr_leave_requests")}/team?from=2026-11-01&to=2026-12-31`))).data;
        const alices = team.find((line) => line.person === co.alice.employeeId)!.days;
        const on = (day: string) => alices.filter((d) => d.day === day);
        // Before manager_since the day is somebody away: no type, and no state, since `recorded` or `reported` would say which.
        expect(on("2026-11-02").map((d) => [d.label, d.type, d.state])).toEqual([["Away", undefined, undefined]]);
        expect(on("2026-12-09").map((d) => d.type?.code)).toEqual(["parental"]);
        expect(on("2026-12-14").map((d) => [d.type?.code, d.state])).toEqual([["annual", "pending"]]);
        expect(team.map((line) => line.person).sort()).not.toContain(co.carl.employeeId);

        // Nobody else gets a team, or the card: a colleague, nor Mia's own manager while Mia is here to decide.
        expect(ok(await co.bob.caller.get<{ data: unknown[] }>(leave.leave(`${encodeURIComponent("hr_leave_requests")}/team?from=2026-11-01&to=2026-12-31`))).data).toEqual([]);
        for (const who of [co.bob, co.carl, co.sue]) expect(REFUSED, "card").toContain((await leave.card(who.caller, request["id"])).status);
      }, 180_000);

      it("answers a colleague's away question with days alone: no type, and nothing discreet ahead", async () => {
        const leave = door(stand);
        expect(ok(await leave.decide(co.mia.caller, request["id"], "approved")).data.status).toBe("approved");
        const away = (who: Caller) => who.get<{ data: { rows: { person: string; label: string; days: { day: string }[] }[] } }>(leave.leave(`${encodeURIComponent("hr_leave_requests")}/away?from=2026-12-01&to=2026-12-30`));
        const answer = ok(await away(co.bob.caller));
        const alices = answer.data.rows.find((row) => row.person === co.alice.employeeId)!;
        expect(alices.label).toBe("Away");
        // The approved annual days, and not her parental leave ahead, which is discreet.
        expect(alices.days.map((d) => d.day)).toEqual(["2026-12-14", "2026-12-15"]);
        expect(JSON.stringify(answer)).not.toMatch(/"type"|annual|parental|leave_type/i);
        for (const who of [co.sue.caller, ...Object.values(co.outsiders)]) expect(REFUSED).toContain((await away(who)).status);
      }, 120_000);

      it("counts the hr role as HR at the leave door, by its named read of period runs (S15x)", async () => {
        const leave = door(stand);
        // Every holder of the hr role is HR there, and reads the card whole: its events included.
        for (const key of ["hana", "hazel", "rex"]) {
          const card = await leave.cardOk(co.people[key]!.caller, request["id"]);
          expect([card.as, card.type?.code, Array.isArray(card.events)], key).toEqual(["hr", "annual", true]);
        }
        // Somebody without the role is not, a wildcard admin included.
        for (const who of [co.cora.caller, co.carl.caller, ...Object.values(co.outsiders)]) expect(REFUSED).toContain((await leave.card(who, request["id"])).status);
      }, 120_000);

      it("gives a cover, and then the next person up, the fixed card: no type, balance or events", async () => {
        const leave = door(stand);
        const annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        // Mia is off sick today and names Carl, who leads her, to cover.
        expect((await leave.sick(co.mia.caller, "2026-11-17")).status).toBe(201);
        const cover = ok(await leave.cover(co.mia.caller, co.mia.userId, co.carl.userId, "2026-11-17", "2026-11-24"), 201).data;
        expect((await leave.cover(co.bob.caller, co.mia.userId, co.bob.userId, "2026-11-17", "2026-11-24")).status, "only Mia or HR names her cover").toBe(403);
        const bobs = await leave.ask(co.bob.caller, co.bob.employeeId, annual["id"], "2026-12-07", "2026-12-08");

        const covering = await leave.cardOk(co.carl.caller, bobs["id"]);
        expect([covering.as, covering.label, covering.name, typeof covering.fits]).toEqual(["cover", "Time off", "Bob Real", "boolean"]);
        expect(covering.may).toEqual(["approve", "decline"]);
        for (const name of NOT_FOR_A_DECIDER_ONLY) expect(covering, name).not.toHaveProperty(name);
        // The card is all a cover gets: no leave table answers them.
        expect(REFUSED).toContain((await co.carl.caller.get(`${stand.data("leave_requests")}/${String(bobs["id"])}`)).status);
        expect((await list(co.carl.caller, "leave_requests")).rows.filter((r) => String(r["employee_id"]) === co.bob.employeeId)).toEqual([]);

        ok(await leave.endCover(co.mia.caller, cover.id));
        const up = await leave.cardOk(co.carl.caller, bobs["id"]);
        expect([up.as, up.label]).toEqual(["next-up", "Time off"]);
        for (const name of NOT_FOR_A_DECIDER_ONLY) expect(up, name).not.toHaveProperty(name);
        // The person reads their own card whole, so the gaps above are the door's.
        const own = await leave.cardOk(co.bob.caller, bobs["id"]);
        expect([own.as, own.type?.code]).toEqual(["person", "annual"]);
      }, 180_000);
    });
  });
});

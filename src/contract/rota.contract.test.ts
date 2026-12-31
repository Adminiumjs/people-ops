/**
 * LEAVE THAT REACHES STAFF ROTA: that somebody is away, and nothing of why.
 *
 * On each source engine a company on the released 0.2.2, with leave of its
 * own, is updated to this build and gets the Staff rota add-on. Then
 *
 *   - the update keeps every row; leave approved before the rota came is not
 *     brought over, and leave goes on while there is no rota;
 *   - approved leave, a sick report and what HR records are days away there,
 *     at every place the person works; changed days move, taken back is gone;
 *   - a sick day and a day's holiday are the same to whoever reads the rota:
 *     the planner, the lead, a colleague, and what is kept behind it;
 *   - a planner can take such days out of the rota: leave goes on here as if
 *     nothing had happened, and days that change arrive again;
 *   - somebody nobody is linked to comes with a staff reference, never a name;
 *   - switched off, leave and sick reports go on, and the days that still
 *     stand arrive once it is on again; only days it already has can't be
 *     changed meanwhile, and nothing of such a change is kept.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables/index.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { door, seenOf, type Card } from "./door.ts";
import { addOnBundle, appBundle, Caller, ENGINES, missing, missingAddOn, ok, PORTS_PER_ENGINE, until, type Engine, type Reply } from "./harness.ts";
import { LAST_RELEASE, lastRelease } from "./released.ts";
import { ADMIN, CLOCK, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing() ?? missingAddOn("staff-rota") ?? (lastRelease() === null ? `the tag v${LAST_RELEASE} is not in this clone` : null);
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the rota contract must run here, and cannot: ${why}`);

const day = (value: unknown): string => String(value).slice(0, 10);
const NEW: Readonly<Record<string, readonly string[]>> = { leave_requests: ["staff_ref"] };

describe.skipIf(why !== null)(`leave that reaches Staff rota${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let leave: ReturnType<typeof door>;
      let annual: unknown;
      let clock = CLOCK + 3_600_000;
      const members: Record<string, unknown> = {};
      const viewers = {} as Record<"planner" | "lead" | "colleague", Caller>;

      const rota = (table: string) => `/api/v1/data/${stand.connectionId}/${encodeURIComponent(`staff_rota_${table}`)}`;
      const read = async (table: string, by: Caller = stand.staff): Promise<Row[]> => ok(await by.get<{ data: Row[] }>(`${rota(table)}?limit=200`)).data;
      const make = async (table: string, values: Row): Promise<Row> => ok(await stand.staff.post<{ data: Row }>(rota(table), { values }), 201).data;
      /** The days somebody is away in the rota, as an administrator reads them: `place first–last state`. */
      const away = async (person: Person): Promise<string[]> =>
        (await read("away")).filter((row) => String(row["person_row"]) === person.employeeId).map((row) => `${Object.entries(members).find(([, id]) => String(id) === String(row["member_id"]))?.[0] ?? "nobody"} ${day(row["first_day"])}–${day(row["last_day"])} ${String(row["state"])}`).sort();
      const active = async (person: Person): Promise<string[]> => (await away(person)).filter((row) => row.endsWith(" active")).map((row) => row.replace(/ active$/, ""));
      const verb = async (who: Caller, id: unknown, path: string, body: Row): Promise<Reply<{ data: Card }>> => who.post<{ data: Card }>(leave.row(id, path), { ...body, seen: seenOf(await leave.cardOk(who, id)) });
      const approve = async (who: Person, first: string, last: string): Promise<Row> => {
        const asked = await leave.ask(who.caller, who.employeeId, annual, first, last);
        expect(ok(await leave.decide(co.mia.caller, asked["id"], "approved")).data.status).toBe("approved");
        return asked;
      };

      beforeAll(async () => {
        const was = lastRelease()!;
        stand = await standUp(engine as Engine, PORT_BASE + 500 + index * PORTS_PER_ENGINE, "rota", { app: appBundle(was) });
        co = await makeCompany(stand, engine);
        leave = door(stand);
        annual = (await stand.rows("leave_types")).find((type) => type["code"] === "annual")!["id"];
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it(`a company on ${LAST_RELEASE} has leave of its own, and is updated in place with every row kept`, async () => {
        await approve(co.alice, "2026-12-01", "2026-12-02");
        const sick = ok(await leave.sick(co.bob.caller, "2026-11-17"), 201).data;
        ok(await verb(co.bob.caller, sick.id, "sick/end", { day: "2026-11-17" }));
        clock += 600_000;
        await stand.server.setClock(clock, true);
        const all = async (): Promise<Record<string, Row[]>> => Object.fromEntries(await Promise.all(TABLES.map(async (table) => [table.ref, (await stand.rows(table.ref)).sort((a, b) => Number(a["id"]) - Number(b["id"]))] as const)));
        const before = await all();
        const app = appBundle();
        expect([200, 201]).toContain((await stand.staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer)).status);
        const { plan } = ok(await stand.staff.post<{ plan: { installable: boolean; checksum: string; problems?: unknown[]; tables: { ref: string; edits: { kind: string; column: string }[] }[]; roleTables?: { wider?: unknown }[] } }>("/api/v1/apps/plan", { key: app.key, version: app.version, connectionId: stand.connectionId }));
        expect([plan.installable, plan.problems ?? []]).toEqual([true, []]);
        expect(plan.tables.flatMap((table) => table.edits.map((edit) => [table.ref, edit.kind, edit.column]))).toEqual([["leave_requests", "add-column", "staff_ref"]]);
        // Nobody is asked for a new right.
        expect((plan.roleTables ?? []).filter((one) => one.wider !== undefined)).toEqual([]);
        const updated = await stand.staff.post<{ from: string; to: string; app?: { rules?: { skipped: unknown[] } } }>("/api/v1/apps/hr/update", { planChecksum: plan.checksum });
        expect([updated.status, updated.body.from, updated.body.to, updated.body.app?.rules?.skipped ?? []], JSON.stringify(updated.body).slice(0, 2000)).toEqual([200, LAST_RELEASE, app.version, []]);
        const after = await all();
        for (const [ref, rows] of Object.entries(before)) expect([ref, after[ref]!.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => !(NEW[ref] ?? []).includes(column))))]).toEqual([ref, rows]);
        await stand.server.setClock(clock);
        // No rota yet: leave is leave.
        await approve(co.alice, "2026-12-03", "2026-12-03");
      }, 600_000);

      it("Staff rota is added: leave from before stays where it was", async () => {
        const addOn = addOnBundle("staff-rota");
        const staged = await stand.staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(addOn.integrity)}`, addOn.buffer);
        expect([200, 201], JSON.stringify(staged.body).slice(0, 1500)).toContain(staged.status);
        const where = { key: addOn.key, version: addOn.version, attachTo: ["hr"], connectionId: stand.connectionId };
        const { plan } = ok(await stand.staff.post<{ plan: { checksum?: string; installable?: boolean } }>("/api/v1/add-ons/plan", where));
        const added = await stand.staff.post("/api/v1/add-ons", { ...where, ...(plan.checksum === undefined ? {} : { planChecksum: plan.checksum }), publicAccess: true, roleTables: true });
        expect([200, 201], JSON.stringify(added.body).slice(0, 1500)).toContain(added.status);
        if ((await read("settings")).length === 0) await make("settings", {});
        const roles = ok(await stand.staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const hire = async (key: string, ...names: string[]): Promise<{ caller: Caller; id: string }> => {
          clock += 61_000;
          await stand.server.setClock(clock);
          const email = `rota-${key}-${engine}@foundry-staff.dev`;
          const made = ok(await stand.staff.post<{ invite: { token: string }; user?: { id: string }; userId?: string }>("/api/v1/users", { email, name: key, roleIds: names.map((name) => roles.find((role) => role.name === name)!.id) }), 201);
          ok(await new Caller(stand.server.base, { origin: stand.server.base }).post("/api/v1/auth/password/reset", { token: made.invite.token, newPassword: ADMIN.password }));
          const caller = new Caller(stand.server.base, { origin: stand.server.base });
          await caller.signIn(email, ADMIN.password);
          return { caller, id: made.user?.id ?? made.userId ?? "" };
        };
        const [planner, lead, colleague] = [await hire("planner", "Rota planner"), await hire("lead", "Member of staff", "Place lead"), await hire("colleague", "Member of staff")];
        Object.assign(viewers, { planner: planner.caller, lead: lead.caller, colleague: colleague.caller });
        const places = { A: await make("places", { name: "Mill Lane", time_zone: "Europe/London" }), B: await make("places", { name: "Harbour", time_zone: "Europe/London" }) };
        const join = async (key: string, at: string, values: Row, more: Row = {}): Promise<void> => {
          const person = await make("people", { short_name: key, ...values });
          for (const place of at.split("")) members[`${key}@${place}`] = (await make("members", { place_id: places[place as "A" | "B"]["id"], person_id: person["id"], ...more }))["id"];
        };
        await join("lena", "AB", { user_id: lead.id }, { lead: true });
        await join("cole", "AB", { user_id: colleague.id });
        await join("alice", "AB", { source_table: "hr:employees", source_row: co.alice.employeeId });
        await join("bob", "AB", { source_table: "hr:employees", source_row: co.bob.employeeId });
        expect(await read("away")).toEqual([]);
      }, 600_000);

      it("approved leave is there at both places, moves with a change, and goes when it is taken back", async () => {
        const asked = await approve(co.alice, "2026-12-14", "2026-12-16");
        expect(await active(co.alice)).toEqual(["alice@A 2026-12-14–2026-12-16", "alice@B 2026-12-14–2026-12-16"]);
        ok(await verb(co.alice.caller, asked["id"], "change/ask", { first_day: "2026-12-15", last_day: "2026-12-17" }));
        expect(await active(co.alice)).toEqual(["alice@A 2026-12-14–2026-12-16", "alice@B 2026-12-14–2026-12-16"]);
        ok(await verb(co.mia.caller, asked["id"], "change/decide", { to: "approved" }));
        expect(await active(co.alice)).toEqual(["alice@A 2026-12-15–2026-12-17", "alice@B 2026-12-15–2026-12-17"]);
        ok(await verb(co.mia.caller, asked["id"], "withdraw", { reason: "The audit moved." }));
        expect(await active(co.alice)).toEqual([]);
        // Asked for and declined never arrives.
        const no = await leave.ask(co.bob.caller, co.bob.employeeId, annual, "2026-12-21", "2026-12-21");
        ok(await leave.decide(co.mia.caller, no["id"], "declined", "Stocktake."));
        expect(await away(co.bob)).toEqual([]);
      }, 300_000);

      it("a sickness that grew day by day and a holiday of the same days are the same to whoever reads the rota", async () => {
        await approve(co.bob, "2026-11-18", "2026-11-20");
        const at = async (when: string) => {
          clock = Date.parse(when);
          await stand.server.setClock(clock);
          await stand.staff.signIn(ADMIN.email, ADMIN.password);
        };
        await at("2026-11-18T08:00:00Z");
        const sick = ok(await leave.sick(co.alice.caller, "2026-11-18"), 201).data;
        expect(await active(co.alice)).toEqual(["alice@A 2026-11-18–2026-11-18", "alice@B 2026-11-18–2026-11-18"]);
        await at("2026-11-19T08:00:00Z");
        ok(await verb(co.alice.caller, sick.id, "sick/extend", { day: "2026-11-19" }));
        await at("2026-11-20T08:00:00Z");
        ok(await verb(co.alice.caller, sick.id, "sick/extend", { day: "2026-11-20" }));
        ok(await verb(co.alice.caller, sick.id, "sick/end", { day: "2026-11-20" }));
        // Over there it was written again and again; the holiday once.
        expect((await away(co.alice)).filter((row) => row.includes("2026-11-18–") && row.endsWith("withdrawn")).length).toBeGreaterThan(0);
        expect([await active(co.alice), await active(co.bob)]).toEqual([["alice@A 2026-11-18–2026-11-20", "alice@B 2026-11-18–2026-11-20"], ["bob@A 2026-11-18–2026-11-20", "bob@B 2026-11-18–2026-11-20"]]);
        const seen = async (who: Caller, person: "alice" | "bob"): Promise<string[]> => {
          const mine = [`${person}@A`, `${person}@B`].map((one) => String(members[one]));
          const employee = co[person].employeeId;
          return (await read("away", who)).filter((row) => mine.includes(String(row["member_id"]))).map((row) => JSON.stringify(Object.entries(row).filter(([column]) => column !== "id").map(([column, value]) => [column, column === "member_id" ? mine.indexOf(String(value)) : String(value) === employee ? "who" : value]).sort())).sort();
        };
        for (const [name, who] of Object.entries(viewers)) {
          const [ill, off] = [await seen(who, "alice"), await seen(who, "bob")];
          expect([name, ill]).toEqual([name, off]);
          expect([name, ill.length]).toEqual([name, name === "colleague" ? 0 : 2]);
          expect([403, 404]).toContain((await who.get(rota("day_receipts"))).status);
          // Nor in a roundabout way: by the order it was written in, or by asking for what is taken back.
          for (const asked of ["order=created_at.desc", `where=${encodeURIComponent(JSON.stringify({ column: "created_at", op: "gt", value: "2026-01-01T00:00:00.000Z" }))}`]) {
            const said = await who.get(`${rota("away")}?limit=5&${asked}`);
            expect([name, asked, said.status, [400, 403, 422].includes(said.status)]).toEqual([name, asked, said.status, true]);
          }
          const back = ok(await who.get<{ data: Row[] }>(`${rota("away")}?limit=5&where=${encodeURIComponent(JSON.stringify({ column: "state", op: "eq", value: "withdrawn" }))}`)).data;
          expect([name, back]).toEqual([name, []]);
        }
        // Nor behind it, where only an administrator looks: no kind, no reason, no sickness.
        const kept = JSON.stringify([await read("away"), await read("day_receipts")]);
        for (const word of ["sick", "annual", "holiday", "leave_type", "reason", "reported", "Alice", "Bob"]) expect([word, kept.includes(word)]).toEqual([word, false]);
      }, 600_000);

      it("days a planner took out of the rota: the leave here stands, can still be changed and taken back", async () => {
        const takeOut = async (): Promise<void> => {
          const rows = (await read("away", viewers.planner)).filter((row) => String(row["person_row"]) === co.alice.employeeId && day(row["first_day"]).startsWith("2027-02"));
          expect(rows.length).toBe(2);
          for (const row of rows) {
            expect([403, 404]).toContain((await viewers.lead.patch(`${rota("away")}/${String(row["id"])}`, { values: { state: "withdrawn" } })).status);
            ok(await viewers.planner.patch(`${rota("away")}/${String(row["id"])}`, { values: { state: "withdrawn" } }));
          }
          expect((await active(co.alice)).filter((row) => row.includes(" 2027-02"))).toEqual([]);
        };
        const asked = await approve(co.alice, "2027-02-08", "2027-02-09");
        await takeOut();
        expect((await stand.rows("leave_requests")).find((row) => String(row["id"]) === String(asked["id"]))!["status"]).toBe("approved");
        ok(await verb(co.alice.caller, asked["id"], "change/ask", { first_day: "2027-02-09", last_day: "2027-02-10" }));
        ok(await verb(co.mia.caller, asked["id"], "change/decide", { to: "approved" }));
        expect((await active(co.alice)).filter((row) => row.includes(" 2027-02"))).toEqual(["alice@A 2027-02-09–2027-02-10", "alice@B 2027-02-09–2027-02-10"]);
        await takeOut();
        ok(await verb(co.mia.caller, asked["id"], "withdraw", { reason: "Moved." }));
        expect((await active(co.alice)).filter((row) => row.includes(" 2027-02"))).toEqual([]);
      }, 300_000);

      it("what HR records for somebody nobody is linked to waits there with a staff reference, and never a name", async () => {
        const asked = await approve(co.alice, "2026-12-30", "2026-12-30");
        ok(await verb(co.mia.caller, asked["id"], "withdraw", { reason: "Moved." }));
        ok(await stand.staff.patch(`${stand.data("employees")}/${co.carl.employeeId}`, { values: { staff_ref: "F-07" } }));
        const mine = await leave.ask(co.carl.caller, co.carl.employeeId, annual, "2026-12-10", "2026-12-11");
        ok(await leave.decide(co.hana.caller, mine["id"], "approved", "No manager."));
        const waiting = (await read("away")).filter((row) => String(row["person_row"]) === co.carl.employeeId);
        expect(waiting.map((row) => [row["member_id"], row["who"], row["state"]])).toEqual([[null, "F-07", "active"]]);
        expect(JSON.stringify(waiting)).not.toContain("Carl");
      }, 300_000);

      it("switched off, leave goes on, and the days arrive once it is on again: those that still stand", async () => {
        const switched = async (enabled: boolean) => ok(await stand.staff.patch("/api/v1/add-ons/staff-rota", { attachedTo: "hr", enabled }));
        const waited = async () => (await active(co.alice)).filter((row) => row.startsWith("alice@A 2027") || row.startsWith("alice@A 2026-11-23"));
        // A Monday, with a clock that runs: what waits is asked for again by the clock.
        clock = Date.parse("2026-11-23T08:00:00Z");
        await stand.server.setClock(clock);
        await stand.staff.signIn(ADMIN.email, ADMIN.password);
        const known = await approve(co.alice, "2027-01-11", "2027-01-11");
        const ill = ok(await leave.sick(co.bob.caller, "2026-11-23"), 201).data;
        await switched(false);
        await approve(co.alice, "2027-01-12", "2027-01-12");
        const undone = await approve(co.alice, "2027-01-14", "2027-01-14");
        ok(await verb(co.mia.caller, undone["id"], "withdraw", { reason: "Moved." }));
        const sick = ok(await leave.sick(co.alice.caller, "2026-11-23"), 201).data;
        expect(sick["status"]).toBe("reported");
        ok(await verb(co.mia.caller, known["id"], "withdraw", { reason: "Moved." }));
        // Days it already has stay as they are until then, here and there.
        clock = Date.parse("2026-11-24T08:00:00Z");
        await stand.server.setClock(clock);
        await stand.staff.signIn(ADMIN.email, ADMIN.password);
        const longer = await verb(co.bob.caller, ill.id, "sick/extend", { day: "2026-11-24" });
        expect([longer.status, longer.code]).toEqual([409, "POSTING_REFUSED"]);
        expect(day((await stand.rows("leave_requests")).find((row) => String(row["id"]) === String(ill.id))!["last_day"])).toBe("2026-11-23");
        // Nothing moves over there meanwhile: neither what came, nor what was taken back.
        expect(await waited()).toEqual(["alice@A 2027-01-11–2027-01-11"]);
        await switched(true);
        // A rule that was off is asked for again within ten minutes.
        clock += 15 * 60_000;
        await stand.server.setClock(clock);
        await until(async () => ((await waited()).length === 2 && !(await waited()).includes("alice@A 2027-01-11–2027-01-11") ? true : undefined), "the days that waited", 180_000);
        expect(await waited()).toEqual(["alice@A 2026-11-23–2026-11-23", "alice@A 2027-01-12–2027-01-12"]);
        ok(await verb(co.bob.caller, ill.id, "sick/extend", { day: "2026-11-24" }));
        expect((await active(co.bob)).filter((row) => row.includes("2026-11-23"))).toEqual(["bob@A 2026-11-23–2026-11-24", "bob@B 2026-11-23–2026-11-24"]);
      }, 400_000);
    });
  });
});

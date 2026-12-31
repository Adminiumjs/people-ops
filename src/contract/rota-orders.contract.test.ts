/**
 * STAFF ROTA AND PEOPLE, UPDATED IN EITHER ORDER.
 *
 * A company on the released 0.2.2 has the Staff rota of 1.0.68. Whichever of
 * the two it updates first, leave is approved and sick days are reported in
 * between, and with both up to date the rota shows who is away and nobody who
 * plans or leads reads how the days came about, those from in between too.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { makeCompany, type Company, type Person } from "./company.ts";
import { door, seenOf } from "./door.ts";
import { addOnBundle, appBundle, Caller, ENGINES, missing, missingAddOn, ok, PORTS_PER_ENGINE, ROTA_BEFORE, rotaBeforeHere, type Engine } from "./harness.ts";
import { LAST_RELEASE, lastRelease } from "./released.ts";
import { ADMIN, CLOCK, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing() ?? missingAddOn("staff-rota") ?? (rotaBeforeHere() ? null : "CONTRACT_ROTA_BEFORE is not set (the built add-ons 1.0.68)") ?? (lastRelease() === null ? `the tag v${LAST_RELEASE} is not in this clone` : null);
if (why !== null && rotaBeforeHere() && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the rota contract must run here, and cannot: ${why}`);
const day = (value: unknown): string => String(value).slice(0, 10);

describe.skipIf(why !== null)(`Staff rota 1.0.68 and People ${LAST_RELEASE}${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available).each(["People first", "the rota first"] as const)(`on ${engine}, %s`, (order) => {
      let stand: Stand;
      let co: Company;
      let leave: ReturnType<typeof door>;
      let annual: unknown;
      let clock = CLOCK + 3_600_000;
      const viewers = {} as Record<"planner" | "lead", Caller>;
      const states: unknown[] = [];
      const rota = (table: string) => `/api/v1/data/${stand.connectionId}/${encodeURIComponent(`staff_rota_${table}`)}`;
      const read = async (table: string, by: Caller = stand.staff): Promise<Row[]> => ok(await by.get<{ data: Row[] }>(`${rota(table)}?limit=200`)).data;
      const make = async (table: string, values: Row): Promise<Row> => ok(await stand.staff.post<{ data: Row }>(rota(table), { values }), 201).data;
      const tick = async (): Promise<void> => {
        clock += 61_000;
        await stand.server.setClock(clock);
      };
      const active = async (who: Person): Promise<string[]> => (await read("away")).filter((row) => String(row["person_row"]) === who.employeeId && row["state"] === "active").map((row) => `${day(row["first_day"])}–${day(row["last_day"])}`).sort();
      const approve = async (who: Person, first: string, last: string): Promise<Row> => {
        const asked = await leave.ask(who.caller, who.employeeId, annual, first, last);
        expect(ok(await leave.decide(co.mia.caller, asked["id"], "approved")).data.status).toBe("approved");
        return asked;
      };
      const updatePeople = async (): Promise<void> => {
        const app = appBundle();
        expect([200, 201]).toContain((await stand.staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer)).status);
        const { plan } = ok(await stand.staff.post<{ plan: { installable: boolean; checksum: string; addOns?: { key: string; state?: string }[] } }>("/api/v1/apps/plan", { key: app.key, version: app.version, connectionId: stand.connectionId }));
        expect(plan.installable).toBe(true);
        states.push(plan.addOns?.find((one) => one.key === "staff-rota")?.state);
        const updated = await stand.staff.post<{ to: string }>("/api/v1/apps/hr/update", { planChecksum: plan.checksum });
        expect([updated.status, updated.body.to], JSON.stringify(updated.body).slice(0, 1500)).toEqual([200, app.version]);
      };
      const updateRota = async (): Promise<void> => {
        const newer = addOnBundle("staff-rota");
        expect([200, 201]).toContain((await stand.staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(newer.integrity)}`, newer.buffer)).status);
        const next = ok(await stand.staff.post<{ checksum?: string }>("/api/v1/add-ons/staff-rota/update/plan", { to: newer.version }));
        const reply = await stand.staff.post("/api/v1/add-ons/staff-rota/update", { to: newer.version, ...(next.checksum === undefined ? {} : { planChecksum: next.checksum }), publicAccess: true, roleTables: true });
        expect(reply.status, JSON.stringify(reply.body).slice(0, 1500)).toBe(200);
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 700 + index * PORTS_PER_ENGINE, "orders", { app: appBundle(lastRelease()!) });
        co = await makeCompany(stand, engine);
        leave = door(stand);
        annual = (await stand.rows("leave_types")).find((type) => type["code"] === "annual")!["id"];
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("has the rota of 1.0.68 connected, which hears nothing of leave yet", async () => {
        const addOn = addOnBundle("staff-rota", ROTA_BEFORE);
        expect(addOn.version).toBe("1.0.68");
        expect([200, 201]).toContain((await stand.staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(addOn.integrity)}`, addOn.buffer)).status);
        const where = { key: addOn.key, version: addOn.version, attachTo: ["hr"], connectionId: stand.connectionId };
        const { plan } = ok(await stand.staff.post<{ plan: { checksum?: string } }>("/api/v1/add-ons/plan", where));
        const added = await stand.staff.post("/api/v1/add-ons", { ...where, ...(plan.checksum === undefined ? {} : { planChecksum: plan.checksum }), publicAccess: true, roleTables: true });
        expect([200, 201], JSON.stringify(added.body).slice(0, 1500)).toContain(added.status);
        if ((await read("settings")).length === 0) await make("settings", {});
        const roles = ok(await stand.staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const hire = async (key: string, ...names: string[]): Promise<{ caller: Caller; id: string }> => {
          await tick();
          const email = `orders-${key}-${engine}@foundry-staff.dev`;
          const made = ok(await stand.staff.post<{ invite: { token: string }; user?: { id: string }; userId?: string }>("/api/v1/users", { email, name: key, roleIds: names.map((name) => roles.find((role) => role.name === name)!.id) }), 201);
          ok(await new Caller(stand.server.base, { origin: stand.server.base }).post("/api/v1/auth/password/reset", { token: made.invite.token, newPassword: ADMIN.password }));
          const caller = new Caller(stand.server.base, { origin: stand.server.base });
          await caller.signIn(email, ADMIN.password);
          return { caller, id: made.user?.id ?? made.userId ?? "" };
        };
        const [planner, lead] = [await hire("planner", "Rota planner"), await hire("lead", "Member of staff", "Place lead")];
        Object.assign(viewers, { planner: planner.caller, lead: lead.caller });
        const place = await make("places", { name: "Mill Lane", time_zone: "Europe/London" });
        for (const [name, values, more] of [["lena", { user_id: lead.id }, { lead: true }], ["alice", { source_table: "hr:employees", source_row: co.alice.employeeId }, {}], ["bob", { source_table: "hr:employees", source_row: co.bob.employeeId }, {}]] as const) {
          const person = await make("people", { short_name: name, ...values });
          await make("members", { place_id: place["id"], person_id: person["id"], ...more });
        }
        await approve(co.alice, "2026-12-01", "2026-12-01");
        expect(await read("away")).toEqual([]);
      }, 600_000);

      it("one of the two is updated: leave and sick reports go on", async () => {
        await (order === "People first" ? updatePeople() : updateRota());
        if (order === "People first") expect(states).toEqual(["outdated"]);
        await approve(co.alice, "2026-12-08", "2026-12-09");
        ok(await leave.sick(co.bob.caller, day(new Date(clock).toISOString())), 201);
        const arrived = order === "People first";
        expect([await active(co.alice), (await active(co.bob)).length]).toEqual(arrived ? [["2026-12-08–2026-12-09"], 1] : [[], 0]);
      }, 300_000);

      it("the other is updated: the rota shows who is away, and nobody reads there how it came about", async () => {
        await (order === "People first" ? updateRota() : updatePeople());
        if (order === "the rota first") expect(states).toEqual(["attached"]);
        const gone = await approve(co.alice, "2026-12-14", "2026-12-15");
        ok(await co.mia.caller.post(leave.row(gone["id"], "withdraw"), { reason: "Moved.", seen: seenOf(await leave.cardOk(co.mia.caller, gone["id"])) }));
        await approve(co.alice, "2026-12-16", "2026-12-16");
        expect((await active(co.alice)).at(-1)).toBe("2026-12-16–2026-12-16");
        expect((await read("away")).filter((row) => row["state"] === "withdrawn").length).toBeGreaterThan(0);
        for (const [name, who] of Object.entries(viewers)) {
          const rows = await read("away", who);
          expect([name, rows.length > 0, rows.filter((row) => row["state"] !== "active" || "created_at" in row)]).toEqual([name, true, []]);
          expect([403, 404]).toContain((await who.get(rota("day_receipts"))).status);
        }
      }, 300_000);
    });
  });
});

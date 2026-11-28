/**
 * HR'S PEOPLE SCREENS ON THE REAL ROUTES (T07 F1: D18, D22, D23).
 *
 * On each engine the shipped app is installed with its own roles, real people
 * get their accounts through the app's door (`company.ts`), and the screens'
 * own reads and writes (`screens/hr/people/reads.ts`) run through
 * `AdminiumDesk` over Hana's session: she holds the app's `hr` role and
 * nothing else of Adminium's.
 *
 * These are SOURCE engines: the app's tables live on SQLite, Postgres or
 * MySQL. The meta store (accounts, links, the invitation tokens) is the
 * harness's own SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import { actReasonKey, EMPTY_PERSON, inviteReasonKey, type NewPerson, type Org } from "../desk/screens/hr/people/model.ts";
import { addPerson, hrOf, invitePerson, newLink, pastMatches, readPeople, suspend } from "../desk/screens/hr/people/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { ADMIN, PORT_BASE, standUp, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's people contract must run here, and cannot: ${why}`);

/** This file's own databases, apart from every other lane's. */
const DB = "lane_f_people";
const TODAY = "2026-11-17";

describe.skipIf(why !== null)(`HR's people screens on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let org: Org;
      const form = (over: Partial<NewPerson>): NewPerson => ({
        ...EMPTY_PERSON,
        positionId: String(org.positions[0]!.id),
        locationId: String(org.locations.find((l) => l["name"] === "Sheffield")!.id),
        patternId: String(org.patterns.find((p) => Number(p["share"]) === 1000)!.id),
        start: "2026-12-01",
        ...over,
      });

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        await meOf(hana);
        org = (await readPeople(hana)).org;
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      describe("People (D18)", () => {
        it("reads everyone with their team, place, manager, status and account, as HR", async () => {
          expect(hana.who().roles).toContain("hr");
          const { people } = await readPeople(hana);
          const rows = await stand.rows("employees");
          expect(people).toHaveLength(rows.length);
          const alice = people.find((p) => p.id === co.alice.employeeId)!;
          expect(alice.name).toBe("Alice Real");
          expect(alice.location).toBe("Sheffield");
          expect(alice.manager).toBe("Mia Real");
          expect(alice.status).toBe("active");
          expect(alice.position).not.toBeNull();
          expect(alice.department).not.toBeNull();
          // Signed in through the door: an active account, by her sign-in name.
          expect(alice.access).toMatchObject({ row: co.alice.employeeId, state: "active", signInName: `alice-${engine}`, mayIssue: true });
          // A joiner who starts on 7 Dec.
          expect(people.find((p) => p.id === co.sue.employeeId)!.status).toBe("joining");
          // Another HR person: HR can't hand them a link; whoever manages roles can.
          expect(people.find((p) => p.id === co.hazel.employeeId)!.access).toMatchObject({ state: "active", mayIssue: false, why: "PEOPLE_ASK_ROLES_MANAGER" });
          // The sample's people read as sample, never "no account" (S27 a): the sheet offers nothing.
          const maya = people.find((p) => p.name === "Maya Torres")!;
          expect(maya.access?.state).toBe("sample");
        });

        it("refuses the people door to an employee and a manager", async () => {
          for (const person of [co.alice, co.mia]) {
            const { desk } = await deskOf(person.caller);
            await expect(hrOf(desk).access([co.bob.employeeId])).rejects.toMatchObject({ status: 403 });
            const res = await person.caller.post("/api/v1/apps/hr/people/invite", { rows: [{ row: co.bob.employeeId }] });
            expect(res.status).toBe(403);
          }
        });

        it("refuses an employee the tree create HR makes", async () => {
          const { desk } = await deskOf(co.alice.caller);
          const made = await hrOf(desk).create("employees", { name: "Nobody", listed: true });
          expect(made.ok).toBe(false);
          if (!made.ok) expect(made.refusal.status).toBe(403);
        });
      });

      describe("Add a person (D22)", () => {
        it("makes the person, their employment, terms and private row in one write, and invites them by e-mail", async () => {
          const out = await addPerson(hana, form({ first: "Ana", last: "Lopez", email: `ana.${engine}@foundry-staff.dev` }), org, TODAY);
          expect(out.ok).toBe(true);
          if (!out.ok) return;
          const id = String(out.row.id);
          expect(out.row["name"]).toBe("Ana Lopez");
          expect((await stand.rows("employment")).filter((r) => String(r["employee_id"]) === id)).toEqual([expect.objectContaining({ status: "joining" })]);
          expect(String((await stand.rows("employment")).find((r) => String(r["employee_id"]) === id)!["start_date"]).slice(0, 10)).toBe("2026-12-01");
          expect((await stand.rows("employment_terms")).filter((r) => String(r["employee_id"]) === id)).toHaveLength(1);
          expect((await stand.rows("employee_private")).filter((r) => String(r["employee_id"]) === id)).toHaveLength(1);
          expect(out.invite).toMatchObject({ outcome: "invited" });
          // Mailed: no slip, so HR never held the token.
          expect(out.invite.slip).toBeUndefined();
          const [access] = await hrOf(hana).access([id]);
          expect(access).toMatchObject({ state: "invited", linkLive: true, signInName: null });
        });

        it("gives someone with no company mailbox a sign-in name and a slip to print (D23)", async () => {
          const out = await addPerson(hana, form({ first: "Noa", last: "Real", noMailbox: true, signInName: `noa.${engine}` }), org, TODAY);
          expect(out.ok).toBe(true);
          if (!out.ok) return;
          expect(out.invite.outcome).toBe("invited");
          expect(out.invite.slip).toMatchObject({ token: expect.any(String), short: expect.any(String) });
          expect(out.invite.slip!.expiresAt).toBeGreaterThan(Date.parse("2026-12-01T00:00:00Z"));
          const [access] = await hrOf(hana).access([String(out.row.id)]);
          expect(access).toMatchObject({ state: "invited", signInName: `noa.${engine}`, linkLive: true });
          // The slip's code works once: the person chooses a password with it and signs in as themselves.
          ok(await new Caller(stand.server.base, { origin: stand.server.base }).post("/api/v1/auth/password/reset", { token: out.invite.slip!.token, newPassword: "Slip-password-1234!" }));
          // S51 M3: HR made that way in, so Noa's Home says so until she dismisses it.
          const noa = new Caller(stand.server.base, { origin: stand.server.base });
          await noa.signInToScreens(`noa.${engine}`, "Slip-password-1234!");
          const { desk } = await deskOf(noa);
          const issued = await desk.signInIssued();
          expect(issued).toEqual({ at: expect.any(Number) });
          // When the slip was made, on the stand's clock (17 November 2026).
          expect(new Date(issued!.at).toISOString().slice(0, 10)).toBe("2026-11-17");
          await desk.dismissSignInIssued();
          expect(await desk.signInIssued()).toBeNull();
        });

        it("keeps the person when their sign-in name is taken, and says which name is free", async () => {
          const out = await addPerson(hana, form({ first: "Noa", last: "Other", noMailbox: true, signInName: `noa.${engine}` }), org, TODAY);
          expect(out.ok).toBe(false);
          if (out.ok || out.stage !== "invite") throw new Error("expected the invitation to be refused");
          expect(out.invite).toMatchObject({ outcome: "refused", reason: "SIGN_IN_NAME_TAKEN", suggestion: `noa.${engine}2` });
          // The row is there, with no account: one tap on People invites them again.
          const [access] = await hrOf(hana).access([String(out.row.id)]);
          expect(access?.state).toBe("none");
          const person = (await readPeople(hana)).people.find((p) => p.id === String(out.row.id))!;
          const again = await invitePerson(hana, person, `noa.${engine}2`);
          expect(again).toMatchObject({ outcome: "invited", slip: expect.any(Object) });
        });

        it("starts someone whose first day has come as active", async () => {
          const today = await addPerson(hana, form({ first: "Ida", last: "Today", email: `ida.${engine}@foundry-staff.dev`, start: TODAY }), org, TODAY);
          expect(today.ok).toBe(true);
          if (today.ok) expect((await stand.rows("employment")).find((r) => String(r["employee_id"]) === String(today.row.id))!["status"]).toBe("active");
        });

        it("refuses an address another person already has, and writes nothing", async () => {
          const before = (await stand.rows("employees")).length;
          const out = await addPerson(hana, form({ first: "Ana", last: "Twice", email: `ana.${engine}@foundry-staff.dev` }), org, TODAY);
          expect(out).toMatchObject({ ok: false, stage: "create" });
          expect((await stand.rows("employees")).length).toBe(before);
        });

        // The screen never sends it (`missingOf`). Postgres and MySQL refuse it; SQLite stores "" (progress-f, Found 1).
        // S27 c: SQLite refuses a blank date as Postgres and MySQL do.
        it("refuses a person with no start date, and writes nothing", async () => {
          const before = (await stand.rows("employees")).length;
          const out = await addPerson(hana, form({ first: "No", last: "Start", email: `nostart.${engine}@foundry-staff.dev`, start: "" }), org, TODAY);
          expect(out).toMatchObject({ ok: false, stage: "create", code: "VALIDATION_FAILED" });
          expect((await stand.rows("employees")).length).toBe(before);
        });

        it("finds only people who have left when asked whether someone worked here before", async () => {
          const { people } = await readPeople(hana);
          expect(pastMatches(people, "Alice")).toEqual([]);
          expect(pastMatches(people, "a")).toEqual([]);
        });
      });

      describe("a sign-in link and suspending (A2)", () => {
        it("hands an invited person a new slip, and says when it ends", async () => {
          const out = await addPerson(hana, form({ first: "Lin", last: "Slip", noMailbox: true, signInName: `lin.${engine}` }), org, TODAY);
          if (!out.ok) throw new Error("add failed");
          const person = (await readPeople(hana)).people.find((p) => p.id === String(out.row.id))!;
          const link = await newLink(hana, person, "slip");
          expect(link.ok).toBe(true);
          if (link.ok) expect(link.value).toMatchObject({ emailSent: false, slip: { token: expect.any(String), expiresAt: expect.any(Number) } });
        });

        it("says why a mailbox gets no slip, and why another account's address is asked nothing (S52, L5)", async () => {
          const people = (await readPeople(hana)).people;
          // A new link on a slip, for Ana, who has a work e-mail: by mail only.
          const ana = people.find((p) => p.name === "Ana Lopez")!;
          const link = await newLink(hana, ana, "slip");
          expect(link.ok ? "ok" : [link.refusal.status, link.refusal.reason, actReasonKey(link.refusal.reason)]).toEqual([409, "HAS_MAILBOX", "people.refused.hasMailbox"]);
          // A first invitation on a slip for somebody with a work e-mail and no account: the whole request is refused, and each line says why.
          const mo = await stand.create("employees", { name: "Mo Mail", work_email: `mo.${engine}@foundry-staff.dev`, position_id: org.positions[0]!.id, location_id: org.locations[0]!.id, listed: true });
          const lines = await hrOf(hana).invite([{ row: String(mo["id"]), deliver: "slip" }]);
          expect(lines.map((l) => [l.outcome, l.reason, inviteReasonKey(l.reason)])).toEqual([["refused", "HAS_MAILBOX", "people.refused.hasMailbox"]]);
          const [moAccess] = await hrOf(hana).access([String(mo["id"])]);
          expect(moAccess?.state).toBe("none");
          // A row whose work e-mail is the server operator's: no "is this you?" mail goes, and HR is told why (L5).
          const twin = await stand.create("employees", { name: "Evil Twin", work_email: ADMIN.email, position_id: org.positions[0]!.id, location_id: org.locations[0]!.id, listed: true });
          const [refused] = await hrOf(hana).invite([{ row: String(twin["id"]), deliver: "mail" }]);
          expect([refused?.outcome, refused?.reason, inviteReasonKey(refused?.reason)]).toEqual(["refused", "ADDRESS_ON_ANOTHER_ACCOUNT", "people.refused.addressTaken"]);
          // The row goes again: claim-me below finds the operator's row by this address.
          expect((await stand.staff.send("DELETE", `${stand.data("employees")}/${String(twin["id"])}`)).status).toBeLessThan(300);
        });

        it("suspends an employee once, and refuses them a new link after", async () => {
          const bob = (await readPeople(hana)).people.find((p) => p.id === co.bob.employeeId)!;
          const done = await suspend(hana, bob);
          expect(done).toEqual({ ok: true, value: { state: "suspended" } });
          expect(await suspend(hana, bob)).toEqual({ ok: true, value: { state: "suspended" } });
          const [access] = await hrOf(hana).access([co.bob.employeeId]);
          expect(access).toMatchObject({ state: "suspended", mayIssue: false, why: "SUSPENDED" });
          const link = await newLink(hana, { ...bob, access: access! }, "slip");
          expect(link.ok).toBe(false);
          if (!link.ok) expect(link.refusal).toMatchObject({ status: 409, reason: "ACCOUNT_STOPPED" });
          // Bob is signed out everywhere: his session reads nothing now.
          expect((await co.bob.caller.get(`/api/v1/data/${stand.connectionId}/hr_employees?limit=1`)).status).toBe(401);
        });

        it("refuses HR suspending another HR person, or themselves", async () => {
          const people = (await readPeople(hana)).people;
          for (const id of [co.hazel.employeeId, co.hana.employeeId]) {
            const out = await suspend(hana, people.find((p) => p.id === id)!);
            expect(out.ok).toBe(false);
            if (!out.ok) expect(out.refusal.status).toBe(403);
          }
          const [hazel] = await hrOf(hana).access([co.hazel.employeeId]);
          expect(hazel?.state).toBe("active");
        });

        it("refuses a link to a sample person and to someone with no account", async () => {
          const maya = (await readPeople(hana)).people.find((p) => p.name === "Maya Torres")!;
          // A sample person is never handed a link, invited or stopped (S27 a), each refused by name.
          const link = await newLink(hana, maya, "mail");
          expect(link.ok).toBe(false);
          if (!link.ok) expect(link.refusal).toMatchObject({ status: 409, reason: "SAMPLE_PERSON" });
          expect(await invitePerson(hana, maya, null)).toMatchObject({ outcome: "refused", reason: "SAMPLE_PERSON" });
          const stop = await suspend(hana, maya);
          expect(stop.ok).toBe(false);
          if (!stop.ok) expect(stop.refusal.reason).toBe("SAMPLE_PERSON");
          // Someone added by HR who has no account yet is told so.
          const out = await addPerson(hana, form({ first: "Una", last: "Linked", noMailbox: true, signInName: `taken.${engine}` }), org, TODAY);
          const taken = await addPerson(hana, form({ first: "Una", last: "Other", noMailbox: true, signInName: `taken.${engine}` }), org, TODAY);
          expect(out.ok).toBe(true);
          if (taken.ok || taken.stage !== "invite") throw new Error("expected the second to be refused");
          const none = (await readPeople(hana)).people.find((p) => p.id === String(taken.row.id))!;
          expect(none.access).toMatchObject({ state: "none", why: "NO_ACCOUNT" });
          const nothing = await newLink(hana, none, "slip");
          expect(nothing.ok).toBe(false);
          if (!nothing.ok) expect(nothing.refusal).toMatchObject({ status: 409, reason: "NO_ACCOUNT" });
        });
      });

      describe("claim-me", () => {
        it("is for a Super Admin only, never HR", async () => {
          const out = await hrOf(hana).claimMe("Hana");
          expect(out.ok).toBe(false);
          if (!out.ok) expect(out.refusal).toMatchObject({ status: 403, reason: "NOT_SUPER_ADMIN" });
        });

        it("gives the owner a row of their own, once", async () => {
          const owner = (await deskOf(stand.staff)).desk;
          const first = await hrOf(owner).claimMe("Owner Real");
          expect(first.ok).toBe(true);
          if (!first.ok) return;
          const row = (await stand.rows("employees")).find((r) => String(r["id"]) === first.value.row)!;
          expect(row["name"]).toBe("Owner Real");
          const again = await hrOf(owner).claimMe("Owner Real");
          expect(again.ok).toBe(false);
          if (!again.ok) expect(again.refusal.reason).toBe("ALREADY_LINKED");
        });
      });
    });
  });
});

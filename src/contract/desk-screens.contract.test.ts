/**
 * THE DESK'S SCREENS, AS THE PEOPLE WHO USE THEM.
 *
 * On each engine, the shipped app is installed with its own roles, and real
 * people get their accounts through the app's door (`company.ts`). Each screen
 * group's own reads and moves (`screens/<group>/reads.ts`) then run through
 * `AdminiumDesk` over that person's session, as the staff build runs them. So
 * this proves the routes AND what each role's grants reach: a read their role
 * doesn't allow would come back empty or refused here.
 *
 * These are SOURCE engines: the app's tables live on SQLite, Postgres or
 * MySQL, and the meta store is the harness's own SQLite.
 */
import { beforeAll, afterAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import type { Me } from "../desk/door.ts";
import { backTodayDay, seenOf } from "../desk/screens/home/model.ts";
import { mintKey } from "../desk/screens/request/model.ts";
import { extendCode, sheetMode } from "../desk/screens/sick/model.ts";
import { endReport, extendReport, readSickOpening, sendReport } from "../desk/screens/sick/reads.ts";
import { groupsOf, movesOf, panelOf, pillOf, storyOf, wroteOf } from "../desk/screens/timeoff/model.ts";
import { askBackEarly, askChange, cancelRequest, overlapsItself, quoteChange, readMyTimeOff, typeCodeOf } from "../desk/screens/timeoff/reads.ts";
import { summaryOf } from "../desk/screens/request/model.ts";
import { awayByDay, awayToday, chainOf, filterPeople } from "../desk/screens/people/model.ts";
import { readMonth, readPeople } from "../desk/screens/people/reads.ts";
import { DIRECTORY } from "../manifest/roles.ts";
import { barFor, canOpen, firstViewFor, sectionOf, sidebarFor, staffNavFor } from "../desk/nav.ts";
import { readFormFacts } from "../desk/screens/request/reads.ts";
import { typeOptions } from "../desk/screens/request/model.ts";
import { formOf, SWITCH_COLUMNS } from "../desk/screens/hr/settings/model.ts";
import { readSettings } from "../desk/screens/hr/settings/reads.ts";
import { askHr, changedDetails, markRead, readDocs, readFirst, readMeFacts, saveDetails, tickTask, isMine } from "../desk/screens/me/reads.ts";
import { dayOf, type Row as DeskRow } from "../desk/wire.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { door } from "./door.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { ADMIN, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the desk's screens contract must run here, and cannot: ${why}`);

/** This file's own databases, apart from lane D's and the verbs proof's. */
const DB = "lane_e_screens";
/** What the engine under test has beyond `59846637a` (`S22`: lane A's quote and sick asks; `S23`: giving up approved leave). */
const HAS = new Set((process.env["CONTRACT_HAS"] ?? "").split(",").map((one) => one.trim()));
const at = (day: string, time = "09:40") => Date.parse(`${day}T${time}:00Z`);

interface Seat {
  person: Person;
  desk: AdminiumDesk;
  me: Me;
}

describe.skipIf(why !== null)(`the desk's screens as their people${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let alice: Seat;
      let bob: Seat;
      let annual: Row;
      const seat = async (person: Person): Promise<Seat> => {
        const { desk } = await deskOf(person.caller);
        return { person, desk, me: await meOf(desk) };
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 170 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        alice = await seat(co.alice);
        bob = await seat(co.bob);
        annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      describe("who is signed in (S18)", () => {
        it("finds each person's own row through their employment, as the employee role", () => {
          expect(String(alice.me.employee.id)).toBe(co.alice.employeeId);
          expect(String(bob.me.employee.id)).toBe(co.bob.employeeId);
          expect(alice.desk.who().roles).toEqual(["employee"]);
          // A colleague's account id is never read: the employee role's directory has no `user_id`.
          expect(alice.me.employee).not.toHaveProperty("user_id");
          expect(alice.me.employment?.["employee_id"] !== undefined).toBe(true);
          expect(alice.me.zone).toBe("Europe/London");
        });

        it("E38: a starter reads every published policy, asked to read none of them (S25, S36)", async () => {
          const sue = await seat(co.sue);
          expect(sue.desk.who().roles).toEqual(["starter"]);
          const docs = await readDocs(sue.desk, sue.me);
          const published = (await stand.rows("handbook_versions")).filter((v) => v["state"] === "published");
          expect(docs.policies.map((p) => p.title).sort()).toEqual([...new Set((await stand.rows("handbook")).filter((h) => published.some((v) => String(v["handbook_id"]) === String(h["id"]))).map((h) => String(h["title"])))].sort());
          expect(docs.policies.length).toBeGreaterThan(0);
          for (const p of docs.policies) {
            expect(p.receipt).toBeNull();
            const newest = Math.max(...published.filter((v) => String(v["handbook_id"]) === String(published.find((w) => String(w["id"]) === String(p.versionId))!["handbook_id"])).map((v) => Number(v["version"])));
            expect(p.version).toBe(newest);
          }
          // A draft is nobody's to read but HR's.
          expect(docs.policies.every((p) => published.some((v) => String(v["id"]) === String(p.versionId)))).toBe(true);
        }, 120_000);

        it("resolves a joiner the same way, as a starter", async () => {
          const sue = await seat(co.sue);
          expect(String(sue.me.employee.id)).toBe(co.sue.employeeId);
          expect(sue.desk.who().roles).toEqual(["starter"]);
          // E40, while her session is fresh: only what has been shown to her, and she ticks her own.
          // HR sets up her list: one task shown now (as the timed move leaves it) and hers, one that opens on her first day.
          // S40: her joining employment already made her a list by the joining rule (no template set, so no tasks); HR fills that one.
          const made = (await stand.rows("checklists")).find((c) => String(c["employee_id"]) === co.sue.employeeId && c["kind"] === "joining");
          const list = made ?? (await stand.create("checklists", { employee_id: co.sue.employeeId, kind: "joining", anchor_date: "2026-12-07" }));
          const shownNow = await stand.create("checklist_tasks", { checklist_id: list["id"], group_name: "Before day 1", title: "Send your bank form", position: 1, assignee_id: co.sue.employeeId, offset_days: -7, visible_offset_days: -30 });
          await stand.patch("checklist_tasks", shownNow["id"], { visibility: "visible" });
          await stand.create("checklist_tasks", { checklist_id: list["id"], group_name: "Day 1", title: "Collect your keys", position: 2, assignee_id: co.sue.employeeId, offset_days: 0, visible_offset_days: 0 });
          const first = await readFirst(sue.desk, sue.me);
          expect(first.list).not.toBeNull();
          expect(first.tasks.map((t) => t["title"])).toEqual(["Send your bank form"]);
          expect(first.tasks.every((t) => t["shown"] === undefined || [1, true, "1"].includes(t["shown"] as never))).toBe(true);
          const own = first.tasks.find((t) => isMine(t, sue.desk.who().id) && ![1, true, "1"].includes(t["done"] as never));
          expect(own).toBeDefined();
          expect([1, true, "1"]).toContain((await tickTask(sue.desk, own!))["done"]);
        }, 120_000);
      });

      describe("What's switched on (S45): a section switched off is hidden and refused, and nothing is deleted", () => {
        const settingsId = async () => (await stand.rows("settings"))[0]!["id"];
        const turn = async (column: string, value: boolean) => stand.patch("settings", await settingsId(), { [column]: value });

        it("Checklists off: no First weeks for a joiner or anyone, a joiner lands on Documents, and the lists stay", async () => {
          const lists = (await stand.rows("checklists")).length;
          await turn("checklists_on", false);
          try {
            const sue = await seat(co.sue);
            const roles = sue.desk.who().roles;
            // S45 (Together): HR's Checklists go with First weeks.
            expect(sue.me.off).toEqual(["first", "checklists"]);
            expect(barFor(roles, sue.me.off)).not.toContain("first");
            expect(canOpen("first", roles, sue.me.off)).toBe(false);
            expect(firstViewFor(roles, sue.me.off)).toBe("docs");
            // A mail's `first-weeks/<id>` opens nothing while it is off.
            expect(sectionOf("first-weeks/1")).toBe("first-weeks");
            const fresh = await seat(co.alice);
            expect(fresh.me.off).toEqual(["first", "checklists"]);
            expect(canOpen("first", fresh.desk.who().roles, fresh.me.off)).toBe(false);
            expect((await stand.rows("checklists")).length).toBe(lists);
          } finally {
            await turn("checklists_on", true);
          }
          const back = await seat(co.sue);
          expect([back.me.off, firstViewFor(back.desk.who().roles, back.me.off)]).toEqual([[], "first"]);
        }, 120_000);

        it("Company documents off: no Documents and no policy to read on Home, and the documents stay", async () => {
          const docs = (await stand.rows("documents")).length;
          await turn("company_documents_on", false);
          try {
            const fresh = await seat(co.alice);
            const roles = fresh.desk.who().roles;
            // S45 (Together): HR's Company documents go with Documents.
            expect(fresh.me.off).toEqual(["docs", "handbook"]);
            expect(barFor(roles, fresh.me.off)).toEqual(barFor(roles));
            expect(canOpen("docs", roles, fresh.me.off)).toBe(false);
            // A policy mail's `documents/<id>` (M14) is the Documents section, refused above while it is off.
            expect(sectionOf("documents/1")).toBe("documents");
            const sue = await seat(co.sue);
            expect([sue.me.off, firstViewFor(sue.desk.who().roles, sue.me.off), barFor(sue.desk.who().roles, sue.me.off)]).toEqual([["docs", "handbook"], "first", ["first", "me"]]);
            expect((await stand.rows("documents")).length).toBe(docs);
          } finally {
            await turn("company_documents_on", true);
          }
          expect((await seat(co.alice)).me.off).toEqual([]);
        }, 120_000);

        it("Confidential area off: the confidential area is refused and on no menu, the bar unchanged, and only its holder may turn it", async () => {
          const cora = await seat(co.cora);
          const before = barFor(cora.desk.who().roles, cora.me.off);
          const id = await settingsId();
          // HR may not turn it; the Confidential holder may (lane D's grant, S45).
          const hana = await co.hana.caller.patch(`${stand.data("settings")}/${encodeURIComponent(String(id))}`, { values: { confidential_area_on: false } });
          expect(hana.status, JSON.stringify(hana.body).slice(0, 300)).not.toBe(200);
          const theirs = await co.cora.caller.patch(`${stand.data("settings")}/${encodeURIComponent(String(id))}`, { values: { confidential_area_on: false } });
          expect(theirs.status, JSON.stringify(theirs.body).slice(0, 300)).toBe(200);
          try {
            // S45 (Together): lane F's confidential area (HR's and the Confidential role's) is hidden; nothing else moves.
            const after = await seat(co.cora);
            expect(after.me.off).toEqual(["confidential"]);
            expect(canOpen("confidential", after.desk.who().roles, after.me.off)).toBe(false);
            expect(canOpen("confidential", after.desk.who().roles, [])).toBe(true);
            expect(barFor(after.desk.who().roles, after.me.off)).toEqual(before);
            expect((await seat(co.alice)).me.off).toEqual(["confidential"]);
          } finally {
            await turn("confidential_area_on", true);
          }
        }, 120_000);
      });

      describe("What the switches hide (S47)", () => {
        const settingsId = async () => (await stand.rows("settings"))[0]!["id"];
        const turn = async (values: Row) => stand.patch("settings", await settingsId(), values);

        it("Time in lieu off: no one is offered it for anything new; requests and balances held stay", async () => {
          const held = { requests: (await readMyTimeOff(alice.desk, alice.me)).requests.length, state: await alice.desk.leave.state() };
          await turn({ time_in_lieu_on: false });
          try {
            for (const [name, person] of [["alice", co.alice], ["mia", co.mia], ["hana", co.hana], ["sue", co.sue]] as const) {
              const one = await seat(person);
              // Each role reads the switch through its own grants; no section moves for it.
              expect([one.me.offTypes, one.me.off], name).toEqual([["toil"], []]);
              const offered = (await readFormFacts(one.desk, one.me)).types.map((o) => o.code);
              expect(offered, name).not.toContain("toil");
              if (name !== "sue") expect(offered, name).toContain("annual");
            }
            // The engine's own types and Alice's own standing, as if she held time in lieu: still not offered while off.
            const fresh = await seat(co.alice);
            const types = await fresh.desk.rows("leave_types");
            const toil = types.find((t) => t["code"] === "toil")!;
            const standing = (await fresh.desk.leave.state())!;
            const lot = { tier: null, from: "2026-11-01", until: "2026-12-31", state: "open", amount: 1000, used: 0, left: 1000, virtual: false };
            const holding = { ...standing, types: [{ typeId: toil["id"] as string, code: "toil", years: [], lots: [lot] }, ...standing.types.filter((one) => one.code !== "toil")] };
            expect(typeOptions(types, holding, fresh.me.offTypes).map((o) => o.code)).not.toContain("toil");
            expect(typeOptions(types, holding, []).map((o) => o.code)).toContain("toil");
            // What is already held stays: the same requests, the same figures.
            expect((await readMyTimeOff(fresh.desk, fresh.me)).requests.length).toBe(held.requests);
            expect(await fresh.desk.leave.state()).toEqual(held.state);
            // HR's Settings still draws the switch, off, so HR can turn it back on.
            const hana = await seat(co.hana);
            expect(canOpen("settings", hana.desk.who().roles, hana.me.off)).toBe(true);
            expect(formOf(await readSettings(hana.desk)).on.time_in_lieu_on).toBe(false);
          } finally {
            await turn({ time_in_lieu_on: true });
          }
          expect((await seat(co.alice)).me.offTypes).toEqual([]);
        }, 300_000);

        it("Checklists, Company documents and Confidential area off: every menu loses them, HR's included, and Settings shows all five", async () => {
          await turn({ checklists_on: false, company_documents_on: false, confidential_area_on: false });
          try {
            const hazel = await seat(co.hazel);
            const roles = hazel.desk.who().roles;
            expect(roles).toEqual(expect.arrayContaining(["hr", "confidential"]));
            const menus = [...sidebarFor(roles, hazel.me.off).flatMap((g) => g.views), ...barFor(roles, hazel.me.off), ...staffNavFor({ roles: roles.map((r) => ({ slug: `hr-${r}` })) }, hazel.me.off).map((e) => e.view)];
            for (const view of ["first", "docs", "checklists", "running", "handbook", "confidential"]) {
              expect(menus, view).not.toContain(view);
              expect(canOpen(view, roles, hazel.me.off), view).toBe(false);
            }
            expect(menus).toContain("settings");
            // Settings reads all five, the three off, for HR and for the Confidential holder.
            for (const one of [hazel, await seat(co.hana)]) {
              const on = formOf(await readSettings(one.desk)).on;
              expect(Object.keys(on)).toEqual([...SWITCH_COLUMNS]);
              expect([on.checklists_on, on.company_documents_on, on.confidential_area_on, on.time_in_lieu_on]).toEqual([false, false, false, true]);
            }
            const cora = await seat(co.cora);
            expect(canOpen("confidential", cora.desk.who().roles, cora.me.off)).toBe(false);
          } finally {
            await turn({ checklists_on: true, company_documents_on: true, confidential_area_on: true });
          }
          expect((await seat(co.hazel)).me.off).toEqual([]);
        }, 300_000);
      });

      describe("I'm off sick, E26-E29", () => {
        it("E26 then E27: reports today in two taps, and opens again on today's report", async () => {
          // The company's sign-ins moved the clock on to about 10:10; it never goes back.
          await stand.server.setClock(at("2026-11-17", "10:30"));
          const before = await readSickOpening(alice.desk, alice.me, "2026-11-17");
          expect(sheetMode(before.report, "2026-11-17").kind).toBe("report");
          // Sheffield's policy group is read by its preset, as the employee: no doctor's note line.
          expect(before.german).toBe(false);
          expect(before.place).toBe("Sheffield");

          const key = mintKey();
          const sent = await sendReport(alice.desk, alice.me, "2026-11-17", key);
          if (!sent.ok) throw new Error(`refused: ${sent.refusal.wireCode} ${sent.refusal.message}`);
          expect([sent.value.card.status, sent.value.card.first_day, sent.value.card.last_day]).toEqual(["reported", "2026-11-17", "2026-11-17"]);
          expect(sent.value.displaced).toBeNull();
          // S22 a: the event's `told` names Alice's manager. Before it the sheet names nobody.
          if (HAS.has("S22")) expect(sent.value.told).toBe("manager");
          else expect([null, "manager", "hr", "other"]).toContain(sent.value.told);

          const again = await sendReport(alice.desk, alice.me, "2026-11-17", key);
          expect(again.ok && again.value.card.id).toBe(sent.value.card.id);

          const after = await readSickOpening(alice.desk, alice.me, "2026-11-17");
          expect(String(after.report?.id)).toBe(String(sent.value.card.id));
          expect(sheetMode(after.report, "2026-11-17").kind).toBe("today");

          const twice = await sendReport(alice.desk, alice.me, "2026-11-17", mintKey());
          expect(!twice.ok && twice.refusal.code).toBe("LEAVE_OVERLAP");
        }, 120_000);

        it("never shows a colleague's report: Bob's sheet is a fresh E26", async () => {
          const bobs = await readSickOpening(bob.desk, bob.me, "2026-11-17");
          expect(bobs.report).toBeNull();
          const seen = await bob.desk.rows("leave_requests", { where: { column: "status", op: "eq", value: "reported" } });
          expect(seen).toEqual([]);
        });

        it("E28 the morning after: Still off adds today", async () => {
          await stand.server.setClock(at("2026-11-18", "07:30"));
          const open = await readSickOpening(alice.desk, alice.me, "2026-11-18");
          const mode = sheetMode(open.report, "2026-11-18");
          expect(mode.kind).toBe("still");
          if (mode.kind !== "still") return;
          const still = await extendReport(alice.desk, mode.report, "2026-11-18");
          if (!still.ok) throw new Error(`refused: ${still.refusal.wireCode} ${still.refusal.message}`);
          expect([still.value.card.status, still.value.card.last_day]).toEqual(["reported", "2026-11-18"]);
          expect(sheetMode((await readSickOpening(alice.desk, alice.me, "2026-11-18")).report, "2026-11-18").kind).toBe("today");
        }, 120_000);

        it("E28 Back today, from the morning after: the report ends on its last reported day", async () => {
          await stand.server.setClock(at("2026-11-19", "07:30"));
          const open = await readSickOpening(alice.desk, alice.me, "2026-11-19");
          const mode = sheetMode(open.report, "2026-11-19");
          if (mode.kind !== "still") throw new Error(`expected still, got ${mode.kind}`);
          const back = await endReport(alice.desk, mode.report);
          if (!back.ok) throw new Error(`refused: ${back.refusal.wireCode} ${back.refusal.message}`);
          expect([back.value.card.status, back.value.card.last_day]).toEqual(["closed", "2026-11-18"]);
          // S22 b: the end tells whoever the report told, and its event says so.
          if (HAS.has("S22")) expect(back.value.told).toBe("manager");
          expect(sheetMode((await readSickOpening(alice.desk, alice.me, "2026-11-19")).report, "2026-11-19").kind).toBe("report");
        }, 120_000);

        it("E28 Still off after a working day nobody reported is refused one day at a time", async () => {
          const sent = await sendReport(bob.desk, bob.me, "2026-11-19", mintKey());
          if (!sent.ok) throw new Error(`refused: ${sent.refusal.wireCode}`);
          await stand.server.setClock(at("2026-11-23", "07:30"));
          const mode = sheetMode((await readSickOpening(bob.desk, bob.me, "2026-11-23")).report, "2026-11-23");
          if (mode.kind !== "still") throw new Error(`expected still, got ${mode.kind}`);
          const gap = await extendReport(bob.desk, mode.report, "2026-11-23");
          expect(!gap.ok && [gap.refusal.code, extendCode(gap.refusal.details)]).toEqual(["VALIDATION_FAILED", "one-at-a-time"]);
          const back = await endReport(bob.desk, mode.report);
          expect(back.ok && back.value.card.status).toBe("closed");
        }, 120_000);

        it("E29: a report on a booked day of time off lands, and names that day", async () => {
          await stand.server.setClock(at("2026-11-23", "09:40"));
          const leave = door(stand);
          const booked = await leave.ask(co.alice.caller, co.alice.employeeId, annual["id"], "2026-11-25", "2026-11-25");
          expect(ok(await leave.decide(co.mia.caller, booked["id"], "approved")).data.status).toBe("approved");
          await stand.server.setClock(at("2026-11-25", "07:05"));
          const sent = await sendReport(alice.desk, alice.me, "2026-11-25", mintKey());
          if (!sent.ok) throw new Error(`refused: ${sent.refusal.wireCode} ${sent.refusal.message}`);
          expect(sent.value.card.status).toBe("reported");
          expect(sent.value.displaced).toBe("2026-11-25");
        }, 120_000);

        it("Back today on a report's first day keeps that day as a sick day (S15z)", async () => {
          const open = await readSickOpening(alice.desk, alice.me, "2026-11-25");
          const report = open.report!;
          // The person cannot take it back: no verb of theirs withdraws a report (lane A's choice 1).
          const withdraw = await co.alice.caller.post(door(stand).row(report.id, "withdraw"), { seen: seenOf(report), reason: "I came in" });
          expect([403, 404], JSON.stringify(withdraw.body)).toContain(withdraw.status);
          const day = backTodayDay(report, "2026-11-25");
          expect(day).toBe("2026-11-25");
          const back = await endReport(alice.desk, report, day);
          if (!back.ok) throw new Error(`refused: ${back.refusal.wireCode} ${back.refusal.message}`);
          expect([back.value.card.status, back.value.card.first_day, back.value.card.last_day, back.value.card.units]).toEqual(["closed", "2026-11-25", "2026-11-25", 1000]);
          const days = await alice.desk.rows("leave_days", { where: { column: "request_id", op: "eq", value: report.id } });
          // One row per half of the day, both still the report's.
          expect([...new Set(days.map((d: DeskRow) => `${String(dayOf(d["day"]))} ${String(d["state"])}`))]).toEqual(["2026-11-25 reported"]);
        }, 120_000);
      });

      describe("My time off and the balance panel, E30-E33", () => {
        const find = async (seat: Seat, id: unknown) => (await readMyTimeOff(seat.desk, seat.me)).requests.find((r) => String(r.id) === String(id))!;
        const asked = async (first: string, last: string) => {
          const made = await alice.desk.leave.request({ employee_id: alice.me.employee.id, leave_type_id: annual["id"] as string, first_day: first, last_day: last, first_part: "full", last_part: "full" }, mintKey());
          if (!made.ok) throw new Error(`refused: ${made.refusal.wireCode} ${made.refusal.message}`);
          return made.value;
        };

        it("E30: lists only the person's own requests, with their events and types", async () => {
          await stand.server.setClock(at("2026-11-25", "10:00"));
          const mine = await readMyTimeOff(alice.desk, alice.me);
          expect(mine.requests.length).toBeGreaterThan(0);
          expect(mine.requests.every((r) => String(r["employee_id"]) === co.alice.employeeId)).toBe(true);
          expect(mine.events.length).toBeGreaterThan(0);
          expect(mine.events.every((e) => mine.requests.some((r) => String(r.id) === String(e["request_id"])))).toBe(true);
          const sick = mine.requests.find((r) => typeCodeOf(r, mine.types) === "sick")!;
          expect(pillOf(sick, "2026-11-25")).toBe("reported");
          expect(storyOf(sick, mine.events, "2026-11-25")[0]?.key).toBe("timeoff.ev.reported");
          // Bob's list has none of Alice's.
          const bobs = await readMyTimeOff(bob.desk, bob.me);
          expect(bobs.requests.some((r) => String(r["employee_id"]) === co.alice.employeeId)).toBe(false);
        }, 120_000);

        it("E31: cancels a waiting request after asking once, and it moves to the closed group", async () => {
          const made = await asked("2026-12-14", "2026-12-15");
          const row = await find(alice, made.id);
          expect(movesOf(row, "2026-11-25", "annual")).toEqual(["cancel"]);
          const done = await cancelRequest(alice.desk, row);
          expect(done.ok && done.value.status).toBe("cancelled");
          const after = await readMyTimeOff(alice.desk, alice.me);
          const { upcoming, past } = groupsOf(after.requests, "2026-11-25");
          expect(upcoming.some((r) => String(r.id) === String(made.id))).toBe(false);
          expect(past.some((r) => String(r.id) === String(made.id))).toBe(true);
          expect(storyOf((await find(alice, made.id)), after.events, "2026-11-25").map((s) => s.key)).toEqual(["timeoff.ev.asked", "timeoff.ev.cancelled"]);
          const stale = await cancelRequest(alice.desk, row);
          expect(!stale.ok && stale.refusal.code).toBe("LEAVE_MOVED");
        }, 120_000);

        it("E31: changes the days of approved leave, counted on the dry-run, and waits with the days still booked", async () => {
          const made = await asked("2026-12-21", "2026-12-22");
          const leave = door(stand);
          expect(ok(await leave.decide(co.mia.caller, made.id, "approved")).data.status).toBe("approved");
          const row = await find(alice, made.id);
          expect(movesOf(row, "2026-11-25", "annual")).toEqual(["change", "giveUp"]);
          // The person's card offers the same, and never `withdraw` (S20, S23).
          const card = await alice.desk.leave.card(made.id);
          expect(card?.may).toEqual(HAS.has("S23") ? ["change", "back-early", "ask-cancel"] : ["withdraw", "change"]);
          // S22 h: the request's own days are let go, so an overlap with them counts. Before it, the form says so.
          const over = await quoteChange(alice.desk, row, "2026-12-22", "2026-12-23");
          if (HAS.has("S22")) expect([over.refusal, overlapsItself(over, row), summaryOf(over).days]).toEqual([null, false, "2"]);
          else expect([over.refusal === null, overlapsItself(over, row)]).toEqual(over.refusal === null ? [true, false] : [false, true]);
          const clear = summaryOf(await quoteChange(alice.desk, row, "2027-01-05", "2027-01-06"));
          expect([clear.refused, clear.days]).toEqual([null, "2"]);
          const sent = await askChange(alice.desk, row, "2027-01-05", "2027-01-06");
          if (!sent.ok) throw new Error(`refused: ${sent.refusal.wireCode} ${sent.refusal.message}`);
          expect([sent.value.status, sent.value.first_day, sent.value.proposal_first_day]).toEqual(["approved", "2026-12-21", "2027-01-05"]);
          const after = await readMyTimeOff(alice.desk, alice.me);
          const moved = after.requests.find((r) => String(r.id) === String(made.id))!;
          expect(pillOf(moved, "2026-11-25")).toBe("change");
          expect(movesOf(moved, "2026-11-25", "annual")).toEqual([]);
          expect(storyOf(moved, after.events, "2026-11-25").map((s) => [s.key, s.who ?? null])).toEqual([
            ["timeoff.ev.asked", null],
            ["timeoff.ev.approved", "manager"],
            ["timeoff.ev.change", null],
            ["timeoff.ev.waiting", null],
          ]);
          // Asked again while one waits: before S20 the verb looked again; since, the card offers nothing, so the verb refuses it.
          const same = await askChange(alice.desk, moved, "2027-01-05", "2027-01-06");
          expect(!same.ok && same.refusal.code).toBe(HAS.has("S20") ? "LEAVE_NOT_DECIDER" : "LEAVE_MOVED");
        }, 120_000);

        it("E33: a declined request shows what the decider wrote", async () => {
          const made = await asked("2026-12-07", "2026-12-07");
          ok(await door(stand).decide(co.mia.caller, made.id, "declined", "Studio launch lands that week."));
          const after = await readMyTimeOff(alice.desk, alice.me);
          const row = after.requests.find((r) => String(r.id) === String(made.id))!;
          expect(pillOf(row, "2026-11-25")).toBe("declined");
          expect(wroteOf(row, after.events)).toEqual({ who: "manager", words: "Studio launch lands that week." });
        }, 120_000);

        it("E31: back early on leave that has begun (P1b-F14)", async () => {
          const made = await asked("2026-11-26", "2026-11-27");
          ok(await door(stand).decide(co.mia.caller, made.id, "approved"));
          await stand.server.setClock(at("2026-11-26", "11:00"));
          const row = await find(alice, made.id);
          expect(movesOf(row, "2026-11-26", "annual")).toEqual(["back"]);
          const back = await askBackEarly(alice.desk, row, "2026-11-26");
          if (!back.ok) throw new Error(`refused: ${back.refusal.wireCode} ${back.refusal.message}`);
          expect([back.value.status, back.value.proposal_last_day]).toEqual(["approved", "2026-11-26"]);
          expect(pillOf(await find(alice, made.id), "2026-11-26")).toBe("change");
        }, 120_000);

        it("E32: the panel is the person's own figures, with dated lots", async () => {
          const standing = await alice.desk.leave.state();
          expect(standing).not.toBeNull();
          const panels = panelOf(standing!);
          const annualPanel = panels.find((p) => p.code === "annual" && p.year === 2026)!;
          expect(annualPanel).toBeDefined();
          expect(annualPanel.lots.length).toBeGreaterThan(0);
          expect(annualPanel.lots.every((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.from))).toBe(true);
          expect(annualPanel.figures.left).toBe(annualPanel.figures.granted + annualPanel.figures.carried + annualPanel.figures.restored - annualPanel.figures.taken - annualPanel.figures.booked - annualPanel.figures.pending - annualPanel.figures.lapsed + annualPanel.figures.overdraft * 0);
        }, 120_000);
      });

      describe("Calendar, People and a person, E34-E36", () => {
        it("E35: the directory is the directory's columns, and who is away today is a name and Away", async () => {
          // Alice is on her booked day off today (Thu 26 Nov).
          const { dir, away } = await readPeople(bob.desk, "2026-11-26");
          expect(dir.people.length).toBeGreaterThan(3);
          for (const person of dir.people) for (const column of Object.keys(person)) expect(DIRECTORY, column).toContain(column);
          expect(awayToday(away).has(co.alice.employeeId)).toBe(true);
          // A line says who and "Away", and whether the person is the sample's: never a type or a reason.
          if (away.refused !== true) {
            for (const line of away.rows) {
              expect(Object.keys(line).filter((key) => key !== "sample").sort()).toEqual(["days", "label", "name", "person"]);
              expect([undefined, true, false]).toContain((line as unknown as Record<string, unknown>)["sample"]);
            }
          }
          expect(filterPeople(dir, "alice", "all").map((p) => String(p.id))).toEqual([co.alice.employeeId]);
        }, 120_000);

        it("E36: a colleague's manager chain, read as an employee", async () => {
          const { dir } = await readPeople(bob.desk, "2026-11-26");
          const alicesRow = dir.people.find((p) => String(p.id) === co.alice.employeeId)!;
          expect(chainOf(alicesRow, dir).map((p) => String(p.id))).toEqual([co.mia.employeeId, co.carl.employeeId]);
        }, 120_000);

        it("E34: a colleague's running leave shows up to today only, and their days ahead (P1b-F1, D5)", async () => {
          const nov = await readMonth(bob.desk, bob.me, "2026-11", "2026-11-26");
          const days = awayByDay(nov.away);
          expect(days.get("2026-11-26")?.map((l) => l.person)).toContain(co.alice.employeeId);
          expect(days.get("2026-11-27")?.map((l) => l.person) ?? []).not.toContain(co.alice.employeeId);
          const dec = awayByDay((await readMonth(bob.desk, bob.me, "2026-12", "2026-11-26")).away);
          expect(dec.get("2026-12-21")?.map((l) => l.person)).toContain(co.alice.employeeId);
        }, 120_000);

        it("E34: the person's own days carry their type and state, past the colleague window too (P1b-F22, F23)", async () => {
          const dec = await readMonth(alice.desk, alice.me, "2026-12", "2026-11-26");
          expect(dec.own.get("2026-12-21")).toBe("booked");
          const feb = await readMonth(alice.desk, alice.me, "2027-02", "2026-11-26");
          expect(feb.away).toBeNull();
          expect(feb.own.size).toBe(0);
          const nov = await readMonth(alice.desk, alice.me, "2026-11", "2026-11-26");
          expect(nov.own.get("2026-11-25")).toBe("sick");
        }, 120_000);
      });

      describe("Me, Documents, First weeks and Welcome, E37-E40, E04", () => {
        it("E37: changes the person's own details only, and refuses a stale save", async () => {
          const facts = await readMeFacts(alice.desk, alice.me, "2026-11-26");
          expect(facts.private).not.toBeNull();
          expect(String(facts.manager?.id)).toBe(co.mia.employeeId);
          const { values, seen } = changedDetails(facts.private!, { phone: "+44 7700 900111", emergency_relation: "Sister" });
          const saved = await saveDetails(alice.desk, facts.private!, values, seen);
          expect([saved["phone"], saved["emergency_relation"]]).toEqual(["+44 7700 900111", "Sister"]);
          await expect(saveDetails(alice.desk, facts.private!, { phone: "+44 7700 900222" }, { phone: facts.private!["phone"] ?? null })).rejects.toMatchObject({ status: 409 });
          // Bob's row is not Alice's to change.
          await expect(alice.desk.saveOwn("employee_private", co.bob.privateId, { phone: "+44 1" }, {})).rejects.toMatchObject({ status: expect.any(Number) });
          const bobs = (await readMeFacts(bob.desk, bob.me, "2026-11-26")).private!;
          expect(bobs["phone"]).toBe("+44 7700 900999");
        }, 120_000);

        it("E37: an ask to HR is a row of the person's own, open until HR answers (P1b-F2)", async () => {
          const made = await askHr(alice.desk, alice.me, "job", "My title changed in October.");
          expect(made["state"]).toBe("open");
          const facts = await readMeFacts(alice.desk, alice.me, "2026-11-26");
          expect(facts.asks.map((a) => a["body"])).toContain("My title changed in October.");
          expect((await readMeFacts(bob.desk, bob.me, "2026-11-26")).asks).toEqual([]);
        }, 120_000);

        it("E38: a document of the person's own, every published policy, and the one they were asked to read, read once (S36)", async () => {
          // The operator's session went idle while the clock moved on.
          await stand.staff.signIn(ADMIN.email, ADMIN.password);
          await stand.create("documents", { employee_id: co.alice.employeeId, title: "Contract of employment", kind: "contract", added_on: "2026-11-02" });
          const versions = await stand.rows("handbook_versions");
          // A policy's newest published version: the one the screen shows.
          const published = versions.filter((v) => v["state"] === "published");
          const version = published.find((v) => !published.some((w) => String(w["handbook_id"]) === String(v["handbook_id"]) && Number(w["version"]) > Number(v["version"])))!;
          await stand.create("read_receipts", { version_id: version["id"], employee_id: co.alice.employeeId, state: "unread" });
          const docs = await readDocs(alice.desk, alice.me);
          expect(docs.documents.map((d) => d["title"])).toEqual(["Contract of employment"]);
          // Every policy, by its newest published version: asked to read one, and free to read the rest.
          const books = new Set(versions.filter((v) => v["state"] === "published").map((v) => String(v["handbook_id"])));
          expect(docs.policies).toHaveLength(books.size);
          const card = docs.policies.find((p) => String(p.versionId) === String(version["id"]))!;
          expect(card.receipt).not.toBeNull();
          expect(card.readAt).toBeNull();
          expect(docs.policies.filter((p) => p.receipt === null)).toHaveLength(books.size - 1);
          const read = await markRead(alice.desk, card.receipt!);
          expect(read["state"]).toBe("read");
          const again = (await readDocs(alice.desk, alice.me)).policies.find((p) => String(p.versionId) === String(version["id"]))!;
          expect(again.readAt).not.toBeNull();
          expect((await readDocs(bob.desk, bob.me)).documents).toEqual([]);
        }, 120_000);

        it("E04: the person stamps their own welcome once", async () => {
          const employment = alice.me.employment!;
          const saved = await alice.desk.saveOwn("employment", employment.id, { welcomed: true }, { seen: { welcomed: employment["welcomed"] ?? false } });
          expect([1, true, "1"]).toContain(saved["welcomed"]);
          const fresh = await meOf(alice.desk);
          expect(fresh.employment?.["welcomed"]).toBe(true);
          await expect(alice.desk.saveOwn("employment", employment.id, { welcomed: false }, {})).rejects.toMatchObject({ status: expect.any(Number) });
        }, 120_000);
      });

      describe("Sign in, E01-E03, through Adminium's door", () => {
        it("refuses a wrong password and an unknown name in one identical way (E02)", async () => {
          const anon = () => new Caller(stand.server.base, { origin: stand.server.base });
          const wrong = await anon().post<{ error: { code: string; message: string } }>("/api/v1/auth/login", { email: `alice-${engine}`, password: "not-her-password", remember: false });
          const nobody = await anon().post<{ error: { code: string; message: string } }>("/api/v1/auth/login", { email: `nobody-${engine}`, password: "not-a-password", remember: false });
          expect([wrong.status, wrong.body.error.code]).toEqual([401, "INVALID_CREDENTIALS"]);
          expect([nobody.status, nobody.body.error.code, nobody.body.error.message]).toEqual([401, "INVALID_CREDENTIALS", wrong.body.error.message]);
        }, 120_000);

        it("answers a reset for an address the same whether it is ours or not (E03's other half)", async () => {
          const anon = new Caller(stand.server.base, { origin: stand.server.base });
          expect((await anon.post("/api/v1/auth/password/forgot", { email: `nobody.${engine}@foundry-staff.dev` })).status).toBe(200);
        }, 120_000);

        it("sends nobody signed in to Adminium's own sign-in: the desk is not served without a session (E01)", async () => {
          const anon = new Caller(stand.server.base, { origin: stand.server.base });
          expect((await anon.get("/apps/hr/staff/surface-config.json")).status).toBe(401);
          const login = await fetch(`${stand.server.base}/login`);
          const code = await fetch(`${stand.server.base}/login/code`);
          expect([login.status, code.status]).toEqual([200, 200]);
        }, 120_000);
      });

      describe("What this app records, E39 (S24 e)", () => {
        it("reads the server's statement in the person's language as the employee, or says it is to come", async () => {
          const said = await alice.desk.recordsStatement("de-DE");
          if (!new Set((process.env["CONTRACT_HAS"] ?? "").split(",")).has("S24e")) {
            // An Adminium before the statement: the route isn't there, and the screen says the list is to come.
            expect(said).toBeNull();
            return;
          }
          expect(said).not.toBeNull();
          expect([said!.app, said!.locale]).toEqual(["hr", "de-DE"]);
          expect(said!.tables.length).toBeGreaterThan(0);
          expect(said!.tables.every((t) => typeof t.label === "string" && typeof t.words === "object")).toBe(true);
          expect(said!.always.length).toBeGreaterThan(0);
        }, 120_000);
      });
    });
  });
});

/**
 * HR'S CHECKLISTS ON THE REAL ROUTES (T07 F3: D27, D28), through `AdminiumDesk`
 * over Hana's session. SOURCE engines; the meta store is the harness's SQLite.
 *
 * The template is edited by role and offset; a joining list is the template
 * copied onto a person in one tree create; HR moves one task's date by its
 * offset; and a moved list date moves every task not done, and leaves a done
 * one where it was (S15v, lane D's `baa77e5`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import type { Id, Row as DeskRow } from "../desk/wire.ts";
import { formOf, NEW_GROUP, offsetTo, type RunningList, type Template } from "../desk/screens/hr/checklists/model.ts";
import { changeTask, moveList, readRunning, readTemplates, removeTemplateTask, saveTemplateTask, setDone, startList } from "../desk/screens/hr/checklists/reads.ts";
import { makeCompany, type Company } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`HR's checklists contract must run here, and cannot: ${why}`);

const DB = "lane_f_checklists";
const day = (value: unknown) => String(value).slice(0, 10);

describe.skipIf(why !== null)(`HR's checklists on the real routes${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let hana: AdminiumDesk;
      let hanaRow: Row;
      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 130 + index * PORTS_PER_ENGINE, DB);
        co = await makeCompany(stand, engine);
        hana = (await deskOf(co.hana.caller)).desk;
        hanaRow = (await meOf(hana)).employee;
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      const tasksOf = async (listId: unknown) => (await stand.rows("checklist_tasks")).filter((t) => String(t["checklist_id"]) === String(listId));

      it("reads the sample's two templates and the lists running now (D27, D28)", async () => {
        const read = await readTemplates(hana);
        expect(read.joining.id).not.toBeNull();
        expect(read.joining.tasks.length).toBe(8);
        expect(read.joining.groups).toEqual(["Before day 1", "Day 1", "Week 1", "Month 1"]);
        expect(read.leaving.tasks.length).toBe(6);
        // Lane D's 7260233 (Found 8): every sample template task says who does it, by role.
        expect([...read.joining.tasks, ...read.leaving.tasks].every((task) => task.who !== null)).toBe(true);
        const running = await readRunning(hana);
        const noa = running.running.find((l) => l.name.startsWith("Noa"))!;
        expect([noa.done, noa.total, noa.kind]).toEqual([3, 8, "joining"]);
        expect(noa.groups).toEqual(["Before day 1", "Day 1", "Week 1", "Month 1"]);
        // Joining first, the latest start first: Noa (23 Nov) before Owen (2 Nov), the leaving list after.
        const kinds = running.running.map((l) => l.kind);
        expect(kinds).toEqual([...kinds].sort());
        expect(running.running.findIndex((l) => l.name.startsWith("Noa"))).toBeLessThan(running.running.findIndex((l) => l.name.startsWith("Owen")));
      });

      it("edits a template task by role and offset, adds one last, and removes it (D27)", async () => {
        let joining: Template = (await readTemplates(hana)).joining;
        const first = joining.tasks[0]!;
        const edited = await saveTemplateTask(hana, joining, { ...formOf(joining, first), who: "self", offset: -14 }, "Joining");
        expect(edited?.ok).toBe(true);
        joining = (await readTemplates(hana)).joining;
        expect(joining.tasks[0]).toMatchObject({ id: first.id, who: "self", offset: -14, title: first.title });
        // Nothing changed: nothing is sent.
        expect(await saveTemplateTask(hana, joining, formOf(joining, joining.tasks[0]!), "Joining")).toBeNull();

        const added = await saveTemplateTask(hana, joining, { ...formOf(joining, null), title: "Lunch with the team", who: "buddy", offset: 3, group: "Week 1" }, "Joining");
        expect(added?.ok).toBe(true);
        joining = (await readTemplates(hana)).joining;
        expect(joining.tasks.length).toBe(9);
        expect(joining.tasks[8]).toMatchObject({ title: "Lunch with the team", who: "buddy", offset: 3, group: "Week 1", position: 8 });

        const removed = await removeTemplateTask(hana, joining.tasks[8]!.id);
        expect(removed.ok).toBe(true);
        expect((await readTemplates(hana)).joining.tasks.length).toBe(8);
      });

      // S30, lane D's 6e05abb: the manifest's not-blank check refuses a task with no name on every engine.
      it("refuses a template task with no name on the server too", async () => {
        const joining = (await readTemplates(hana)).joining;
        const nameless = await saveTemplateTask(hana, joining, { ...formOf(joining, null), title: "   ", group: "Week 1" }, "Joining");
        if (nameless?.ok === true) await removeTemplateTask(hana, nameless.value.id);
        expect(nameless?.ok).toBe(false);
      });

      it("makes a kind's template with its first task in one write", async () => {
        const none: Template = { id: null, name: null, kind: "joining", tasks: [], groups: [] };
        const made = await saveTemplateTask(hana, none, { ...formOf(none, null), title: "Say hello", group: NEW_GROUP, newGroup: "Day 1" }, `Joining ${engine}`);
        expect(made?.ok).toBe(true);
        const template = (await stand.rows("checklist_templates")).find((t) => t["name"] === `Joining ${engine}`)!;
        expect(template["kind"]).toBe("joining");
        const tasks = (await stand.rows("template_tasks")).filter((t) => String(t["template_id"]) === String(template["id"]));
        expect(tasks.map((t) => [t["title"], t["assignee_role"], Number(t["offset_days"])])).toEqual([["Say hello", "hr", 0]]);
        // The screen reads the first template of a kind: the sample's, not this one.
        expect((await readTemplates(hana)).joining.name).toBe("Joining");
      });

      it("refuses an employee's change to a template", async () => {
        const { desk } = await deskOf(co.alice.caller);
        const joining = (await readTemplates(hana)).joining;
        const out = await saveTemplateTask(desk, joining, { ...formOf(joining, joining.tasks[0]!), title: "Mine now" }, "Joining");
        expect(out?.ok).toBe(false);
        if (out !== null && !out.ok) expect(out.refusal.status).toBe(403);
      });

      // S25 (1): lane D's rule makes a joiner's list when their employment is made (S28's copy gives it the tasks).
      it("gives a person who joins their joining checklist, made by the app's rule (S25)", async () => {
        const lists = (await stand.rows("checklists")).filter((l) => String(l["employee_id"]) === co.sue.employeeId && l["kind"] === "joining");
        expect(lists.length).toBe(1);
        // HR is not offered a second one for her.
        expect((await readRunning(hana)).canStart.map((e) => String(e["id"]))).not.toContain(co.sue.employeeId);
      });

      describe("a joining list HR starts by hand for Neo, from the template", () => {
        let list: RunningList;
        // Neo was brought in as already working (no rule makes his list), and is given one by hand, dated 7 Dec.
        let neo = "";
        const sueRow = async () => (await stand.rows("employees")).find((e) => String(e["id"]) === neo)!;
        beforeAll(async () => {
          const position = (await stand.rows("positions"))[0]!;
          const sheffield = (await stand.rows("locations")).find((l) => l["name"] === "Sheffield")!;
          const row = await stand.create("employees", { name: "Neo Real", position_id: position["id"], location_id: sheffield["id"], listed: true });
          await stand.create("employment", { employee_id: row["id"], start_date: "2026-11-02", status: "active" });
          neo = String(row["id"]);
        });

        it("starts it in one write, each role turned into a person once (D28)", async () => {
          const read = await readRunning(hana);
          expect(read.canStart.map((e) => String(e["id"]))).toContain(neo);
          // Dated 7 Dec 2026, with Bob as his buddy; he has no manager, so "Their manager" is nobody yet.
          const made = await startList(hana, read.joining, { kind: "joining", employee: (await sueRow()) as DeskRow, anchor: "2026-12-07", buddyId: co.bob.employeeId, hrId: hanaRow.id as Id });
          expect(made.ok).toBe(true);
          const after = await readRunning(hana);
          list = after.running.find((l) => String(l.employeeId) === neo)!;
          expect([list.done, list.total, list.anchor]).toEqual([0, 8, "2026-12-07"]);
          expect(after.canStart.map((e) => String(e["id"]))).not.toContain(neo);
          const rows = await tasksOf(list.id);
          // The first task is the new person's own now (edited above), 14 days before: 23 Nov, shown from then.
          const own = rows.find((t) => Number(t["position"]) === 0)!;
          expect([String(own["assignee_id"]), day(own["due_on"]), day(own["visible_from"]), String(own["employee_id"])]).toEqual([neo, "2026-11-23", "2026-11-23", neo]);
          // Every due day is the server's, from the list's day and the task's offset.
          for (const t of rows) expect(offsetTo("2026-12-07", day(t["due_on"]))).toBe(Number(t["offset_days"]));
          // Each role turned into a person once: hers, the buddy's, HR's; "their manager" is nobody, since Sue has none yet.
          const roles = new Map(read.joining.tasks.map((task) => [task.position, task.who]));
          for (const t of rows.filter((r) => Number(r["position"]) !== 0)) {
            const who = roles.get(Number(t["position"]));
            const want = who === "self" ? neo : who === "buddy" ? co.bob.employeeId : who === "hr" ? String(hanaRow.id) : null;
            expect(t["assignee_id"] === null ? null : String(t["assignee_id"])).toBe(want);
          }
          expect(rows.filter((t) => t["assignee_id"] === null).length).toBe(read.joining.tasks.filter((task) => task.who === "manager" && task.position !== 0).length);
        });

        it("changes one task's date through its offset, and who does it", async () => {
          const task = list.tasks.find((t) => t.title.startsWith("Workshop safety"))!;
          expect(task.due).toBe("2026-12-07");
          const out = await changeTask(hana, task, { offset: 2, assigneeId: co.carl.employeeId });
          expect(out === null ? null : (await out).ok).toBe(true);
          const row = (await tasksOf(list.id)).find((t) => String(t["id"]) === String(task.id))!;
          expect([day(row["due_on"]), Number(row["offset_days"]), String(row["assignee_id"]), row["assignee_user_id"]]).toEqual(["2026-12-09", 2, co.carl.employeeId, co.carl.userId]);
          // Nothing changed: nothing is sent.
          const fresh = (await readRunning(hana)).running.find((l) => String(l.id) === String(list.id))!;
          const again = fresh.tasks.find((t) => String(t.id) === String(task.id))!;
          expect(changeTask(hana, again, { offset: 2, assigneeId: co.carl.employeeId })).toBeNull();
          list = fresh;
        });

        it("ticks a task done, stamped by the server, and refuses a tick seen stale", async () => {
          const task = list.tasks.find((t) => t.title.startsWith("Sign the offer"))!;
          const out = await setDone(hana, task, true);
          expect(out.ok).toBe(true);
          const row = (await tasksOf(list.id)).find((t) => String(t["id"]) === String(task.id))!;
          expect(row["done"] === true || row["done"] === 1).toBe(true);
          expect(row["done_at"]).not.toBeNull();
          expect(row["done_by"]).toBe(co.hana.userId);
          // The screen still thinks it is open: a second tick from that view is refused, never written twice.
          expect((await setDone(hana, task, true)).ok).toBe(false);
          list = (await readRunning(hana)).running.find((l) => String(l.id) === String(list.id))!;
          expect(list.done).toBe(1);
        });

        it("moves every task not done with the list's date, and leaves the done one where it was (S15v)", async () => {
          const before = await tasksOf(list.id);
          const out = await moveList(hana, list, "2026-12-14");
          expect(out === null ? null : (await out).ok).toBe(true);
          const after = await tasksOf(list.id);
          for (const t of after) {
            const was = before.find((b) => String(b["id"]) === String(t["id"]))!;
            const done = t["done"] === true || t["done"] === 1;
            const moved = offsetTo(day(was["due_on"]), day(t["due_on"]));
            expect([t["title"], moved]).toEqual([t["title"], done ? 0 : 7]);
            expect(offsetTo(day(was["visible_from"]), day(t["visible_from"]))).toBe(done ? 0 : 7);
          }
          // The task HR moved by hand keeps its own offset from the new date.
          expect(day(after.find((t) => String(t["title"]).startsWith("Workshop safety"))!["due_on"])).toBe("2026-12-16");
          const list2 = (await readRunning(hana)).running.find((l) => String(l.id) === String(list.id))!;
          expect(list2.anchor).toBe("2026-12-14");
          // The same date again: nothing is sent.
          expect(moveList(hana, list2, "2026-12-14")).toBeNull();
        });

        it("refuses an employee's tick on a task that isn't theirs", async () => {
          const rows = await tasksOf(list.id);
          const hers = rows.find((t) => String(t["assignee_id"]) === co.carl.employeeId)!;
          const reply = await co.alice.caller.patch(`${stand.data("checklist_tasks")}/${String(hers["id"])}`, { values: { done: true } });
          expect(reply.status).toBeGreaterThanOrEqual(400);
          ok(await co.hana.caller.get(`${stand.data("checklist_tasks")}/${String(hers["id"])}`));
        });
      });
    });
  });
});

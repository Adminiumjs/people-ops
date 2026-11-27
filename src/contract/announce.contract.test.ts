/**
 * A LEAVING STAYS WITH HR UNTIL IT IS ANNOUNCED, THEN THE WHOLE LIST OPENS AT
 * ONCE (T04 invariant 6, AP-8).
 *
 * The composition no test had run: a one-way state on the checklist, followed
 * onto its tasks by a copy, read through a formula that a role's reach names,
 * beside a `timed` move that shows a task on its own day. Over HTTP, signed in
 * as each person. Source engines only: the meta store here is SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { makeCompany, type Company, type Person } from "./company.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { CLOCK, num, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the announce contract must run here, and cannot: ${why}`);
const REFUSED = [403, 404];
const day = (value: unknown) => String(value).slice(0, 10);

describe.skipIf(why !== null)(`announcing a leaving${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let list: Row;
      let tasks: Record<string, Row>;

      const allTasks = async () => (await stand.rows("checklist_tasks")).filter((t) => String(t["checklist_id"]) === String(list["id"]));
      const byTitle = async () => Object.fromEntries((await allTasks()).map((t) => [String(t["title"]), t]));
      /** The titles of this list's tasks a person reads. */
      const seenBy = async (who: Person) => {
        const reply = ok(await who.caller.get<{ data: Row[] }>(`${stand.data("checklist_tasks")}?limit=200`));
        return reply.data.filter((t) => String(t["checklist_id"]) === String(list["id"])).map((t) => String(t["title"])).sort();
      };
      const listsSeenBy = async (who: Person) => ok(await who.caller.get<{ data: Row[] }>(`${stand.data("checklists")}?limit=200`)).data.filter((c) => String(c["id"]) === String(list["id"])).length;

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 100 + index * PORTS_PER_ENGINE, "announce");
        co = await makeCompany(stand, engine);
        const hr = co.hana.caller;
        ok(await hr.post(stand.data("leaving_cases"), { values: { employee_id: co.carl.employeeId, last_day: "2026-11-24", reason: "Moving away" } }), 201);
        list = ok(await hr.post<{ data: Row }>(stand.data("checklists"), { values: { employee_id: co.carl.employeeId, kind: "leaving", anchor_date: "2026-11-24" } }), 201).data;
        // Two tasks whose day has passed, two whose day is Thursday 19 November.
        for (const [title, assignee, shownFrom] of [["past-bob", co.bob, -14], ["past-carl", co.carl, -14], ["soon-bob", co.bob, -5], ["soon-hana", co.hana, -5]] as const) {
          ok(await hr.post(stand.data("checklist_tasks"), { values: { checklist_id: list["id"], group_name: "Before the last day", title, assignee_id: assignee.employeeId, offset_days: -2, visible_offset_days: shownFrom } }), 201);
        }
        // The timed move shows the two whose day has passed, on its next round.
        await until(async () => {
          const now = await byTitle();
          return now["past-bob"]?.["visibility"] === "visible" && now["past-carl"]?.["visibility"] === "visible" ? true : undefined;
        }, "the timed move to show the past tasks", 180_000);
        tasks = await byTitle();
      }, 1_800_000);

      afterAll(async () => {
        await stand?.server.stop();
      });

      it("works a task's dates out from the list's, with a negative offset", () => {
        expect(day(tasks["past-bob"]!["due_on"])).toBe("2026-11-22");
        expect(day(tasks["past-bob"]!["visible_from"])).toBe("2026-11-10");
        expect(day(tasks["soon-bob"]!["visible_from"])).toBe("2026-11-19");
      });

      it("makes a task visible on its day and not before", () => {
        expect([tasks["past-bob"]!["visibility"], tasks["soon-bob"]!["visibility"], tasks["soon-hana"]!["visibility"]]).toEqual(["visible", "hidden", "hidden"]);
      });

      it("keeps an unannounced leaving from everyone but HR, the person and the assignees included", async () => {
        for (const task of Object.values(tasks)) expect([task["announced"], num(task["open"]), num(task["shown"])], String(task["title"])).toEqual(["no", 0, 0]);
        for (const who of [co.carl, co.bob, co.mia, co.alice]) {
          expect(await seenBy(who)).toEqual([]);
          expect(await listsSeenBy(who)).toBe(0);
        }
        expect((await seenBy(co.hana)).length).toBe(4);
        for (const who of [co.carl, co.bob, co.mia]) expect(REFUSED).toContain((await who.caller.get(stand.data("leaving_cases"))).status);
      }, 120_000);

      it("lets no assignee tick a task of a list that isn't announced", async () => {
        const reply = await co.bob.caller.patch(`${stand.data("checklist_tasks")}/${String(tasks["past-bob"]!["id"])}`, { values: { done: true } });
        expect(REFUSED).toContain(reply.status);
      }, 60_000);

      it("lets only HR announce it", async () => {
        for (const who of [co.carl, co.bob, co.mia]) expect(REFUSED).toContain((await who.caller.patch(`${stand.data("checklists")}/${String(list["id"])}`, { values: { announced: "yes" } })).status);
        expect((await stand.rows("checklists")).find((c) => c["id"] === list["id"])!["announced"]).toBe("no");
      }, 60_000);

      it("opens the whole list in the one write that announces it", async () => {
        ok(await co.hana.caller.patch(`${stand.data("checklists")}/${String(list["id"])}`, { values: { announced: "yes" } }));
        // Read straight after the write, with no wait: a task left behind would show here.
        const now = await byTitle();
        expect(Object.values(now).map((t) => [t["title"], t["announced"], num(t["open"])]).sort()).toEqual([["past-bob", "yes", 1], ["past-carl", "yes", 1], ["soon-bob", "yes", 1], ["soon-hana", "yes", 1]]);
        expect(Object.fromEntries(Object.values(now).map((t) => [t["title"], num(t["shown"])]))).toEqual({ "past-bob": 1, "past-carl": 1, "soon-bob": 0, "soon-hana": 0 });
      }, 60_000);

      it("then shows the person the tasks whose day has come, and each assignee their own", async () => {
        expect(await seenBy(co.carl)).toEqual(["past-bob", "past-carl"]);
        expect(await seenBy(co.bob)).toEqual(["past-bob", "soon-bob"]);
        expect(await seenBy(co.mia)).toEqual([]);
        expect(await seenBy(co.alice)).toEqual([]);
        expect(await listsSeenBy(co.carl)).toBe(1);
      }, 60_000);

      it("keeps the leaving case itself with HR after the announcement", async () => {
        for (const who of [co.carl, co.bob, co.mia]) expect(REFUSED).toContain((await who.caller.get(stand.data("leaving_cases"))).status);
        expect(ok(await co.hana.caller.get<{ data: Row[] }>(stand.data("leaving_cases"))).data.some((c) => String(c["employee_id"]) === co.carl.employeeId)).toBe(true);
      }, 60_000);

      it("cannot be taken back", async () => {
        expect((await co.hana.caller.patch(`${stand.data("checklists")}/${String(list["id"])}`, { values: { announced: "no" } })).status).toBeGreaterThanOrEqual(400);
        expect((await stand.rows("checklists")).find((c) => c["id"] === list["id"])!["announced"]).toBe("yes");
      }, 60_000);

      it("lets the assignee tick their own task, and stamps who and when", async () => {
        const path = (title: string) => `${stand.data("checklist_tasks")}/${String(tasks[title]!["id"])}`;
        ok(await co.bob.caller.patch(path("past-bob"), { values: { done: true } }));
        const done = (await byTitle())["past-bob"]!;
        expect([done["done_by"] === co.bob.userId || String(done["done_by"]) === String(co.bob.userId), done["done_at"] !== null]).toEqual([true, true]);
        expect(REFUSED, "someone else's task").toContain((await co.bob.caller.patch(path("past-carl"), { values: { done: true } })).status);
        expect(REFUSED, "the person, on a task that isn't theirs to do").toContain((await co.carl.caller.patch(path("past-bob"), { values: { done: false } })).status);
      }, 60_000);

      it("follows the list's date onto every task", async () => {
        ok(await co.hana.caller.patch(`${stand.data("checklists")}/${String(list["id"])}`, { values: { anchor_date: "2026-11-25" } }));
        for (const task of Object.values(await byTitle())) expect(day(task["anchor_date"]), String(task["title"])).toBe("2026-11-25");
      }, 60_000);

      // AP-8 by S15v: a followed copy fires each task's `addDays` stamps again, in the same write, but a task already done keeps its dates.
      it("moves each task's due and shown dates with the list's date, and leaves a done task's alone", async () => {
        const now = await byTitle();
        for (const title of ["past-carl", "soon-bob", "soon-hana"]) expect(day(now[title]!["due_on"]), title).toBe("2026-11-23");
        expect([day(now["past-carl"]!["visible_from"]), day(now["soon-bob"]!["visible_from"]), day(now["soon-hana"]!["visible_from"])]).toEqual(["2026-11-11", "2026-11-20", "2026-11-20"]);
        // Bob ticked past-bob above: its dates are what they were when it was done.
        expect([day(now["past-bob"]!["due_on"]), day(now["past-bob"]!["visible_from"])]).toEqual(["2026-11-22", "2026-11-10"]);
      }, 60_000);

      it("shows the rest on their day, by the timed move alone", async () => {
        expect(await seenBy(co.carl)).toEqual(["past-bob", "past-carl"]);
        // Past midnight on Friday 20 November: past the shown date on either reading. Under the seven-day idle limit, so everyone stays signed in.
        await stand.server.setClock(CLOCK + 3 * 86_400_000);
        await until(async () => {
          const now = await byTitle();
          return now["soon-bob"]?.["visibility"] === "visible" && now["soon-hana"]?.["visibility"] === "visible" ? true : undefined;
        }, "the timed move on their day", 180_000);
        const now = await byTitle();
        expect(Object.values(now).every((t) => num(t["shown"]) === 1)).toBe(true);
        expect(await seenBy(co.carl)).toEqual(["past-bob", "past-carl", "soon-bob", "soon-hana"]);
      }, 240_000);
    });
  });
});

/**
 * A JOINER'S CHECKLIST, FROM THE TEMPLATE, THROUGH EVERY DOOR THAT MAKES A
 * PERSON (S25, S28).
 *
 * The shipped manifest: `checklists` carries `fromTemplate`, so a list made
 * with a template gets the template's tasks in the same write, and the rule
 * `joining-checklist` makes a joiner's list when their employment is made,
 * from the template Settings names. Asked through each door: the operator's
 * `/data` creates (as `company.ts` makes people), the invite's later link,
 * HR's tree create of a new person, and HR's people file. The template is the
 * sample's own "Joining" list of 8 tasks. SOURCE engines; the meta store is
 * the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { makeCompany, type Company } from "./company.ts";
import { ENGINES, missing, ok, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the checklist contract must run here, and cannot: ${why}`);

const key = (value: unknown) => String(value);
const day = (value: unknown) => (value === null || value === undefined ? null : String(value).slice(0, 10));
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const COPIED = ["group_name", "title", "position", "offset_days", "visible_offset_days"] as const;

const HEADERS = ["Name", "E-mail", "Staff ref", "Team", "Position", "Place", "Started", "Pattern"];
const MAPPING: Record<string, string> = {
  Name: "employees.name",
  "E-mail": "employees.work_email",
  "Staff ref": "employees.staff_ref",
  Team: "positions.department_id",
  Position: "employees.position_id",
  Place: "employees.location_id",
  Started: "employment.start_date",
  Pattern: "employment_terms.pattern_id",
};

describe.skipIf(why !== null)(`a joiner's checklist from the template, through every door${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let joining: Row;
      let leaving: Row;
      /** The joining template's tasks, in their order. */
      let template: Row[];

      const templateTasks = async (of: Row) => (await stand.rows("template_tasks")).filter((t) => key(t["template_id"]) === key(of["id"])).sort((a, b) => Number(a["position"]) - Number(b["position"]) || Number(a["id"]) - Number(b["id"]));
      const listsOf = async (employeeId: unknown) => (await stand.rows("checklists")).filter((c) => key(c["employee_id"]) === key(employeeId));
      const tasksOf = async (list: Row) => (await stand.rows("checklist_tasks")).filter((t) => key(t["checklist_id"]) === key(list["id"])).sort((a, b) => Number(a["id"]) - Number(b["id"]));
      /** The rule runs after the write: wait for the person's list. */
      const listMade = (employeeId: unknown, label: string) =>
        until(async () => {
          const found = await listsOf(employeeId);
          return found.length > 0 ? found : undefined;
        }, label, 45_000);
      /** A joining list as the template gives it: dated the first day, its tasks the template's, their days worked out from that date. */
      const expectFromTemplate = async (list: Row, employeeId: unknown, start: string, from: Row[]) => {
        expect([key(list["employee_id"]), list["kind"], day(list["anchor_date"]), key(list["template_id"])]).toEqual([key(employeeId), "joining", start, key(joining["id"])]);
        const tasks = await tasksOf(list);
        expect(tasks.map((t) => COPIED.map((c) => t[c]))).toEqual(from.map((t) => COPIED.map((c) => t[c])));
        for (const task of tasks) {
          expect(key(task["employee_id"]), String(task["title"])).toBe(key(employeeId));
          expect(day(task["due_on"]), String(task["title"])).toBe(addDays(start, Number(task["offset_days"])));
          expect(day(task["visible_from"]), String(task["title"])).toBe(addDays(start, Number(task["visible_offset_days"])));
          expect([task["list_kind"], task["done"], task["assignee_id"]], String(task["title"])).toEqual(["joining", false, null]);
        }
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 140 + index * PORTS_PER_ENGINE, "lists");
        const templates = await stand.rows("checklist_templates");
        joining = templates.find((t) => t["name"] === "Joining")!;
        leaving = templates.find((t) => t["name"] === "Leaving")!;
        template = await templateTasks(joining);
        // Settings names the joining list before anyone joins.
        const [settings] = await stand.rows("settings");
        await stand.patch("settings", settings!["id"], { joining_template_id: joining["id"] });
        co = await makeCompany(stand, engine);
      }, 1_800_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("starts from the sample's joining list of 8 tasks, and Settings names it", async () => {
        expect(template).toHaveLength(8);
        const [settings] = await stand.rows("settings");
        expect(key(settings!["joining_template_id"])).toBe(key(joining["id"]));
      });

      it("gives a joiner made on /data their joining list, the template's tasks on it, and nobody who already works here one", async () => {
        // Sue starts on 7 December 2026: her employment was made `joining` by the operator, as `company.ts` makes everyone.
        const [list, ...more] = await listMade(co.sue.employeeId, "Sue's joining list");
        expect(more).toEqual([]);
        await expectFromTemplate(list!, co.sue.employeeId, "2026-12-07", template);
        for (const person of [co.alice, co.carl, co.hana]) expect(await listsOf(person.employeeId), person.employeeId).toEqual([]);
      }, 180_000);

      it("gives the same joiner no second list when the invite's link completes", async () => {
        const sue = (await stand.rows("employees")).find((p) => key(p.id) === key(co.sue.employeeId))!;
        expect(key(sue["user_id"])).toBe(co.sue.userId);
        expect(await listsOf(co.sue.employeeId)).toHaveLength(1);
        // Her own list is hers to open.
        const seen = ok(await co.sue.caller.get<{ data: Row[] }>(`${stand.data("checklists")}?limit=200`)).data;
        expect(seen.map((c) => key(c["employee_id"]))).toEqual([co.sue.employeeId]);
      }, 120_000);

      it("gives any list HR makes with a template that template's tasks, a task with no 'shown from' among them, and a list with none no tasks", async () => {
        const hr = co.hana.caller;
        const added = ok(await hr.post<{ data: Row }>(stand.data("template_tasks"), { values: { template_id: leaving["id"], group_name: "Last day", title: "Hand back the van keys", position: 99, offset_days: 0 } }), 201).data;
        expect(added["visible_offset_days"]).toBe(0);
        const from = await templateTasks(leaving);
        ok(await hr.post(stand.data("leaving_cases"), { values: { employee_id: co.bob.employeeId, last_day: "2026-12-18" } }), 201);
        const list = ok(await hr.post<{ data: Row }>(stand.data("checklists"), { values: { employee_id: co.bob.employeeId, template_id: leaving["id"], kind: "leaving", anchor_date: "2026-12-18" } }), 201).data;
        const tasks = await tasksOf(list);
        expect(tasks.map((t) => COPIED.map((c) => t[c]))).toEqual(from.map((t) => COPIED.map((c) => t[c])));
        expect(tasks.at(-1)?.["title"]).toBe("Hand back the van keys");
        expect(tasks.every((t) => t["list_kind"] === "leaving" && t["announced"] === "no")).toBe(true);
        const bare = ok(await hr.post<{ data: Row }>(stand.data("checklists"), { values: { employee_id: co.alice.employeeId, kind: "leaving", anchor_date: "2027-01-29" } }), 201).data;
        expect(await tasksOf(bare)).toEqual([]);
        // A manager can't make a list, with a template or without.
        expect([403, 404]).toContain((await co.mia.caller.post(stand.data("checklists"), { values: { employee_id: co.alice.employeeId, template_id: joining["id"], kind: "joining", anchor_date: "2027-01-04" } })).status);
      }, 180_000);

      // FOUND (for the lead, lane A): a tree's rows below its root are told to no rule. The data route's tree create
      // tells the rules of the root alone (`afterMutation`); a row below it goes only to the live stream and mentions.
      // Tia's employment is made and nothing makes her list. Turns plain when the engine tells the rules of every row.
      it.fails("gives a joiner HR makes in one save, their employment below them, their joining list", async () => {
        const schema = ok(await stand.staff.get<{ model: { relations: { id: string; through: unknown; from: { tableId: string }; to: { tableId: string } }[] } }>(`/api/v1/connections/${stand.connectionId}/schema`));
        const relation = schema.model.relations.find((r) => r.through === null && r.from.tableId === co.tableIds["employment"] && r.to.tableId === co.tableIds["employees"])!;
        const position = (await stand.rows("positions"))[0]!;
        const place = (await stand.rows("locations")).find((l) => l["name"] === "Sheffield")!;
        const made = await co.hana.caller.post<{ data: Row }>(stand.data("employees"), {
          values: { name: `Tia Tree ${engine}`, position_id: position["id"], location_id: place["id"], listed: true },
          children: { [relation.id]: [{ values: { start_date: "2026-12-14", status: "joining" } }] },
        });
        expect(made.status, JSON.stringify(made.body)).toBe(201);
        const tia = made.body.data;
        const [list, ...more] = await listMade(tia["id"], "Tia's joining list");
        expect(more).toEqual([]);
        await expectFromTemplate(list!, tia["id"], "2026-12-14", template);
      }, 180_000);

      // FOUND (for the lead, lanes A/B): the people file's run tells no rule of the rows it makes (its `announce` only
      // notes the table). Ivy and her `joining` employment come in and nothing makes her list. Turns plain with the fix.
      it.fails("gives a joiner brought in from HR's people file their joining list", async () => {
        const install = ok(await co.hana.caller.get<{ installId: string }>("/apps/hr/staff/surface-config.json")).installId;
        const position = (await stand.rows("positions"))[0]!;
        const team = (await stand.rows("departments")).find((d) => key(d.id) === key(position["department_id"]))!;
        const place = (await stand.rows("locations")).find((l) => l["name"] === "Sheffield")!;
        const pattern = (await stand.rows("work_patterns")).find((p) => p["share"] === 1000)!;
        const text = [HEADERS, [`Ivy Import ${engine}`, `ivy.${engine}@foundry-lists.dev`, `IVY-${engine}`, String(team["name"]), String(position["name"]), String(place["name"]), "2026-12-21", String(pattern["name"])]].map((cells) => cells.join(",")).join("\n") + "\n";
        const up = ok(await co.hana.caller.post<{ data: { fileId: string } }>("/api/v1/imports/upload", Buffer.from(text, "utf8"), { "content-type": "text/csv", "x-adminium-install": install }), 201);
        const open = await co.hana.caller.post<{ id: string }>("/api/v1/apps/hr/people/import", { fileId: up.data.fileId, mapping: MAPPING });
        expect(open.status, JSON.stringify(open.body)).toBeLessThan(300);
        const opened = open.body;
        const started = ok(await co.hana.caller.post<{ jobId: string }>(`/api/v1/apps/hr/people/import/${opened.id}/run`), 202);
        const job = await until(async () => {
          const read = ok(await co.hana.caller.get<{ data: { status: string } }>(`/api/v1/jobs/${encodeURIComponent(started.jobId)}`)).data;
          return ["queued", "running", "pending", "waiting"].includes(read.status) ? undefined : read;
        }, "the import's job", 180_000);
        expect(job).toMatchObject({ status: "succeeded" });
        const ivy = (await stand.rows("employees")).find((p) => p["name"] === `Ivy Import ${engine}`)!;
        const [employment] = (await stand.rows("employment")).filter((e) => key(e["employee_id"]) === key(ivy.id));
        expect([day(employment?.["start_date"]), employment?.["status"]]).toEqual(["2026-12-21", "joining"]);
        const [list, ...more] = await listMade(ivy.id, "Ivy's joining list");
        expect(more).toEqual([]);
        await expectFromTemplate(list!, ivy.id, "2026-12-21", template);
      }, 300_000);
    });
  });
});

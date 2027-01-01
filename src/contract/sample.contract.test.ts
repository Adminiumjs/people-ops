/**
 * FOUNDRY GOES IN, ADDS UP, AND COMES OUT AGAIN (AP-2, AP-22).
 *
 * On each engine: the sample added at the moment it is written for, every
 * table's rows counted, the figures Adminium works out itself compared with the
 * generator's, then removed, leaving only the seeded settings row. Add and
 * remove are timed. The leave verbs' refusal of a sample person needs lane A's
 * verbs, so it is not here yet.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables/index.ts";
import { sampleBundle, WORLD } from "../sample/foundry.ts";
import { addSample, ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { CLOCK, num, PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

/** What an install starts with: one settings row, and the types of leave. The sample leaves both alone. */
const SEEDED: Readonly<Record<string, number>> = { settings: 1, leave_types: 5 };

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the sample contract must run here, and cannot: ${why}`);

const bundle = sampleBundle();
const expected = new Map(bundle.tables.map((t) => [t.ref, t.rows.length]));
const key = (value: unknown) => String(value);

describe.skipIf(why !== null)(`Foundry's sample on a built Adminium${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let people: Row[];
      let addMs = 0;
      let accountsBefore = 0;
      const accounts = async () => ok(await stand.staff.get<{ counts: Record<string, number> }>("/api/v1/users?limit=1")).counts;
      const total = (counts: Record<string, number>) => counts["total"] ?? Object.values(counts).reduce((a, b) => a + b, 0);

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 40 + index * PORTS_PER_ENGINE, "sample", { sample: false });
        accountsBefore = total(await accounts());
        await stand.server.setClock(CLOCK, true);
        const started = performance.now();
        await addSample(stand.staff);
        addMs = performance.now() - started;
        await stand.server.setClock(CLOCK);
        people = await stand.rows("employees");
      }, 1_200_000);

      afterAll(async () => {
        await stand?.server.stop();
      });

      it("holds every row of the bundle, in every table", async () => {
        console.info(`[timing] ${engine} sample add: ${(addMs / 1000).toFixed(1)} s, ${String([...expected.values()].reduce((a, b) => a + b, 0))} rows`);
        for (const table of TABLES) expect((await stand.rows(table.ref)).length, table.ref).toBe((SEEDED[table.ref] ?? 0) + (expected.get(table.ref) ?? 0));
      }, 300_000);

      it("makes each sample person an account, and follows it onto their rows", async () => {
        const linked = new Set(people.map((p) => key(p["user_id"])));
        expect(people.every((p) => p["user_id"] !== null)).toBe(true);
        expect(linked.size).toBe(48);
        expect(total(await accounts())).toBe(accountsBefore + 48);
        const accountOf = new Map(people.map((p) => [key(p["id"]), key(p["user_id"])]));
        for (const ref of ["employment", "employee_private", "employment_terms", "leave_requests", "leave_days", "leave_lots", "leave_entries", "leave_balances", "expiry_notices", "documents", "read_receipts"]) {
          for (const row of await stand.rows(ref)) expect(key(row["person_user_id"]), ref).toBe(accountOf.get(key(row["employee_id"])));
        }
        const managers = new Map(people.map((p) => [key(p["id"]), p]));
        for (const p of people) {
          if (p["manager_id"] === null) expect(p["manager_user_id"]).toBeNull();
          else expect(key(p["manager_user_id"])).toBe(key(managers.get(key(p["manager_id"]))?.["user_id"]));
        }
      }, 300_000);

      it("copies the account onto the rows that have only a parent", async () => {
        const days = new Map((await stand.rows("leave_days")).map((d) => [key(d["id"]), d]));
        for (const charge of await stand.rows("leave_day_lots")) expect(key(charge["person_user_id"])).toBe(key(days.get(key(charge["day_id"]))?.["person_user_id"]));
        const requests = new Map((await stand.rows("leave_requests")).map((r) => [key(r["id"]), r]));
        for (const event of await stand.rows("request_events")) expect(key(event["person_user_id"])).toBe(key(requests.get(key(event["request_id"]))?.["person_user_id"]));
      }, 300_000);

      it("works every lot's used, moved and left out to the generator's figures", async () => {
        const lots = new Map((await stand.rows("leave_lots")).map((l) => [key(l["post_key"]), l]));
        expect(lots.size).toBe(WORLD.lots.length);
        for (const lot of WORLD.lots) {
          const row = lots.get(key(lot["postKey"]))!;
          expect([num(row["used"]), num(row["moved"]), num(row["left"])], key(lot["id"])).toEqual([lot["used"], lot["lapsed"], lot["left"]]);
        }
      }, 120_000);

      it("reads Gethin's notice as not delivered through its own e-mail row, and every other sent one as taken by the relay (S29)", async () => {
        const mail = new Map((await stand.rows("outbox")).map((m) => [key(m["id"]), m]));
        const gethin = people.find((p) => p["name"] === "Gethin Bevan")!;
        const undelivered: string[] = [];
        for (const n of (await stand.rows("expiry_notices")).filter((x) => x["sent_at"] !== null)) {
          const m = mail.get(key(n["outbox_id"]));
          expect(m, `the e-mail of notice ${key(n["id"])}`).toBeDefined();
          expect([key(m!["employee_id"]), m!["kind"]]).toEqual([key(n["employee_id"]), "leave-expiry"]);
          if (m!["relay_accepted_at"] === null) undelivered.push(key(n["employee_id"]));
          else expect(m!["status"]).toBe("sent");
        }
        expect(undelivered).toEqual([key(gethin["id"])]);
        const bounced = [...mail.values()].find((m) => key(m["employee_id"]) === key(gethin["id"]))!;
        expect([bounced["status"], bounced["to_address"], bounced["relay_accepted_at"]]).toEqual(["failed", gethin["work_email"], null]);
        expect(String(bounced["error"])).toMatch(/mailbox/i);
        // Maya's is still due: no e-mail yet.
        expect((await stand.rows("expiry_notices")).filter((x) => x["sent_at"] === null).map((x) => x["outbox_id"])).toEqual([null]);
      }, 120_000);

      it("names one of Holiday Calendars' day sets at every place, Hamburg Germany's national one (Found 34)", async () => {
        const places = (await stand.rows("locations")).map((l) => [l["name"], l["country"], l["region"] ?? null]);
        expect(places.sort()).toEqual([["Hamburg", "DE", null], ["Remote (England)", "GB", "england-and-wales"], ["Sheffield", "GB", "england-and-wales"]]);
        const holidays = ok(await stand.staff.get<{ data: { country: string; region: string | null; day: string }[] }>(`/api/v1/data/${stand.connectionId}/holiday_calendars_holidays?limit=200`)).data;
        for (const [name, country, region] of places) expect(holidays.some((h) => h.country === country && (h.region ?? null) === region), String(name)).toBe(true);
      }, 60_000);

      it("reads Callum as leaving on his last day, and holds him out of the year close, which the engine counts as figures.md does (S41, S42)", async () => {
        const callum = people.find((p) => p["name"] === "Callum Priestley")!;
        expect(String(callum["left_on"]).slice(0, 10)).toBe("2026-11-27");
        expect(people.filter((p) => p["left_on"] !== null && p["left_on"] !== undefined)).toHaveLength(1);
        const figure = async (leave: Record<string, unknown>, shape: string) =>
          ok(await stand.staff.post<{ result: Record<string, unknown> }>("/api/v1/widget-data/query", { descriptor: { kind: "leave-figures", connectionId: stand.connectionId, source: { name: "hr_leave_requests", type: "table" }, shape, leave } })).result;
        const tiles = (await figure({ figure: "tiles" }, "record"))["row"] as Record<string, number>;
        expect([tiles["leaving"], tiles["active"]]).toEqual([1, 46]);
        const closing = await figure({ figure: "closing" }, "categorical");
        const groups = Object.fromEntries((closing["items"] as { key: string; value: number }[]).map((i) => [i.key, i.value]));
        // figures.md's year close (S42): Lotte and Sibel lapse until HR records their reasons in the close run.
        expect([closing["total"], groups["carries"], groups["wouldLapse"], groups["noNotice"], groups["away"]]).toEqual([45, 30, 10, 2, 3]);
        const needs = (await figure({ figure: "needs-you" }, "record-list"))["rows"] as Record<string, unknown>[];
        expect(needs.find((r) => r["kind"] === "last-day")).toMatchObject({ name: "Callum", day: "2026-11-27" });
        // Maya's, due by 31 Dec less 90 days. Gethin's bounce reads as one from lane A's C46 (not on this stand).
        expect(needs.find((r) => r["kind"] === "notices")).toMatchObject({ due: 1, due_by: "2026-10-02" });
      }, 120_000);

      it("shows a task only once its day has come and, on a leaving list, once it is announced", async () => {
        const tasks = await stand.rows("checklist_tasks");
        expect(tasks.length).toBe(expected.get("checklist_tasks"));
        for (const task of tasks) {
          const open = task["visibility"] === "visible" && (task["list_kind"] === "joining" || task["announced"] === "yes");
          expect(num(task["shown"]), key(task["title"])).toBe(open ? 1 : 0);
        }
        expect(tasks.filter((t) => t["list_kind"] === "leaving").every((t) => t["announced"] === "yes")).toBe(true);
      }, 120_000);

      it("gives every template task its role, and a list copied from a template the person each role names", async () => {
        const templates = new Map((await stand.rows("checklist_templates")).map((t) => [key(t["id"]), t]));
        const taught = await stand.rows("template_tasks");
        expect(taught.length).toBe(14);
        const roles = (kind: string) => taught.filter((t) => templates.get(key(t["template_id"]))?.["kind"] === kind).sort((a, b) => num(a["position"]) - num(b["position"])).map((t) => t["assignee_role"]);
        expect(roles("joining")).toEqual(["self", "hr", "hr", "manager", "buddy", "self", "self", "manager"]);
        expect(roles("leaving")).toEqual(["hr", "self", "hr", "self", "hr", "hr"]);
        // Each copied task: who its template's role names on this list. Only HR's two hand-picked colleagues differ.
        const byId = new Map(people.map((p) => [key(p["id"]), p]));
        const hr = new Set(WORLD.people.filter((p) => (p["roles"] as string[]).includes("hr")).map((p) => p["name"] as string));
        const lists = (await stand.rows("checklists")).filter((c) => c["template_id"] !== null);
        expect(lists.length).toBe(2);
        const tasks = await stand.rows("checklist_tasks");
        const differ: string[] = [];
        for (const list of lists) {
          const own = byId.get(key(list["employee_id"]))!;
          const template = taught.filter((t) => key(t["template_id"]) === key(list["template_id"]));
          const copied = tasks.filter((t) => key(t["checklist_id"]) === key(list["id"]));
          expect(copied.map((t) => t["title"]).sort()).toEqual(template.map((t) => t["title"]).sort());
          for (const task of copied) {
            const role = template.find((t) => t["title"] === task["title"])!["assignee_role"];
            const assignee = key(task["assignee_id"]);
            const named = role === "self" ? assignee === key(own["id"]) : role === "manager" ? assignee === key(own["manager_id"]) : role === "buddy" ? assignee === key(list["buddy_id"]) : hr.has(String(byId.get(assignee)?.["name"]));
            if (!named) differ.push(`${String(task["title"])}: ${String(byId.get(assignee)?.["name"])}`);
          }
        }
        expect(differ.sort()).toEqual(["Order PPE set and workshop badge: Sam Whitfield", "Workshop safety induction with Henrik: Henrik Voss"]);
      }, 120_000);

      it("removes the sample and leaves only the starting rows", async () => {
        const plan = ok(await stand.staff.post<{ kept: unknown[]; changed: unknown[]; total: number }>("/api/v1/apps/hr/sample-data/remove-plan"));
        expect([plan.kept.length, plan.changed.length]).toEqual([0, 0]);
        const started = performance.now();
        const removed = ok(await stand.staff.post<{ removed: number; kept: number }>("/api/v1/apps/hr/sample-data/remove", { keepChanged: false }));
        console.info(`[timing] ${engine} sample remove: ${((performance.now() - started) / 1000).toFixed(1)} s, ${String(removed.removed)} rows`);
        expect(removed.kept).toBe(0);
        expect(total(await accounts()), "the sample people's accounts go with their rows").toBe(accountsBefore);
        for (const table of TABLES) expect((await stand.rows(table.ref)).length, table.ref).toBe(SEEDED[table.ref] ?? 0);
      }, 900_000);

      it("can be added again after it is removed", async () => {
        await stand.server.setClock(CLOCK, true);
        await addSample(stand.staff);
        await stand.server.setClock(CLOCK);
        expect((await stand.rows("employees")).length).toBe(48);
      }, 900_000);
    });
  });
});

/**
 * THE OVERVIEW (T08), READ THE WAY ITS PAGE READS IT.
 *
 * On each engine the shipped app is installed with Foundry's sample at its
 * clock, Tuesday 17 November 2026, 09:40. Every card is asked for its figure
 * with the binding the install STORED for the page (bound to the install's
 * connection and tables), through the widget route, and answers what the
 * comp (P5) and `figures.md` say.
 *
 * Then who may read it (row 30): the owner and HR who is also a Record keeper
 * open the console, so the page and its figures reach them; plain HR is
 * screens-only and is sent to the desk, and the figures are refused to them
 * and to a manager. No team under 5 gets a figure (D18), and the confidential
 * line reaches only a holder of that table's read (P5-F8).
 *
 * These are SOURCE engines: the app's tables on SQLite, Postgres or MySQL, the
 * meta store the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CONFIDENTIAL } from "../manifest/overview.ts";
import { makeCompany, type Company } from "./company.ts";
import { Caller, ENGINES, missing, ok, PORTS_PER_ENGINE, type Engine } from "./harness.ts";
import { num, PORT_BASE, PREFIX, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the Overview contract must run here, and cannot: ${why}`);

type Binding = Record<string, unknown> & { kind?: string; leave?: Record<string, unknown> & { confidential?: { table: string } } };
type Card = { i: string; widget: string; config: { binding: Binding } };
interface Item {
  key: string;
  label?: string;
  value: number;
  values?: { people?: number };
}
interface Result {
  value?: number | null;
  items?: Item[];
  withheld?: { key: string; label: string; people: number }[];
  series?: { key: string; points: { t: string; v: number }[] }[];
  points?: { t: string; v: number }[];
  total?: number;
  current?: string | null;
  rows?: Row[];
  badge?: number;
  asOf?: string;
}

describe.skipIf(why !== null)(`the Overview${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let pageId: string;
      let cards: Card[];
      let confidentialBinding: Binding;
      const tableId = async (name: string) => {
        const schema = ok(await stand.staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${stand.connectionId}/schema`));
        const found = schema.model.tables.find((t) => t.name === name);
        if (found === undefined) throw new Error(`no table ${name}`);
        return found.id;
      };

      const card = (id: string) => {
        const found = cards.find((c) => c.i === id);
        if (found === undefined) throw new Error(`no card "${id}" on the stored page`);
        return found;
      };
      const asked = (who: Caller, id: string, binding: Binding = card(id).config.binding) => who.post<{ result: Result; error?: { code?: string } }>("/api/v1/widget-data/query", { descriptor: binding });
      const answer = async (id: string, who: Caller = stand.staff): Promise<Result> => {
        const reply = await asked(who, id);
        expect(reply.status, `${id}: ${JSON.stringify(reply.body).slice(0, 600)}`).toBe(200);
        return reply.body.result;
      };
      const value = async (id: string, who?: Caller) => num((await answer(id, who)).value ?? Number.NaN);
      const byLabel = (items: Item[]) => Object.fromEntries(items.map((i) => [i.label ?? i.key, num(i.value)]));

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 170 + index * PORTS_PER_ENGINE, "lane_e_overview");
        const pages = ok(await stand.staff.get<{ pages?: { id: string; ref?: string; slug?: string; title?: string }[]; data?: { id: string; ref?: string; slug?: string }[] }>("/api/v1/pages"));
        const list = pages.pages ?? pages.data ?? [];
        const page = list.find((p) => JSON.stringify(p).includes("hr-overview"));
        if (page === undefined) throw new Error(`no Overview page in ${JSON.stringify(list).slice(0, 1500)}`);
        pageId = page.id;
        const stored = ok(await stand.staff.get<{ data: { config: { config?: { layout?: { items: Card[] } }; layout?: { items: Card[] } } } }>(`/api/v1/pages/${encodeURIComponent(pageId)}`)).data;
        const layout = stored.config.config?.layout ?? stored.config.layout;
        if (layout === undefined) throw new Error(`no layout in ${JSON.stringify(stored).slice(0, 1500)}`);
        cards = layout.items;
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("stores every card bound to the install's own connection and tables", () => {
        for (const c of cards) {
          const binding = c.config.binding as Binding & { connectionId?: string; source?: { name?: string } };
          expect(binding.connectionId, c.i).toBe(stand.connectionId);
          expect(binding.source?.name, c.i).toMatch(new RegExp(`^${PREFIX}`));
        }
        expect(cards.filter((c) => c.config.binding.kind === "leave-figures").map((c) => c.config.binding.leave?.["figure"]).sort()).toEqual(
          ["by-team", "closing", "months", "needs-you", ...Array<string>(12).fill("tiles"), "weeks"],
        );
      });

      it("shows the four tiles and their second lines, as the sample has them (P5 row 1)", async () => {
        const tiles: Record<string, number> = {};
        for (const id of ["people", "active", "joining", "leaving", "away-today", "waiting", "at-a-manager", "at-hr", "changes", "taken", "booked", "pending"]) tiles[id] = await value(id);
        expect(tiles).toEqual({
          people: 48,
          "away-today": 3,
          joining: 1,
          waiting: 19,
          changes: 1,
          pending: 66.5,
          // PINNED (Found 43): the sample keeps Callum's last day on his leaving case, not on `employees.left_on`, the one
          // column the figures read. The comp: 46 active, 1 leaving.
          active: 47,
          leaving: 0,
          // PINNED (Found 44): no sample person holds an account, so none is HR, and Tom's second step (LR-1443) falls to
          // the ladder. The comp: 17 at a manager, 1 at HR. On a company with HR people the line is right (`at HR` below).
          "at-a-manager": 18,
          "at-hr": 0,
          // PINNED (Found 45): the figures count today's afternoon (Elif's) as taken; the leave core says the morning of
          // today is taken and its afternoon still ahead (`dayStanding`). The comp: 887 taken, 51.5 booked.
          taken: 887.5,
          booked: 51,
        });
      });

      it("shows the six weeks from next Monday, a person once a week (P5 row 2, F4, F6)", async () => {
        const weeks = await answer("coming-up");
        const series = Object.fromEntries((weeks.series ?? []).map((s) => [s.key, s.points.map((p) => [p.t.slice(0, 10), num(p.v)])]));
        const mondays = ["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"];
        expect(series["approved"]).toEqual(mondays.map((d, i) => [d, [3, 3, 1, 3, 6, 4][i]]));
        expect(series["waiting"]).toEqual(mondays.map((d, i) => [d, [1, 1, 3, 2, 8, 7][i]]));
      });

      it("shows annual leave taken by month, November so far (P5 row 3)", async () => {
        const months = await answer("months");
        // PINNED (Found 45): November is 14.5 in the comp; the figures count today's afternoon too.
        expect((months.points ?? []).map((p) => num(p.v))).toEqual([81.5, 92, 92, 83, 81, 99.5, 91.5, 77.5, 96, 78.5, 15]);
        expect(num(months.total)).toBe(887.5);
        expect(String(months.current).slice(0, 7)).toBe("2026-11");
      });

      it("gives each team of 5 or more its figure, in a fixed order, and none to a smaller one (D18, P5-F9)", async () => {
        const reply = await asked(stand.staff, "by-team");
        expect(reply.status).toBe(200);
        const teams = reply.body.result;
        // PINNED (Found 45): Workshop is 307.5 in the comp (Elif's afternoon today counted as taken).
        expect((teams.items ?? []).map((t) => [t.label, num(t.value), t.values?.people]).sort()).toEqual([["Design", 253.5, 13], ["Operations", 223, 12], ["Workshop", 308, 17]]);
        // The order is the teams' own (their keys), never their figures.
        const keys = (teams.items ?? []).map((t) => t.key);
        const byKey = (a: string, b: string) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? Number(a) - Number(b) : a < b ? -1 : a > b ? 1 : 0);
        expect(keys).toEqual([...keys].sort(byKey));
        expect((teams.withheld ?? []).map((t) => [t.label, t.people]).sort()).toEqual([["Finance", 3], ["People", 3]]);
        // No figure of a withheld team leaves the server: not in an item, not as a total that gives it away.
        const body = JSON.stringify(reply.body);
        expect(body).not.toMatch(/"Finance"[^}]*"value"/);
        expect(body).not.toMatch(/"People"[^}]*"value"/);
        expect(num(teams.total)).toBe(784.5);
      });

      it("shows the year's close as things stand, writing no run (P5 row 4)", async () => {
        const runs = (await stand.rows("period_runs")).length;
        const closing = byLabel((await answer("closing")).items ?? []);
        // PINNED (Found 43, 46): the comp's close is 32 · 8 · 2 · 3 over 45 people. The figures hold Callum (no `left_on`), so
        // 46, and 6 without a notice the gate accepts where the sample proves all but Maya's and Gethin's.
        expect(closing).toEqual({ carries: 31, wouldLapse: 6, noNotice: 6, away: 3 });
        expect((await stand.rows("period_runs")).length).toBe(runs);
      });

      it("lists what needs HR, with no type, no sickness and no confidential line the stored page could bind (P5 row 2)", async () => {
        const needs = await answer("needs-you");
        const rows = needs.rows ?? [];
        // PINNED (Found 43, 44): the comp also has LR-1443 at HR and Callum's last day.
        expect(rows.map((r) => r["kind"])).toEqual(["contested", "notices", "starts"]);
        const contested = rows.find((r) => r["kind"] === "contested")!;
        expect([contested["asking"], contested["places"], contested["closes_on"], (contested["department"] as { label?: string } | null)?.label]).toEqual([10, 2, "2026-11-20", "Workshop"]);
        const notices = rows.find((r) => r["kind"] === "notices")!;
        // PINNED (Found 46): the comp says due by Thu 31 Dec and 1 bounced (Gethin's mail, `failed` in the sample's outbox);
        // the figures give the notice's own send-by day and see no bounce.
        expect([notices["due"], notices["due_by"], notices["bounced"]]).toEqual([1, "2026-10-02", 0]);
        const starts = rows.find((r) => r["kind"] === "starts")!;
        expect([starts["name"], starts["day"]]).toEqual(["Noa", "2026-11-23"]);
        expect(JSON.stringify(rows)).not.toMatch(/sick|annual|parental|medical|right-to-work/i);
        // A sample person's line is never one to act on: the badge counts the contested days and the notices.
        expect(needs.badge).toBe(2);
        // PINNED (Found 47): the install binds a card's `source`, not `leave.confidential.table`, so the stored page names
        // the table by its short name and the owner's count never comes.
        expect(card("needs-you").config.binding.leave?.confidential?.table).toBe(CONFIDENTIAL.table);
        expect(rows.map((r) => r["kind"])).not.toContain("confidential");
      });

      it("counts the confidential documents falling due for their holder alone, once the table is bound (P5-F8, S39)", async () => {
        const binding = card("needs-you").config.binding;
        const bound = { ...binding, leave: { ...binding.leave, confidential: { ...CONFIDENTIAL, table: await tableId(`${PREFIX}${CONFIDENTIAL.table}`) } } };
        const reply = await asked(stand.staff, "needs-you", bound);
        expect(reply.status, JSON.stringify(reply.body).slice(0, 400)).toBe(200);
        // DOC-059 expires Fri 22 Jan 2027: within 90 days of Tue 17 Nov, as a bare count with no name or kind.
        expect((reply.body.result.rows ?? []).find((r) => r["kind"] === "confidential")).toEqual({ kind: "confidential", count: 1, within: CONFIDENTIAL.days });
        expect(reply.body.result.badge).toBe(3);
        confidentialBinding = bound;
      });

      it("counts where people are, the policies read and the checklists open from the app's own tables", async () => {
        expect(byLabel((await answer("where")).items ?? [])).toEqual({ Sheffield: 34, Hamburg: 10, "Remote (England)": 4 });
        expect(await value("policy-unread")).toBe(9);
        expect(await value("notices-unseen")).toBe(14);
        const lists = (await answer("checklists")).rows ?? [];
        expect(lists.length).toBeGreaterThan(0);
        expect(lists.every((r) => num(r["open"]) > 0 && typeof r["person"] === "string")).toBe(true);
      });

      it("opens the page and its figures to the owner and to HR who is a Record keeper; plain HR and a manager are refused", async () => {
        co = await makeCompany(stand, engine);
        const nav = async (who: Caller) => who.get("/api/v1/bootstrap");
        const owner = await nav(stand.staff);
        expect(owner.status).toBe(200);
        expect(JSON.stringify(owner.body)).toContain(pageId);
        const rex = await nav(co.rex.caller);
        expect(rex.status, JSON.stringify(rex.body).slice(0, 300)).toBe(200);
        expect(JSON.stringify(rex.body)).toContain(pageId);
        expect((await co.rex.caller.get(`/api/v1/pages/${encodeURIComponent(pageId)}`)).status).toBe(200);
        // Every leave figure reaches Rex whole, as it reaches the owner.
        for (const c of cards.filter((one) => one.config.binding.kind === "leave-figures")) {
          const reply = await asked(co.rex.caller, c.i);
          expect(reply.status, `${c.i}: ${JSON.stringify(reply.body).slice(0, 300)}`).toBe(200);
        }
        expect(await value("people", co.rex.caller)).toBe(await value("people"));
        // Rex holds no confidential read: his "Needs you" has no such line, and says nothing of it.
        const his = await asked(co.rex.caller, "needs-you", confidentialBinding);
        expect(his.status).toBe(200);
        expect((his.body.result.rows ?? []).map((r) => r["kind"])).not.toContain("confidential");
        // PINNED (Found 44): with HR people on the books every waiting sample request is counted at HR, since a sample
        // manager holds no account and so is never "here" to decide. Tom's second step is among them.
        expect([await value("at-a-manager", co.rex.caller), await value("at-hr", co.rex.caller)]).toEqual([0, 18]);
        expect((his.body.result.rows ?? []).find((r) => r["kind"] === "at-hr" && r["name"] === "Tom")).toMatchObject({ days: 10, step: 2 });

        // Plain HR is screens-only: the console sends her to the desk, and the figures are not hers to read here.
        const hana = await nav(co.hana.caller);
        expect(hana.status).not.toBe(200);
        expect(JSON.stringify(hana.body)).not.toContain(pageId);
        for (const who of [co.hana, co.mia, co.alice, co.hazel]) {
          for (const id of ["people", "by-team", "needs-you"]) {
            const reply = await asked(who.caller, id);
            expect([reply.status, reply.body.error?.code], id).toEqual([403, "APP_SCREENS_ONLY"]);
          }
        }
        // A console account without HR's reads gets no figure, and no part of one.
        for (const who of [co.viewer, co.editor]) {
          const reply = await asked(who, "people");
          expect(reply.status, JSON.stringify(reply.body).slice(0, 300)).toBe(403);
        }
      }, 600_000);
    });
  });
});

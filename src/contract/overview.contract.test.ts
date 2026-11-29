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
          // Callum's last day is on his row (`left_on`, Fri 27 Nov), so he is counted leaving, not active (Found 43).
          active: 46,
          leaving: 1,
          // Who decides is read from the people rows, not accounts: Tom's second step (LR-1443) waits at HR (Found 44).
          "at-a-manager": 17,
          "at-hr": 1,
          // Today's morning is taken and its afternoon booked, the leave core's one rule: Elif's afternoon (Found 45).
          taken: 887,
          booked: 51.5,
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
        // November so far is 14.5: today's afternoon is booked, not taken (Found 45).
        expect((months.points ?? []).map((p) => num(p.v))).toEqual([81.5, 92, 92, 83, 81, 99.5, 91.5, 77.5, 96, 78.5, 14.5]);
        expect(num(months.total)).toBe(887);
        expect(String(months.current).slice(0, 7)).toBe("2026-11");
      });

      it("gives each team of 5 or more its figure, in a fixed order, and none to a smaller one (D18, P5-F9)", async () => {
        // S53 (3): while Settings' one Absence switch is off (the install's default), the card is switched off.
        const off = await asked(stand.staff, "by-team");
        expect([off.status, off.body.error?.code]).toEqual([403, "LEAVE_TEAM_REPORT_OFF"]);
        const settings = (await stand.rows("settings"))[0]!;
        await stand.patch("settings", settings.id, { absence_by_team_on: true });
        const reply = await asked(stand.staff, "by-team");
        expect(reply.status).toBe(200);
        const teams = reply.body.result;
        // Workshop is 307.5: Elif's afternoon today is booked (Found 45).
        expect((teams.items ?? []).map((t) => [t.label, num(t.value), t.values?.people]).sort()).toEqual([["Design", 253.5, 13], ["Operations", 223, 12], ["Workshop", 307.5, 17]]);
        // The order is the teams' own (their keys), never their figures.
        const keys = (teams.items ?? []).map((t) => t.key);
        const byKey = (a: string, b: string) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? Number(a) - Number(b) : a < b ? -1 : a > b ? 1 : 0);
        expect(keys).toEqual([...keys].sort(byKey));
        expect((teams.withheld ?? []).map((t) => [t.label, t.people]).sort()).toEqual([["Finance", 3], ["People", 3]]);
        // No figure of a withheld team leaves the server: not in an item, not as a total that gives it away.
        const body = JSON.stringify(reply.body);
        expect(body).not.toMatch(/"Finance"[^}]*"value"/);
        expect(body).not.toMatch(/"People"[^}]*"value"/);
        expect(num(teams.total)).toBe(784);
        // Off again: the kept answer goes with it (the switch's table is among the figure's tables).
        await stand.patch("settings", settings.id, { absence_by_team_on: false });
        expect((await asked(stand.staff, "by-team")).status).toBe(403);
      });

      it("shows the year's close as things stand, writing no run (P5 row 4)", async () => {
        const runs = (await stand.rows("period_runs")).length;
        // By key: the engine words each line's label in the reader's language now (p81-core's leave figure labels).
        const items = (await answer("closing")).items ?? [];
        const closing = Object.fromEntries(items.map((i) => [i.key, num(i.value)]));
        // 45 people, Callum left to his leaving run (Found 43); Maya and Gethin have no notice that counts (Found 46).
        // DEPARTURE E-D92 (S42): the comp's close is 32 · 8 · 2 · 3. Lotte's and Sibel's days carry only once HR records
        // their reasons in the close run; this projection runs with none, so they would lapse, and the card says a
        // reason HR records can carry them.
        expect(closing).toEqual({ carries: 30, wouldLapse: 10, noNotice: 2, away: 3 });
        // Since 0.3.80 each group's label is a word in the reader's language, the key beside it (d5bc2228b).
        expect(items.map((i) => i.label)).toEqual(["Carry over", "Would lapse", "Can’t lapse (no notice)", "Can’t lapse (away)"]);
        expect((await stand.rows("period_runs")).length).toBe(runs);
      });

      it("lists what needs HR, with no type and no sickness, the confidential count to its holder (P5 row 2, P5-F8)", async () => {
        const needs = await answer("needs-you");
        const rows = needs.rows ?? [];
        expect(rows.map((r) => r["kind"])).toEqual(["at-hr", "contested", "notices", "starts", "last-day", "confidential"]);
        expect(rows.find((r) => r["kind"] === "at-hr")).toMatchObject({ name: "Tom", days: 10, step: 2 });
        const contested = rows.find((r) => r["kind"] === "contested")!;
        expect([contested["asking"], contested["places"], contested["closes_on"], (contested["department"] as { label?: string } | null)?.label]).toEqual([10, 2, "2026-11-20", "Workshop"]);
        const notices = rows.find((r) => r["kind"] === "notices")!;
        // Gethin's mail failed, so his notice counts as bounced (Found 46).
        // DEPARTURE E-D93 (S42): the comp says Maya's notice is due by Thu 31 Dec; the engine gives 2 Oct 2026, 31 Dec
        // less 90 days, the last day it could go in good time under the Germany preset.
        expect([notices["due"], notices["due_by"], notices["bounced"]]).toEqual([1, "2026-10-02", 1]);
        const starts = rows.find((r) => r["kind"] === "starts")!;
        expect([starts["name"], starts["day"]]).toEqual(["Noa", "2026-11-23"]);
        // Callum's last day, now on his row (Found 43).
        expect(rows.find((r) => r["kind"] === "last-day")).toMatchObject({ name: "Callum", day: "2026-11-27" });
        expect(JSON.stringify(rows)).not.toMatch(/sick|annual|parental|medical|right-to-work/i);
        // The install binds the confidential table to the install's own table (Found 47), so the owner, who holds its
        // read, gets the count: DOC-059 expires Fri 22 Jan 2027, within 90 days of Tue 17 Nov, a bare count, no name or kind.
        const binding = card("needs-you").config.binding;
        expect(binding.leave?.confidential?.table).toMatch(new RegExp(`^(\\w+\\.)?${PREFIX}${CONFIDENTIAL.table}$`));
        expect(rows.find((r) => r["kind"] === "confidential")).toEqual({ kind: "confidential", count: 1, within: CONFIDENTIAL.days });
        expect(needs.badge).toBe(3);
      });

      it("counts where people are, the policies read and the checklists open from the app's own tables", async () => {
        // Ranking bars, which keep their labels and figures right to left since the engine's fix (Found 49).
        expect(card("where").widget).toBe("chart-ranking-bars");
        expect(byLabel((await answer("where")).items ?? [])).toEqual({ Sheffield: 34, Hamburg: 10, "Remote (England)": 4 });
        expect(await value("policy-unread")).toBe(9);
        // 9 sent and never seen, and Gethin's, which failed.
        expect(await value("notices-unseen")).toBe(10);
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
          // The figure by team waits for Settings' Absence switch (S53), off by default, for Rex as for the owner.
          if (c.config.binding.leave?.["figure"] === "by-team") expect([reply.status, reply.body.error?.code], c.i).toEqual([403, "LEAVE_TEAM_REPORT_OFF"]);
          else expect(reply.status, `${c.i}: ${JSON.stringify(reply.body).slice(0, 300)}`).toBe(200);
        }
        expect(await value("people", co.rex.caller)).toBe(await value("people"));
        // Rex holds no confidential read: his "Needs you" has no such line, and says nothing of it.
        const his = await asked(co.rex.caller, "needs-you");
        expect(his.status).toBe(200);
        expect((his.body.result.rows ?? []).map((r) => r["kind"])).not.toContain("confidential");
        // With HR accounts on the books the split is still the people rows' (Found 44): Tom's second step alone is at HR.
        expect([await value("at-a-manager", co.rex.caller), await value("at-hr", co.rex.caller)]).toEqual([17, 1]);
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

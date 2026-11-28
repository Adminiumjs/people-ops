/**
 * Calendar, People and a person, E34-E36: a colleague is a name, "Away" and
 * the days the `away` door sent; the person's own days are their own rows. The
 * reads run on the typed fake over Foundry (the same `awayFor` the server runs).
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import type { Me } from "../door.ts";
import { DeskProvider } from "../env.tsx";
import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import type { Row } from "../wire.ts";
import { CalendarView } from "./Calendar.tsx";
import { PeopleView, PersonBody } from "./People.tsx";
import { awayByDay, chainOf, colleagueWindow, filterPeople, monthRange, orgRows, ownDays, type Directory } from "./people/model.ts";
import { readMonth, readPeople } from "./people/reads.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const TODAY = "2026-11-17";
const door = (viewer: string) => new FakeDoor({ world, viewer });
const meOf = async (viewer: string): Promise<Me> => {
  const s = await door(viewer).standing();
  if (s.state !== "linked") throw new Error("unlinked");
  return s.me;
};
const html = (node: ReactNode, viewer = "maya") =>
  renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: door(viewer) }}>{node}</DeskProvider>
    </I18nProvider>,
  ).replace(/<!-- -->/g, "");
const words = (node: ReactNode, viewer = "maya") =>
  html(node, viewer)
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

describe("the calendar's window (D2, P1b-D2, P1b-F23)", () => {
  it("asks for colleagues from a week back to 60 days ahead, a month at a time", () => {
    expect(colleagueWindow("2026-11", TODAY)).toEqual({ from: "2026-11-10", to: "2026-11-30" });
    expect(colleagueWindow("2026-12", TODAY)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(colleagueWindow("2027-01", TODAY)).toEqual({ from: "2027-01-01", to: "2027-01-16" });
    expect(colleagueWindow("2027-02", TODAY)).toBeNull();
  });

  it("lets the person reach their own days beyond it", () => {
    expect(monthRange(TODAY)).toEqual({ first: "2026-11", last: "2027-11" });
  });
});

describe("E34 on the sample", () => {
  it("Maya's December: colleagues by name and Away, her own waiting and booked days", async () => {
    const me = await meOf("maya");
    const facts = await readMonth(door("maya"), me, "2026-12", TODAY);
    expect(facts.away?.refused).toBeUndefined();
    for (const line of facts.away?.refused === true ? [] : (facts.away?.rows ?? [])) {
      expect(Object.keys(line).sort()).toEqual(["days", "label", "name", "person"]);
      expect(line.label).toBe("Away");
    }
    const shown = words(<CalendarView employee={me.employee} month="2026-12" today={TODAY} facts={facts} failed={false} onRetry={() => {}} onMonth={() => {}} day="2026-12-22" />);
    expect(shown).toContain("Colleagues show as Away. Only their manager and HR see why.");
    expect(shown).not.toContain("Nobody sees why");
    expect(shown).toContain("Tue 22 Dec 2026");
  });

  it("own days take their real type and state (P1b-F22)", () => {
    const types: Row[] = [
      { id: "a", code: "annual" },
      { id: "s", code: "sick" },
    ];
    const requests: Row[] = [
      { id: 1, status: "approved", leave_type_id: "a" },
      { id: 2, status: "pending", leave_type_id: "a" },
      { id: 3, status: "reported", leave_type_id: "s" },
    ];
    const days: Row[] = [
      { id: 1, request_id: 1, leave_type_id: "a", day: "2026-12-01", live: 1, state: "booked" },
      { id: 2, request_id: 2, leave_type_id: "a", day: "2026-12-02", live: 0, state: "pending" },
      { id: 3, request_id: 3, leave_type_id: "s", day: "2026-12-03", live: 1, state: "reported" },
      { id: 4, request_id: 1, leave_type_id: "a", day: "2026-12-04", live: 0, state: "cancelled" },
    ];
    expect([...ownDays(days, requests, types).entries()]).toEqual([
      ["2026-12-01", "booked"],
      ["2026-12-02", "waiting"],
      ["2026-12-03", "sick"],
    ]);
  });

  it("a refused window shows nobody, and never fails", () => {
    expect(awayByDay({ refused: true, rows: [] }).size).toBe(0);
    expect(awayByDay(null).size).toBe(0);
  });
});

describe("E35 and E36", () => {
  const dir = async (): Promise<Directory> => (await readPeople(door("maya"), TODAY)).dir;

  it("searches by name and job, and filters by team", async () => {
    const d = await dir();
    expect(filterPeople(d, "felix", "all").map((p) => p["name"])).toEqual(["Felix Braun"]);
    const design = filterPeople(d, "", "design");
    expect(design.length).toBeGreaterThan(1);
    expect(filterPeople(d, "nobody-like-this", "all")).toEqual([]);
  });

  it("the org tree leaves nobody out, and opens along the viewer's chain", async () => {
    const d = await dir();
    const me = d.people.find((p) => p.id === "maya")!;
    const chain = chainOf(me, d).map((p) => String(p.id));
    expect(chain.length).toBeGreaterThan(0);
    const rows = orgRows(d, new Set(chain));
    expect(rows.some((r) => r.person.id === "maya")).toBe(true);
    const all = orgRows(d, new Set(d.people.map((p) => String(p.id))));
    expect(all.length).toBe(d.people.filter((p) => p["listed"] === true).length);
  });

  it("a card shows the directory's columns and nothing private", async () => {
    const d = await dir();
    const shown = words(<PeopleView dir={d} away={new Set(["felix"])} query="Felix" />);
    expect(shown).toContain("Felix Braun");
    expect(shown).toContain("Away");
    expect(shown).not.toMatch(/sick|Sick|annual|Annual/);
    expect(words(<PeopleView dir={d} away={new Set()} query="zzz" />)).toContain("Nobody matches that. Try a first name or a job.");
  });

  it("E36: one Away chip, the job once, the chain, and a missing mailbox said plainly (P1b-F24)", async () => {
    const d = await dir();
    const felix = d.people.find((p) => p.id === "felix")!;
    const shown = words(<PersonBody person={felix} dir={d} away={true} onPerson={() => {}} />);
    expect(shown.match(/Away today/g)?.length).toBe(1);
    expect(shown).toContain("Manager chain");
    const noa = d.people.find((p) => p.id === "noa");
    if (noa !== undefined && noa["work_email"] === null) expect(words(<PersonBody person={noa} dir={d} away={false} onPerson={() => {}} />)).toContain("No company mailbox");
  });
});

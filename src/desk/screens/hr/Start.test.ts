import { describe, expect, it } from "vitest";

import type { SetupFacts } from "../../hr/door.ts";
import type { HrPerson } from "./people/model.ts";
import { batchesOf, calendarsFor, checkPasses, currentOf, doneCount, doneOf, fromAllowance, goLiveOk, goLiveShown, missingFor, placeProblems, placeRow, slipPeople, statesOf, toInvite, zoneFor, type StartFacts } from "./start/model.ts";

const gap = (count: number) => ({ count, people: Array.from({ length: Math.min(count, 50) }, (_, i) => ({ id: String(i), name: `P${String(i)}` })) });
const setup = (more: Partial<SetupFacts> = {}): SetupFacts => ({
  asOf: "2026-11-17",
  people: 0,
  sample: 0,
  gaps: { noManager: gap(0), noPattern: gap(0), noLocation: gap(0), noSignIn: gap(0) },
  places: [],
  policyGroups: [],
  patterns: 0,
  types: 0,
  linked: 0,
  ...more,
});
const person = (id: string, more: Partial<HrPerson> = {}): HrPerson => ({
  id,
  name: `Person ${id}`,
  first: "Person",
  email: `p${id}@example.test`,
  tint: null,
  positionId: null,
  position: null,
  departmentId: "d1",
  department: "Workshop",
  locationId: "l1",
  location: "Sheffield",
  managerId: null,
  manager: null,
  status: "active",
  started: "2024-01-08",
  leftOn: null,
  access: { row: id, state: "none", signInName: null, linkLive: false, linkExpiresAt: null, mayIssue: false, why: "NO_ACCOUNT" },
  ...more,
});
const facts = (s: SetupFacts, more: Partial<StartFacts> = {}): StartFacts => ({ setup: s, company: null, goLive: null, holidays: {}, opening: null, real: [], ...more });

describe("Get started", () => {
  it("is nothing done on a new install, with You next and the rest waiting (D36)", () => {
    const done = doneOf(facts(setup()));
    expect(doneCount(done)).toBe(0);
    const states = statesOf(done);
    expect(states.you).toBe("next");
    expect([states.places, states.week, states.people, states.check, states.invite]).toEqual(["waiting", "waiting", "waiting", "waiting", "waiting"]);
    expect(missingFor("check", done)).toEqual(["hol", "week", "bal"]);
    expect(currentOf(null, states)).toBe("you");
    // A step still waiting can't be opened; the next one opens instead.
    expect(currentOf("invite", states)).toBe("you");
  });

  it("judges each step by the server's facts, never by a tap (P2b-F9)", () => {
    const place = { id: "1", name: "Sheffield", zone: "Europe/London", policyGroup: "g1", years: [{ year: 2026, confirmed: true }, { year: 2027, confirmed: false }] };
    const s = setup({ people: 12, sample: 10, places: [place], policyGroups: [{ id: "g1", preset: "england-wales", policies: 2, defaultUnconfirmed: false }], patterns: 3 });
    const done = doneOf(facts(s, { company: "Kiln & Co", real: [person("a", { access: { row: "a", state: "active", signInName: null, linkLive: false, linkExpiresAt: null, mayIssue: true } })] }));
    expect(done).toEqual({ you: true, places: true, hol: true, week: true, rules: true, people: true, bal: false, check: true, invite: true });
    // 8 of 9: balances not brought over yet (the check passes on its own facts).
    expect(doneCount(done)).toBe(8);
    expect(statesOf(done).bal).toBe("next");
    // "Start from the allowance" is the go-live day saved on settings, read back from there (Found 27).
    expect(doneOf(facts(s, { company: "Kiln", goLive: "2026-12-01" })).bal).toBe(true);
    expect(fromAllowance(facts(s, { goLive: "2026-12-01" }))).toBe(true);
    expect(fromAllowance(facts(s, { goLive: "2026-12-01", opening: { goLive: "2026-12-01", applied: 2 } }))).toBe(false);
    // An opening run applied is the server's own record of it.
    expect(doneOf(facts(s, { opening: { goLive: "2026-12-01", applied: 2 } })).bal).toBe(true);
    // A blank company name, an unconfirmed year, a US figure not confirmed, a place with no rules: each holds its step.
    expect(doneOf(facts(s, { company: "  " })).you).toBe(false);
    expect(doneOf(facts({ ...s, places: [{ ...place, years: [{ year: 2026, confirmed: false }] }] })).hol).toBe(false);
    expect(doneOf(facts({ ...s, policyGroups: [{ id: "g1", preset: "us", policies: 2, defaultUnconfirmed: true }] })).rules).toBe(false);
    expect(doneOf(facts({ ...s, places: [{ ...place, policyGroup: null }] })).rules).toBe(false);
    // Only the sample's people: People isn't done.
    expect(doneOf(facts({ ...s, people: 10 })).people).toBe(false);
  });

  it("passes the check with one person at the top and nothing else missing (D37)", () => {
    const gaps = { noManager: gap(1), noPattern: gap(0), noLocation: gap(0), noSignIn: gap(0) };
    expect(checkPasses(gaps)).toBe(true);
    expect(checkPasses({ ...gaps, noManager: gap(2) })).toBe(false);
    expect(checkPasses({ ...gaps, noPattern: gap(1) })).toBe(false);
    expect(checkPasses({ ...gaps, noLocation: gap(1) })).toBe(false);
    expect(checkPasses({ ...gaps, noSignIn: gap(1) })).toBe(false);
  });

  it("asks a place what its calendar needs: another country's two letters and, where it has several, which calendar (P2b-F8, S43 d)", () => {
    const zones = ["Europe/London", "Europe/Berlin"];
    expect(placeProblems({ name: "", country: "", code: "", region: "", zone: "", groupId: "" }, [], zones)).toEqual(["name", "country", "zone"]);
    expect(placeProblems({ name: "sheffield", country: "GB", code: "", region: "", zone: "Europe/London", groupId: "" }, ["Sheffield"], zones)).toEqual(["taken"]);
    // Germany is one national calendar; another country's region is one of its calendars' keys, or none (S43 d).
    expect(placeProblems({ name: "Hamburg", country: "DE", code: "", region: "", zone: "Europe/Berlin", groupId: "" }, [], zones)).toEqual([]);
    expect(placeProblems({ name: "Metz", country: "other", code: "FR", region: "moselle", zone: "Europe/Paris", groupId: "" }, [], zones)).toContain("region");
    expect(placeProblems({ name: "Lyon", country: "other", code: "F", region: "", zone: "Europe/Paris", groupId: "" }, [], zones)).toEqual(["code", "zone"]);
    expect(placeRow({ name: " Leeds ", country: "GB", code: "", region: "", zone: "Europe/London", groupId: "4" })).toEqual({ name: "Leeds", country: "GB", region: "england-and-wales", time_zone: "Europe/London", policy_group_id: "4" });
    expect(placeRow({ name: "Metz", country: "other", code: "fr", region: "alsace-moselle", zone: "Europe/Paris", groupId: "" })).toMatchObject({ country: "FR", region: "alsace-moselle" });
    expect(placeRow({ name: "Hamburg", country: "DE", code: "", region: "HH", zone: "Europe/Berlin", groupId: "" })).toEqual({ name: "Hamburg", country: "DE", region: null, time_zone: "Europe/Berlin" });
    expect(placeRow({ name: "Lyon", country: "other", code: "fr", region: "", zone: "Europe/Paris", groupId: "" })).toEqual({ name: "Lyon", country: "FR", region: null, time_zone: "Europe/Paris" });
    // Release 2: France, Denmark and Czechia are countries of their own; France offers its two calendars, the others none.
    expect(placeRow({ name: "Metz", country: "FR", code: "", region: "alsace-moselle", zone: "Europe/Paris", groupId: "9" })).toEqual({ name: "Metz", country: "FR", region: "alsace-moselle", time_zone: "Europe/Paris", policy_group_id: "9" });
    expect(placeRow({ name: "Aarhus", country: "DK", code: "", region: "", zone: "Europe/Copenhagen", groupId: "" })).toEqual({ name: "Aarhus", country: "DK", region: null, time_zone: "Europe/Copenhagen" });
    expect(calendarsFor({ country: "FR", code: "" }).map((c) => c.region)).toEqual([null, "alsace-moselle"]);
    expect([calendarsFor({ country: "DK", code: "" }), calendarsFor({ country: "CZ", code: "" }), calendarsFor({ country: "GB", code: "" })]).toEqual([[], [], []]);
    expect([zoneFor("FR"), zoneFor("DK"), zoneFor("CZ")]).toEqual(["Europe/Paris", "Europe/Copenhagen", "Europe/Prague"]);
    expect(placeProblems({ name: "Brno", country: "CZ", code: "", region: "", zone: "Europe/Prague", groupId: "" }, [], ["Europe/Prague"])).toEqual([]);
  });

  it("takes a go-live day of today or later", () => {
    expect(goLiveOk("2026-11-17", "2026-11-17")).toBe(true);
    // The field opens on the saved day, else the opening run's, else today.
    const s0 = setup();
    expect(goLiveShown(facts(s0, { goLive: "2026-12-07", opening: { goLive: "2026-12-01", applied: 1 } }), "2026-11-17")).toBe("2026-12-07");
    expect(goLiveShown(facts(s0, { opening: { goLive: "2026-12-01", applied: 1 } }), "2026-11-17")).toBe("2026-12-01");
    expect(goLiveShown(facts(s0), "2026-11-17")).toBe("2026-11-17");
    expect(goLiveOk("2026-11-16", "2026-11-17")).toBe(false);
    expect(goLiveOk("", "2026-11-17")).toBe(false);
  });

  it("invites the real people with no account, by team, by place or all at once, and prints slips for the rest (D39)", () => {
    const people = [
      person("1"),
      person("2", { departmentId: "d2", department: "Office", locationId: "l2", location: "Hamburg" }),
      person("3", { email: null }),
      person("4", { access: { row: "4", state: "invited", signInName: null, linkLive: true, linkExpiresAt: 1, mayIssue: true } }),
      person("5", { status: "left" }),
      person("6", { departmentId: null, department: null }),
    ];
    const waiting = toInvite(people);
    expect(waiting.map((p) => p.id)).toEqual(["1", "2", "3", "6"]);
    expect(slipPeople(waiting).map((p) => p.id)).toEqual(["3"]);
    expect(batchesOf(waiting, "dept").map((b) => [b.name, b.mail.map((p) => p.id)])).toEqual([["Office", ["2"]], ["Workshop", ["1"]], [null, ["6"]]]);
    expect(batchesOf(waiting, "loc").map((b) => [b.name, b.mail.length])).toEqual([["Hamburg", 1], ["Sheffield", 2]]);
    expect(batchesOf(waiting, "all").map((b) => [b.key, b.mail.length])).toEqual([["all", 3]]);
    expect(batchesOf([], "all")).toEqual([]);
  });
});

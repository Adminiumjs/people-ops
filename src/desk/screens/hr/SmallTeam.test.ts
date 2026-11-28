/** D38, "Set up in one go", as pure answers: what the form still needs, and what the one tap writes. */
import { describe, expect, it } from "vitest";

import { leadOf } from "./people/model.ts";
import { EMPTY_TEAM, placeFormOf, teamPlan, teamProblems, usDays } from "./start/team.ts";
import { placeRow } from "./start/model.ts";

const ZONES = ["Europe/London", "Europe/Berlin", "America/Chicago"];

describe("Set up in one go (D38)", () => {
  it("asks the company, the country, the place, and the US its zone and figure", () => {
    expect(teamProblems(EMPTY_TEAM, ZONES)).toEqual(["company", "country", "place"]);
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "GB", place: "Sheffield" }, ZONES)).toEqual([]);
    // Germany is Holiday Calendars' national set: no state is asked (S43 d).
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "DE", place: "Hamburg" }, ZONES)).toEqual([]);
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "US", place: "Austin", zone: "", days: "0" }, ZONES)).toEqual(["zone", "days"]);
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "US", place: "Austin", zone: "America/Chicago", days: "15" }, ZONES)).toEqual([]);
    // The US figure takes Leave rules' check: a whole number of days, 1 or more.
    expect([usDays("15"), usDays(" 20 "), usDays("0"), usDays("12.5"), usDays("")]).toEqual([15, 20, null, null, null]);
  });

  it("makes the place Get started would, England and Wales by the add-on's own region word", () => {
    const form = { ...EMPTY_TEAM, company: "Kiln", country: "GB" as const, place: " Sheffield " };
    expect(placeRow(placeFormOf(form, "7"))).toEqual({ name: "Sheffield", country: "GB", region: "england-and-wales", time_zone: "Europe/London", policy_group_id: "7" });
    expect(placeRow(placeFormOf({ ...form, country: "DE", place: "Hamburg" }, ""))).toEqual({ name: "Hamburg", country: "DE", region: null, time_zone: "Europe/Berlin" });
    expect(placeRow(placeFormOf({ ...form, country: "US", zone: "America/Chicago", place: "Austin" }, "8"))).toMatchObject({ country: "US", region: null, time_zone: "America/Chicago" });
  });

  it("writes only what is missing, in Get started's order", () => {
    const form = { ...EMPTY_TEAM, company: "Kiln", country: "GB" as const, place: "Sheffield" };
    const none = { company: null, goLive: null, groupId: null, placeId: null, patterns: 0, positions: 0 };
    expect(teamPlan(form, none)).toEqual(["company", "goLive", "rules", "place", "holidays", "week", "team", "managers"]);
    expect(teamPlan({ ...form, reportsToMe: false }, { company: "Kiln", goLive: "2026-11-17", groupId: "1", placeId: "2", patterns: 1, positions: 3 })).toEqual(["holidays"]);
    expect(teamPlan({ ...form, country: "US", days: "15" }, { company: "Kiln", goLive: "2026-11-17", groupId: "1", placeId: null, patterns: 1, positions: 1 })).toEqual(["usDays", "place", "holidays", "managers"]);
  });

  it("offers a position's team lead as a new person's manager, never someone who has left", () => {
    const org = { departments: [{ id: 1, name: "Kiln", lead: "u-pia" }, { id: 2, name: "Shop", lead: null }], positions: [{ id: 10, name: "Maker", department_id: 1 }, { id: 11, name: "Till", department_id: 2 }], locations: [], patterns: [] };
    const person = (id: string, userId: string | null, status: "active" | "left" = "active") => ({ id, name: id, first: id, email: null, tint: null, positionId: null, position: null, departmentId: null, department: null, locationId: null, location: null, managerId: null, manager: null, status, started: null, leftOn: null, access: null, userId });
    expect(leadOf("10", org, [person("pia", "u-pia"), person("ola", null)])).toBe("pia");
    expect(leadOf("11", org, [person("pia", "u-pia")])).toBe("");
    expect(leadOf("10", org, [person("pia", "u-pia", "left")])).toBe("");
    expect(leadOf("99", org, [person("pia", "u-pia")])).toBe("");
  });
});

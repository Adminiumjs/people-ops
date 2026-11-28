/** D38, "Set up in one go", as pure answers: what the form still needs, and what the one tap writes. */
import { describe, expect, it } from "vitest";

import { leadOf } from "./people/model.ts";
import { EMPTY_TEAM, PRESET_OF, placeFormOf, teamDays, teamPlan, teamProblems } from "./start/team.ts";
import { placeRow } from "./start/model.ts";

const ZONES = ["Europe/London", "Europe/Berlin", "America/Chicago"];

describe("Set up in one go (D38)", () => {
  it("asks the company, the country, the place, the days a year in every country (S44), and the US its zone", () => {
    expect(teamProblems(EMPTY_TEAM, ZONES)).toEqual(["company", "country", "place"]);
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "GB", place: "Sheffield" }, ZONES)).toEqual(["days"]);
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "GB", place: "Sheffield", days: "33" }, ZONES)).toEqual([]);
    // Germany is Holiday Calendars' national set: no state is asked (S43 d).
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "DE", place: "Hamburg", days: "28" }, ZONES)).toEqual([]);
    // Never below the law's least: 28 in England and Wales (bank holidays included), 20 in Germany.
    const gb = { ...EMPTY_TEAM, company: "Kiln", country: "GB" as const, place: "Sheffield" };
    expect([teamDays({ ...gb, days: "28" }), teamDays({ ...gb, days: "27" }), teamDays({ ...gb, days: "25" })]).toEqual([28, null, null]);
    expect([teamDays({ ...gb, country: "DE", days: "20" }), teamDays({ ...gb, country: "DE", days: "19" })]).toEqual([20, null]);
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "US", place: "Austin", zone: "", days: "0" }, ZONES)).toEqual(["zone", "days"]);
    expect(teamProblems({ ...EMPTY_TEAM, company: "Kiln", country: "US", place: "Austin", zone: "America/Chicago", days: "15" }, ZONES)).toEqual([]);
    // The US sets no floor: Leave rules' check, a whole number of days, 1 or more.
    const us = { ...gb, country: "US" as const };
    expect(["15", " 20 ", "0", "12.5", ""].map((days) => teamDays({ ...us, days }))).toEqual([15, 20, null, null, null]);
  });

  it("makes the place Get started would, England and Wales by the add-on's own region word", () => {
    const form = { ...EMPTY_TEAM, company: "Kiln", country: "GB" as const, place: " Sheffield " };
    expect(placeRow(placeFormOf(form, "7"))).toEqual({ name: "Sheffield", country: "GB", region: "england-and-wales", time_zone: "Europe/London", policy_group_id: "7" });
    expect(placeRow(placeFormOf({ ...form, country: "DE", place: "Hamburg" }, ""))).toEqual({ name: "Hamburg", country: "DE", region: null, time_zone: "Europe/Berlin" });
    expect(placeRow(placeFormOf({ ...form, country: "US", zone: "America/Chicago", place: "Austin" }, "8"))).toMatchObject({ country: "US", region: null, time_zone: "America/Chicago" });
    // Release 2's three: their own zone, the national calendar, their own preset.
    expect(placeRow(placeFormOf({ ...form, country: "FR", place: "Lyon" }, "9"))).toEqual({ name: "Lyon", country: "FR", region: null, time_zone: "Europe/Paris", policy_group_id: "9" });
    expect(placeRow(placeFormOf({ ...form, country: "DK", place: "Aarhus" }, ""))).toMatchObject({ country: "DK", time_zone: "Europe/Copenhagen" });
    expect(placeRow(placeFormOf({ ...form, country: "CZ", place: "Brno" }, ""))).toMatchObject({ country: "CZ", time_zone: "Europe/Prague" });
    expect([PRESET_OF.FR, PRESET_OF.DK, PRESET_OF.CZ]).toEqual(["france", "denmark", "czechia"]);
    expect(teamDays({ ...form, country: "FR", days: "24" })).toBeNull();
    expect(teamDays({ ...form, country: "CZ", days: "20" })).toBe(20);
  });

  it("writes only what is missing, in Get started's order", () => {
    const form = { ...EMPTY_TEAM, company: "Kiln", country: "GB" as const, place: "Sheffield", days: "33" };
    const none = { company: null, goLive: null, groupId: null, placeId: null, patterns: 0, positions: 0 };
    expect(teamPlan(form, none)).toEqual(["company", "goLive", "rules", "days", "place", "holidays", "week", "team", "managers"]);
    // The days are written only when the group's differ (teamReads), so the step is always planned.
    expect(teamPlan({ ...form, reportsToMe: false }, { company: "Kiln", goLive: "2026-11-17", groupId: "1", placeId: "2", patterns: 1, positions: 3 })).toEqual(["days", "holidays"]);
    expect(teamPlan({ ...form, country: "US", days: "15" }, { company: "Kiln", goLive: "2026-11-17", groupId: "1", placeId: null, patterns: 1, positions: 1 })).toEqual(["days", "place", "holidays", "managers"]);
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

/**
 * Leave rules (D40-D42), as pure answers: each group's allowance from the
 * vendored core, the US figure HR must confirm (S15g), and a change as the
 * policy's next version. The routes are proved in
 * `contract/hr-rules.contract.test.ts`.
 */
import { describe, expect, it } from "vitest";

import { makeDeskT } from "../../i18n/index.ts";
import type { Row } from "../../wire.ts";
import { carryWords, changeFrom, changeMissing, daysFigure, DEFAULT_DAYS, firstPolicy, floorDays, groupsFrom, policyRow, PRESETS, unconfirmed } from "./rules/model.ts";

const row = (id: string | number, more: Record<string, unknown>): Row => ({ id, ...more });
const groups = [row(1, { name: "England", preset: "england-wales", carry_rule: "Up to 5 days carry to 31 March" }), row(2, { name: "Germany", preset: "germany" }), row(3, { name: "Austin", preset: "us", days_per_year: null }), row(4, { name: "Boston", preset: "us", days_per_year: 18 })];
const policies = [row(10, { policy_group_id: 1, version: 2, valid_from: "2025-01-01", threshold_days: 5, min_notice_days: 90, grace_days: 14, wait_days: 2 }), row(11, { policy_group_id: 1, version: 3, valid_from: "2026-01-01", threshold_days: 5, min_notice_days: 90, grace_days: 14, wait_days: 2 })];
const locations = [row(100, { name: "Sheffield", policy_group_id: 1 }), row(101, { name: "Remote (England)", policy_group_id: 1 }), row(102, { name: "Hamburg", policy_group_id: 2 })];
const patterns = [row(7, { name: "Monday to Friday", share: 1000 }), row(8, { name: "Tuesday, Wednesday, Thursday", share: 600 })];

describe("each rule group (D40)", () => {
  const all = groupsFrom(groups, policies, locations, patterns, 2026);
  const by = (name: string) => all.find((g) => g.name === name)!;

  it("takes the newest policy and the places that use it", () => {
    expect(by("England").policy?.["version"]).toBe(3);
    expect(by("England").versions).toBe(2);
    expect(by("England").places).toEqual(["Sheffield", "Remote (England)"]);
    expect(by("Germany").policy).toBeNull();
  });

  it("works out each country's allowance with the engine's own core", () => {
    expect(by("England").fullTime?.total).toBe(25_000);
    expect(by("England").partTime).toEqual([{ pattern: "Tuesday, Wednesday, Thursday", share: 600, total: 19_800 }]);
    expect(by("England").holidaysWithinPartTime).toBe(true);
    // D41: 20 statutory and 8 extra; D42: 28 × 3/5 for a three-day week.
    expect(by("Germany").fullTime?.tiers).toEqual([
      { tier: "statutory", amount: 20_000 },
      { tier: "extra", amount: 8_000 },
    ]);
    expect(by("Germany").partTime[0]?.total).toBe(16_800);
    expect(by("Germany").holidaysWithinPartTime).toBe(false);
  });

  it("marks a US group on the default as HR's to confirm, and stops once it has a figure (S15g)", () => {
    expect(unconfirmed(by("Austin"))).toBe(true);
    expect(by("Austin").defaults).toEqual([{ field: "days_per_year", value: 15, isDefault: true, legalFigure: false, confirmBy: "hr" }]);
    expect(by("Austin").fullTime?.total).toBe(15_000);
    expect(unconfirmed(by("Boston"))).toBe(false);
    expect(by("Boston").fullTime?.total).toBe(18_000);
    // S44: a group naming no days counts its country's default, HR's to confirm; one that names them is confirmed.
    expect(unconfirmed(by("England"))).toBe(true);
    expect(by("England").defaults).toEqual([{ field: "days_per_year", value: 33, isDefault: true, legalFigure: false, confirmBy: "hr" }]);
  });

  it("takes a group's own days a year in England and Germany, never below the law's least (S44)", () => {
    const own = groupsFrom([row(1, { name: "England", preset: "england-wales", days_per_year: 30 }), row(2, { name: "Germany", preset: "germany", days_per_year: 30 }), row(5, { name: "Low", preset: "england-wales", days_per_year: 20 })], [], [], [], 2026);
    const at = (name: string) => own.find((g) => g.name === name)!;
    // England and Wales: the figure holds the 8 bank holidays, which a full timer has on top.
    expect(at("England").fullTime?.total).toBe(22_000);
    expect(unconfirmed(at("England"))).toBe(false);
    expect(at("Germany").fullTime?.tiers).toEqual([
      { tier: "statutory", amount: 20_000 },
      { tier: "extra", amount: 10_000 },
    ]);
    // A stored figure below the floor counts as the floor (the engine refuses one being written).
    expect(at("Low").fullTime?.total).toBe(20_000);
    expect([daysFigure("england-wales", "28"), daysFigure("england-wales", "27"), daysFigure("germany", "20"), daysFigure("germany", "19"), daysFigure("us", "1"), daysFigure("us", "0")]).toEqual([28, null, 20, null, 1, null]);
    expect([floorDays("england-wales"), floorDays("germany"), floorDays("us")]).toEqual([28, 20, 1]);
  });
});

describe("France, Denmark and Czechia (release 2, T12; S49)", () => {
  const three = groupsFrom(
    [row(1, { name: "Paris", preset: "france" }), row(2, { name: "Copenhagen", preset: "denmark" }), row(3, { name: "Brno", preset: "czechia" }), row(4, { name: "Lyon", preset: "france", days_per_year: 27 })],
    [],
    [],
    patterns,
    2026,
  );
  const at = (name: string) => three.find((g) => g.name === name)!;

  it("offers the three after Q11's, each with its default and the law's least", () => {
    expect(PRESETS).toEqual(["england-wales", "germany", "us", "france", "denmark", "czechia"]);
    expect([DEFAULT_DAYS.france, DEFAULT_DAYS.denmark, DEFAULT_DAYS.czechia]).toEqual([25, 25, 25]);
    expect([floorDays("france"), floorDays("denmark"), floorDays("czechia")]).toEqual([25, 25, 20]);
    expect([daysFigure("france", "24"), daysFigure("france", "25"), daysFigure("denmark", "24"), daysFigure("czechia", "20"), daysFigure("czechia", "19")]).toEqual([null, 25, null, 20, null]);
  });

  it("gives a whole leave year at full time, both lots of a June or September year included", () => {
    expect(at("Paris").fullTime?.total).toBe(25_000);
    expect(at("Copenhagen").fullTime?.total).toBe(25_000);
    expect(at("Brno").fullTime?.total).toBe(25_000);
    expect(at("Lyon").fullTime?.total).toBe(27_000);
    expect(unconfirmed(at("Paris"))).toBe(true);
    expect(unconfirmed(at("Lyon"))).toBe(false);
  });

  it("names each leave year by its first month", () => {
    expect([at("Paris").yearStart, at("Copenhagen").yearStart, at("Brno").yearStart]).toEqual([6, 9, 1]);
    const en = makeDeskT("en-US");
    expect([en("rules.year.june"), en("rules.year.september")]).toEqual(["June to May", "September to August"]);
  });

  it("says what carries: France to 31 May, Czechia never lapses, Denmark carries nothing by itself", () => {
    const en = makeDeskT("en-US");
    const day = (md: string) => (md === "05-31" ? "31 May" : md === "03-31" ? "31 March" : md);
    const units = (n: number) => `${String(n / 1000)} days`;
    expect(carryWords(at("Paris").carry, en, units, day)).toBe("All of it, until 31 May");
    expect(carryWords(at("Brno").carry, en, units, day)).toBe("Days don't lapse");
    expect(carryWords(at("Copenhagen").carry, en, units, day)).toBeNull();
    expect(carryWords({ units: 5000, until: "03-31" }, en, units, day)).toBe("Up to 5 days, until 31 March");
  });

  it("gives each new group its country's notice and grace", () => {
    for (const preset of ["france", "denmark", "czechia"] as const) expect(firstPolicy(preset, "2026-11-17")).toMatchObject({ min_notice_days: 90, grace_days: 14 });
  });
});

describe("a change is the next version (P2b-F11)", () => {
  const england = groupsFrom(groups, policies, locations, patterns, 2026).find((g) => g.name === "England")!;

  it("starts from today's policy and asks for whole days", () => {
    const change = changeFrom(england.policy, "2026-11-17");
    expect(change).toEqual({ validFrom: "2026-11-17", thresholdDays: "5", minNoticeDays: "90", graceDays: "14", waitDays: "2" });
    expect(changeMissing(change)).toEqual([]);
    expect(changeMissing({ ...change, validFrom: "", minNoticeDays: "ninety", thresholdDays: "1.5" })).toEqual(["validFrom", "thresholdDays", "minNoticeDays"]);
    // No second step at all is a choice, not a gap.
    expect(changeMissing({ ...change, thresholdDays: "" })).toEqual([]);
  });

  it("writes version 4 from the chosen day", () => {
    expect(policyRow(england, { validFrom: "2027-01-01", thresholdDays: "", minNoticeDays: "60", graceDays: "14", waitDays: "3" })).toEqual({ policy_group_id: "1", version: 4, valid_from: "2027-01-01", threshold_days: null, min_notice_days: 60, grace_days: 14, wait_days: 3 });
  });

  it("gives a new group its country's notice and grace", () => {
    expect(firstPolicy("germany", "2026-11-17")).toMatchObject({ version: 1, valid_from: "2026-11-17", min_notice_days: expect.any(Number), grace_days: expect.any(Number) });
    expect(firstPolicy("us", "2026-11-17")).toMatchObject({ min_notice_days: 0, grace_days: 0 });
  });
});

describe("the rules' words", () => {
  it("counts groups", () => {
    expect(makeDeskT("en-US")("rules.sub", {}, 2)).toBe("2 groups");
    expect(makeDeskT("cs-CZ")("rules.sub", {}, 5)).toBe("5 skupin");
  });
});

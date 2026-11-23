/**
 * The three cases the sample's people don't happen to show (LV16, LV10), run
 * through the vendored core: a term change in mid-month in Germany, full time
 * to part time in England, and a part-timer who joins just before Christmas.
 */
import { describe, expect, it } from "vitest";

import { englandWales, germany, totalOf } from "../leave-core/index.ts";
import { WORLD } from "./foundry.ts";

const YEAR_DAYS = 365;
const BEFORE = 195; // 1 January to 14 July 2026
const AFTER = 170; // 15 July to 31 December 2026
const split = {
  started: "2020-01-06",
  terms: [
    { from: "2020-01-06", to: "2026-07-14", share: 1000 },
    { from: "2026-07-15", to: null, share: 600 },
  ],
};
/** A legal minimum for this split, by calendar days in each term. */
const floorOf = (fullYear: number) => Math.floor((fullYear * (BEFORE * 1000 + AFTER * 600)) / (YEAR_DAYS * 1000));
const sheffield = (WORLD.days["sheffield"] ?? []).map((d) => d["day"] as string);

describe("a term change in mid-month, Germany (LV16)", () => {
  const lots = germany.lotsFor(split, 2026);

  it("counts each term by its calendar days, so no month is lost", () => {
    expect(totalOf(lots)).toBe(22785);
  });

  it("stays above the statutory floor", () => {
    const statutory = lots.filter((l) => l.tier === "statutory").reduce((sum, l) => sum + l.amount, 0);
    expect(statutory).toBeGreaterThanOrEqual(floorOf(20000));
  });
});

describe("full time to part time, England (LV16)", () => {
  const lots = englandWales.lotsFor(split, 2026);

  it("keeps each term's own rule: on top, then within", () => {
    expect(lots.map((l) => [l.usableFrom, l.amount, l.holidaysWithin ?? false])).toEqual([
      ["2026-01-01", 13357, false],
      ["2026-07-15", 9222, true],
    ]);
  });

  it("stays above the floor once the full-time term's public holidays are counted", () => {
    const onTop = sheffield.filter((day) => day >= "2026-01-01" && day <= "2026-07-14").length * 1000;
    expect(onTop).toBe(5000);
    expect(totalOf(lots) + onTop).toBeGreaterThanOrEqual(floorOf(28000));
  });
});

describe("a part-timer joining on 20 December, England (LV10)", () => {
  const lots = englandWales.lotsFor({ started: "2026-12-20", terms: [{ from: "2026-12-20", to: null, share: 600 }] }, 2026);

  it("earns 0.651 days, with public holidays inside it", () => {
    expect([totalOf(lots), lots[0]?.holidaysWithin]).toEqual([651, true]);
  });

  it("is short on a Monday, Thursday and Friday pattern, which the write must absorb and never refuse", () => {
    const working = new Set([1, 4, 5]);
    const charged = sheffield.filter((day) => day >= "2026-12-20" && day <= "2026-12-31" && working.has(new Date(`${day}T00:00:00Z`).getUTCDay())).length * 1000;
    expect(charged).toBe(2000);
    expect(charged - totalOf(lots)).toBe(1349);
  });
});

/** Places and days (D44, D45), as pure answers: a place's public holidays from Holiday Calendars, what it lacks, a typed day, a year. */
import { describe, expect, it } from "vitest";

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { carriedDays, confirmedYears, daysOf, dayProblems, filledRow, holidayOf, holidaysFor, KNOWN_SETS, missingHolidays, namesASet, setsForCountry, setsOf, sourceOf, touching, typedRow, yearOf, yearsShown, type Holiday } from "./places/model.ts";

const H = (id: string, country: string, region: string | null, day: string, name: string): Holiday => ({ id, country, region, day, name });
const holidays = [
  H("1", "GB", "england-and-wales", "2026-12-25", "Christmas Day"),
  H("2", "GB", "england-and-wales", "2026-12-28", "Boxing Day (substitute day)"),
  H("3", "GB", "england-and-wales", "2027-01-01", "New Year's Day"),
  H("4", "DE", null, "2026-12-25", "1. Weihnachtstag"),
  H("5", "FR", "alsace-moselle", "2026-12-26", "Saint-Étienne"),
  H("6", "FR", null, "2026-12-25", "Noël"),
];
const sheffield = { id: 1, name: "Sheffield", country: "GB", region: "england-and-wales" };

describe("Places and days (D44, D45)", () => {
  it("reads the add-on's rows, whatever the engine hands back", () => {
    expect(holidayOf({ id: 9, country: "gb", region: null, day: "2026-12-25T00:00:00.000Z", name: "Christmas Day" })).toEqual({ id: "9", country: "GB", region: null, day: "2026-12-25", name: "Christmas Day" });
    expect(holidayOf({ id: 9, country: null, day: "2026-12-25" })).toBeNull();
  });

  it("gives a place its own day set's days exactly: country and region, the region the set's own key (S43 d)", () => {
    expect(holidaysFor(sheffield, holidays, 2026).map((h) => h.id)).toEqual(["1", "2"]);
    expect(holidaysFor({ id: 2, country: "DE", region: null }, holidays, 2026).map((h) => h.id)).toEqual(["4"]);
    // A regional set is whole on its own: Alsace-Moselle never reads the national French days beside it.
    expect(holidaysFor({ id: 3, country: "FR", region: "alsace-moselle" }, holidays, 2026).map((h) => h.id)).toEqual(["5"]);
    expect(holidaysFor({ id: 4, country: "FR", region: null }, holidays, 2026).map((h) => h.id)).toEqual(["6"]);
    // A code of the app's own names no set: `ENG`, a German state, a GB place with none.
    for (const place of [{ id: 5, country: "GB", region: "ENG" }, { id: 6, country: "DE", region: "hamburg" }, { id: 7, country: "GB", region: null }]) expect(holidaysFor(place, holidays, 2026)).toEqual([]);
  });

  it("reads the add-on's sets from its rows, and says which a place names and which it could", () => {
    const sets = setsOf(holidays);
    expect(sets).toEqual([{ country: "DE", region: null }, { country: "FR", region: null }, { country: "FR", region: "alsace-moselle" }, { country: "GB", region: "england-and-wales" }]);
    expect([namesASet(sheffield, sets), namesASet({ id: 6, country: "DE", region: "hamburg" }, sets), namesASet({ id: 6, country: "de", region: null }, sets)]).toEqual([true, false, true]);
    expect(setsForCountry("de", sets)).toEqual([{ country: "DE", region: null }]);
    expect(setsForCountry("IT", sets)).toEqual([]);
  });

  // The app's own list of the add-on's sets (for the forms that make a place) is the add-on's, when its checkout is here.
  const seeds = join(process.env["ADD_ONS_REPO"] ?? join(import.meta.dirname, "..", "..", "..", "..", "..", "add-ons"), "packages", "holiday-calendars", "seeds", "holidays.json");
  it.skipIf(!existsSync(seeds))("knows exactly the day sets the add-on ships", () => {
    const rows = JSON.parse(readFileSync(seeds, "utf8")) as { country: string; region: string | null }[];
    expect(setsOf(rows)).toEqual(setsOf([...KNOWN_SETS]));
  });

  it("fills only what the calendar lacks, by the holiday it names or a day already on it", () => {
    const days = [
      { id: 10, location_id: 1, day: "2026-12-25", name: "Christmas Day", kind: "holiday", source: "holiday-calendars", holiday_id: null },
      { id: 11, location_id: 2, day: "2026-12-28", name: "Elsewhere", kind: "holiday", source: null, holiday_id: null },
    ];
    expect(missingHolidays(sheffield, holidays, days, 2026).map((h) => h.id)).toEqual(["2"]);
    expect(missingHolidays(sheffield, holidays, [{ id: 12, location_id: 1, day: "2026-12-29", name: "Moved", kind: "holiday", holiday_id: 2 }], 2026).map((h) => h.id)).toEqual(["1"]);
    expect(filledRow(1, holidays[1]!)).toEqual({ location_id: 1, day: "2026-12-28", name: "Boxing Day (substitute day)", kind: "holiday", source: "holiday-calendars", holiday_id: "2" });
  });

  it("takes a typed day only named, in the year shown, and not twice; it names no holiday", () => {
    const held = [{ id: 1, location_id: 1, day: "2026-12-24", name: "Christmas Eve", kind: "company" }];
    expect(dayProblems({ name: "", day: "", kind: "company" }, held, 2026)).toEqual(["name", "day"]);
    expect(dayProblems({ name: "Stock take", day: "2027-01-04", kind: "company" }, held, 2026)).toEqual(["year"]);
    expect(dayProblems({ name: "Again", day: "2026-12-24", kind: "company" }, held, 2026)).toEqual(["taken"]);
    expect(dayProblems({ name: "Summer shutdown", day: "2026-07-31", kind: "company" }, held, 2026)).toEqual([]);
    expect(typedRow(1, { name: " Summer shutdown ", day: "2026-07-31", kind: "company" })).toEqual({ location_id: 1, day: "2026-07-31", name: "Summer shutdown", kind: "company", source: "typed by HR" });
    expect([sourceOf({ id: 1, holiday_id: 3 }), sourceOf({ id: 2, source: "holiday-calendars" }), sourceOf({ id: 3, source: "typed by HR" }), sourceOf({ id: 4 }), sourceOf({ id: 5, source: "Payroll file" })]).toEqual(["calendar", "calendar", "typed", "typed", "other"]);
  });

  it("lists a place's days, years and the blocked periods of the year in date order", () => {
    const days = [
      { id: 2, location_id: 1, day: "2026-12-28" },
      { id: 1, location_id: 1, day: "2026-12-25" },
      { id: 3, location_id: 1, day: "2027-01-01" },
    ];
    expect(daysOf(days, 1, 2026).map((d) => d.id)).toEqual([1, 2]);
    const years = [
      { id: 1, location_id: 1, year: 2027, confirmed_by: "u1", confirmed_at: "2026-12-01T09:00:00Z" },
      { id: 2, location_id: 1, year: 2026, confirmed_by: "u1" },
      { id: 3, location_id: 1, year: 2028, confirmed_by: null },
    ];
    expect(confirmedYears(years, 1)).toEqual([2026, 2027]);
    expect([yearOf(years, 1, 2028).confirmed, yearOf(years, 1, 2027).by, yearOf(years, 2, 2026).confirmed]).toEqual([false, "u1", false]);
    expect(yearsShown("2026-11-17")).toEqual([2026, 2027, 2028]);
    const blocked = [
      { id: 1, first_day: "2026-12-30", last_day: "2027-01-02" },
      { id: 2, first_day: "2026-12-07", last_day: "2026-12-08" },
      { id: 3, first_day: "2025-12-01", last_day: "2025-12-02" },
    ];
    expect(touching(blocked, 2026).map((b) => b.id)).toEqual([2, 1]);
    expect(touching(blocked, 2027).map((b) => b.id)).toEqual([1]);
  });

  it("offers last year's typed company days for the year being confirmed, on the same date (D45)", () => {
    const days = [
      { id: 1, location_id: 2, day: "2027-10-31", name: "Reformationstag", kind: "company", source: "typed by HR" },
      { id: 2, location_id: 2, day: "2027-12-25", name: "1. Weihnachtstag", kind: "holiday", source: "holiday-calendars" },
      { id: 3, location_id: 2, day: "2027-02-28", name: "Founders' day", kind: "company", source: "typed by HR" },
      { id: 4, location_id: 2, day: "2028-02-28", name: "Founders' day", kind: "company", source: "typed by HR" },
    ];
    expect(carriedDays(days, 2, 2028)).toEqual([{ name: "Reformationstag", day: "2028-10-31", was: "2027-10-31" }]);
    // 29 February does not come back in a year without one.
    expect(carriedDays([{ id: 5, location_id: 2, day: "2028-02-29", name: "Leap", kind: "company" }], 2, 2029)).toEqual([]);
  });
});

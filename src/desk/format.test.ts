/** Dates, times and counts as the comp writes them, on the person's own clock. */
import { describe, expect, it } from "vitest";

import { greetingKey, makeFmt } from "./format.ts";

const NOW = Date.parse("2026-11-17T09:40:00Z");
const en = makeFmt("en-US", "Europe/Berlin", () => NOW);

describe("dates", () => {
  it("writes the comp's shape in English, German and Arabic", () => {
    expect(en.date("2026-11-17")).toBe("Tue 17 Nov 2026");
    expect(en.day("2026-11-17")).toBe("Tue 17 Nov");
    expect(makeFmt("de-DE", "Europe/Berlin", () => NOW).date("2026-11-17")).toBe("Di. 17. Nov. 2026");
    expect(makeFmt("ar-EG", "Europe/Berlin", () => NOW).date("2026-11-17")).toBe("الثلاثاء 17 نوفمبر 2026");
  });

  it("names the month in every language", () => {
    for (const locale of ["fr-FR", "cs-CZ", "da-DK", "zh-CN", "zh-TW"] as const) {
      const out = makeFmt(locale, "UTC", () => NOW).date("2026-11-17");
      expect(out, locale).toContain("2026");
      expect(out.replace(/[\d\s.,/-]/g, "").length, `${locale}: ${out}`).toBeGreaterThan(1);
    }
    expect(makeFmt("cs-CZ", "UTC", () => NOW).date("2026-11-17")).toContain("listopadu");
  });

  it("keeps a calendar day on its day, in any zone", () => {
    expect(makeFmt("en-US", "Pacific/Auckland", () => NOW).day("2026-11-17")).toBe("Tue 17 Nov");
    expect(makeFmt("en-US", "America/Los_Angeles", () => NOW).day("2026-11-17")).toBe("Tue 17 Nov");
  });

  it("shows the year only for a day outside this one (P1a-F4)", () => {
    expect(en.dayNear("2026-12-22")).toBe("Tue 22 Dec");
    expect(en.dayNear("2027-03-31")).toBe("Wed 31 Mar 2027");
  });

  it("is empty for nothing", () => {
    expect(en.date(null)).toBe("");
    expect(en.time(undefined)).toBe("");
    expect(en.days(null)).toBe("");
  });
});

describe("times are the person's", () => {
  it("reads 9:40 in Sheffield as 10:40 in Hamburg (P1a-F15)", () => {
    expect(makeFmt("en-US", "Europe/London", () => NOW).time("2026-11-17T09:40:00.000Z")).toBe("9:40 AM");
    expect(en.time("2026-11-17T09:40:00.000Z")).toBe("10:40 AM");
    expect(en.dayTime("2026-11-17T09:40:00.000Z")).toBe("Tue 17 Nov, 10:40 AM");
  });

  it("follows the reader's locale: en-US is 12-hour, German and Danish keep two digits (S15z)", () => {
    expect(makeFmt("en-US", "Europe/London", () => NOW).time("2026-11-17T19:05:00.000Z")).toBe("7:05 PM");
    expect(makeFmt("de-DE", "Europe/London", () => NOW).time("2026-11-17T09:40:00.000Z")).toBe("09:40");
    expect(makeFmt("de-DE", "Europe/London", () => NOW).time("2026-11-17T19:05:00.000Z")).toBe("19:05");
    expect(makeFmt("fr-FR", "Europe/London", () => NOW).time("2026-11-17T09:40:00.000Z")).toBe("09:40");
    expect(makeFmt("da-DK", "Europe/London", () => NOW).time("2026-11-17T09:40:00.000Z")).toBe("09.40");
  });

  it("greets by the person's own hour", () => {
    expect(greetingKey(Date.parse("2026-11-17T10:30:00Z"), "Europe/London")).toBe("shell.greet.morning");
    expect(greetingKey(Date.parse("2026-11-17T11:30:00Z"), "Europe/Berlin")).toBe("shell.greet.afternoon");
    expect(greetingKey(Date.parse("2026-11-17T17:30:00Z"), "Europe/Berlin")).toBe("shell.greet.evening");
  });
});

describe("counts of days", () => {
  it("writes days in the reader's words", () => {
    expect(en.days("3")).toBe("3 days");
    expect(en.days(1)).toBe("1 day");
    expect(en.days("0.5")).toBe("0.5 days");
    expect(en.units(19800)).toBe("19.8 days");
    expect(en.units(1000)).toBe("1 day");
    expect(makeFmt("de-DE", "UTC", () => NOW).units(2500)).toBe("2,5 Tage");
  });

  it("writes Czech fractions in the genitive, and Arabic by its forms", () => {
    const cs = makeFmt("cs-CZ", "UTC", () => NOW);
    expect([cs.days(1), cs.days(3), cs.days(5), cs.days(0.5)]).toEqual(["1 den", "3 dny", "5 dnů", "0,5 dne"]);
    const ar = makeFmt("ar-EG", "UTC", () => NOW);
    expect(ar.days(1)).toBe("يوم واحد");
    expect(ar.days(2)).toBe("يومان");
    expect(ar.days(5)).toContain("أيام");
  });
});

describe("lists and a day with its time (T09)", () => {
  it("joins with each language's own marks, and isolates each item in Arabic", () => {
    const of = (locale: Parameters<typeof makeFmt>[0]) => makeFmt(locale, "Europe/London", () => NOW);
    expect(of("en-US").list(["Maya", "Jonas"])).toBe("Maya, Jonas");
    expect(of("zh-CN").list(["Maya", "Jonas"])).toBe("Maya、Jonas");
    expect(of("ar-EG").list(["Maya", "Jonas"])).toBe("⁨Maya⁩، ⁨Jonas⁩");
    expect(of("zh-CN").dayTime(NOW)).toBe("11月17日周二 09:40");
    expect(of("ar-EG").dayTime(NOW)).toBe("الثلاثاء 17 نوفمبر، 9:40 ص");
  });
});

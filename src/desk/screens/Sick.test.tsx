/**
 * "I'm off sick", E26-E29: which question the sheet asks, from the person's own
 * open report, and what it says after, from what the server wrote. The views
 * are rendered from known answers; the reads run on the typed fake.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import type { DeskDoor } from "../door.ts";
import { DeskProvider } from "../env.tsx";
import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import type { Row } from "../wire.ts";
import { backTodayDay } from "./home/model.ts";
import { SickBody, sickTitle, type SickHandlers, type SickView } from "./sick/SickSheet.tsx";
import { displacedOn, extendCode, isGermanPolicy, openReport, sheetMode, toldBy } from "./sick/model.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const TODAY = "2026-11-17";
const door = (viewer: string) => new FakeDoor({ world, viewer });
const none: SickHandlers = { pick: () => {}, send: () => {}, back: () => {}, still: () => {}, retry: () => {} };

const html = (node: ReactNode, on: DeskDoor = door("maya")) =>
  renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: on }}>{node}</DeskProvider>
    </I18nProvider>,
  ).replace(/<!-- -->/g, "");
const words = (node: ReactNode) =>
  html(node)
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
const body = (view: SickView) => words(<SickBody view={view} busy={false} errId="e" on={none} />);

const report = (first_day: string, last_day: string, more: Partial<Row> = {}): Row => ({ id: 5, status: "reported", first_day, last_day, updated_at: "2026-11-17T07:12:00.000Z", ...more });

describe("which question the sheet asks", () => {
  it("E26 with no open report, today's report on its day, E28 from the morning after (P1b-F16)", () => {
    expect(sheetMode(null, TODAY).kind).toBe("report");
    expect(sheetMode(report(TODAY, TODAY), TODAY).kind).toBe("today");
    expect(sheetMode(report("2026-11-16", "2026-11-16"), TODAY).kind).toBe("still");
    // Reported on Friday, asked on Monday: still the same report.
    expect(sheetMode(report("2026-11-13", "2026-11-13"), TODAY).kind).toBe("still");
  });

  it("an open report is a `reported` one that has begun; an ended one is `closed`", () => {
    expect(openReport([report("2026-11-16", "2026-11-16", { status: "closed" })], TODAY)).toBeNull();
    expect(openReport([report("2026-11-18", "2026-11-18")], TODAY)).toBeNull();
    expect(openReport([report("2026-11-10", "2026-11-10", { id: 1 }), report("2026-11-16", "2026-11-16", { id: 2 })], TODAY)?.id).toBe(2);
  });

  it("Felix's open report on the sample is today's", async () => {
    const rows = await door("felix").rows("leave_requests", { where: { and: [{ column: "employee_id", op: "eq", value: "felix" }, { column: "status", op: "eq", value: "reported" }] } });
    const open = openReport(rows, TODAY);
    expect(open?.id).toBe("LR-1454");
    expect(sheetMode(open, TODAY).kind).toBe("today");
  });
});

describe("who was told is the server's word (P1b-F9, S22 a/b)", () => {
  it("reads `told` from the event of that kind, the manager first", () => {
    expect(toldBy([{ id: 1, kind: "sick-reported", data: { told: ["hr"] } }], "sick-reported")).toBe("hr");
    expect(toldBy([{ id: 1, kind: "sick-reported", data: JSON.stringify({ told: ["hr", "manager"] }) }], "sick-reported")).toBe("manager");
    expect(toldBy([{ id: 1, kind: "sick-reported", data: { told: ["next-up"] } }], "sick-reported")).toBe("other");
    expect(toldBy([{ id: 1, kind: "sick-ended", data: { told: ["manager"] } }], "sick-reported")).toBeNull();
    expect(toldBy([{ id: 1, kind: "sick-reported", data: { units: 1000 } }], "sick-reported")).toBeNull();
    expect(toldBy([{ id: 1, kind: "sick-reported", data: "not json" }], "sick-reported")).toBeNull();
  });

  it("E27 names the manager or HR only when told, and makes no claim without it", () => {
    expect(body({ kind: "sent", told: "manager", german: false, place: "Sheffield" })).toContain("We've told your manager you're not in today.");
    expect(body({ kind: "sent", told: "hr", german: false, place: null })).toContain("We've told HR you're not in today.");
    const plain = body({ kind: "sent", told: null, german: false, place: null });
    expect(plain).toContain("Your report is in.");
    expect(plain).not.toContain("told");
  });

  it("E26 promises no one by name before it is sent", () => {
    const shown = body({ kind: "report", picked: false, pickErr: false });
    expect(shown).toContain("I'm off sick today");
    expect(shown).not.toContain("manager");
  });
});

describe("E26: two taps, nothing to fill in", () => {
  it("starts unpicked, on the pick, with no field of any kind", () => {
    const out = html(<SickBody view={{ kind: "report", picked: false, pickErr: false }} busy={false} errId="e" on={none} />);
    expect(out).toContain('aria-pressed="false"');
    expect(out).toMatch(/aria-pressed="false" data-autofocus=""/);
    expect(out).not.toMatch(/<(input|textarea|select)/);
  });

  it("asks for the tap first, as a warning tied to Send", () => {
    const out = html(<SickBody view={{ kind: "report", picked: false, pickErr: true }} busy={false} errId="e" on={none} />);
    expect(out).toContain('aria-describedby="e"');
    expect(out).toContain('id="e" role="alert" class="pd-sk-err"');
    expect(words(<SickBody view={{ kind: "report", picked: false, pickErr: true }} busy={false} errId="e" on={none} />)).toContain("Tap “I'm off sick today” first.");
  });

  it("picked, it is pressed", () => {
    expect(html(<SickBody view={{ kind: "report", picked: true, pickErr: false }} busy={false} errId="e" on={none} />)).toContain('aria-pressed="true"');
  });
});

describe("E27 and E29", () => {
  it("a German policy names the doctor's note under the place (comp 956)", () => {
    const shown = body({ kind: "sent", told: "manager", german: true, place: "Hamburg" });
    expect(shown).toContain("Hamburg");
    expect(shown).toContain("You may need a doctor's note from day 4.");
    expect(body({ kind: "sent", told: "manager", german: false, place: "Sheffield" })).not.toContain("doctor");
    expect(isGermanPolicy({ id: 1, preset: "germany" })).toBe(true);
    expect(isGermanPolicy({ id: 1, preset: "england-wales" })).toBe(false);
    expect(isGermanPolicy(null)).toBe(false);
  });

  it("E29 is a success that names the day, and the certificate on a German policy (P1b-F15)", () => {
    const shown = body({ kind: "onleave", told: "manager", german: false, day: TODAY });
    expect(shown).toContain("Tue 17 Nov was booked as time off. HR can give it back to your balance.");
    expect(shown).toContain("Get well soon.");
    expect(html(<SickBody view={{ kind: "onleave", told: null, german: false, day: TODAY }} busy={false} errId="e" on={none} />)).toContain("pd-sk-pos");
    expect(body({ kind: "onleave", told: null, german: true, day: TODAY })).toContain("once they have a doctor's certificate");
    expect(sickTitle({ kind: "onleave", told: null, german: false, day: TODAY })).toBe("sick.onleave.title");
  });

  it("a landed-on day is a displaced day the server stored, not yet handed back", () => {
    const days: Row[] = [
      { id: 1, day: TODAY, state: "displaced", returned_at: null },
      { id: 2, day: TODAY, state: "displaced", returned_at: "2026-11-18T10:00:00Z" },
      { id: 3, day: "2026-11-18", state: "displaced", returned_at: null },
      { id: 4, day: TODAY, state: "reported", returned_at: null },
    ];
    expect(displacedOn(days, TODAY).map((d) => d.id)).toEqual([1]);
  });
});

describe("E28: still off?", () => {
  it("asks for the day's planning, by whoever the report told", () => {
    expect(body({ kind: "still", told: "manager", done: null })).toContain("Tell us so your manager can plan the day.");
    expect(body({ kind: "still", told: null, done: null })).toContain("Tell us so the day can be planned.");
    expect(body({ kind: "still", told: null, done: null })).toContain("Back today");
  });

  it("after Still off, says who heard, or only that today is added", () => {
    expect(body({ kind: "still", told: null, done: "manager" })).toContain("Thanks. We've told your manager you're still off today.");
    expect(body({ kind: "still", told: "manager", done: "done" })).toContain("Thanks. Today is on your report now.");
  });

  it("reads a one-day-at-a-time refusal by its field code", () => {
    expect(extendCode({ fields: { day: { code: "one-at-a-time" } } })).toBe("one-at-a-time");
    expect(extendCode({})).toBeNull();
  });
});

describe("Back today on a report's first day keeps that day (S15z)", () => {
  it("ends on the report's first day when it began today, so today stays a sick day", () => {
    expect(backTodayDay({ id: 1, first_day: TODAY }, TODAY)).toBe(TODAY);
  });

  it("says so in every language", async () => {
    const { makeDeskT } = await import("../i18n/index.ts");
    expect(makeDeskT("en-US")("sick.back.firstDay")).toBe("Today stays as a sick day. If you worked it, ask HR or your manager to correct it.");
    for (const locale of ["de-DE", "fr-FR", "cs-CZ", "da-DK", "zh-CN", "zh-TW", "ar-EG"] as const) expect(makeDeskT(locale)("sick.back.firstDay"), locale).not.toBe(makeDeskT("en-US")("sick.back.firstDay"));
  });
});

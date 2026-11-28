/**
 * The weekly team note on the desk (M18, S53, S54): which rows are notes and
 * of which week, the two halves as the mail puts them, and "Mark as read" on
 * the notices route.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { FakeDoor, type FakeWorld } from "../../../demo/sampleDoor.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import type { DeskDoor } from "../../door.ts";
import { DeskProvider } from "../../env.tsx";
import { makeDeskT } from "../../i18n/index.ts";
import type { LeaveQueueLine, LeaveTeamLine } from "../../leave.ts";
import { nextMondayOf, weeklyAway, weeklyNotes, weeklyWaiting, type WeeklyNote } from "./model.ts";
import { markWeeklyRead, readWeekly, readWeeklyAway } from "./reads.ts";
import { WeeklyCard, WeeklyNotes } from "./Weekly.tsx";

const world = JSON.parse(readFileSync(new URL("../../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const drawn = (node: ReactNode) =>
  renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: new FakeDoor({ world, viewer: "maya" }) }}>{node}</DeskProvider>
    </I18nProvider>,
  )
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'");

const row = (id: string, more: Record<string, unknown> = {}) => ({ id, employee_id: "7", kind: "weekly", request_id: null, step: null, reason: "manager", post_key: `weekly:week-2026-11-30:-:7:manager`, read_at: null, at: "2026-11-27T06:10:00Z", ...more });
const NOTE: WeeklyNote = { id: "w1", from: "2026-11-30", to: "2026-12-06" };
const queueLine = (id: string, first: string, last: string, units: number): LeaveQueueLine => ({ id, as: "manager", status: "pending", step: 1, name: "Alice", first_day: first, last_day: last, first_part: "full", last_part: "full", units, updated_at: null, may: [], label: "Time off" });
const day = (d: string, parts: string[], state = "approved"): LeaveTeamLine["days"][number] => ({ day: d, parts, state, type: { id: "1", code: "annual" } });

describe("which notices are weekly notes, and of which week", () => {
  it("takes the week from the note's key, unread notes only, newest week first", () => {
    const notes = weeklyNotes([row("a", { post_key: "weekly:week-2026-11-23:-:7:manager" }), row("b"), row("c", { read_at: "2026-11-28T08:00:00Z" }), row("d", { kind: "asked" })], "Europe/London");
    expect(notes).toEqual([
      { id: "b", from: "2026-11-30", to: "2026-12-06" },
      { id: "a", from: "2026-11-23", to: "2026-11-29" },
    ]);
  });

  it("without a key, the week after the day it was written on the person's clock", () => {
    expect(nextMondayOf("2026-11-27")).toBe("2026-11-30");
    expect(nextMondayOf("2026-11-30")).toBe("2026-12-07");
    expect(nextMondayOf("2026-12-06")).toBe("2026-12-07");
    // Friday 06:10 in Kiritimati is still Thursday in UTC: the note is about the week after the Friday.
    expect(weeklyNotes([row("k", { post_key: null, at: "2026-11-26T16:10:00Z" })], "Pacific/Kiritimati")).toEqual([{ id: "k", from: "2026-11-30", to: "2026-12-06" }]);
  });
});

describe("the away half: My team's answer for the week, as the note says it", () => {
  const lines: LeaveTeamLine[] = [
    { person: "12", name: "Bob", days: [day("2026-12-03", ["am", "pm"]), day("2026-12-04", ["am"]), day("2026-12-02", ["am", "pm"], "pending")] },
    { person: "11", name: "Alice", days: [day("2026-11-30", ["am", "pm"]), day("2026-12-01", ["am", "pm"]), { day: "2026-12-03", parts: ["pm"], label: "Away" }] },
    { person: "40", name: "Hana", days: [day("2026-12-01", ["am", "pm"])] },
    { person: "13", name: "Sam", sample: true, days: [day("2026-12-01", ["am", "pm"])] },
    { person: "14", name: "Ada", days: [day("2026-12-01", ["am", "pm"], "pending")] },
  ];

  it("lists direct reports only, booked days only, by name, every type alike, runs kept apart", () => {
    expect(weeklyAway(lines, new Set(["11", "12", "13", "14"]))).toEqual([
      { id: "11", name: "Alice", runs: [{ first: "2026-11-30", last: "2026-12-01", part: null }, { first: "2026-12-03", last: "2026-12-03", part: "pm" }] },
      { id: "12", name: "Bob", runs: [{ first: "2026-12-03", last: "2026-12-03", part: null }, { first: "2026-12-04", last: "2026-12-04", part: "am" }] },
    ]);
  });

  it("joins whole days in a row, and starts again after a gap or a half day", () => {
    const run = weeklyAway([{ person: "1", name: "A", days: [day("2026-11-30", ["am", "pm"]), day("2026-12-01", ["am", "pm"]), day("2026-12-03", ["am", "pm"]), day("2026-12-04", ["pm"]), day("2026-12-05", ["am", "pm"])] }], new Set(["1"]));
    expect(run[0]!.runs).toEqual([
      { first: "2026-11-30", last: "2026-12-01", part: null },
      { first: "2026-12-03", last: "2026-12-03", part: null },
      { first: "2026-12-04", last: "2026-12-04", part: "pm" },
      { first: "2026-12-05", last: "2026-12-05", part: null },
    ]);
  });

  it("reads the week through the team door, and keeps HR's whole company out of a manager's note", async () => {
    const team = vi.fn(async () => lines);
    const rows = vi.fn(async () => [{ id: "11", manager_id: "7" }, { id: "12", manager_id: 7 }, { id: "40", manager_id: "9" }, { id: "7", manager_id: "7" }]);
    const door = { leave: { team }, rows } as unknown as DeskDoor;
    expect((await readWeeklyAway(door, NOTE, "7")).map((one) => one.name)).toEqual(["Alice", "Bob"]);
    expect(team).toHaveBeenCalledWith("2026-11-30", "2026-12-06");
  });
});

describe("the queue half", () => {
  it("counts as the badge does, and lists each request by its days alone", () => {
    const waiting = weeklyWaiting({ lines: [queueLine("1", "2026-12-02", "2026-12-04", 3000)], badge: "1" });
    expect(waiting).toEqual({ count: "1", lines: [{ id: "1", first: "2026-12-02", last: "2026-12-04", units: 3000 }] });
    expect(weeklyWaiting({ lines: [], badge: null }).count).toBe("0");
  });
});

describe("on the desk", () => {
  it("reads this person's unread weekly notices, and marks one read on the notices route", async () => {
    const rows = vi.fn(async () => [row("w1")]);
    expect(await readWeekly({ rows } as unknown as DeskDoor, "7", "Europe/London")).toEqual([NOTE]);
    expect(rows).toHaveBeenCalledWith("notices", { where: { and: [{ column: "employee_id", op: "eq", value: "7" }, { column: "kind", op: "eq", value: "weekly" }, { column: "read_at", op: "is_null" }] } });

    const noticeRead = vi.fn(async () => ({ ok: true as const, value: { id: "w1", read_at: "2026-11-28T09:00:00.000Z" } }));
    expect(await markWeeklyRead({ leave: { noticeRead } as unknown as DeskDoor["leave"] }, NOTE)).toEqual({ at: Date.parse("2026-11-28T09:00:00.000Z") });
    expect(noticeRead).toHaveBeenCalledWith("w1");
    const refused = vi.fn(async () => ({ ok: false as const, refusal: { code: "NOT_FOUND" } }));
    expect(await markWeeklyRead({ leave: { noticeRead: refused } as unknown as DeskDoor["leave"] }, NOTE)).toBeNull();
  });

  it("lists a note as a row of Needs you, with its week", () => {
    const html = drawn(<WeeklyNotes notes={[NOTE]} managerId="7" queue={null} onQueueRetry={() => {}} today="2026-11-28" />);
    expect(html).toContain("Your weekly team note");
    expect(html).toContain("Week of Mon 30 Nov – Sun 6 Dec");
  });

  it("opens to what waits, then who is away next week, then why it came: no type, no name in the queue half", () => {
    const html = drawn(<WeeklyCard note={NOTE} managerId="7" queue={{ lines: [queueLine("1", "2026-12-02", "2026-12-04", 3000)], nextCursor: null, badge: "1" }} onQueueRetry={() => {}} today="2026-11-28" readOn={null} busy={false} onRead={() => {}} />);
    expect(html).toContain("Decisions waiting · 1");
    expect(html).toContain("Time off · Wed 2 Dec – Fri 4 Dec · 3 days");
    expect(html).toContain("Away next week · Mon 30 Nov – Sun 6 Dec");
    expect(html).toContain("It says who is away, never why.");
    expect(html).toContain("Open the queue");
    expect(html).toContain("Mark as read");
    expect(html).not.toContain("Alice");
    expect(html).not.toMatch(/annual|Annual/);
  });

  it("says the queue is clear, and drops the button once read", () => {
    const html = drawn(<WeeklyCard note={NOTE} managerId="7" queue={{ lines: [], nextCursor: null, badge: null }} onQueueRetry={() => {}} today="2026-12-01" readOn={Date.parse("2026-12-01T09:00:00Z")} busy={false} onRead={() => {}} />);
    expect(html).toContain("Queue clear. Nothing waits for you.");
    expect(html).toContain("Away that week · Mon 30 Nov – Sun 6 Dec");
    expect(html).toContain("Marked as read on Tue 1 Dec.");
    expect(html).not.toContain("Mark as read<");
    expect(html).not.toContain("Open the queue");
  });

  it("has every word in every language, the halves in the engine's own words", () => {
    for (const tag of ["de-DE", "fr-FR", "cs-CZ", "da-DK", "zh-CN", "zh-TW", "ar-EG"] as const) {
      const t = makeDeskT(tag);
      expect(t("home.weekly.why"), tag).not.toBe(makeDeskT("en-US")("home.weekly.why"));
    }
    expect(makeDeskT("de-DE")("home.weekly.queueClear")).toBe("Nichts offen. Keine Entscheidung wartet auf Sie.");
    expect(makeDeskT("zh-CN")("home.weekly.why")).toContain("您");
    expect(makeDeskT("zh-CN")("home.weekly.why")).not.toContain("你");
  });
});

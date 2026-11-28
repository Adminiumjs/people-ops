/**
 * My time off and the balance panel, E30-E33: which group a request sits in,
 * its pill and story from the stored state and events, the moves still open to
 * it, and each year's lots from the server's figures.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import { DeskProvider } from "../env.tsx";
import type { LeaveQuote, LeaveStanding } from "../leave.ts";
import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import type { Row } from "../wire.ts";
import { RequestRow } from "./TimeOff.tsx";
import { YearSection } from "./timeoff/BalanceSheet.tsx";
import { groupsOf, movesOf, panelOf, pillOf, storyOf, wroteOf } from "./timeoff/model.ts";
import { changeAskOf, overlapsItself, readMyTimeOff } from "./timeoff/reads.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const TODAY = "2026-11-17";
const door = (viewer: string) => new FakeDoor({ world, viewer });
const words = (node: ReactNode, viewer = "maya") =>
  renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: door(viewer) }}>{node}</DeskProvider>
    </I18nProvider>,
  )
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .replace(/ ([,.])/g, "$1")
    .trim();

const req = (more: Partial<Row>): Row => ({ id: 9, number: 1456, employee_id: "maya", leave_type_id: "annual", status: "pending", step: 1, first_day: "2026-12-22", last_day: "2026-12-24", units: 3000, proposal_first_day: null, updated_at: "2026-11-17T09:40:00Z", ...more });
const ev = (kind: string, more: Partial<Row> = {}): Row => ({ id: kind, request_id: 9, kind, as_role: null, at: "2026-11-10T09:00:00Z", data: null, ...more });

describe("E30: the groups and pills", () => {
  it("Maya's sample: one upcoming, the rest past or closed", async () => {
    const standing = await door("maya").standing();
    if (standing.state !== "linked") throw new Error("unlinked");
    const mine = await readMyTimeOff(door("maya"), standing.me);
    const { upcoming, past } = groupsOf(mine.requests, TODAY);
    expect(upcoming.map((r) => r.id)).toEqual(["LR-1434"]);
    expect(past.length).toBe(mine.requests.length - 1);
    expect(mine.events.length).toBeGreaterThan(0);
  });

  it("a cancelled future request is closed, not upcoming (P1b-F21)", () => {
    const { upcoming, past } = groupsOf([req({ status: "cancelled" })], TODAY);
    expect([upcoming.length, past.length]).toEqual([0, 1]);
  });

  it("pills are the stored state; sickness reads Reported, even once ended", () => {
    expect(pillOf(req({}), TODAY)).toBe("pending");
    expect(pillOf(req({ status: "approved" }), TODAY)).toBe("approved");
    expect(pillOf(req({ status: "approved", first_day: "2026-10-01", last_day: "2026-10-02" }), TODAY)).toBe("taken");
    expect(pillOf(req({ status: "approved", proposal_first_day: "2026-12-28", proposal_last_day: "2026-12-30" }), TODAY)).toBe("change");
    // S23: a proposal to give it up is a first day with no last.
    expect(pillOf(req({ status: "approved", proposal_first_day: "2026-12-22" }), TODAY)).toBe("giveUp");
    expect(pillOf(req({ status: "closed" }), TODAY)).toBe("reported");
    expect(pillOf(req({ status: "declined" }), TODAY)).toBe("declined");
  });
});

describe("the story is the server's events, by role", () => {
  it("names who acted by their part, never a name it can't read", () => {
    const story = storyOf(req({ status: "approved" }), [ev("asked"), ev("approved", { as_role: "manager", at: "2026-11-11T09:00:00Z" })], TODAY);
    expect(story.map((s) => [s.kind, s.key, s.who])).toEqual([
      ["done", "timeoff.ev.asked", undefined],
      ["done", "timeoff.ev.approved", "manager"],
      ["future", "timeoff.ev.off", undefined],
    ]);
  });

  it("waits at step 2 for HR", () => {
    const story = storyOf(req({ step: 2 }), [ev("asked"), ev("step-approved", { as_role: "manager" })], TODAY);
    expect(story.slice(-2).map((s) => s.key)).toEqual(["timeoff.ev.waitingHr", "timeoff.ev.booked"]);
  });

  it("E33: shows what the decider wrote, and no suggested days (P1b-F20)", () => {
    const declined = req({ status: "declined" });
    const events = [ev("asked"), ev("declined", { as_role: "manager", data: JSON.stringify({ note: "Studio launch lands that week." }) })];
    expect(wroteOf(declined, events)).toEqual({ who: "manager", words: "Studio launch lands that week." });
    const shown = words(<RequestRow row={declined} mine={{ requests: [declined], events, types: [{ id: "annual", code: "annual", name: "Annual leave" }] }} today={TODAY} onMoved={() => {}} open />);
    expect(shown).toContain("Declined by your manager");
    expect(shown).toContain("Your manager wrote");
    expect(shown).toContain("Studio launch lands that week.");
    expect(shown).not.toContain("Suggested");
  });
});

describe("E31: the moves on offer", () => {
  it("cancel while nobody has decided, at either step (P1b-F10)", () => {
    expect(movesOf(req({}), TODAY, "annual")).toEqual(["cancel"]);
    expect(movesOf(req({ step: 2 }), TODAY, "annual")).toEqual(["cancel"]);
  });

  it("change the days before approved leave starts; back early once it has (P1b-F11, F14)", () => {
    expect(movesOf(req({ status: "approved" }), TODAY, "annual")).toEqual(["change", "giveUp"]);
    expect(movesOf(req({ status: "approved", first_day: "2026-11-16", last_day: "2026-11-20" }), TODAY, "annual")).toEqual(["back"]);
    expect(movesOf(req({ status: "approved", first_day: "2026-11-16", last_day: TODAY }), TODAY, "annual")).toEqual([]);
    expect(movesOf(req({ status: "approved", proposal_first_day: "2026-12-28" }), TODAY, "annual")).toEqual([]);
    expect(movesOf(req({ status: "reported" }), TODAY, "sick")).toEqual([]);
  });

  it("draws the moves, and the waiting line while a change is asked", () => {
    const types = [{ id: "annual", code: "annual", name: "Annual leave" }];
    const pending = req({});
    expect(words(<RequestRow row={pending} mine={{ requests: [pending], events: [ev("asked")], types }} today={TODAY} onMoved={() => {}} open />)).toContain("Cancel request");
    const asked = req({ status: "approved", proposal_first_day: "2026-12-28", proposal_last_day: "2026-12-30" });
    const shown = words(<RequestRow row={asked} mine={{ requests: [asked], events: [ev("asked"), ev("change-asked")], types }} today={TODAY} onMoved={() => {}} open />);
    expect(shown).toContain("Waiting for a decision. Your days stay booked until then.");
    expect(shown).toContain("Change asked");
    expect(shown).toContain("You asked for a change");
  });

  it("asks to give up approved leave that hasn't started (S23), and waits with the days booked", () => {
    const types = [{ id: "annual", code: "annual", name: "Annual leave" }];
    const booked = req({ status: "approved" });
    expect(words(<RequestRow row={booked} mine={{ requests: [booked], events: [ev("asked"), ev("approved", { as_role: "manager" })], types }} today={TODAY} onMoved={() => {}} open />)).toContain("Ask to cancel");
    const asked = req({ status: "approved", proposal_first_day: "2026-12-22" });
    const events = [ev("asked"), ev("approved", { as_role: "manager" }), ev("cancel-asked", { at: "2026-11-12T09:00:00Z" })];
    expect(movesOf(asked, TODAY, "annual")).toEqual([]);
    const shown = words(<RequestRow row={asked} mine={{ requests: [asked], events, types }} today={TODAY} onMoved={() => {}} open />);
    expect(shown).toContain("Cancel asked");
    expect(shown).toContain("You asked to cancel");
    expect(shown).toContain("You asked to cancel this. Your days stay booked until it's decided.");
    expect(shown).not.toContain("Ask to cancel");
    const kept = req({ status: "approved" });
    const said = [...events, ev("cancel-declined", { as_role: "manager", at: "2026-11-13T09:00:00Z", data: JSON.stringify({ note: "We need you that week." }) })];
    expect(storyOf(kept, said, TODAY).map((s) => s.key)).toContain("timeoff.ev.cancelDeclined");
    expect(wroteOf(kept, said)).toEqual({ who: "manager", words: "We need you that week." });
  });

  it("the change's count lets the request's own days go; an engine that doesn't says so (S22 h)", () => {
    const row = req({ status: "approved" });
    expect(changeAskOf(row, "2026-12-23", "2026-12-28")).toEqual({ employee_id: "maya", leave_type_id: "annual", first_day: "2026-12-23", last_day: "2026-12-28", first_part: "full", last_part: "full" });
    const overlap = (day: string): LeaveQuote => ({ days: "0", skipped: [], balanceBefore: null, balanceAfter: null, shortBy: null, year: null, deciders: [], refusal: { code: "LEAVE_OVERLAP", message: "", details: { day } } });
    expect(overlapsItself(overlap("2026-12-23"), row)).toBe(true);
    expect(overlapsItself(overlap("2027-01-04"), row)).toBe(false);
  });
});

describe("E32: why is my balance this?", () => {
  const standing: LeaveStanding = {
    asOf: TODAY,
    types: [
      {
        typeId: "7",
        code: "annual",
        years: [
          { year: 2026, opened: true, granted: 28000, carried: 0, restored: 3000, taken: 25000, booked: 0, pending: 0, lapsed: 0, overdraft: 0, left: 3000 },
          { year: 2027, opened: false, granted: 28000, carried: 0, restored: 0, taken: 0, booked: 5000, pending: 0, lapsed: 0, overdraft: 0, left: 23000 },
        ],
        lots: [
          { tier: "extra", from: "2026-01-01", until: "2027-03-31", state: "open", amount: 8000, used: 5000, left: 3000, virtual: false },
          { tier: "statutory", from: "2026-01-01", until: "2026-12-31", state: "open", amount: 20000, used: 20000, left: 0, virtual: false },
          { tier: null, from: "2027-01-01", until: null, state: "open", amount: 28000, used: 5000, left: 23000, virtual: true },
        ],
      },
    ],
  };

  it("lists each year's lots with the server's own end date, and 'From' for a year ahead (P1b-F17)", () => {
    const panels = panelOf(standing);
    expect(panels.map((p) => [p.year, p.lots.length])).toEqual([
      [2026, 2],
      [2027, 1],
    ]);
    const now = words(<YearSection panel={panels[0]!} />);
    expect(now).toContain("Annual leave 2026");
    expect(now).toContain("Extra days for 2026");
    expect(now).toContain("usable to Wed 31 Mar 2027");
    expect(now).toContain("−25 days");
    expect(now).toContain("This includes 3 days that came back to your balance.");
    const next = words(<YearSection panel={panels[1]!} />);
    expect(next, next).toContain("From Fri 1 Jan 2027, with no end date");
    expect(next).toContain("23 days");
  });
});

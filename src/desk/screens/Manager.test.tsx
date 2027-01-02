/**
 * The manager's side, T06: the queue's parts, which verb a decision is, the
 * places a choice on Contested days leaves, the team's days and a cover's
 * name, on stubbed door answers. The same reads against the real routes are
 * `contract/desk-manager.contract.test.ts`.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import type { DeskDoor } from "../door.ts";
import { DeskProvider } from "../env.tsx";
import type { ContestedApplied, ContestedDecisions, ContestedPreview, LeaveCard, LeaveDoorCard, LeaveQueueLine, LeaveTeamLine } from "../leave.ts";
import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import { badgeOf, cardView, cellOf, chipOf, contestedPlan, daysUntil, giveBackOf, limitDays, monthBand, outcomeOf, overfills, placesLeft, proposalKind, queueGroups, runsOf, stateKeyOf, teamWindow } from "./manager/model.ts";
import { makeDeskT } from "../i18n/index.ts";
import { QueueRow } from "./manager/parts.tsx";
import { applyContested, coverName, decideCard, moveKindOf, readCard, readCovers, readQueue, withdrawCard } from "./manager/reads.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const TODAY = "2026-11-17";
const STAMP = "2026-11-17T09:40:00.000Z";

const line = (over: Partial<LeaveQueueLine> = {}): LeaveQueueLine => ({ id: "1", as: "manager", status: "pending", step: null, name: "Dana Okafor", first_day: "2026-12-14", last_day: "2026-12-18", first_part: "full", last_part: "full", units: 5000, updated_at: STAMP, may: ["approve", "decline"], ...over });
const card = (over: Partial<LeaveDoorCard> = {}): LeaveDoorCard => ({ ...line(), fits: true, as: "manager", ...over }) as LeaveDoorCard;
const after = (status: LeaveCard["status"], step: number | null = null): LeaveCard => ({ id: "1", status, step, first_day: null, last_day: null, first_part: null, last_part: null, units: 0, proposal_first_day: null, proposal_last_day: null, updated_at: STAMP });

describe("the queue", () => {
  it("draws what moved up first, then covering, the person's own team and HR's", () => {
    const lines = [line({ id: "a", as: "hr" }), line({ id: "b", as: "manager" }), line({ id: "c", as: "cover" }), line({ id: "d", as: "next-up" }), line({ id: "e", as: "manager" })];
    expect(queueGroups(lines).map((g) => [g.group, g.lines.map((l) => l.id)])).toEqual([
      ["next-up", ["d"]],
      ["cover", ["c"]],
      ["manager", ["b", "e"]],
      ["hr", ["a"]],
    ]);
  });

  it("shows no badge at none, and the server's own count otherwise", () => {
    expect([badgeOf(undefined), badgeOf("0"), badgeOf("3"), badgeOf("99+")]).toEqual([null, null, "3", "99+"]);
  });

  it("names a change, back early, a proposal to give it up (S23) and a second step", () => {
    const proposal = { first_day: "2026-12-14", last_day: "2026-12-15", first_part: "full", last_part: "full" };
    expect(chipOf(line({ status: "approved", proposal: { ...proposal, first_day: "2026-12-21", last_day: "2026-12-22" } }), TODAY)).toBe("change");
    // Same first day, an earlier last, on leave that has begun: back early.
    expect(chipOf(line({ status: "approved", first_day: "2026-11-16", last_day: "2026-11-20", proposal: { ...proposal, first_day: "2026-11-16", last_day: "2026-11-17" } }), TODAY)).toBe("back");
    // The same shape before it starts is a change of dates.
    expect(chipOf(line({ status: "approved", proposal }), TODAY)).toBe("change");
    expect(chipOf(line({ status: "approved", proposal: { ...proposal, cancel: true } }), TODAY)).toBe("cancel");
    expect(chipOf(line({ step: 2 }), TODAY)).toBe("step2");
    expect(chipOf(line(), TODAY)).toBeNull();
  });

  it("reads two pages and keeps the first page's badge", async () => {
    const pages: Record<string, { data: LeaveQueueLine[]; nextCursor: string | null; badge?: string }> = { "": { data: [line({ id: "1" })], nextCursor: "p2", badge: "3" }, p2: { data: [line({ id: "2" })], nextCursor: "p3" } };
    const door = { leave: { queue: (cursor?: string | null) => Promise.resolve(pages[cursor ?? ""]!) } } as unknown as DeskDoor;
    await expect(readQueue(door)).resolves.toEqual({ lines: [line({ id: "1" }), line({ id: "2" })], nextCursor: "p3", badge: "3" });
  });

  it("draws a line with its type, its days and its chip; a hidden type reads Time off", () => {
    const html = (node: ReactNode) =>
      renderToString(
        <I18nProvider>
          <DeskProvider env={{ door: new FakeDoor({ world, viewer: "jonas" }) }}>{node}</DeskProvider>
        </I18nProvider>,
      )
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ");
    const typed = html(<QueueRow line={line({ type: { id: "annual", code: "annual" }, step: 2 })} types={[{ id: "annual", name: "Annual leave" }]} today={TODAY} />);
    expect(typed).toContain("Dana Okafor");
    expect(typed).toContain("Annual leave");
    expect(typed).toContain("5 days");
    expect(typed).toContain("Second approval");
    expect(html(<QueueRow line={line({ label: "Time off" })} types={[]} today={TODAY} />)).toContain("Time off");
  });
});

describe("the card", () => {
  it("is the person's own, a decision, a change, a withdrawal, or decided", () => {
    expect(cardView(card({ as: "person" }))).toBe("own");
    expect(cardView(card())).toBe("decide");
    expect(cardView(card({ may: ["approve-change", "decline-change", "withdraw"] }))).toBe("change");
    expect(cardView(card({ status: "approved", may: ["withdraw"] }))).toBe("withdraw");
    expect(cardView(card({ status: "approved", may: [] }))).toBe("decided");
  });

  it("gives back a sick report's booked days once, and asks for the certificate only where the rules do (LV1)", async () => {
    const report = card({ as: "hr", status: "closed", first_day: "2026-11-10", last_day: "2026-11-11", may: ["withdraw", "confirm-return"] });
    const day = (id: number, on: string, returned_at: string | null = null) => ({ id, employee_id: 7, day: on, state: "displaced", returned_at });
    const days = [day(1, "2026-11-10"), day(2, "2026-11-11", STAMP), day(3, "2026-11-12"), { ...day(4, "2026-11-10"), state: "approved" }];
    expect(giveBackOf(report, days, true)).toEqual({ ids: [1], open: ["2026-11-10"], given: ["2026-11-11"], certificate: true });
    expect(giveBackOf(report, [day(3, "2026-11-12")], false)).toBeNull();
    const doorOf = (preset: string, certificate_on: string | null, may = report.may) =>
      ({
        leave: { card: () => Promise.resolve({ ...report, may }) },
        row: (table: string) => Promise.resolve({ leave_requests: { id: 1, employee_id: 7 }, employees: { id: 7, location_id: 2 }, locations: { id: 2, policy_group_id: 3 }, policy_groups: { id: 3, preset } }[table]),
        rows: (table: string) => Promise.resolve(table === "leave_days" ? days : table === "sick_records" ? [{ id: 9, request_id: 1, certificate_on }] : []),
      }) as unknown as DeskDoor;
    expect((await readCard(doorOf("germany", null), "1")).back?.certificate).toBe(true);
    expect((await readCard(doorOf("germany", "2026-11-12"), "1")).back?.certificate).toBe(false);
    expect((await readCard(doorOf("britain", null), "1")).back?.certificate).toBe(false);
    expect((await readCard(doorOf("germany", null, ["withdraw"]), "1")).back).toBeNull();
  });

  it("reads the state the server set: a first step of two stays pending", () => {
    expect(outcomeOf("decide", "approved", after("pending", 2))).toBe("step");
    expect(outcomeOf("decide", "approved", after("approved"))).toBe("approved");
    expect(outcomeOf("decide", "declined", after("declined"))).toBe("declined");
    expect(outcomeOf("cancel", "approved", after("cancelled"))).toBe("cancelApproved");
    expect(outcomeOf("cancel", "declined", after("approved"))).toBe("kept");
    expect(outcomeOf("back", "approved", after("approved"))).toBe("back");
  });

  it("sends each decision to its own verb, held to the card it was read as", async () => {
    const calls: unknown[][] = [];
    const answer = (name: string) => (...args: unknown[]) => {
      calls.push([name, ...args]);
      return Promise.resolve({ ok: true, value: after("approved") });
    };
    const door = { leave: { decide: answer("decide"), changeDecide: answer("changeDecide"), backEarlyConfirm: answer("backEarlyConfirm"), withdraw: answer("withdraw") } } as unknown as DeskDoor;
    const seen = { status: "pending", updated_at: STAMP };
    await decideCard(door, card(), "approved", null, TODAY);
    const started = { status: "approved" as const, first_day: "2026-11-16", last_day: "2026-11-20" };
    const back = card({ ...started, proposal: { first_day: "2026-11-16", last_day: "2026-11-17", first_part: "full", last_part: "full" } });
    await decideCard(door, back, "approved", "ok", TODAY);
    await decideCard(door, back, "declined", null, TODAY);
    await decideCard(door, card({ status: "approved", proposal: { first_day: "2026-12-21", last_day: "2026-12-22", first_part: "full", last_part: "full", cancel: true } }), "approved", null, TODAY);
    expect(calls).toEqual([
      ["decide", "1", "approved", null, seen],
      ["backEarlyConfirm", "1", "2026-11-17", "ok", { status: "approved", updated_at: STAMP }],
      ["changeDecide", "1", "declined", null, { status: "approved", updated_at: STAMP }],
      ["changeDecide", "1", "approved", null, { status: "approved", updated_at: STAMP }],
    ]);
    expect(moveKindOf(back, TODAY)).toBe("back");
  });

  it("reads a hidden type's card as Away, with nothing to do or the move it offers, sent back as it was said (S51 M1)", async () => {
    // A sick report, a recording or a discreet type's approval, to a manager before manager_since, a cover or the next person up.
    const away = card({ as: "next-up", status: "away", may: [], updated_at: null, label: "Time off" });
    expect(cardView(away)).toBe("decided");
    expect(cardView({ ...away, may: ["withdraw"], updated_at: STAMP })).toBe("withdraw");
    for (const tag of ["en-US", "de-DE", "ar-EG"] as const) {
      const t = makeDeskT(tag);
      expect(t(stateKeyOf("away")), tag).toBe(t("people.away"));
      expect(t(stateKeyOf("away")), tag).not.toBe(t(stateKeyOf("reported")));
    }
    expect(makeDeskT("en-US")(stateKeyOf("away"))).toBe("Away");
    const calls: unknown[][] = [];
    const door = { leave: { withdraw: (...args: unknown[]) => (calls.push(args), Promise.resolve({ ok: true, value: after("withdrawn") })) } } as unknown as DeskDoor;
    await withdrawCard(door, { ...away, may: ["withdraw"], updated_at: STAMP }, " Signed by mistake ");
    expect(calls).toEqual([["1", "Signed by mistake", { status: "away", updated_at: STAMP }]]);
  });

  it("counts the days until a withdrawn request would have started", () => {
    expect([daysUntil("2026-11-19", TODAY), daysUntil(TODAY, TODAY), daysUntil("2026-11-16", TODAY)]).toEqual([2, 0, -1]);
  });
});

describe("the team", () => {
  it("is two weeks from the Monday, with a band at each new month (P2a-F19)", () => {
    const week = teamWindow("2026-12-23");
    expect([week.from, week.to, week.days.length]).toEqual(["2026-12-21", "2027-01-03", 14]);
    expect(monthBand(week.days)).toEqual([
      { start: 0, span: 11, month: "2026-12" },
      { start: 11, span: 3, month: "2027-01" },
    ]);
  });

  it("draws a day as the server answered it: a type and its state, or Away", () => {
    const one: LeaveTeamLine = {
      person: "7",
      name: "Sana",
      days: [
        { day: "2026-12-14", parts: ["full"], state: "approved", type: { id: "1", code: "annual" } },
        { day: "2026-12-15", parts: ["am"], state: "pending", type: { id: "1", code: "annual" } },
        { day: "2026-12-16", parts: ["full"], label: "Away" },
      ],
    };
    expect(cellOf(one, "2026-12-14")).toEqual({ kind: "type", id: "1", code: "annual", waiting: false, half: false });
    expect(cellOf(one, "2026-12-15")).toEqual({ kind: "type", id: "1", code: "annual", waiting: true, half: true });
    expect(cellOf(one, "2026-12-16")).toEqual({ kind: "away", half: false });
    expect(cellOf(one, "2026-12-17")).toEqual({ kind: "off" });
    expect(runsOf(["2026-12-16", "2026-12-14", "2026-12-15", "2026-12-18"])).toEqual([
      { from: "2026-12-14", to: "2026-12-16" },
      { from: "2026-12-18", to: "2026-12-18" },
    ]);
  });
});

describe("contested days", () => {
  const row = (id: string, days: string[], over: Partial<ContestedPreview["rows"][number]> = {}): ContestedPreview["rows"][number] => ({ id, as: "manager", name: `P${id}`, status: "pending", step: null, first_day: days[0]!, last_day: days[days.length - 1]!, units: days.length * 1000, days, updated_at: `${STAMP}${id}`, fits: true, may: ["approve", "decline"], ...over });
  // Two places a day; one already taken on the 29th.
  const preview: ContestedPreview = {
    limitId: "4",
    days: [
      { day: "2026-12-28", places: 2, taken: 0, left: 2 },
      { day: "2026-12-29", places: 2, taken: 1, left: 1 },
      { day: "2026-12-30", places: 2, taken: 0, left: 2 },
    ],
    rows: [row("a", ["2026-12-28", "2026-12-29"]), row("b", ["2026-12-28"]), row("c", ["2026-12-29", "2026-12-30"]), row("d", ["2026-12-30"], { may: [] })],
    others: 1,
  };

  it("holds back only someone who would overfill one of their own days (P2a-F9)", () => {
    expect(overfills(preview, [], preview.rows[2]!)).toBeNull();
    // With A chosen the 29th is full, so C can't come; B still fits on the 28th.
    expect(overfills(preview, ["a"], preview.rows[2]!)).toBe("2026-12-29");
    expect(overfills(preview, ["a"], preview.rows[1]!)).toBeNull();
    expect(placesLeft(preview, ["a", "b"]).map((d) => d.left)).toEqual([0, 0, 2]);
  });

  it("chooses nobody by default, approves the chosen and declines only what this person may", () => {
    expect(contestedPlan(preview, [])).toEqual({ approve: [], decline: ["a", "b", "c"], seen: { a: { status: "pending", updated_at: `${STAMP}a` }, b: { status: "pending", updated_at: `${STAMP}b` }, c: { status: "pending", updated_at: `${STAMP}c` } } });
    const plan = contestedPlan(preview, ["a", "d"]);
    expect([plan.approve, plan.decline]).toEqual([["a"], ["b", "c"]]);
  });

  it("sends the approvals first with no note, then the declines with the reason", async () => {
    const sent: ContestedDecisions[] = [];
    const reply = (over: Partial<ContestedApplied>): ContestedApplied => ({ approved: [], advanced: [], declined: [], skipped: [], notDone: [], ...over });
    const door = (answers: ContestedApplied[]) => ({ leave: { contestedApply: (d: ContestedDecisions) => (sent.push(d), Promise.resolve({ ok: true, value: answers.shift()! })) } }) as unknown as DeskDoor;
    const done = await applyContested(door([reply({ approved: ["a"] }), reply({ declined: ["b", "c"] })]), preview, ["a"], "The places are taken on these days.");
    expect(sent.map((d) => [d.approve, d.decline, d.note ?? null, Object.keys(d.seen)])).toEqual([
      [["a"], [], null, ["a"]],
      [[], ["b", "c"], "The places are taken on these days.", ["b", "c"]],
    ]);
    expect(done.ok && done.declined?.declined).toEqual(["b", "c"]);
  });

  it("declines nobody while an approval waits on its second step", async () => {
    const door = { leave: { contestedApply: () => Promise.resolve({ ok: true, value: { approved: [], advanced: ["a"], declined: [], skipped: [], notDone: [] } }) } } as unknown as DeskDoor;
    const done = await applyContested(door, preview, ["a"], "Taken.");
    expect(done.ok && [done.heldDeclines, done.declined, done.approved.notDone]).toEqual([true, null, ["b", "c"]]);
  });

  it("asks about every day of the limit, at most 62", () => {
    expect(limitDays("2026-12-24", "2026-12-26")).toEqual(["2026-12-24", "2026-12-25", "2026-12-26"]);
    expect(limitDays("2026-01-01", "2026-12-31")).toHaveLength(62);
  });
});

describe("a cover", () => {
  it("leaves out the person and their own reports (Q5, P2a-F4)", async () => {
    const door = new FakeDoor({ world, viewer: "jonas" });
    const me = await door.standing();
    if (me.state !== "linked") throw new Error("unlinked");
    const facts = await readCovers(door, me.me.employee.id, TODAY);
    const reports = world.people.filter((p) => p.mgr === "jonas").map((p) => p.id);
    expect(reports.length).toBeGreaterThan(0);
    expect(facts.people.some((p) => p.id === "jonas" || reports.includes(String(p.id)))).toBe(false);
  });

  it("names a cover by the server's word, or the row it names, and otherwise nobody", () => {
    const everyone = [{ id: 9, name: "Henrik Berg" }];
    expect(coverName({ id: 1, name: "Priya Nair" }, everyone)).toBe("Priya Nair");
    expect(coverName({ id: 1, cover_employee_id: "9" }, everyone)).toBe("Henrik Berg");
    expect(coverName({ id: 1, cover_user_id: "u-9" }, everyone)).toBeNull();
  });

  it("names the cover by their row (S19)", async () => {
    const sent: unknown[] = [];
    const door = { who: () => ({ id: "u-jonas" }), leave: { coverSet: (c: unknown) => (sent.push(c), Promise.resolve({ ok: true, value: {} })) } } as unknown as DeskDoor;
    const { setCover } = await import("./manager/reads.ts");
    await setCover(door, 42, "2027-02-08", "2027-02-12");
    expect(sent).toEqual([{ for_user_id: "u-jonas", cover: { employee: 42 }, from_day: "2027-02-08", to_day: "2027-02-12" }]);
  });
});

describe("proposalKind", () => {
  it("is back early only on started leave that keeps its first day and ends sooner", () => {
    const p = { first_day: "2026-11-16", last_day: "2026-11-18", first_part: "full", last_part: "full" };
    expect(proposalKind(p, { first_day: "2026-11-16", last_day: "2026-11-20" }, TODAY)).toBe("back");
    expect(proposalKind(p, { first_day: "2026-11-16", last_day: "2026-11-20" }, "2026-11-15")).toBe("change");
    expect(proposalKind({ ...p, last_day: "2026-11-22" }, { first_day: "2026-11-16", last_day: "2026-11-20" }, TODAY)).toBe("change");
  });

  it("reads a give-up by the server's kind (S31 b), else lane A's shape: cancel, or a first day with no last (S23)", () => {
    const request = { first_day: "2026-12-07", last_day: "2026-12-08" };
    expect(proposalKind({ cancel: true }, request, TODAY)).toBe("cancel");
    expect(proposalKind({ first_day: "2026-12-07", last_day: null }, request, TODAY)).toBe("cancel");
    expect(proposalKind({ kind: "cancel", first_day: "2026-12-07", last_day: "2026-12-08" }, request, TODAY)).toBe("cancel");
    expect(proposalKind({ kind: "change", first_day: "2026-12-14", last_day: "2026-12-15" }, request, TODAY)).toBe("change");
  });
});

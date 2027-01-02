/**
 * Every leave call: its method, its path, its body, and how each refusal comes
 * back, on the typed fake. The same client against the real routes is
 * `contract/desk-verbs.contract.test.ts`; `away` and the covers are on the fake only.
 */
import { describe, expect, it } from "vitest";

import { makeLeave, REFUSALS, type LeaveAsk, type LeaveCard, type LeaveDoor, type LeaveQuote, type LeaveResult, type LeaveSeen } from "./leave.ts";
import { FakeLeaveWire } from "./testing/fakeLeaveWire.ts";
import { ApiError } from "./wire.ts";

const LEAVE = "/api/v1/leave/c1";
const TABLE = `${LEAVE}/hr_leave_requests`;
const DATA = "/api/v1/data/c1/hr_leave_requests";
const seen: LeaveSeen = { status: "approved", updated_at: "2026-11-17T09:40:00.000Z" };
const ask: LeaveAsk = { employee_id: 7, leave_type_id: 1, first_day: "2026-12-22", last_day: "2026-12-24", first_part: "full", last_part: "full" };
const change = { first_day: "2026-12-22", last_day: "2026-12-23", first_part: "full" as const, last_part: "am" as const };
const report = { first_day: "2026-11-17", first_part: "full" as const, client_key: "k-1" };
const cover = { for_user_id: "u-jonas", cover: { employee: 42 }, from_day: "2026-11-20", to_day: "2026-11-27" };
const stored = { for_user_id: "u-jonas", cover_user_id: "u-priya", cover_employee_id: "42", from_day: "2026-11-20", to_day: "2026-11-27" };
const pendingSeen: LeaveSeen = { status: "pending", updated_at: "2026-11-17T09:40:00.000Z" };
const applied = { approved: ["1"], advanced: [], declined: ["2"], skipped: [], notDone: [] };
const card: LeaveCard = { id: "12", status: "approved", step: null, first_day: "2026-12-22", last_day: "2026-12-24", first_part: "full", last_part: "full", units: 3000, proposal_first_day: null, proposal_last_day: null, updated_at: "2026-11-17T09:40:00.000Z" };

const setup = () => {
  const wire = new FakeLeaveWire();
  return { wire, leave: makeLeave(wire) };
};

interface VerbCase {
  name: keyof typeof REFUSALS;
  method: "POST" | "DELETE";
  path: string;
  body: unknown;
  reply: unknown;
  value: unknown;
  run: (leave: LeaveDoor) => Promise<LeaveResult<unknown, string>>;
}

const VERBS: VerbCase[] = [
  { name: "cancel", method: "POST", path: `${TABLE}/12/cancel`, body: { seen }, reply: { data: card }, value: card, run: (l) => l.cancel(12, seen) },
  { name: "changeAsk", method: "POST", path: `${TABLE}/12/change/ask`, body: { ...change, seen }, reply: { data: card }, value: card, run: (l) => l.changeAsk(12, change, seen) },
  { name: "backEarlyAsk", method: "POST", path: `${TABLE}/12/back-early/ask`, body: { last_day: "2026-12-23", seen }, reply: { data: card }, value: card, run: (l) => l.backEarlyAsk(12, "2026-12-23", seen) },
  { name: "askCancel", method: "POST", path: `${TABLE}/12/change/ask`, body: { cancel: true, seen, reason: "Plans fell through." }, reply: { data: card }, value: card, run: (l) => l.askCancel(12, seen, " Plans fell through. ") },
  { name: "sick", method: "POST", path: `${TABLE}/sick`, body: report, reply: { data: card }, value: card, run: (l) => l.sick(report) },
  { name: "sickExtend", method: "POST", path: `${TABLE}/12/sick/extend`, body: { day: "2026-11-18", seen }, reply: { data: card }, value: card, run: (l) => l.sickExtend(12, "2026-11-18", seen) },
  { name: "sickEnd", method: "POST", path: `${TABLE}/12/sick/end`, body: { day: "2026-11-18", seen }, reply: { data: card }, value: card, run: (l) => l.sickEnd(12, "2026-11-18", seen) },
  { name: "noticeRead", method: "POST", path: `${LEAVE}/notices/5/read`, body: undefined, reply: { data: { id: "5", read_at: "2026-11-17T09:41:00.000Z" } }, value: { id: "5", read_at: "2026-11-17T09:41:00.000Z" }, run: (l) => l.noticeRead(5) },
  { name: "expirySeen", method: "POST", path: `${LEAVE}/expiry/9/seen`, body: undefined, reply: { data: { id: "9", seen_at: "2026-11-17T09:41:00.000Z" } }, value: { id: "9", seen_at: "2026-11-17T09:41:00.000Z" }, run: (l) => l.expirySeen(9) },
  { name: "coverSet", method: "POST", path: `${LEAVE}/covers`, body: cover, reply: { data: { id: 3, ...stored } }, value: { id: 3, ...stored }, run: (l) => l.coverSet(cover) },
  { name: "coverRemove", method: "DELETE", path: `${LEAVE}/covers/3`, body: undefined, reply: {}, value: null, run: (l) => l.coverRemove(3) },
  { name: "decide", method: "POST", path: `${TABLE}/12/decide`, body: { to: "approved", seen: pendingSeen }, reply: { data: card }, value: card, run: (l) => l.decide(12, "approved", "  ", pendingSeen) },
  { name: "changeDecide", method: "POST", path: `${TABLE}/12/change/decide`, body: { to: "declined", note: "Not then.", seen }, reply: { data: card }, value: card, run: (l) => l.changeDecide(12, "declined", " Not then. ", seen) },
  { name: "backEarlyConfirm", method: "POST", path: `${TABLE}/12/back-early/confirm`, body: { last_day: "2026-12-23", seen }, reply: { data: card }, value: card, run: (l) => l.backEarlyConfirm(12, "2026-12-23", null, seen) },
  { name: "withdraw", method: "POST", path: `${TABLE}/12/withdraw`, body: { reason: "The audit moved.", seen }, reply: { data: card }, value: card, run: (l) => l.withdraw(12, "The audit moved.", seen) },
  { name: "confirmReturn", method: "POST", path: `${TABLE}/12/sick/confirm-return`, body: { day_ids: [3, 4], certificate: true }, reply: { data: card }, value: card, run: (l) => l.confirmReturn(12, [3, 4], true) },
  { name: "contested", method: "POST", path: `${TABLE}/contested/preview`, body: { limitId: "4", days: ["2026-12-28"] }, reply: { data: { limitId: "4", days: [], rows: [], others: 0 } }, value: { limitId: "4", days: [], rows: [], others: 0 }, run: (l) => l.contested(4, ["2026-12-28"]) },
  { name: "contestedApply", method: "POST", path: `${TABLE}/contested/apply`, body: { approve: ["1"], decline: ["2"], note: "Both places are taken.", seen: { "1": { status: "pending", updated_at: "a" }, "2": { status: "pending", updated_at: "b" } } }, reply: { data: applied }, value: applied, run: (l) => l.contestedApply({ approve: ["1"], decline: ["2"], note: "Both places are taken.", seen: { "1": { status: "pending", updated_at: "a" }, "2": { status: "pending", updated_at: "b" } } }) },
  { name: "renewFeed", method: "POST", path: `${LEAVE}/feed/renew`, body: {}, reply: { data: { link: "https://hr.example/feed/new.ics" } }, value: { link: "https://hr.example/feed/new.ics" }, run: (l) => l.renewFeed() },
];

describe.each(VERBS)("$name", (verb) => {
  it("calls its route with its body and answers the reply", async () => {
    const { wire, leave } = setup();
    wire.answer(verb.method, verb.path, { data: verb.reply });
    await expect(verb.run(leave)).resolves.toEqual({ ok: true, value: verb.value });
    expect(wire.calls).toEqual([{ method: verb.method, path: verb.path, body: verb.body }]);
  });

  it.each(REFUSALS[verb.name] as readonly string[])("returns %s as a typed refusal", async (code) => {
    const { wire, leave } = setup();
    wire.answer(verb.method, verb.path, { refuse: { status: 409, code, message: "No.", details: { day: "2026-12-22" } } });
    await expect(verb.run(leave)).resolves.toEqual({ ok: false, refusal: { code, wireCode: code, status: 409, message: "No.", details: { day: "2026-12-22" } } });
  });

  it("keeps a code this build does not name, as OTHER", async () => {
    const { wire, leave } = setup();
    wire.answer(verb.method, verb.path, { refuse: { status: 422, code: "LEAVE_SOMETHING_NEW" } });
    const got = await verb.run(leave);
    expect(got.ok === false && got.refusal.code).toBe("OTHER");
    expect(got.ok === false && got.refusal.wireCode).toBe("LEAVE_SOMETHING_NEW");
  });

  it.each([401, 429, 500, 503])("throws on a %i: that is no refusal", async (status) => {
    const { wire, leave } = setup();
    wire.answer(verb.method, verb.path, { refuse: { status, code: "NOPE" } });
    await expect(verb.run(leave)).rejects.toBeInstanceOf(ApiError);
  });
});

describe("a stale seen", () => {
  const moves = VERBS.filter((verb) => (REFUSALS[verb.name] as readonly string[]).includes("LEAVE_MOVED"));

  it("is every verb that carries a seen, and giving days back, which holds none", () => {
    expect(moves.map((verb) => verb.name)).toEqual(["cancel", "changeAsk", "backEarlyAsk", "askCancel", "sickExtend", "sickEnd", "decide", "changeDecide", "backEarlyConfirm", "withdraw", "confirmReturn"]);
  });

  describe.each(moves)("$name", (verb) => {
    it.each(["LEAVE_MOVED", "STATE_MOVE_REFUSED"])("answers %s as the one look-again outcome", async (wireCode) => {
      const { wire, leave } = setup();
      wire.answer(verb.method, verb.path, { refuse: { status: 409, code: wireCode, message: "Moved." } });
      const got = await verb.run(leave);
      expect(got.ok === false && got.refusal.code).toBe("LEAVE_MOVED");
      expect(got.ok === false && got.refusal.wireCode).toBe(wireCode);
    });
  });

  it("says LEAVE_NOT_SENT by name on an unsent notice", async () => {
    const { wire, leave } = setup();
    wire.answer("POST", `${LEAVE}/expiry/9/seen`, { refuse: { status: 409, code: "LEAVE_NOT_SENT" } });
    const got = await leave.expirySeen(9);
    expect(got.ok === false && got.refusal.code).toBe("LEAVE_NOT_SENT");
  });
});

describe("state", () => {
  it("reads the person's figures", async () => {
    const { wire, leave } = setup();
    const standing = { asOf: "2026-11-17", types: [] };
    wire.answer("GET", `${TABLE}/state`, { data: { data: standing } });
    await expect(leave.state()).resolves.toEqual(standing);
    expect(wire.calls[0]).toEqual({ method: "GET", path: `${TABLE}/state`, body: undefined });
  });

  it("answers null for somebody who has no leave here", async () => {
    const { wire, leave } = setup();
    wire.answer("GET", `${TABLE}/state`, { refuse: { status: 404, code: "NOT_FOUND" } });
    await expect(leave.state()).resolves.toBeNull();
  });

  it("throws when the server fails, so the desk never shows a guess", async () => {
    const { wire, leave } = setup();
    wire.answer("GET", `${TABLE}/state`, { refuse: { status: 500, code: "INTERNAL" } });
    await expect(leave.state()).rejects.toBeInstanceOf(ApiError);
  });
});

describe("the dry-run", () => {
  const quote: LeaveQuote = { days: "3", skipped: [{ day: "2026-12-25", why: "holiday", name: "Erster Weihnachtstag" }], balanceBefore: "3", balanceAfter: "0", shortBy: null, year: 2026, deciders: [{ step: 1, userId: "u-jonas" }], refusal: null };

  it("posts the request's own columns and reads the leave block", async () => {
    const { wire, leave } = setup();
    wire.answer("POST", `${DATA}/dry-run`, { data: { data: null, children: {}, leave: quote } });
    await expect(leave.quote(ask)).resolves.toEqual(quote);
    expect(wire.calls[0]).toEqual({ method: "POST", path: `${DATA}/dry-run`, body: { values: ask } });
  });

  it("carries a refusal as data", async () => {
    const { wire, leave } = setup();
    const refused = { ...quote, shortBy: "1", refusal: { code: "LEAVE_SHORT", message: "Short." } };
    wire.answer("POST", `${DATA}/dry-run`, { data: { data: null, children: {}, leave: refused } });
    await expect(leave.quote(ask)).resolves.toMatchObject({ shortBy: "1", refusal: { code: "LEAVE_SHORT" } });
  });

  it("never sends a status, a count or a step", async () => {
    const { wire, leave } = setup();
    wire.answer("POST", `${DATA}/dry-run`, { data: { data: null, children: {}, leave: quote } });
    await leave.quote(ask);
    const values = (wire.calls[0]?.body as { values: Record<string, unknown> }).values;
    for (const column of ["status", "step", "units", "units_frozen"]) expect(values).not.toHaveProperty(column);
  });

  it("refuses an engine that gave no leave block", async () => {
    const { wire, leave } = setup();
    wire.answer("POST", `${DATA}/dry-run`, { data: { data: {}, children: {} } });
    await expect(leave.quote(ask)).rejects.toThrow(/without a leave quote/);
  });
});

describe("the single create", () => {
  it("sends the columns with the retry key", async () => {
    const { wire, leave } = setup();
    wire.answer("POST", DATA, { data: { data: { id: 44, status: "pending" } } });
    await expect(leave.request(ask, "key-1")).resolves.toEqual({ ok: true, value: { id: 44, status: "pending" } });
    expect(wire.calls[0]).toEqual({ method: "POST", path: DATA, body: { values: ask, clientKey: "key-1" } });
  });

  it.each(REFUSALS.request as readonly string[])("returns %s as a typed refusal", async (code) => {
    const { wire, leave } = setup();
    wire.answer("POST", DATA, { refuse: { status: 422, code, details: { shortBy: "1" } } });
    const got = await leave.request(ask, "key-1");
    expect(got.ok === false && got.refusal.code).toBe(code);
    expect(got.ok === false && got.refusal.details).toEqual({ shortBy: "1" });
  });
});

describe("a note on a request", () => {
  const NOTES = "/api/v1/data/c1/hr_request_notes";

  it("is its own write, naming the request, and the create carries no rows below it", async () => {
    const { wire, leave } = setup();
    wire.answer("POST", DATA, { data: { data: { id: 44, status: "pending" } } });
    wire.answer("POST", NOTES, { data: { data: { id: 3, request_id: 44, body: "Back for the stock take." } } });
    await leave.request(ask, "key-1");
    await expect(leave.addNote(44, "  Back for the stock take.  ")).resolves.toEqual({ ok: true, value: { id: 3, request_id: 44, body: "Back for the stock take." } });
    expect(wire.calls[0]?.body).toEqual({ values: ask, clientKey: "key-1" });
    expect(wire.calls[1]).toEqual({ method: "POST", path: NOTES, body: { values: { request_id: 44, body: "Back for the stock take." } } });
  });

  it("sends nothing for a blank one", async () => {
    const { wire, leave } = setup();
    await expect(leave.addNote(44, "   ")).resolves.toEqual({ ok: true, value: null });
    expect(wire.calls).toEqual([]);
  });

  it.each(REFUSALS.addNote as readonly string[])("returns %s as a typed refusal", async (code) => {
    const { wire, leave } = setup();
    wire.answer("POST", NOTES, { refuse: { status: 403, code } });
    const got = await leave.addNote(44, "A note.");
    expect(got.ok === false && got.refusal.code).toBe(code);
  });
});

describe("away", () => {
  it("asks for the window, and the answer holds no type and no return date", async () => {
    const { wire, leave } = setup();
    const answer = { from: "2026-11-17", to: "2026-11-17", rows: [{ person: "9", name: "Felix Braun", label: "Away" as const, days: [{ day: "2026-11-17", parts: ["am" as const, "pm" as const] }] }] };
    wire.answer("GET", `${TABLE}/away?from=2026-11-17&to=2026-11-17`, { data: { data: answer } });
    const got = await leave.away("2026-11-17", "2026-11-17");
    expect(got).toEqual(answer);
    expect(Object.keys(got.rows[0]!).sort()).toEqual(["days", "label", "name", "person"]);
  });

  it("carries the server's refusal of a window", async () => {
    const { wire, leave } = setup();
    wire.answer("GET", `${TABLE}/away?from=2026-01-01&to=2026-12-31`, { data: { data: { refused: true, rows: [] } } });
    await expect(leave.away("2026-01-01", "2026-12-31")).resolves.toEqual({ refused: true, rows: [] });
  });
});

describe("covers", () => {
  it("lists the covers by row and name (S24 c)", async () => {
    const { wire, leave } = setup();
    const line = { id: "3", for_employee_id: "7", for_name: "Mia", cover_employee_id: "9", cover_name: "Carl", from_day: "2026-11-17", to_day: "2026-11-27" };
    wire.answer("GET", `${LEAVE}/covers`, { data: { data: [line] } });
    await expect(leave.covers()).resolves.toEqual([line]);
  });
});

describe("the calendar link (A7, S48)", () => {
  it("reads the person's own link, null where they have no feed, and a null link where the server has no public address", async () => {
    const { wire, leave } = setup();
    wire.answer("GET", `${LEAVE}/feed`, { data: { data: { link: "https://hr.example/feed/a.ics" } } });
    await expect(leave.feed()).resolves.toEqual({ link: "https://hr.example/feed/a.ics" });
    wire.answer("GET", `${LEAVE}/feed`, { data: { data: { link: null } } });
    await expect(leave.feed()).resolves.toEqual({ link: null });
    wire.answer("GET", `${LEAVE}/feed`, { refuse: { status: 404, code: "NOT_FOUND" } });
    await expect(leave.feed()).resolves.toBeNull();
    wire.answer("GET", `${LEAVE}/feed`, { refuse: { status: 500, code: "INTERNAL" } });
    await expect(leave.feed()).rejects.toThrow();
  });
});

describe("the manager's reads", () => {
  it("reads the queue, and the next page by its cursor", async () => {
    const { wire, leave } = setup();
    const page = { data: [], nextCursor: "abc", badge: "3" };
    wire.answer("GET", `${TABLE}/queue`, { data: page });
    wire.answer("GET", `${TABLE}/queue?cursor=a%2Bb`, { data: { data: [], nextCursor: null } });
    await expect(leave.queue()).resolves.toEqual(page);
    await expect(leave.queue("a+b")).resolves.toEqual({ data: [], nextCursor: null });
  });

  it("reads a card, and answers null for one that is none of this person's business", async () => {
    const { wire, leave } = setup();
    wire.answer("GET", `${TABLE}/12/card`, { data: { data: { id: "12", as: "manager" } } });
    wire.answer("GET", `${TABLE}/13/card`, { refuse: { status: 404, code: "NOT_FOUND" } });
    await expect(leave.card(12)).resolves.toEqual({ id: "12", as: "manager" });
    await expect(leave.card(13)).resolves.toBeNull();
  });

  it("reads the team for a window, and one person of it", async () => {
    const { wire, leave } = setup();
    wire.answer("GET", `${TABLE}/team?from=2026-11-16&to=2026-11-29`, { data: { data: [{ person: "7", name: "Dana", days: [] }] } });
    wire.answer("GET", `${TABLE}/team?from=2026-11-16&to=2026-11-29&person=7`, { data: { data: [] } });
    await expect(leave.team("2026-11-16", "2026-11-29")).resolves.toEqual([{ person: "7", name: "Dana", days: [] }]);
    await expect(leave.team("2026-11-16", "2026-11-29", 7)).resolves.toEqual([]);
  });

  it("sends a decision with no note when the note is blank, and the route's required updated_at", async () => {
    const { wire, leave } = setup();
    wire.answer("POST", `${TABLE}/12/decide`, { data: { data: card } });
    await leave.decide(12, "declined", null, { status: "pending", updated_at: null });
    expect(wire.calls[0]?.body).toEqual({ to: "declined", seen: { status: "pending", updated_at: "" } });
  });
});

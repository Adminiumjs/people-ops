/**
 * Request time off and Sent, E15-E25: what the form draws from the dry-run's
 * answer, and how a request and its note are sent. The quote runs on the typed
 * fake over Foundry; the same reads run on the real routes in
 * `contract/desk-verbs.contract.test.ts`.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import type { DeskDoor, Me } from "../door.ts";
import { DeskProvider } from "../env.tsx";
import { makeDeskT } from "../i18n/index.ts";
import type { LeaveAsk, LeaveDoor, LeaveQuote, LeaveResult, RequestRefusalCode } from "../leave.ts";
import { canOpen } from "../nav.ts";
import { useDesk } from "../store.ts";
import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import { fakeQuote } from "../../demo/sampleQuote.ts";
import type { Row } from "../wire.ts";
import { nothingKey, RangeCount, RangePicker, skipWords } from "./RangePicker.tsx";
import { chipPart, countedDays, marksFrom, mintKey, monthCells, NO_MARKS, NO_PICK, partOff, radioStep, sentState, settleParts, shiftMonth, splitOf, stepName, stepsOf, summaryOf, tapDay, timelineOf, typeOptions, waitingStep, WHOLE_DAYS, yearHalves, type DeciderName, type SentRecord } from "./request/model.ts";
import { addNoteAgain, findBookFrom, readDayMarks, readDeciderNames, readFormFacts, readFormQuote, sendRequest } from "./request/reads.ts";
import { SentCard } from "./request/Sent.tsx";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const door = (viewer: string, verbs: Partial<LeaveDoor> = {}) => new FakeDoor({ world, viewer, quote: fakeQuote(world, viewer), verbs });
const meOf = async (d: DeskDoor): Promise<Me> => {
  const standing = await d.standing();
  if (standing.state !== "linked") throw new Error("not linked");
  return standing.me;
};
const ask = (viewer: string, first_day: string, last_day: string, leave_type_id = "annual", first_part: LeaveAsk["first_part"] = "full"): LeaveAsk => ({ employee_id: viewer, leave_type_id, first_day, last_day, first_part, last_part: "full" });
const quoted = (viewer: string, from: string, to: string, type = "annual", part: LeaveAsk["first_part"] = "full") => fakeQuote(world, viewer)(ask(viewer, from, to, type, part));
const en = makeDeskT("en-US");

const drawn = (node: ReactNode, on: DeskDoor = door("maya")) =>
  renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: on }}>{node}</DeskProvider>
    </I18nProvider>,
  );
const words = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

beforeEach(() => useDesk.setState({ sent: null, said: "" }));

describe("the range calendar", () => {
  it("one tap is one day, a later tap ends the range, an earlier one starts again", () => {
    const one = tapDay(NO_PICK, "2026-12-22");
    expect(one).toEqual({ from: "2026-12-22", to: "2026-12-22", picking: true });
    const range = tapDay(one, "2026-12-24");
    expect(range).toEqual({ from: "2026-12-22", to: "2026-12-24", picking: false });
    expect(tapDay(one, "2026-12-20")).toEqual({ from: "2026-12-20", to: "2026-12-20", picking: true });
    expect(tapDay(range, "2026-12-28")).toEqual({ from: "2026-12-28", to: "2026-12-28", picking: true });
  });

  it("in single-day mode every tap is the day (back early)", () => {
    expect(tapDay(tapDay(NO_PICK, "2026-12-22", "day"), "2026-12-24", "day")).toEqual({ from: "2026-12-24", to: "2026-12-24", picking: false });
  });

  it("starts each month on Monday and crosses a year", () => {
    const november = monthCells("2026-11");
    expect(november.slice(0, 7)).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(november.filter((d) => d !== null)).toHaveLength(30);
    expect([shiftMonth("2026-12", 1), shiftMonth("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });

  it("marks holidays and days off, and never strikes a pattern it can't place", () => {
    const terms = [{ id: 1, valid_from: "2026-01-01", valid_to: null, pattern_id: "p3" }];
    const patterns = [{ id: "p3", weeks: 1 }, { id: "alt", weeks: 2 }];
    const days = ["tue", "wed", "thu"].map((weekday, i) => ({ id: i, pattern_id: "p3", weekday }));
    const marks = marksFrom([{ id: "h", day: "2026-12-25", name: "Christmas Day" }], terms, patterns, days);
    expect(marks("2026-12-22")).toEqual({ holiday: null, off: false });
    expect(marks("2026-12-21")).toEqual({ holiday: null, off: true });
    expect(marks("2026-12-25")).toEqual({ holiday: "Christmas Day", off: false });
    const alternating = marksFrom([], [{ id: 1, valid_from: "2026-01-01", valid_to: null, pattern_id: "alt" }], patterns, []);
    expect(alternating("2026-12-21").off).toBe(false);
  });

  it("reads Adaeze's Fridays as off, from her own pattern", async () => {
    const d = door("adaeze");
    const marks = await readDayMarks(d, await meOf(d));
    expect(marks("2026-11-20").off).toBe(true);
    expect(marks("2026-11-18").off).toBe(false);
  });

  it("draws past days shut, keeps the strike on a selected day off, and labels each day (F12)", () => {
    const marks = (day: string) => ({ holiday: day === "2026-12-25" ? "Erster Weihnachtstag" : null, off: day === "2026-12-26" });
    const html = drawn(<RangePicker value={{ from: "2026-12-24", to: "2026-12-26", picking: false }} onChange={() => undefined} today="2026-12-10" marks={marks} />);
    const cell = (label: string) => new RegExp(`<button[^>]*aria-label="${label}[^"]*"[^>]*>`).exec(html)?.[0] ?? "";
    expect(cell("Sat 26 Dec 2026")).toContain("pd-rq-day--struck");
    expect(cell("Sat 26 Dec 2026")).toContain("pd-rq-day--end");
    expect(cell("Fri 25 Dec 2026, Public holiday: Erster Weihnachtstag")).toContain("pd-rq-day--struck");
    expect(cell("Wed 9 Dec 2026")).toContain("disabled");
    expect(cell("Thu 10 Dec 2026")).toContain("pd-rq-day--today");
    expect(cell("Thu 10 Dec 2026")).not.toContain("disabled");
  });

  it("honours a window for the next group's moves (BN-16)", () => {
    const html = drawn(<RangePicker value={NO_PICK} onChange={() => undefined} today="2026-12-10" min="2026-12-14" max="2026-12-18" marks={NO_MARKS} mode="day" hint="Pick your new last day." />);
    expect(html).toContain("Pick your new last day.");
    expect(/<button[^>]*aria-label="Fri 18 Dec 2026"[^>]*>/.exec(html)?.[0]).not.toContain("disabled");
    expect(/<button[^>]*aria-label="Sat 19 Dec 2026"[^>]*>/.exec(html)?.[0]).toContain("disabled");
    expect(/<button[^>]*aria-label="Fri 11 Dec 2026"[^>]*>/.exec(html)?.[0]).toContain("disabled");
  });
});

describe("half days (P1a-D1)", () => {
  it("offers all three on one day, and narrows on a longer range", () => {
    expect(["full", "am", "pm"].map((p) => partOff("one", p as "am"))).toEqual([false, false, false]);
    expect(partOff("first", "am")).toBe(true);
    expect(partOff("last", "pm")).toBe(true);
    expect([partOff("first", "pm"), partOff("last", "am")]).toEqual([false, false]);
  });

  it("drops a part the new range can't hold", () => {
    expect(settleParts({ first: "am", last: "full" }, "2026-12-22", "2026-12-24")).toEqual({ first: "full", last: "full" });
    expect(settleParts({ first: "pm", last: "am" }, "2026-12-22", "2026-12-24")).toEqual({ first: "pm", last: "am" });
    expect(settleParts({ first: "am", last: "am" }, "2026-12-22", "2026-12-22")).toEqual({ first: "am", last: "full" });
  });
});

describe("the type picker", () => {
  const types = (viewer: string) => {
    const d = door(viewer);
    return meOf(d).then((me) => readFormFacts(d, me));
  };

  it("E15: annual, parental, unpaid; never sick (P1a-D4); balances are the server's", async () => {
    const { types: options } = await types("maya");
    expect(options.map((o) => o.code)).toEqual(["annual", "parental", "unpaid"]);
    expect(options[0]!.years).toEqual([{ year: 2026, left: 3000 }, { year: 2027, left: 23000 }]);
    expect(options[1]!.hasBalance).toBe(false);
  });

  it("parental has no note field (P1a-D3) and is discreet", async () => {
    const parental = (await types("maya")).types.find((o) => o.code === "parental")!;
    expect([parental.note, parental.discreet, parental.needsApproval]).toEqual([false, true, false]);
  });

  it("shows time in lieu only to someone holding it", () => {
    const rows: Row[] = [{ id: 1, code: "annual", kind: "balance" }, { id: 2, code: "toil", kind: "balance" }, { id: 3, code: "sick", kind: "tracked" }];
    const year = { year: 2026, opened: true, granted: 1, carried: 0, restored: 0, taken: 0, booked: 0, pending: 0, lapsed: 0, overdraft: 0, left: 1000 };
    const lot = { tier: null, from: "2026-01-01", until: null, state: "open", amount: 1000, used: 0, left: 1000, virtual: false };
    expect(typeOptions(rows, { asOf: "2026-11-17", types: [{ typeId: "2", code: "toil", years: [year], lots: [] }] }).map((o) => o.code)).toEqual(["annual"]);
    expect(typeOptions(rows, { asOf: "2026-11-17", types: [{ typeId: "2", code: "toil", years: [year], lots: [lot] }] }).map((o) => o.code)).toEqual(["annual", "toil"]);
  });

  it("offers time in lieu to nobody while Settings has it off, held or not (S47)", () => {
    const rows: Row[] = [{ id: 1, code: "annual", kind: "balance" }, { id: 2, code: "toil", kind: "balance" }];
    const lot = { tier: null, from: "2026-01-01", until: null, state: "open", amount: 1000, used: 0, left: 1000, virtual: false };
    const year = { year: 2026, opened: true, granted: 1, carried: 0, restored: 0, taken: 0, booked: 0, pending: 0, lapsed: 0, overdraft: 0, left: 1000 };
    const holding = { asOf: "2026-11-17", types: [{ typeId: "2", code: "toil", years: [year], lots: [lot] }] };
    expect(typeOptions(rows, holding, ["toil"]).map((o) => o.code)).toEqual(["annual"]);
    expect(typeOptions(rows, holding, []).map((o) => o.code)).toEqual(["annual", "toil"]);
  });

  it("arrow keys wrap, mirror in Arabic, and Home and End reach the ends (F19)", () => {
    expect(radioStep(2, "ArrowRight", 3, false)).toBe(0);
    expect(radioStep(0, "ArrowLeft", 3, false)).toBe(2);
    expect(radioStep(0, "ArrowLeft", 3, true)).toBe(1);
    expect(radioStep(1, "ArrowDown", 3, true)).toBe(2);
    expect([radioStep(1, "Home", 3, false), radioStep(1, "End", 3, false), radioStep(1, "a", 3, false)]).toEqual([0, 2, null]);
  });

  it("a joiner can't open the form, so they get E07 (F9)", () => {
    expect(canOpen("request", ["starter"])).toBe(false);
    expect(canOpen("sent", ["starter"])).toBe(false);
    expect(canOpen("request", ["employee"])).toBe(true);
  });
});

describe("the summary is the dry-run's", () => {
  it("E16: three days, what they leave, and who decides", () => {
    const quote = quoted("maya", "2026-12-22", "2026-12-24");
    const s = summaryOf(quote);
    expect([s.days, s.leaves, s.canSend, s.refused]).toEqual(["3", { year: 2026, after: "0" }, true, null]);
    expect(stepsOf(quote.deciders)).toEqual([{ step: 1, userIds: ["user-jonas"], hr: false }]);
  });

  it("E17: each day not counted says why", () => {
    const s = summaryOf(quoted("maya", "2026-12-23", "2026-12-28"));
    expect(s.days).toBe("3");
    expect(s.skipped.map((x) => skipWords(en, x))).toEqual(["Public holiday: Erster Weihnachtstag", "Weekend", "Weekend"]);
    expect(countedDays("2026-12-23", "2026-12-28", s.skipped)).toEqual(["2026-12-23", "2026-12-24", "2026-12-28"]);
  });

  it("E18: short, with no Leaves line beside it (F11) and Send off", () => {
    const s = summaryOf(quoted("maya", "2026-12-21", "2026-12-24"));
    expect(s.short).toEqual({ by: "1", left: "3", year: 2026 });
    expect([s.leaves, s.canSend, s.refused]).toEqual([null, false, null]);
  });

  it("E18: 'Book from' is the first later day the server says fits", async () => {
    const d = door("maya");
    const a = ask("maya", "2026-12-21", "2026-12-24");
    expect(await findBookFrom(d, a, await d.leave.quote(a))).toBe("2026-12-22");
  });

  it("E18: no 'Book from' when no later start fits", async () => {
    const quote: LeaveQuote = { days: "2", skipped: [], balanceBefore: "0", balanceAfter: null, shortBy: "2", year: 2026, deciders: [], refusal: { code: "LEAVE_SHORT", message: "Short." } };
    const d = { leave: { quote: () => Promise.resolve(quote) } } as unknown as Pick<DeskDoor, "leave">;
    expect(await findBookFrom(d, ask("maya", "2026-12-21", "2026-12-22"), quote)).toBeNull();
  });

  it("E19: half a day, its chip naming the part", () => {
    const s = summaryOf(quoted("maya", "2026-12-22", "2026-12-22", "annual", "am"));
    expect([s.days, s.leaves?.after]).toEqual(["0.5", "2.5"]);
    expect(chipPart("2026-12-22", "2026-12-22", "2026-12-22", { first: "am", last: "full" })).toBe("am");
    expect(chipPart("2026-12-23", "2026-12-22", "2026-12-24", { first: "pm", last: "am" })).toBeNull();
  });

  it("E20: nothing to book is a state, not a refusal box, and names the weekday", () => {
    const quote = quoted("adaeze", "2026-11-20", "2026-11-20");
    const s = summaryOf(quote);
    expect([s.nothing, s.refused, s.canSend, s.days]).toEqual([true, null, false, "0"]);
    expect(en(nothingKey("2026-11-20", "2026-11-20", s.skipped))).toBe("You don't work Fridays, so there's nothing to book.");
    expect(nothingKey("2026-11-21", "2026-11-22", [{ day: "2026-11-21", why: "weekend" }])).toBe("request.nothing.any");
  });

  it("E21: one request across two years, split on the server's own counts", async () => {
    const d = door("maya");
    const answer = await readFormQuote(d, await meOf(d), ask("maya", "2026-12-29", "2027-01-05"));
    expect(answer.quote.days).toBe("5");
    expect(answer.twoYears).toBe(true);
    expect(answer.split).toEqual({ a: { year: "2026", days: "3" }, b: { year: "2027", days: "2" } });
  });

  it("E21: a split that doesn't add up isn't shown", () => {
    const a = ask("maya", "2026-12-29", "2027-01-05");
    const q = (days: string): LeaveQuote => ({ days, skipped: [], balanceBefore: null, balanceAfter: null, shortBy: null, year: 2026, deciders: [], refusal: null });
    expect(splitOf(a, q("5"), q("3"), q("1"))).toBeNull();
    expect(splitOf(a, q("3"), q("3"), q("0"))).toBeNull();
    expect(splitOf(a, q("2.5"), q("2"), q("0.5"))).toEqual({ a: { year: "2026", days: "2" }, b: { year: "2027", days: "0.5" } });
    expect(yearHalves(ask("maya", "2026-12-29", "2026-12-31"))).toBeNull();
    expect(yearHalves(ask("maya", "2026-12-29", "2028-01-05"))).toBeNull();
    expect(yearHalves({ ...a, first_part: "pm", last_part: "am" })).toEqual([
      { ...a, last_day: "2026-12-31", first_part: "pm", last_part: "full" },
      { ...a, first_day: "2027-01-01", first_part: "full", last_part: "am" },
    ]);
  });

  it("E22: over the threshold, the server names a second step for HR", () => {
    const steps = stepsOf(quoted("maya", "2027-03-08", "2027-03-17").deciders);
    expect(steps).toEqual([{ step: 1, userIds: ["user-jonas"], hr: false }, { step: 2, userIds: [], hr: true }]);
  });

  it("F5: a cover decides while the manager is away, as the quote says", () => {
    const person = world.people.find((p) => p.mgr === "elif" && p.status === "active")!;
    expect(stepsOf(quoted(person.id, "2026-12-01", "2026-12-01").deciders)[0]!.userIds).toEqual(["user-henrik"]);
  });

  it("E23: a blocked period and an unset year arrive by code", () => {
    const workshop = world.people.find((p) => p.dept === "workshop" && p.status === "active")!;
    expect(summaryOf(quoted(workshop.id, "2026-12-07", "2026-12-08")).refused).toEqual({ kind: "blocked", first: "2026-12-07", last: "2026-12-08", reason: "Year-end stock take" });
    expect(summaryOf(quoted("maya", "2028-01-03", "2028-01-04")).refused).toEqual({ kind: "calendar", year: "2028" });
  });

  it("R2: the same blocked days don't stop parental leave, and the form doesn't filter it", () => {
    const workshop = world.people.find((p) => p.dept === "workshop" && p.status === "active")!;
    expect(summaryOf(quoted(workshop.id, "2026-12-07", "2026-12-08", "parental")).refused).toBeNull();
  });

  it("F6: an overlap is refused by code, naming the day", () => {
    expect(summaryOf(quoted("maya", "2027-02-15", "2027-02-16")).refused).toEqual({ kind: "overlap", day: "2027-02-15" });
  });

  it("names a limit, a sample person and anything new by what the server said", () => {
    const of = (code: string, details?: Record<string, unknown>): LeaveQuote => ({ days: "0", skipped: [], balanceBefore: null, balanceAfter: null, shortBy: null, year: 2026, deciders: [], refusal: { code, message: "The server's words.", ...(details === undefined ? {} : { details }) } });
    expect(summaryOf(of("LEAVE_LIMIT", { day: "2026-12-22" })).refused).toEqual({ kind: "limit", day: "2026-12-22" });
    expect(summaryOf(of("LEAVE_SAMPLE_PERSON")).refused).toEqual({ kind: "sample" });
    expect(summaryOf(of("LEAVE_SOMETHING_NEW")).refused).toEqual({ kind: "other", message: "The server's words." });
    expect(summaryOf(of("LEAVE_BLOCKED")).refused).toEqual({ kind: "other", message: "The server's words." });
  });

  it("F7: a year not opened yet uses what the dry-run says", () => {
    const s = summaryOf(quoted("adaeze", "2027-03-09", "2027-03-11"));
    expect(s.leaves).toEqual({ year: 2027, after: "16.8" });
  });

  it("E24: a discreet type asks no one here, so the quote names no one", () => {
    expect(quoted("maya", "2027-01-11", "2027-01-15", "parental").deciders).toEqual([]);
  });

  it("draws the count, the not-counted list and the slot between them", () => {
    const quote = quoted("maya", "2026-12-23", "2026-12-28");
    const text = words(drawn(<RangeCount days={quote.days} skipped={quote.skipped} from="2026-12-23" to="2026-12-28" parts={WHOLE_DAYS} nothing={false}><p>between</p></RangeCount>));
    expect(text).toContain("3 days counted");
    expect(text).toContain("Wed 23 Dec");
    expect(text.indexOf("between")).toBeLessThan(text.indexOf("Not counted"));
    expect(text).toContain("Public holiday: Erster Weihnachtstag");
  });
});

describe("who decides", () => {
  const steps = (...ids: string[]) => stepsOf(ids.map((userId) => ({ step: 1, userId })))[0]!;
  const names = new Map<string, DeciderName>([["u1", { name: "Jonas Wilde", isManager: true, tint: null }], ["u2", { name: "Arthur Penn", isManager: false, tint: null }]]);
  const label = { hr: "HR", someone: "Someone who can decide" };

  it("shows a role step as HR, and joins two people in a step", () => {
    expect(stepName({ step: 2, userIds: [], hr: true }, names, label, "en-US")).toBe("HR");
    expect(stepName(steps("u1"), names, label, "en-US")).toBe("Jonas Wilde");
    expect(stepName(steps("u1", "u2"), names, label, "en-US")).toBe("Jonas Wilde or Arthur Penn");
  });

  it("never guesses a name it can't read", () => {
    expect(stepName(steps("u9"), names, label, "en-US")).toBe("Someone who can decide");
    expect(stepName(steps("u1", "u9"), names, label, "en-US")).toBe("Someone who can decide");
  });

  it("resolves a user id for display, and knows the person's own manager", async () => {
    const d = door("maya");
    const found = await readDeciderNames(d, await meOf(d), ["user-jonas", "user-priya"]);
    expect(found.get("user-jonas")).toMatchObject({ name: "Jonas Wilde", isManager: true });
    expect(found.get("user-priya")).toMatchObject({ name: "Priya Nair", isManager: false });
  });

  it("a role that can't read the names gets none, and no guess (Found 15)", async () => {
    const d = door("maya");
    const me = await meOf(d);
    const refused = { rows: () => Promise.reject(new Error("COLUMN_FORBIDDEN")) } as unknown as Pick<DeskDoor, "rows">;
    expect((await readDeciderNames(refused, me, ["user-jonas"])).size).toBe(0);
  });
});

describe("sending", () => {
  const row: Row = { id: 77, status: "pending", step: 1, units: 3000 };
  const a = ask("maya", "2026-12-22", "2026-12-24");
  const okRequest = () => vi.fn<LeaveDoor["request"]>().mockResolvedValue({ ok: true, value: row });
  const okNote = () => vi.fn<LeaveDoor["addNote"]>().mockResolvedValue({ ok: true, value: { id: 1 } });
  const leave = (request: LeaveDoor["request"], addNote: LeaveDoor["addNote"]) => ({ leave: { request, addNote } }) as unknown as Pick<DeskDoor, "leave">;

  it("mints a key the engine accepts, a new one per form", () => {
    const keys = Array.from({ length: 20 }, mintKey);
    for (const key of keys) expect(key).toMatch(/^[A-Za-z0-9_-]{22,64}$/);
    expect(new Set(keys).size).toBe(20);
  });

  it("sends the request with the form's key, then the note as its own write", async () => {
    const request = okRequest();
    const addNote = okNote();
    const got = await sendRequest(leave(request, addNote), a, "rq-key", "Back for the stock take.");
    expect(request).toHaveBeenCalledWith(a, "rq-key");
    expect(addNote).toHaveBeenCalledWith(77, "Back for the stock take.");
    expect(got).toEqual({ outcome: "sent", row, noteSaved: true });
  });

  it("writes no note when there is none", async () => {
    const addNote = okNote();
    expect(await sendRequest(leave(okRequest(), addNote), a, "k", "   ")).toEqual({ outcome: "sent", row, noteSaved: null });
    expect(addNote).not.toHaveBeenCalled();
  });

  it.each([
    ["refused", () => Promise.resolve({ ok: false, refusal: { code: "FORBIDDEN", wireCode: "FORBIDDEN", status: 403, message: "No.", details: {} } } as const)],
    ["unanswered", () => Promise.reject(new Error("offline"))],
  ])("a note %s leaves the request standing and never resends it", async (_name, fails) => {
    const request = okRequest();
    const got = await sendRequest(leave(request, fails as LeaveDoor["addNote"]), a, "k", "A note");
    expect(got).toEqual({ outcome: "sent", row, noteSaved: false });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("adding the note again writes the note alone", async () => {
    const request = okRequest();
    const addNote = okNote();
    expect(await addNoteAgain(leave(request, addNote), 77, "A note")).toBe(true);
    expect(request).not.toHaveBeenCalled();
    expect(await addNoteAgain(leave(request, vi.fn().mockRejectedValue(new Error("offline"))), 77, "A note")).toBe(false);
  });

  it("a refused request writes no note", async () => {
    const refused: LeaveResult<Row, RequestRefusalCode> = { ok: false, refusal: { code: "LEAVE_SHORT", wireCode: "LEAVE_SHORT", status: 422, message: "Short.", details: {} } };
    const addNote = okNote();
    const got = await sendRequest(leave(vi.fn().mockResolvedValue(refused), addNote), a, "k", "A note");
    expect(got.outcome).toBe("refused");
    expect(addNote).not.toHaveBeenCalled();
  });

  it("a press with no answer throws, so the same key can go again", async () => {
    const request = vi.fn<LeaveDoor["request"]>().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ok: true, value: row });
    const d = leave(request, okNote());
    await expect(sendRequest(d, a, "same-key", "")).rejects.toThrow("offline");
    await sendRequest(d, a, "same-key", "");
    expect(request.mock.calls.map((call) => call[1])).toEqual(["same-key", "same-key"]);
  });
});

describe("E25, Sent: the server's reply", () => {
  const manager = stepsOf([{ step: 1, userId: "user-jonas" }]);
  const two = stepsOf([{ step: 1, userId: "user-jonas" }, { step: 2, role: "hr" }]);
  const names = new Map<string, DeciderName>([["user-jonas", { name: "Jonas Wilde", isManager: true, tint: null }]]);
  const reply = (status: string, step: number | null, more: Partial<Row> = {}): Row => ({ id: 9, number: 1456, status, step, first_day: "2026-12-22", last_day: "2026-12-24", units: 3000, asked_at: "2026-11-17T09:40:00.000Z", ...more });
  const record = (row: Row, more: Partial<SentRecord> = {}): SentRecord => ({ row, code: "annual", discreet: false, steps: manager, names, noteSaved: null, note: "", ...more });
  const kinds = (row: Row, steps = manager) => timelineOf(row, steps).map((e) => `${e.kind}:${e.what}`);

  it("pending at step 1: sent, one waiting step, then booked", () => {
    expect(kinds(reply("pending", 1))).toEqual(["done:sent", "now:waiting", "future:booked"]);
    expect(kinds(reply("pending", 1), two)).toEqual(["done:sent", "now:waiting", "future:next", "future:booked"]);
  });

  it("a first approval of two stays pending at step 2 (S15q)", () => {
    expect(sentState("pending")).toBe("waiting");
    expect(kinds(reply("pending", 2), two)).toEqual(["done:sent", "done:stepDone", "now:waiting", "future:booked"]);
    expect(waitingStep(reply("pending", 2), two)?.hr).toBe(true);
  });

  it("starts recorded or approved when the server says so", () => {
    expect(kinds(reply("recorded", null), [])).toEqual(["done:sent", "done:recorded"]);
    expect(kinds(reply("approved", null), [])).toEqual(["done:sent", "done:booked"]);
  });

  it("with nobody named, it still waits for a decision", () => {
    expect(kinds(reply("pending", 1), [])).toEqual(["done:sent", "now:waitingAny", "future:booked"]);
    expect(kinds(reply("pending", 2), manager)).toEqual(["done:sent", "done:stepDone", "now:waitingAny", "future:booked"]);
  });

  it("draws the reply's type, range and count, and the time on the person's clock (F10, F15)", () => {
    // Server rendering reads the store's first state, so the zone comes from the door here (`useZone`).
    const on = door("maya");
    const facts = on.facts();
    on.facts = () => ({ ...facts, zone: "Europe/Berlin" });
    const text = words(drawn(<SentCard sent={record(reply("pending", 1))} />, on));
    expect(text).toContain("Request sent");
    expect(text).toContain("Jonas Wilde decides.");
    expect(text).toContain("Tue 22 Dec 2026 to Thu 24 Dec 2026");
    expect(text).toContain("3 days");
    expect(text).toContain("Annual leave");
    expect(text).toContain("LR-1456");
    expect(text).toContain("Waiting for Jonas Wilde");
    // Maya is in Hamburg: 09:40 UTC is 10:40 on her clock.
    expect(text).toContain("Tue 17 Nov, 10:40 AM");
  });

  it("names HR as the next step on a two-step request", () => {
    expect(words(drawn(<SentCard sent={record(reply("pending", 1), { steps: two })} />))).toContain("Then HR decides");
    const second = words(drawn(<SentCard sent={record(reply("pending", 2), { steps: two })} />));
    expect(second).toContain("Step 1 approved");
    expect(second).toContain("Waiting for HR");
  });

  it("says 'from your first day' for a discreet type", () => {
    const text = words(drawn(<SentCard sent={record(reply("approved", null), { code: "parental", discreet: true, steps: [] })} />));
    expect(text).toContain("Time off booked");
    expect(text).toContain("Parental leave");
    expect(text).toContain("Away, from your first day.");
  });

  it("reads a sole owner's request as recorded, not approved", () => {
    const text = words(drawn(<SentCard sent={record(reply("recorded", null), { steps: [] })} />));
    expect(text).toContain("Time off recorded");
    expect(text).toContain("recorded, not approved");
    expect(text).not.toContain("Waiting for");
  });

  it("offers the note again only when it failed", () => {
    expect(words(drawn(<SentCard sent={record(reply("pending", 1), { noteSaved: false, note: "A note" })} />))).toContain("the note didn't save");
    expect(words(drawn(<SentCard sent={record(reply("pending", 1), { noteSaved: true })} />))).not.toContain("the note didn't save");
  });

  it("a retry that found the request moved on doesn't claim it is waiting", () => {
    const text = words(drawn(<SentCard sent={record(reply("declined", null))} />));
    expect(text).toContain("moved on");
    expect(text).not.toContain("Waiting for");
  });
});

describe("the words", () => {
  it("makes the note's promise true: it names whoever decides (BN-02)", () => {
    expect(en("request.note.hint")).toBe("Only you, whoever decides this request, and HR can read this.");
  });

  it("never tells anyone a colleague's type or a return date", () => {
    expect(en("request.sum.team")).toBe("Your team will see: Away");
    expect(en("request.sum.teamDiscreet")).toBe("Your team will see: Away, from your first day.");
    for (const key of ["request.sum.team", "request.sum.teamDiscreet", "request.next.team", "request.next.teamDiscreet"] as const) expect(en(key)).not.toMatch(/back on|parental|annual/i);
  });
});

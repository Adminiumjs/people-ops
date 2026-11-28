/**
 * Home, E09-E14: what each person is shown, from what the server answered. The
 * reads run on the typed fake over Foundry; the cards are rendered from them.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import type { DeskDoor } from "../door.ts";
import { DeskProvider } from "../env.tsx";
import type { LeaveStanding } from "../leave.ts";
import { useDesk } from "../store.ts";
import { FakeDoor, type FakeWorld } from "../../demo/sampleDoor.ts";
import type { Row } from "../wire.ts";
import { backTodayDay, balanceCards, balanceLine, joinerCount, nextStatus, nextTimeOff, noticesToShow, openSickToday, partTimeTermOn, patternLine, policiesToRead, requestCode, toldOf, weekdayName, type NoticeView } from "./home/model.ts";
import { AwayBody, BalanceCard, NextBody, NoticeCard, patternWords, SickCard, SignInIssued } from "./home/parts.tsx";
import { pressSeen, readAway, readJoiner, readMine, readNeeds, readPattern } from "./home/reads.ts";

const world = JSON.parse(readFileSync(new URL("../../sample/foundry-sample.json", import.meta.url), "utf8")) as FakeWorld;
const TODAY = "2026-11-17";
const door = (viewer: string) => new FakeDoor({ world, viewer });

const drawn = (node: ReactNode, on: DeskDoor = door("maya")) =>
  renderToString(
    <I18nProvider>
      <DeskProvider env={{ door: on }}>{node}</DeskProvider>
    </I18nProvider>,
  )
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'");

const year = (y: number, more: Partial<LeaveStanding["types"][number]["years"][number]> = {}) => ({ year: y, opened: true, granted: 28000, carried: 0, restored: 0, taken: 0, booked: 0, pending: 0, lapsed: 0, overdraft: 0, left: 28000, ...more });
const lot = (from: string, until: string | null, left: number) => ({ tier: null, from, until, state: "open", amount: left, used: 0, left, virtual: false });
const standing = (years = [year(2026, { taken: 25000, left: 3000 })], lots = [lot("2026-01-01", "2026-12-31", 3000)]): LeaveStanding => ({ asOf: TODAY, types: [{ typeId: "7", code: "annual", years, lots }] });
const dueRow = (more: Partial<Row> = {}): Row => ({ id: "n1", leave_type_id: 7, source_year: 2026, generation: 1, carry_until: "2027-03-31", text: "Stored words", language: "de", sent_at: null, seen_at: null, ...more });

beforeEach(() => useDesk.setState({ dismissed: [], overlay: null }));

describe("balance cards", () => {
  it("E09: Maya has this year and next, each from the server's figures", async () => {
    const cards = balanceCards((await door("maya").leave.state())!);
    expect(cards.map((c) => [c.year, c.total, c.left, c.taken, c.booked])).toEqual([
      [2026, 28000, 3000, 25000, 0],
      [2027, 28000, 23000, 0, 5000],
    ]);
  });

  it("E12: Adaeze's part-time figures are the server's, not worked out here", async () => {
    const [card] = balanceCards((await door("adaeze").leave.state())!);
    expect([card!.total, card!.taken, card!.left]).toEqual([19800, 18000, 1800]);
  });

  it("leaves out a past year and an empty one, and lists annual leave first", () => {
    const cards = balanceCards({
      asOf: TODAY,
      types: [
        { typeId: "t", code: "toil", years: [year(2026, { granted: 1000, left: 1000 })], lots: [] },
        { typeId: "a", code: "annual", years: [year(2025), year(2026), year(2027, { granted: 0, left: 0 })], lots: [] },
      ],
    });
    expect(cards.map((c) => `${c.code}${String(c.year)}`)).toEqual(["annual2026", "toil2026"]);
  });

  it("counts restored days in what the year holds, so left can never read above it", () => {
    const [card] = balanceCards(standing([year(2026, { restored: 2000, left: 30000 })]));
    expect(card!.total).toBe(30000);
  });

  it("picks the comp's sentence", () => {
    expect(balanceLine({ taken: 5, booked: 0, pending: 0 })).toBe("taken");
    expect(balanceLine({ taken: 0, booked: 5, pending: 0 })).toBe("booked");
    expect(balanceLine({ taken: 1, booked: 1, pending: 0 })).toBe("all");
    expect(balanceLine({ taken: 0, booked: 0, pending: 1 })).toBe("all");
  });

  it("draws the figure, what it is out of, and the one line", async () => {
    const [card] = balanceCards((await door("maya").leave.state())!);
    const html = drawn(<BalanceCard b={card!} typeName={null} pattern={null} onWhy={() => {}} />);
    expect(html).toContain("Annual leave 2026");
    expect(html).toContain("3 days");
    expect(html).toContain("left of 28 days");
    expect(html).toContain("28 days for 2026, 25 days taken.");
    expect(html).toContain("Why is my balance this?");
  });

  it("E12: draws the days she works in the reader's language", async () => {
    const pattern = await readPattern(door("adaeze"), "adaeze", TODAY);
    expect(pattern).toEqual({ days: ["tue", "wed", "thu"] });
    const [card] = balanceCards((await door("adaeze").leave.state())!);
    const html = drawn(<BalanceCard b={card!} typeName={null} pattern={pattern} onWhy={() => {}} />, door("adaeze"));
    expect(html).toContain("Worked out for the days you work: Tuesday, Wednesday, Thursday.");
    expect(patternWords({ days: ["tue", "thu"] }, "de-DE")).toBe("Dienstag, Donnerstag");
    expect(weekdayName("mon", "en-US")).toBe("Monday");
  });

  it("gives someone on full hours no pattern line", async () => {
    expect(await readPattern(door("maya"), "maya", TODAY)).toBeNull();
    expect(partTimeTermOn([{ id: 1, valid_from: "2020-01-01", valid_to: null, share: 1000 }], TODAY)).toBeNull();
  });

  it("names a rotating pattern instead of listing a week that isn't every week", () => {
    const term = { id: 1, pattern_id: "p", share: 600 };
    expect(patternLine(term, [{ id: "p", name: "Two-week rota", weeks: 2 }], [])).toEqual({ name: "Two-week rota" });
  });
});

describe("the notice (BN-07, P1a-F2, F3, F4)", () => {
  it("shows a sent notice as it was sent, not as today's balance would word it", async () => {
    const needs = await readNeeds(door("adaeze"), "adaeze");
    const figures = await door("adaeze").leave.state();
    const [notice] = noticesToShow(needs.notices, figures, []);
    expect(notice).toMatchObject({ sent: true, language: "en", text: "You have 2.8 days of 2026 left. Up to 5 days carry over. Any you haven't taken by Wed 31 Mar 2027 may lapse." });
    const html = drawn(<NoticeCard notice={notice!} seenOn={null} busy={false} onBook={() => {}} onSeen={() => {}} />, door("adaeze"));
    expect(html).toContain("You have 2.8 days of 2026");
    expect(html).not.toContain("1.8");
    expect(html).toContain("Sent on Tue 1 Sep.");
  });

  it("keeps a sent notice showing after the days are gone: it is still what they were sent", () => {
    const shown = noticesToShow([dueRow({ sent_at: "2026-09-01T08:30:00Z" })], standing([year(2026, { taken: 28000, left: 0 })]), []);
    expect(shown).toHaveLength(1);
  });

  it("E10: a due notice is a plain reminder in today's figure, with no carry date the preset doesn't give", async () => {
    const needs = await readNeeds(door("maya"), "maya");
    const [notice] = noticesToShow(needs.notices, await door("maya").leave.state(), []);
    // S42: Germany's preset carries nothing to 31 March, so Maya's days are held after the close, with no date to promise
    // (E-D94: the comp's "If they carry over, they run to Wed 31 Mar 2027").
    expect(notice).toMatchObject({ sent: false, left: 3000, until: null });
    const html = drawn(<NoticeCard notice={notice!} seenOn={null} busy={false} onBook={() => {}} onSeen={() => {}} />);
    expect(html).toContain("You have 3 days of 2026 left.");
    expect(html).not.toContain("carry over");
    expect(html).not.toContain("Du hast noch");
    expect(html).not.toContain("Sent on");
  });

  it("promises no date for a lot that cannot lapse (BN-08)", () => {
    const [notice] = noticesToShow([dueRow()], standing(undefined, [lot("2026-01-01", null, 3000)]), []);
    expect(notice).toMatchObject({ sent: false, until: null });
    expect(drawn(<NoticeCard notice={notice!} seenOn={null} busy={false} onBook={() => {}} onSeen={() => {}} />)).toContain("You have 3 days of 2026 left.");
    expect(drawn(<NoticeCard notice={notice!} seenOn={null} busy={false} onBook={() => {}} onSeen={() => {}} />)).not.toContain("carry over");
  });

  it("shows no reminder when the server has no days left, or no figure to quote", () => {
    expect(noticesToShow([dueRow()], standing([year(2026, { left: 0 })]), [])).toEqual([]);
    expect(noticesToShow([dueRow()], null, [])).toEqual([]);
  });

  it("prefers the sent row of a type and year, then the newest", () => {
    const rows = [dueRow({ id: "due", generation: 3 }), dueRow({ id: "old", generation: 1, sent_at: "2026-09-01T08:30:00Z" }), dueRow({ id: "new", generation: 2, sent_at: "2026-10-01T08:30:00Z" })];
    expect(noticesToShow(rows, standing(), []).map((n) => n.id)).toEqual(["new"]);
  });

  it("drops what was already seen", () => {
    expect(noticesToShow([dueRow({ sent_at: "2026-09-01T08:30:00Z", seen_at: "2026-09-02T09:15:00Z" })], standing(), [])).toEqual([]);
  });

  it("a due reminder's button writes nothing to the server", async () => {
    const expirySeen = vi.fn();
    const notice: NoticeView = { sent: false, id: "n1", year: 2026, left: 3000, until: null };
    expect(await pressSeen({ leave: { expirySeen } as unknown as DeskDoor["leave"] }, notice)).toEqual({ outcome: "dismissed" });
    expect(expirySeen).not.toHaveBeenCalled();
    expect(useDesk.getState().dismissed).toEqual(["n1"]);
    expect(noticesToShow([dueRow()], standing(), useDesk.getState().dismissed)).toEqual([]);
  });

  it("a dismissed reminder comes back as the real notice once it is sent", () => {
    expect(noticesToShow([dueRow({ sent_at: "2026-12-01T08:30:00Z" })], standing(), ["n1"])).toHaveLength(1);
  });

  it("a sent notice's button records it on the server, once, by its id", async () => {
    const expirySeen = vi.fn().mockResolvedValue({ ok: true, value: { id: "n9", seen_at: "2026-09-02T09:15:00.000Z" } });
    const notice: NoticeView = { sent: true, id: "n9", year: 2026, text: "x", language: "en", sentAt: "2026-09-01T08:30:00Z" };
    expect(await pressSeen({ leave: { expirySeen } as unknown as DeskDoor["leave"] }, notice)).toEqual({ outcome: "seen", at: Date.parse("2026-09-02T09:15:00.000Z") });
    expect(expirySeen).toHaveBeenCalledTimes(1);
    expect(expirySeen).toHaveBeenCalledWith("n9");
    expect(useDesk.getState().dismissed).toEqual([]);
  });

  it("says so when the server refuses", async () => {
    const expirySeen = vi.fn().mockResolvedValue({ ok: false, refusal: { code: "FORBIDDEN", wireCode: "FORBIDDEN", status: 403, message: "", details: {} } });
    const notice: NoticeView = { sent: true, id: "n9", year: 2026, text: "x", language: "en", sentAt: "2026-09-01T08:30:00Z" };
    expect(await pressSeen({ leave: { expirySeen } as unknown as DeskDoor["leave"] }, notice)).toEqual({ outcome: "refused" });
  });
});

describe("the policy to read", () => {
  it("Felix has v3 of Time off to read, dated, and Maya has read it", async () => {
    expect((await readNeeds(door("felix"), "felix")).policies).toEqual([{ versionId: "time-off:3", title: "Time off policy", version: 3, publishedOn: "2026-11-09" }]);
    expect((await readNeeds(door("maya"), "maya")).policies).toEqual([]);
  });

  it("asks only for the newest version: an older unread one doesn't count once the newest is read", () => {
    const versions = [
      { id: 1, handbook_id: "h", version: 1, state: "published", published_on: "2025-01-01" },
      { id: 2, handbook_id: "h", version: 2, state: "published", published_on: "2026-01-01" },
    ];
    const books = [{ id: "h", title: "T" }];
    expect(policiesToRead([{ id: 1, version_id: 1, state: "unread" }, { id: 2, version_id: 2, state: "read" }], versions, books)).toEqual([]);
    expect(policiesToRead([{ id: 1, version_id: 1, state: "read" }, { id: 2, version_id: 2, state: "unread" }], versions, books).map((p) => p.version)).toEqual([2]);
  });

  it("ignores a draft", () => {
    expect(policiesToRead([{ id: 1, version_id: 1, state: "unread" }], [{ id: 1, handbook_id: "h", version: 1, state: "draft" }], [{ id: "h", title: "T" }])).toEqual([]);
  });
});

describe("next time off", () => {
  it("E09: Maya's is LR-1434 in February, with its year because it's next year (BN-08)", async () => {
    const { requests } = await readMine(door("maya"), "maya", TODAY);
    const next = nextTimeOff(requests, TODAY)!;
    expect(requestCode(next)).toBe("LR-1434");
    const html = drawn(<NextBody row={next} />);
    expect(html).toContain("Mon 15 Feb 2027");
    expect(html).toContain("Mon 15 Feb 2027 to Fri 19 Feb 2027");
    expect(html).toContain("5 days");
    expect(html).toContain("Booked");
  });

  it("E14: says nothing is booked when nothing is", async () => {
    const { requests } = await readMine(door("felix"), "felix", TODAY);
    expect(nextTimeOff(requests, TODAY)).toBeNull();
    expect(drawn(<NextBody row={null} />)).toContain("Nothing booked yet");
  });

  it("never offers sickness, or anything already started, as next", () => {
    const row = (status: string, first_day: string): Row => ({ id: first_day, status, first_day, last_day: first_day });
    expect(nextTimeOff([row("reported", "2026-11-18"), row("approved", TODAY), row("declined", "2026-12-01")], TODAY)).toBeNull();
    expect(nextTimeOff([row("pending", "2026-12-05"), row("approved", "2026-12-01")], TODAY)!.id).toBe("2026-12-01");
  });

  it("reads the pill off the row, and doesn't say who a waiting request waits for", () => {
    expect(nextStatus({ id: 1, status: "pending", step: 2 })).toBe("pending");
    expect(nextStatus({ id: 1, status: "approved" })).toBe("approved");
    expect(nextStatus({ id: 1, status: "approved", proposal_first_day: "2026-12-01" })).toBe("change");
  });
});

describe("who is away (BN-01, D5, R1)", () => {
  it("E09: Maya sees Felix, with a tile, a name and Away", async () => {
    const away = await readAway(door("maya"), TODAY);
    expect(away.refused).toBe(false);
    const felix = away.tiles.find((one) => one.name === "Felix Braun");
    expect(felix).toBeDefined();
    expect(Object.keys(felix!).sort()).toEqual(["id", "name", "tint"]);
  });

  it("prints no type, reason, return date or day", async () => {
    const away = await readAway(door("maya"), TODAY);
    const html = drawn(<AwayBody refused={false} tiles={away.tiles} />);
    expect(html).toContain("Felix Braun");
    expect(html).toContain("Away");
    for (const word of ["sick", "Sick", "annual", "Annual", "back", "Back", "until", "Nov", "2026"]) expect(html, word).not.toContain(word);
  });

  it("E14: Felix's colleagues are all in, so it's a full house", async () => {
    const away = await readAway(door("felix"), TODAY);
    expect(away.tiles).toEqual([]);
    expect(drawn(<AwayBody refused={false} tiles={[]} />)).toContain("Full house");
  });

  it("doesn't call a refused answer a full house", () => {
    expect(drawn(<AwayBody refused tiles={[]} />)).toBe("");
  });
});

describe("off sick today (E11, P1a-F21)", () => {
  it("finds Felix's report, and claims nobody was told: the engine's event holds no `told`", async () => {
    const mine = await readMine(door("felix"), "felix", TODAY);
    expect(mine.sick?.id).toBe("LR-1454");
    expect(mine.told).toBeNull();
  });

  it("nobody else is off sick", async () => {
    for (const viewer of ["maya", "adaeze"]) expect((await readMine(door(viewer), viewer, TODAY)).sick, viewer).toBeNull();
  });

  it("says the manager knows only when the server says so", () => {
    const line = (told: "manager" | "hr" | null) => drawn(<SickCard reportedAt="2026-11-17T07:12:00Z" told={told} busy={false} onBack={() => {}} />, door("felix"));
    expect(line("manager")).toContain("Reported at 7:12 AM. Your manager knows you're not in.");
    expect(line("hr")).toContain("HR knows you're not in.");
    expect(line(null)).toContain("Reported at");
    expect(line(null)).not.toContain("knows");
    expect(line(null)).toContain("Still off tomorrow? Tell us in the morning.");
    expect(line(null)).toContain("Back today");
  });

  it("reads who was told from the report's own event, and claims nothing without one", () => {
    expect(toldOf([{ id: 1, kind: "sick-reported", data: { told: ["hr"] } }])).toBe("hr");
    expect(toldOf([{ id: 1, kind: "sick-reported", data: JSON.stringify({ told: ["manager"] }) }])).toBe("manager");
    expect(toldOf([{ id: 1, kind: "sick-reported", data: { units: 1000 } }])).toBeNull();
    expect(toldOf([{ id: 1, kind: "sick-reported", data: "not json" }])).toBeNull();
    expect(toldOf([])).toBeNull();
  });

  it("covers today only", () => {
    const report = (first_day: string, last_day: string): Row => ({ id: 1, status: "reported", first_day, last_day });
    expect(openSickToday([report("2026-11-16", "2026-11-16")], TODAY)).toBeNull();
    expect(openSickToday([report("2026-11-16", TODAY)], TODAY)).not.toBeNull();
  });

  it("ends a report on its last sick day, and never before its first", () => {
    expect(backTodayDay({ id: 1, first_day: "2026-11-16" }, TODAY)).toBe("2026-11-16");
    expect(backTodayDay({ id: 1, first_day: "2026-11-10" }, TODAY)).toBe("2026-11-16");
    expect(backTodayDay({ id: 1, first_day: TODAY }, TODAY)).toBe(TODAY);
  });
});

describe("before the first day (E13, P1a-F14)", () => {
  it("counts only what the server has shown Noa, and names her buddy", async () => {
    expect(await readJoiner(door("noa"), "noa")).toEqual({ done: 1, total: 1, buddy: "Rosa" });
  });

  it("counts done among shown tasks only", () => {
    expect(joinerCount([{ id: 1, shown: 1, done: true }, { id: 2, shown: 0, done: true }, { id: 3, shown: 1, done: false }])).toEqual({ done: 1, total: 2 });
  });

  it("answers a person with no checklist without a count", async () => {
    expect(await readJoiner(door("maya"), "maya")).toEqual({ done: 0, total: 0, buddy: null });
  });
});

describe("an HR-issued sign-in (S51 M3)", () => {
  it("says who issued it and when, and how to dismiss it", () => {
    const text = drawn(<SignInIssued at={Date.parse("2026-11-16T15:00:00Z")} onDismiss={() => Promise.resolve()} />);
    expect(text).toContain("HR issued a sign-in for you on");
    expect(text).toMatch(/16 Nov 2026|Nov 16, 2026/);
    expect(text).toContain("If that wasn’t you, tell HR");
    expect(text).toContain("Got it");
  });

  it("asks the account through its own route, and dismisses it there", async () => {
    const { AdminiumDesk } = await import("../adminiumDesk.ts");
    const calls: string[] = [];
    const t = {
      port: { config: () => Promise.resolve() },
      get: (path: string) => (calls.push(`GET ${path}`), Promise.resolve({ data: { user: {}, signInIssued: { at: 1_700_000_000_000 } } })),
      mutate: (path: string, method: string) => (calls.push(`${method} ${path}`), Promise.resolve({})),
    };
    const desk = Object.assign(Object.create(AdminiumDesk.prototype) as InstanceType<typeof AdminiumDesk>, { t, run: <T,>(work: () => Promise<T>) => work() });
    expect(await desk.signInIssued()).toEqual({ at: 1_700_000_000_000 });
    t.get = (path: string) => (calls.push(`GET ${path}`), Promise.resolve({ data: { user: {} } } as never));
    expect(await desk.signInIssued()).toBeNull();
    await desk.dismissSignInIssued();
    expect(calls).toEqual(["GET /api/v1/me", "GET /api/v1/me", "POST /api/v1/me/sign-in-issued/dismiss"]);
  });
});
